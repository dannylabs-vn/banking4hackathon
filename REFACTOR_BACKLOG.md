# REFACTOR BACKLOG

Danh sách các vấn đề phát hiện trong quá trình cleanup nhưng KHÔNG được sửa
theo quy tắc "CHI XOA, KHONG SUA".

---

## TYPESCRIPT ERRORS (pre-existing, vitest vẫn pass do esbuild không strict-check)

### amortization.spec.ts — Missing `kind` field in RatePeriod test objects
- **Files**: `apps/api/src/decision-engine/core/amortization.spec.ts`
- **Error**: `Property 'kind' is missing in type '{ fromMonth, toMonth, annualRateBps }' but required in type 'RatePeriod'`
- **Root cause**: `RatePeriod` type (in `rate-schedule.ts`) thêm field `kind: "PROMO" | "FLOATING"` nhưng test objects trong spec file chưa được cập nhật.
- **Fix**: Thêm `kind: "PROMO"` (hoặc `"FLOATING"`) vào mọi RatePeriod literal trong amortization.spec.ts.

### survivability.spec.ts — `InstallmentRow` not found
- **Files**: `apps/api/src/decision-engine/cashflow/survivability.spec.ts`
- **Error**: `Cannot find name 'InstallmentRow'`
- **Root cause**: `InstallmentRow` exported từ `amortization.ts` nhưng không được import trong survivability.spec.ts.
- **Fix**: Thêm `import type { InstallmentRow } from '../core/amortization'` vào file.

---

## CODE QUALITY (xau nhung khong phai dead code)

### browse/page.tsx — useMemo missing dependency
- **File**: `apps/web/app/browse/page.tsx:203`
- **Warning**: `React Hook useMemo has a missing dependency: 'getPurposeLabel'`
- **Fix**: Thêm `getPurposeLabel` vào dependency array hoặc move function ra ngoài component.

### browse/page.tsx — `<img>` thay vì `<Image />`
- **File**: `apps/web/app/browse/page.tsx` (line 899, 1283, 1414)
- **Warning**: Using `<img>` could result in slower LCP
- **Fix**: Replace với `next/image` `<Image />` component.

---

## DEPENDENCY (can kiem tra them truoc khi xoa)

### @google/generative-ai — Potentially unused production dep
- **App**: apps/api
- **Evidence**: `depcheck` reports unused. `grep -r "@google/generative-ai" src/` returns empty.
- **Risk**: Might be used via dynamic import or env-conditional code path.
- **Recommendation**: Confirm with team before removing. If confirmed unused, remove from `package.json` dependencies.

---

## ARCHITECTURE (nen refactor nhung ngoai scope cleanup)

### survivability/page.tsx — 900-line monolithic component
- **File**: `apps/web/app/survivability/page.tsx`
- **Issue**: Single 900-line file mixing chart logic, business formatting, and UI rendering.
- **Recommendation**: Extract chart components, scenario note helpers, and verdict formatters into separate files.

### browse/page.tsx — Very large single-file component
- **File**: `apps/web/app/browse/page.tsx`
- **Issue**: 1400+ lines in single file.
- **Recommendation**: Extract filter panel, package card, comparison drawer into separate components.

### apps/api/src/llm — GeminiProvider uses openai SDK with Gemini
- **File**: `apps/api/src/llm/GeminiProvider.ts`
- **Issue**: Uses `openai` npm package (OpenAI-compatible API) to call Gemini. Confusing naming and dependency.
- **Recommendation**: Rename or document clearly that this uses OpenAI-compatible endpoint.
