import { Router } from "express";
import { validateProfile } from "../validation/profileSchema";
import { runCalculation } from "../services/calculateService";

export const calculateRouter = Router();

calculateRouter.post("/", (req, res) => {
  const { profile, result } = validateProfile(req.body);

  if (!profile) {
    return res
      .status(400)
      .json({
        valid: false,
        missingFields: [],
        rejectedReason: result.rejectedReason,
      });
  }
  if (!result.valid) {
    return res.json({
      valid: false,
      missingFields: result.missingFields,
      ranked: [],
      rejected: [],
    });
  }

  const scoreLog = runCalculation(profile);

  res.json({
    valid: true,
    missingFields: [],
    ranked: scoreLog.ranked,
    rejected: scoreLog.rejected,
  });
});
