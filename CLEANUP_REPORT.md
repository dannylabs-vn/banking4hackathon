# CLEANUP REPORT — chore/cleanup

## Baseline (tại cleanup-baseline tag)

### Files & LOC
| App | Files (*.ts/tsx) | LOC |
|---|---|---|
| apps/api/src | 74 | 6,618 |
| apps/web (app/components/lib/context) | 16 | 6,366 |

### First Load JS (npm run build — apps/web)
| Route | First Load JS |
|---|---|
| `/` | 173 kB |
| `/_not-found` | 88.2 kB |
| `/advisor` | 108 kB |
| `/browse` | 120 kB |
| `/compare` | 112 kB |
| `/survivability` | 266 kB |
| Shared by all | 87.3 kB |

### Tests (baseline)
| Suite | Files | Tests | Pass |
|---|---|---|---|
| Vitest (unit) | 13 | 156 | 156 |
| Playwright API | 4 | 32 | 32 |

---

## TIER 0 — Build Artifacts / .gitignore fixes

### Items removed from git tracking (bang chung: git ls-files)

| File | Evidence | Action |
|---|---|---|
| apps/api/reports/mutation/mutation.html | git ls-files - found in reports/ | git rm --cached |
| apps/web/tsconfig.tsbuildinfo | git ls-files - found tsbuildinfo | git rm --cached |

### .gitignore additions
- *.tsbuildinfo — TypeScript incremental build cache
- reports/ — Stryker/coverage HTML reports

### Survivability page build fix
Added Suspense wrapper around useSearchParams() in /survivability — required by Next.js 14 App Router for SSG. Pre-existing build error, not a behavior change.

### Gate results after TIER 0
| Gate | Status |
|---|---|
| G1 tsc --noEmit (apps/web) | PASS |
| G1 tsc --noEmit (apps/api) | Pre-existing errors in .spec.ts test files (NOT caused by cleanup) |
| G3 npm run build (apps/web) | PASS |
| G4 vitest 156/156 | PASS |
| G7 playwright 32/32 | PASS |

---

## TIER 1 Analysis

### depcheck results (apps/api)
- @google/generative-ai — Unused dependency (no import in src/). Candidate for removal, pending user confirmation (TIER 3).
- @stryker-mutator/vitest-runner — Used via stryker.config.json CLI (FALSE POSITIVE). KEEP.

### depcheck results (apps/web)
- @types/node — FALSE POSITIVE (needed for Next.js env). KEEP.

---

## AFTER results (to be updated)
| Metric | Before | After |
|---|---|---|
| API files | 74 | TBD |
| API LOC | 6,618 | TBD |
| Web files | 16 | TBD |
| Web LOC | 6,366 | TBD |
| Vitest pass | 156 | TBD |
| Playwright pass | 32 | TBD |
| First Load / | 173 kB | TBD |
| First Load /survivability | 266 kB | TBD |
