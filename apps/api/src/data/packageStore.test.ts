import { describe, it, expect, beforeEach, afterEach } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { packagesRouter } from "../routes/packages.route";
import { calculateRouter } from "../routes/calculate.route";
import {
  getLoanPackages,
  updatePackageRate,
  resetPackages,
} from "./packageStore";
import type { LoanProfileInput } from "../validation/profileSchema";

const SEED_VCB_RATE = 7.5;

const VALID_PROFILE: LoanProfileInput = {
  muc_dich: "mua_xe",
  so_tien: 300_000_000,
  thoi_han_thang: 36,
  thu_nhap_hang_thang: 20_000_000,
  no_hien_tai_hang_thang: 0,
  uu_tien: ["lai_suat_thap"],
};

const servers: Server[] = [];

async function startServer(): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use("/packages", packagesRouter);
  app.use("/calculate", calculateRouter);
  const server = app.listen(0);
  servers.push(server);
  await new Promise<void>((resolve) => server.on("listening", resolve));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

// The store is a module-level singleton; reset it so tests never leak state.
beforeEach(() => resetPackages());

afterEach(() => {
  while (servers.length) {
    const server = servers.pop()!;
    server.closeAllConnections();
    server.close();
  }
});

describe("packageStore", () => {
  it("serves the seed rates initially", () => {
    const vcb = getLoanPackages().find((p) => p.id === "vcb-oto-01");
    expect(vcb?.lai_suat_tu).toBe(SEED_VCB_RATE);
  });

  it("returns snapshots that cannot mutate the store", () => {
    const snapshot = getLoanPackages();
    snapshot[0].lai_suat_tu = 99;
    const fresh = getLoanPackages();
    expect(fresh.find((p) => p.id === snapshot[0].id)?.lai_suat_tu).not.toBe(
      99,
    );
  });

  it("updates a rate by id and returns the updated package", () => {
    const updated = updatePackageRate("vcb-oto-01", 5.5);
    expect(updated?.lai_suat_tu).toBe(5.5);
    expect(
      getLoanPackages().find((p) => p.id === "vcb-oto-01")?.lai_suat_tu,
    ).toBe(5.5);
  });

  it("returns null for an unknown package id", () => {
    expect(updatePackageRate("does-not-exist", 5.5)).toBeNull();
  });
});

describe("live rates feed the Decision Engine", () => {
  it("changes the monthly payment when a rate is updated via the API", async () => {
    const baseUrl = await startServer();

    const calcVcbPayment = async (): Promise<number | undefined> => {
      const res = await fetch(`${baseUrl}/calculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(VALID_PROFILE),
      });
      const body = (await res.json()) as {
        ranked: { packageId: string; monthlyPayment: number }[];
      };
      return body.ranked.find((r) => r.packageId === "vcb-oto-01")
        ?.monthlyPayment;
    };

    const before = await calcVcbPayment();

    await fetch(`${baseUrl}/packages/vcb-oto-01`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lai_suat_tu: 0.5 }),
    });

    const after = await calcVcbPayment();

    expect(before).toBeDefined();
    expect(after).toBeDefined();
    expect(after!).toBeLessThan(before!);
  });
});

describe("PATCH /packages/:id", () => {
  it("updates a rate and exposes it on the next GET", async () => {
    const baseUrl = await startServer();

    const patchRes = await fetch(`${baseUrl}/packages/vcb-oto-01`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lai_suat_tu: 6.25 }),
    });
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      package: { id: string; lai_suat_tu: number };
    };
    expect(patchBody.package.lai_suat_tu).toBe(6.25);

    const getRes = await fetch(`${baseUrl}/packages`);
    const getBody = (await getRes.json()) as {
      packages: { id: string; lai_suat_tu: number }[];
    };
    expect(
      getBody.packages.find((p) => p.id === "vcb-oto-01")?.lai_suat_tu,
    ).toBe(6.25);
  });

  it("rejects an invalid rate with 400", async () => {
    const baseUrl = await startServer();
    const res = await fetch(`${baseUrl}/packages/vcb-oto-01`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lai_suat_tu: -3 }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown package id", async () => {
    const baseUrl = await startServer();
    const res = await fetch(`${baseUrl}/packages/does-not-exist`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lai_suat_tu: 6.25 }),
    });
    expect(res.status).toBe(404);
  });
});
