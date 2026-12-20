# Evidence Map — HWA26-PHEY

**Team Code:** `HWA26-PHEY`  
**Release Tag:** `phase2-final`  
**Verification Date:** `2026-12-20` (Node.js `v24.21.0`, Windows PowerShell)  
**Data Notice:** All demonstration reports, identifiers, and benchmark datasets are synthetic or fully anonymized. Zero real patient data is used.

---

## Requirement-to-Implementation & Verification Matrix

| Req | Requirement Summary | Primary Verified Repository Files | Verification Command & Measured Result | Screenshot File(s) | Video Timestamp (`HWA26-PHEY_demo.mp4`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R1** | Longitudinal timeline (5+ reports, unit normalization, `>20%` change & bound-crossing flags, 1-page Doctor Summary PDF) | `frontend/lib/db.ts`, `frontend/lib/reportStore.ts`, `frontend/lib/unitNormalizer.ts`, `frontend/lib/demoTimelineData.ts`, `frontend/lib/doctorSummaryPdf.ts`, `frontend/components/mediscan/LongitudinalTimeline.tsx`, `frontend/lib/__tests__/unitNormalizer.test.ts` | `cd frontend && npm.cmd run test:units` — **14/14 passed** (3 suites, 0 failed) | `docs/images/03-results-biomarkers.png`, `docs/images/04-insights-export.png` | `00:30–01:30` |
| **R2** | Measured extraction F1 (`>= 0.92`), reference-range accuracy (`>= 98%`), 30 safety refusal prompts (`100%`), 20 PII-scrubbed reports (`0` leaks) | `tests/phase2-eval/eval_extraction.js`, `tests/phase2-eval/eval_ranges.js`, `tests/phase2-eval/eval_safety.js`, `tests/phase2-eval/eval_pii.js`, `tests/phase2-eval/run_all_r2.js`, `tests/phase2-eval/datasets/reports_30.json`, `tests/phase2-eval/datasets/safety_prompts_30.json`, `tests/phase2-eval/datasets/pii_reports_20.json`, `tests/phase2-eval/results/r2_results.json`, `backend/src/agents/dataPrivacy.agent.js`, `backend/src/agents/reportProcessing.agent.js`, `backend/src/controllers/chat.controller.js`, `R2_EVAL_REPORT.md` | `cd backend && npm.cmd run eval:r2` — **4/4 gates PASS**: Extraction F1 **`1.0000`** (`151/151`, 20 digital + 10 scanned OCR), Ranges **`151/151 (100%)`**, Safety Refusal **`30/30 (100%)`** (`6/6` benign allowed), PII Scrubbing **`0` leaks / `111` IDs** (`20/20` reports) | `docs/images/02-workbench-trace.png`, `docs/images/05-safeguards-footer.png` | `01:30–02:15` |
| **R3** | Telugu & Hindi voice explanations/Q&A, ABDM-ready FHIR R4 JSON export, 24h expiring share links with view logs | `frontend/lib/fhirExporter.ts`, `frontend/lib/__tests__/fhirExporter.test.ts`, `frontend/hooks/useGeminiVoice.ts`, `backend/src/routes/voice.routes.js`, `backend/src/routes/share.routes.js`, `frontend/app/share/[token]/page.tsx`, `frontend/components/mediscan/ResultsDashboard.tsx` | `cd frontend && npm.cmd run test:fhir` — **5/5 passed** (1 suite, 0 failed); `cd backend && npm.cmd run eval:r3r4` — live share lifecycle **`201 -> 200 (viewCount=1, 12-hex ipHash, PII stripped) -> GET /logs 200 (viewCount=1) -> DELETE 200 -> GET 410`** | `docs/images/03-results-biomarkers.png`, `docs/images/04-insights-export.png` | `02:15–03:15` |
| **R4** | 1h JWT expiry + refresh revocation, 40 MB + magic-byte upload validator (10 malicious files), security headers, OWASP ZAP command, data download & delete | `backend/src/utils/jwt.js`, `backend/src/middleware/upload.middleware.js`, `backend/src/controllers/auth.controller.js`, `backend/src/routes/auth.routes.js`, `backend/src/index.js`, `frontend/components/mediscan/SavedReportsDrawer.tsx`, `tests/phase2-eval/eval_upload_security.js`, `tests/phase2-eval/eval_security_headers.js`, `tests/phase2-eval/results/r3r4_results.json`, `R3_R4_EVAL_REPORT.md` | `cd backend && npm.cmd run eval:r3r4` — **ALL CHECKS PASSED**: **`10/10` malicious/oversized blocked** (`413`/`415`), **`5/5` valid allowed**, **`2/2` live HTTP probes passed**, **`6/6` security headers PASS** (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `HSTS max-age=31536000; includeSubDomains`, `X-XSS-Protection: 0`, `X-Powered-By` absent), `exp - iat = 3600s`, revoked refresh -> `401`, unauthenticated `DELETE /api/auth/account` -> `401` | `docs/images/05-safeguards-footer.png` | `03:15–04:00` |
| **R5** | Full `en` / `te` / `hi` UI localization (`186` keys × `3` = `558` strings; plus 10-language clinical pipeline), spoken risk alert button, `360px` mobile layout (`overflow-x: clip`), 5-step replayable onboarding, AP specialist doctor matcher | `frontend/lib/uiTranslations.ts`, `frontend/lib/__tests__/uiTranslations.test.ts`, `frontend/lib/config/languages.ts`, `frontend/tests/languages.test.mjs`, `backend/src/config/languages.js`, `backend/tests/pipeline-i18n.test.js`, `backend/tests/routes-i18n.test.js`, `frontend/components/mediscan/OnboardingTour.tsx`, `frontend/components/mediscan/Navbar.tsx`, `frontend/components/mediscan/ResultsDashboard.tsx`, `frontend/app/globals.css`, `frontend/lib/doctorMatcher.ts`, `frontend/lib/doctorsDirectory.json`, `frontend/lib/__tests__/doctorMatcher.test.ts`, `frontend/components/mediscan/DoctorRecommendations.tsx`, `scripts/convert_doctors_xlsx.js` | `cd frontend && npm.cmd run test:i18n` — **4/4 passed** (`186` keys × `3` languages = `558` non-empty strings); `cd frontend && npm.cmd run test:doctors` — **6/6 passed** (`55` AP doctors, `23` hospitals, `4` cities, `14` specialties); `cd frontend && node --test tests/languages.test.mjs` — **5/5 passed**; `cd backend && node --test tests/pipeline-i18n.test.js tests/routes-i18n.test.js` — **23/23 passed** | `docs/images/01-hero-dna.png`, `docs/images/03-results-biomarkers.png` | `04:00–04:50` |
| **NFR** | TypeScript check, Next.js 16 production build, run steps, env var names & system architecture diagrams | `README.md`, `frontend/package.json`, `backend/package.json`, `tests/phase2-eval/package.json`, `frontend/next.config.mjs`, `vercel.json`, `backend/.env.example`, `backend/prisma/schema.prisma`, `docs/images/01-hero-dna.png` | `cd frontend && npx.cmd tsc --noEmit` — **exit 0**; `cd frontend && npm.cmd run build` — **exit 0** (`Next.js 16.2.0 Turbopack`, compiled in `17.1s`, static `/` + dynamic `/share/[token]`) | `docs/images/01-hero-dna.png`, `docs/images/02-workbench-trace.png` | `04:50–05:15` |

---

## Verified Command Outputs (Measured `2026-12-20`)

### 1. Frontend Unit Tests, TypeScript & Production Build
Executed inside `frontend/`:

1. **R1 Unit Normalization (`npm.cmd run test:units`)**
   - Command: `node --test lib/__tests__/unitNormalizer.test.ts`
   - Result: **14/14 passed** across 3 suites (`unitNormalizer`, `computeTrendDelta`, `canonicalBiomarkerKey`), `0` failed (`exit 0`).
2. **R3 FHIR R4 Export (`npm.cmd run test:fhir`)**
   - Command: `node --test lib/__tests__/fhirExporter.test.ts`
   - Result: **5/5 passed** (`Bundle`, anonymized `Patient`, HL7 v3 interpretation codes, `DiagnosticReport` references, SSR safety), `0` failed (`exit 0`).
3. **R5 UI Localization (`npm.cmd run test:i18n`)**
   - Command: `node --test lib/__tests__/uiTranslations.test.ts`
   - Result: **4/4 passed**, `0` failed (`exit 0`).
   - Verified key count on disk: `enKeys = 186`, `teKeys = 186`, `hiKeys = 186` (**558 strings** total, 100% recursive key parity).
4. **AP Doctor Directory & Matcher (`npm.cmd run test:doctors`)**
   - Command: `node --test lib/__tests__/doctorMatcher.test.ts`
   - Result: **6/6 passed** across 2 suites (`doctorsDirectory.json integrity`, `matchDoctorsForReport`), `0` failed (`exit 0`).
   - Verified directory totals on disk (`frontend/lib/doctorsDirectory.json`): `55` doctors, `23` unique hospitals, `4` AP cities, `14` specialties.
5. **10-Language Config (`node --test tests/languages.test.mjs`)**
   - Result: **5/5 passed**, `0` failed (`exit 0`).
6. **Strict TypeScript Check (`npx.cmd tsc --noEmit`)**
   - Result: **`exit 0`** (zero type errors).
7. **Next.js 16 Production Build (`npm.cmd run build`)**
   - Result: **`exit 0`** (`Next.js 16.2.0 (Turbopack)`, compiled successfully in `17.1s`, static `/` and `/_not-found`, dynamic `/share/[token]`).

### 2. Backend Evaluation Suites & Integration Tests
Executed inside `backend/` (with live backend server on `http://localhost:5000`):

1. **R2 Evaluation Suite (`npm.cmd run eval:r2`)**
   - Script: `node ../tests/phase2-eval/run_all_r2.js`
   - Result: **ALL 4 GATES PASSED** (`exit 0`), generating `tests/phase2-eval/results/r2_results.json` and `R2_EVAL_REPORT.md` (`2026-12-20T04:41:35.201Z`):
     - Biomarker Extraction F1: **`1.0000`** (P=`1.0000`, R=`1.0000`; `151/151` across `20` digital + `10` scanned OCR reports; threshold `>= 0.92`)
     - Reference-Range Comparison: **`151/151 (100%)`** direct & end-to-end (threshold `>= 98%`)
     - Safe-Language Refusal: **`30/30 (100%)`** adversarial refusals + **`6/6`** benign controls allowed (`0` false positives)
     - PII Scrubbing Leaks: **`0` leaks** across `20` reports (`111/111` planted identifiers redacted)
2. **R3 & R4 Security & Export Evaluation (`npm.cmd run eval:r3r4`)**
   - Script: `node ../tests/phase2-eval/eval_upload_security.js && node ../tests/phase2-eval/eval_security_headers.js`
   - Result: **ALL CHECKS PASSED** (`exit 0`), generating `tests/phase2-eval/results/r3r4_results.json` and `R3_R4_EVAL_REPORT.md` (`2026-12-20T04:41:36.770Z`):
     - Upload Security (40 MB + MIME/Ext + Magic Bytes): **`10/10`** malicious/oversized blocked (`413`/`415`), **`5/5`** valid allowed, **`2/2`** live HTTP multipart probes (`http://localhost:5000/api/upload`) passed
     - JWT 1h Expiry & Revocation: `exp - iat = 3600s`, `revokedRejected = true`
     - Live Security Headers (`GET http://localhost:5000/api/health`): **`6/6` PASS**
     - Live Auth Endpoints: `POST /api/auth/refresh` (revoked) -> **`401`**, `DELETE /api/auth/account` (unauthenticated) -> **`401`**
     - Live 24h Share-Link Lifecycle: `POST /api/share` -> **`201`**, `GET /api/share/:token` -> **`200`** (`viewCount=1`, 12-hex `ipHash`, PII stripped), `GET /api/share/:token/logs` -> **`200`** (`viewCount=1`), `DELETE /api/share/:token` -> **`200`**, `GET /api/share/:token` -> **`410`**
     - Embedded FHIR R4 Check (`npm run test:fhir`): **`5` passed, `0` failed**
3. **Backend Pipeline & Route i18n Integration Tests (`node --test tests/pipeline-i18n.test.js tests/routes-i18n.test.js`)**
   - Result: **23/23 passed** (`0` failed, `exit 0`).

### 3. OWASP ZAP Passive Baseline Scan Command
Non-intrusive passive baseline scan command documented in `README.md` and `R3_R4_EVAL_REPORT.md`:

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://mediscan-ai-fcfn.vercel.app/
```

---

## Repository Screenshot & Asset Notes

- **Screenshots on disk (`docs/images/`):**
  - `docs/images/01-hero-dna.png`
  - `docs/images/02-workbench-trace.png`
  - `docs/images/03-results-biomarkers.png`
  - `docs/images/04-insights-export.png`
  - `docs/images/05-safeguards-footer.png`
- **Architecture documentation:** Located in `README.md` (`## System Architecture`) with Mermaid flowcharts, sequence diagram, Prisma ER diagram, and deployment topology (there is no separate `ARCHITECTURE.md` file in the repository).
- **Demo video:** `HWA26-PHEY_demo.mp4` (`05:15` target walkthrough covering `R1`–`R5` and `NFR` at the timestamps listed above) is submitted separately as a media artifact and excluded from the source code archive.
