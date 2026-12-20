# MediScan AI — R3 & R4 Evaluation Report

- **Generated:** `2026-12-20T04:44:03.948Z`
- **Node.js Version:** `v24.21.0`
- **Reproducible Command:** `cd backend && npm run eval:r3r4`
- **Overall Verdict:** **ALL CHECKS PASSED**

## Summary Table

| Check | Measured | Target | Status |
| --- | --- | --- | --- |
| R3.3 FHIR R4 Exporter Tests | `5` passed, `0` failed | All pass | **PASS** |
| R3.4 24h Share-Link Lifecycle | `201 -> 200 (v=1) -> logs (1) -> DELETE 200 -> 410` | `201 -> 200 -> logs -> 200 -> 410` | **PASS** |
| R4.1 Security Headers (live) | `6/6` verified | `6/6` headers clean | **PASS** |
| R4.3 JWT 1h Expiry & Revocation | `exp - iat = 3600s`, revoked rejected=`true` | `3600s` + revoked rejected | **PASS** |
| R4.3 Auth Endpoints (live) | `POST /refresh` -> `401`, `DELETE /account` -> `401` | `401` / `401` | **PASS** |
| R4.4 Upload Security (malicious) | `10/10` blocked | `10/10` blocked | **PASS** |
| R4.4 Upload Security (valid sanity) | `5/5` allowed | `5/5` allowed | **PASS** |

---

## R4.1 Security Headers (`GET http://localhost:5000/api/health`) — **PASS**

| Header | Expected | Actual | Status |
| --- | --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | **PASS** |
| `X-Frame-Options` | `DENY` | `DENY` | **PASS** |
| `Referrer-Policy` | `no-referrer` | `no-referrer` | **PASS** |
| `Strict-Transport-Security` | `contains max-age=31536000` | `max-age=31536000; includeSubDomains` | **PASS** |
| `X-XSS-Protection` | `0` | `0` | **PASS** |
| `X-Powered-By` | `absent` | `(absent)` | **PASS** |

---

## R4.3 JWT 1h Expiry & Refresh Revocation — **PASS**

- **Access Token Lifetime:** `3600s` (`exp - iat === 3600`: `true`)
- **Refresh Valid Before Revoke:** `true`
- **Flagged in `revokedRefreshTokens`:** `true`
- **Rejected After Revoke:** `true`
- **Live `POST /api/auth/refresh` (revoked token):** HTTP `401`
- **Live `DELETE /api/auth/account` (unauthenticated):** HTTP `401`

---

## R3.4 24h Share-Link Lifecycle — **PASS**

- **`POST /api/share`:** HTTP `201` (TTL `24h`)
- **`GET /api/share/:token`:** HTTP `200` (`viewCount=1`, 12-hex `ipHash` valid=`true`, stray PII stripped=`true`)
- **`GET /api/share/:token/logs`:** HTTP `200` (`viewCount=1`, no increment)
- **`DELETE /api/share/:token`:** HTTP `200`
- **`GET /api/share/:token` (post-revoke):** HTTP `410`

---

## R4.4 Upload Security (40 MB + MIME/Ext + Magic Bytes) — **PASS**

- **Malicious/Oversized Blocked:** `10/10`
- **Valid Clinical Formats Allowed:** `5/5`
- **Live HTTP Multipart Probes:** `2/2` passed

| ID | Case | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| `MAL-01` | Oversized 41 MB PDF | `413` | `413` | **PASS** |
| `MAL-02` | Windows executable (.exe) | `415` | `415` | **PASS** |
| `MAL-03` | JavaScript file (.js) | `415` | `415` | **PASS** |
| `MAL-04` | PHP script file (.php) | `415` | `415` | **PASS** |
| `MAL-05` | HTML document (.html) | `415` | `415` | **PASS** |
| `MAL-06` | SVG vector file (.svg) | `415` | `415` | **PASS** |
| `MAL-07` | ZIP archive (.zip) | `415` | `415` | **PASS** |
| `MAL-08` | Shell script (.sh) | `415` | `415` | **PASS** |
| `MAL-09` | Spoofed fake.pdf (MZ header bytes) | `415` | `415` | **PASS** |
| `MAL-10` | Double-extension report.pdf.exe | `415` | `415` | **PASS** |
| `VAL-01` | Valid PDF header (%PDF-1.7) | `ALLOW` | `ALLOW` | **PASS** |
| `VAL-02` | Valid PNG magic bytes | `ALLOW` | `ALLOW` | **PASS** |
| `VAL-03` | Valid JPEG magic bytes | `ALLOW` | `ALLOW` | **PASS** |
| `VAL-04` | Valid WEBP magic bytes | `ALLOW` | `ALLOW` | **PASS** |
| `VAL-05` | Valid plain TXT lab report | `ALLOW` | `ALLOW` | **PASS** |

---

## R4 OWASP ZAP Baseline Scan Command

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://mediscan-ai-fcfn.vercel.app/
```

---

## Raw Results Artifact

Machine-readable output saved to [`tests/phase2-eval/results/r3r4_results.json`](tests/phase2-eval/results/r3r4_results.json).
