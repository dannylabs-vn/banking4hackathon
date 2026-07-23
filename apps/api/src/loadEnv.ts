import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

// Load local .env before any module reads process.env at import time.
// Resolved relative to this file so it works regardless of the process cwd.
// Skipped when the file is absent (e.g. containers inject env directly).
const envPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.env",
);

if (existsSync(envPath)) {
  try {
    loadEnvFile(envPath);
  } catch {
    // A malformed .env must not crash boot; rely on already-present process env.
  }
}
