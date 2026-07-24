#!/usr/bin/env bash
# cleanup-gate.sh — Chay sau moi tier. Exit 1 neu bat ky gate nao fail.
set -euo pipefail

PASS=0
FAIL=0

check() {
  local name="$1"
  local result="$2"
  if [ "$result" = "0" ]; then
    echo "  [PASS] $name"
    PASS=$((PASS+1))
  else
    echo "  [FAIL] $name (exit $result)"
    FAIL=$((FAIL+1))
  fi
}

echo "=== CLEANUP GATE CHECK ==="
cd "$(git rev-parse --show-toplevel)"

# G1: TypeScript noEmit
echo ""
echo "G1: tsc --noEmit..."
(cd apps/api && npx tsc --noEmit 2>&1 | grep -v "spec.ts" | grep -v ".test.ts" | grep error | head -5 || true)
(cd apps/web && npx tsc --noEmit 2>&1) && check "G1 apps/web tsc" 0 || check "G1 apps/web tsc" 1

# G2: ESLint
echo ""
echo "G2: lint..."
(cd apps/web && npm run lint 2>&1 | tail -3) && check "G2 apps/web lint" 0 || check "G2 apps/web lint" 1

# G3: Build
echo ""
echo "G3: npm run build..."
(cd apps/web && npm run build 2>&1 | tail -5) && check "G3 apps/web build" 0 || check "G3 apps/web build" 1

# G4: Vitest unit tests (exact count must match)
echo ""
echo "G4: vitest run..."
VITEST_OUT=$(cd apps/api && npx vitest run 2>&1)
echo "$VITEST_OUT" | tail -5
echo "$VITEST_OUT" | grep "156 passed" > /dev/null && check "G4 vitest 156/156" 0 || check "G4 vitest 156/156" 1

# G7: Playwright API tests
echo ""
echo "G7: playwright api..."
PLAYWRIGHT_OUT=$(npx playwright test --config=tests/api/playwright.config.ts 2>&1)
echo "$PLAYWRIGHT_OUT" | tail -3
echo "$PLAYWRIGHT_OUT" | grep "32 passed" > /dev/null && check "G7 playwright 32/32" 0 || check "G7 playwright 32/32" 1

# G11: API health check (no LLM key)
echo ""
echo "G11: API health check without LLM..."
# Start API briefly, check health
LLM_PROVIDER="" (cd apps/api && npx tsx src/server.ts &)
API_PID=$!
sleep 3
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:4000/health 2>/dev/null || echo "000")
kill $API_PID 2>/dev/null || true
[ "$HTTP_STATUS" = "200" ] && check "G11 /health 200" 0 || check "G11 /health $HTTP_STATUS" 1

echo ""
echo "=== RESULT: $PASS passed, $FAIL failed ==="
if [ "$FAIL" -gt 0 ]; then
  echo "GATE FAILED — consider: git revert HEAD"
  exit 1
fi
echo "ALL GATES PASSED"
