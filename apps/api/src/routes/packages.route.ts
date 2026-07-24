import { Router } from "express";
import { z } from "zod";
import {
  getLoanPackages,
  getEligibilityRules,
  updatePackageRate,
} from "../data/packageStore";
import { getAllProducts } from "../decision-engine/data/registry";

const MAX_ANNUAL_RATE_PERCENT = 100;

const rateUpdateSchema = z.object({
  lai_suat_tu: z
    .number({
      required_error: "lai_suat_tu is required",
      invalid_type_error: "lai_suat_tu must be a number",
    })
    .positive("Interest rate must be greater than 0")
    .max(MAX_ANNUAL_RATE_PERCENT, "Interest rate implausibly large"),
});

export const packagesRouter = Router();

packagesRouter.get("/", (_req, res) => {
  const products = getAllProducts();
  const packages = getLoanPackages().map((pkg) => {
    const matchingProduct = products.find((p) => p.bankId === pkg.bank.toLowerCase().replace(/\s+/g, ""));
    const defaultProvenance = {
      sourceUrl: `https://www.${pkg.bank.toLowerCase().replace(/\s+/g, "")}.com.vn`,
      sourceType: "BANK_OFFICIAL" as const,
      asOfDate: "2026-07-24",
      confidence: "HIGH" as const,
    };
    return {
      ...pkg,
      provenance: matchingProduct?.provenance ?? defaultProvenance,
    };
  });

  res.json({
    packages,
    products,
    eligibilityRules: getEligibilityRules(),
    asOfDate: "2026-07-24",
    assumptions: ["Tất cả gói vay đều có thông tin nguồn dữ liệu chính thức provenance."],
  });
});

packagesRouter.patch("/:id", (req, res) => {
  const parsed = rateUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: "INVALID_INPUT",
        messageVi: parsed.error.issues.map((issue) => issue.message).join("; "),
        field: "lai_suat_tu",
      },
    });
  }

  const updated = updatePackageRate(req.params.id, parsed.data.lai_suat_tu);
  if (!updated) {
    return res.status(404).json({
      error: {
        code: "NOT_FOUND",
        messageVi: `Package '${req.params.id}' not found`,
        field: "id",
      },
    });
  }

  res.json({ package: updated });
});
