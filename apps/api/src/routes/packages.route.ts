import { Router } from "express";
import { z } from "zod";
import {
  getLoanPackages,
  getEligibilityRules,
  updatePackageRate,
} from "../data/packageStore";

/** Upper bound for a plausible annual lending rate (percent). */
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

// Serves the live store, so an admin rate update is visible to clients on the
// next fetch (the frontend polls this endpoint to stay in sync).
packagesRouter.get("/", (_req, res) => {
  res.json({
    packages: getLoanPackages(),
    eligibilityRules: getEligibilityRules(),
  });
});

/**
 * Admin: update a single package's annual interest rate live (in-memory).
 * The Decision Engine picks up the new rate on its next calculation.
 */
packagesRouter.patch("/:id", (req, res) => {
  const parsed = rateUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues.map((issue) => issue.message).join("; "),
    });
  }

  const updated = updatePackageRate(req.params.id, parsed.data.lai_suat_tu);
  if (!updated) {
    return res
      .status(404)
      .json({ error: `Package '${req.params.id}' not found` });
  }

  res.json({ package: updated });
});
