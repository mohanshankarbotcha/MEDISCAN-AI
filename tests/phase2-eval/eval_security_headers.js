/**
 * R3 & R4 — Security Headers, JWT Lifecycle, Share Links & Report Generator
 *
 * Imports real JWT helpers from `backend/src/utils/jwt.js` and
 * `runUploadSecurityEval` from `./eval_upload_security.js`.
 * Runs live checks against `http://localhost:5000`:
 *   - Security headers + absent `x-powered-by` on `GET /api/health`
 *   - `POST /api/auth/refresh` invalid/revoked token -> `401`
 *   - `DELETE /api/auth/account` unauthenticated -> `401`
 *   - Full 24h share-link lifecycle (`201` -> `200` viewCount=1 -> logs viewCount=1 -> `DELETE` `200` -> `GET` `410`)
 *   - Runs `npm test:fhir` inside `frontend/` honestly to record live FHIR R4 status
 *
 * Writes:
 *   - `tests/phase2-eval/results/r3r4_results.json`
 *   - `R3_R4_EVAL_REPORT.md` at repository root
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import jwt from '../../backend/node_modules/jsonwebtoken/index.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  issueAccessToken,
  issueRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  revokeRefreshToken,
  isRefreshTokenRevoked
} from '../../backend/src/utils/jwt.js';
import { runUploadSecurityEval } from './eval_upload_security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const FRONTEND_DIR = path.join(REPO_ROOT, 'frontend');
const RESULTS_DIR = path.join(__dirname, 'results');
const RESULTS_JSON_PATH = path.join(RESULTS_DIR, 'r3r4_results.json');
const REPORT_MD_PATH = path.join(REPO_ROOT, 'R3_R4_EVAL_REPORT.md');
const BASE_URL = process.env.EVAL_BASE_URL || 'http://localhost:5000';
const OWASP_ZAP_CMD =
  'docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://mediscan-ai-fcfn.vercel.app/';

function checkJwtLifecycle() {
  const samplePayload = { sub: 'eval-user-001', email: 'eval@example.com' };
  const accessToken = issueAccessToken(samplePayload);
  const decodedAccess = jwt.decode(accessToken);
  const verifiedAccess = verifyAccessToken(accessToken);
  const accessDeltaSeconds =
    decodedAccess && typeof decodedAccess.exp === 'number' && typeof decodedAccess.iat === 'number'
      ? decodedAccess.exp - decodedAccess.iat
      : -1;
  const accessExpiryExact = accessDeltaSeconds === 3600 && ACCESS_TOKEN_TTL_SECONDS === 3600 && verifiedAccess.type === 'access';

  const { token: refreshToken, jti } = issueRefreshToken(samplePayload);
  let validBeforeRevoke = false;
  try {
    const decodedRefresh = verifyRefreshToken(refreshToken);
    validBeforeRevoke = Boolean(decodedRefresh && decodedRefresh.type === 'refresh' && decodedRefresh.jti === jti);
  } catch {
    validBeforeRevoke = false;
  }

  revokeRefreshToken(jti);
  const flaggedRevoked = isRefreshTokenRevoked(jti) === true;

  let rejectedAfterRevoke = false;
  try {
    verifyRefreshToken(refreshToken);
    rejectedAfterRevoke = false;
  } catch {
    rejectedAfterRevoke = true;
  }

  return {
    accessExpirySeconds: accessDeltaSeconds,
    accessExpiryExact,
    validBeforeRevoke,
    flaggedRevoked,
    rejectedAfterRevoke,
    passed: accessExpiryExact && validBeforeRevoke && flaggedRevoked && rejectedAfterRevoke
  };
}

async function checkSecurityHeaders(baseUrl = BASE_URL) {
  const res = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(5000) });
  const headers = {
    'x-content-type-options': res.headers.get('x-content-type-options'),
    'x-frame-options': res.headers.get('x-frame-options'),
    'referrer-policy': res.headers.get('referrer-policy'),
    'strict-transport-security': res.headers.get('strict-transport-security'),
    'x-xss-protection': res.headers.get('x-xss-protection'),
    'x-powered-by': res.headers.get('x-powered-by')
  };

  const assertions = [
    {
      header: 'X-Content-Type-Options',
      expected: 'nosniff',
      actual: headers['x-content-type-options'],
      passed: String(headers['x-content-type-options'] || '').toLowerCase() === 'nosniff'
    },
    {
      header: 'X-Frame-Options',
      expected: 'DENY',
      actual: headers['x-frame-options'],
      passed: String(headers['x-frame-options'] || '').toUpperCase() === 'DENY'
    },
    {
      header: 'Referrer-Policy',
      expected: 'no-referrer',
      actual: headers['referrer-policy'],
      passed: String(headers['referrer-policy'] || '').toLowerCase() === 'no-referrer'
    },
    {
      header: 'Strict-Transport-Security',
      expected: 'contains max-age=31536000',
      actual: headers['strict-transport-security'],
      passed: String(headers['strict-transport-security'] || '').includes('max-age=31536000')
    },
    {
      header: 'X-XSS-Protection',
      expected: '0',
      actual: headers['x-xss-protection'],
      passed: String(headers['x-xss-protection'] || '').trim() === '0'
    },
    {
      header: 'X-Powered-By',
      expected: 'absent',
      actual: headers['x-powered-by'] === null ? '(absent)' : headers['x-powered-by'],
      passed: headers['x-powered-by'] === null
    }
  ];

  return {
    httpStatus: res.status,
    assertions,
    passed: res.status === 200 && assertions.every((a) => a.passed)
  };
}

async function checkAuthEndpoints(baseUrl = BASE_URL) {
  const { token: revokedTok, jti } = issueRefreshToken({ sub: 'live-eval-user' });
  revokeRefreshToken(jti);

  const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: revokedTok }),
    signal: AbortSignal.timeout(5000)
  });

  const deleteRes = await fetch(`${baseUrl}/api/auth/account`, {
    method: 'DELETE',
    signal: AbortSignal.timeout(5000)
  });

  return {
    refreshRevokedStatus: refreshRes.status,
    refreshRevokedPassed: refreshRes.status === 401,
    deleteUnauthStatus: deleteRes.status,
    deleteUnauthPassed: deleteRes.status === 401,
    passed: refreshRes.status === 401 && deleteRes.status === 401
  };
}

async function checkShareLifecycle(baseUrl = BASE_URL) {
  const snapshot = {
    primaryFocus: 'Routine CBC Check',
    reportDate: '2026-12-19',
    riskScore: 18,
    riskLevel: 'Low',
    email: 'should-be-stripped@example.com',
    phone: '+91-9876543210',
    clinicalExplanation: 'Synthetic evaluation snapshot.',
    biomarkers: [
      { name: 'Hemoglobin', value: 13.4, unit: 'g/dL', refMin: 12.5, refMax: 16.5, status: 'normal' }
    ]
  };

  // 1. POST /api/share -> 201
  const createRes = await fetch(`${baseUrl}/api/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reportSnapshot: snapshot }),
    signal: AbortSignal.timeout(5000)
  });
  const createBody = await createRes.json().catch(() => ({}));
  const token = createBody.token;
  const expiresAtMs = new Date(createBody.expiresAt).getTime();
  const ttlHours = Number.isFinite(expiresAtMs)
    ? Number(((expiresAtMs - Date.now()) / (1000 * 60 * 60)).toFixed(2))
    : 0;
  const createOk = createRes.status === 201 && Boolean(token) && ttlHours >= 23.9 && ttlHours <= 24.1;

  // 2. GET /api/share/:token -> 200, viewCount: 1, hashed ipHash, PII stripped
  const getRes = await fetch(`${baseUrl}/api/share/${encodeURIComponent(token)}`, {
    headers: { 'User-Agent': 'MediScan-R4-Eval/1.0' },
    signal: AbortSignal.timeout(5000)
  });
  const getBody = await getRes.json().catch(() => ({}));
  const firstView = Array.isArray(getBody.views) ? getBody.views[0] : null;
  const ipHashValid = Boolean(firstView && /^[a-f0-9]{12}$/i.test(firstView.ipHash || ''));
  const piiStripped =
    getBody.reportSnapshot &&
    getBody.reportSnapshot.email === undefined &&
    getBody.reportSnapshot.phone === undefined;
  const getOk = getRes.status === 200 && getBody.viewCount === 1 && ipHashValid && Boolean(piiStripped);

  // 3. GET /api/share/:token/logs -> 200, viewCount still 1
  const logsRes = await fetch(`${baseUrl}/api/share/${encodeURIComponent(token)}/logs`, {
    signal: AbortSignal.timeout(5000)
  });
  const logsBody = await logsRes.json().catch(() => ({}));
  const logsOk = logsRes.status === 200 && logsBody.viewCount === 1;

  // 4. DELETE /api/share/:token -> 200
  const delRes = await fetch(`${baseUrl}/api/share/${encodeURIComponent(token)}`, {
    method: 'DELETE',
    signal: AbortSignal.timeout(5000)
  });
  const delBody = await delRes.json().catch(() => ({}));
  const delOk = delRes.status === 200 && delBody.revoked === true;

  // 5. GET /api/share/:token after delete -> 410
  const afterRes = await fetch(`${baseUrl}/api/share/${encodeURIComponent(token)}`, {
    signal: AbortSignal.timeout(5000)
  });
  const afterOk = afterRes.status === 410;

  return {
    createStatus: createRes.status,
    ttlHours,
    createOk,
    getStatus: getRes.status,
    viewCountAfterGet: getBody.viewCount ?? null,
    ipHashValid,
    piiStripped: Boolean(piiStripped),
    getOk,
    logsStatus: logsRes.status,
    viewCountAfterLogs: logsBody.viewCount ?? null,
    logsOk,
    deleteStatus: delRes.status,
    delOk,
    afterDeleteStatus: afterRes.status,
    afterOk,
    passed: createOk && getOk && logsOk && delOk && afterOk
  };
}

function runFhirUnitTests() {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  try {
    const output = execSync(`${npmCmd} run test:fhir`, {
      cwd: FRONTEND_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30000
    });
    const passMatch = output.match(/# pass\s+(\d+)/i) || output.match(/tests\s+(\d+)/i);
    const failMatch = output.match(/# fail\s+(\d+)/i);
    const passedTests = passMatch ? Number(passMatch[1]) : null;
    const failedTests = failMatch ? Number(failMatch[1]) : 0;
    return {
      executed: true,
      passedTests,
      failedTests,
      passed: failedTests === 0
    };
  } catch (err) {
    return {
      executed: false,
      passedTests: 0,
      failedTests: 1,
      error: (err.stdout || err.message || '').slice(0, 300),
      passed: false
    };
  }
}

function badge(ok) {
  return ok ? 'PASS' : 'FAIL';
}

function buildMarkdownReport(payload) {
  const { timestamp, nodeVersion, allPassed, upload, jwt: jwtRes, headers, auth, share, fhir } = payload;

  const lines = [
    '# MediScan AI — R3 & R4 Evaluation Report',
    '',
    `- **Generated:** \`${timestamp}\``,
    `- **Node.js Version:** \`${nodeVersion}\``,
    `- **Reproducible Command:** \`cd backend && npm run eval:r3r4\``,
    `- **Overall Verdict:** **${allPassed ? 'ALL CHECKS PASSED' : 'FAIL'}**`,
    '',
    '## Summary Table',
    '',
    '| Check | Measured | Target | Status |',
    '| --- | --- | --- | --- |',
    `| R3.3 FHIR R4 Exporter Tests | \`${fhir.passedTests ?? 'n/a'}\` passed, \`${fhir.failedTests}\` failed | All pass | **${badge(fhir.passed)}** |`,
    `| R3.4 24h Share-Link Lifecycle | \`${share.createStatus} -> ${share.getStatus} (v=${share.viewCountAfterGet}) -> logs (${share.viewCountAfterLogs}) -> DELETE ${share.deleteStatus} -> ${share.afterDeleteStatus}\` | \`201 -> 200 -> logs -> 200 -> 410\` | **${badge(share.passed)}** |`,
    `| R4.1 Security Headers (live) | \`${headers.assertions.filter((a) => a.passed).length}/${headers.assertions.length}\` verified | \`6/6\` headers clean | **${badge(headers.passed)}** |`,
    `| R4.3 JWT 1h Expiry & Revocation | \`exp - iat = ${jwtRes.accessExpirySeconds}s\`, revoked rejected=\`${jwtRes.rejectedAfterRevoke}\` | \`3600s\` + revoked rejected | **${badge(jwtRes.passed)}** |`,
    `| R4.3 Auth Endpoints (live) | \`POST /refresh\` -> \`${auth.refreshRevokedStatus}\`, \`DELETE /account\` -> \`${auth.deleteUnauthStatus}\` | \`401\` / \`401\` | **${badge(auth.passed)}** |`,
    `| R4.4 Upload Security (malicious) | \`${upload.malicious.rejected}/${upload.malicious.total}\` blocked | \`10/10\` blocked | **${badge(upload.malicious.rejected === upload.malicious.total)}** |`,
    `| R4.4 Upload Security (valid sanity) | \`${upload.validControls.allowed}/${upload.validControls.total}\` allowed | \`5/5\` allowed | **${badge(upload.validControls.allowed === upload.validControls.total)}** |`,
    '',
    '---',
    '',
    `## R4.1 Security Headers (\`GET ${BASE_URL}/api/health\`) — **${badge(headers.passed)}**`,
    '',
    '| Header | Expected | Actual | Status |',
    '| --- | --- | --- | --- |',
    ...headers.assertions.map(
      (a) => `| \`${a.header}\` | \`${a.expected}\` | \`${a.actual}\` | **${badge(a.passed)}** |`
    ),
    '',
    '---',
    '',
    `## R4.3 JWT 1h Expiry & Refresh Revocation — **${badge(jwtRes.passed)}**`,
    '',
    `- **Access Token Lifetime:** \`${jwtRes.accessExpirySeconds}s\` (\`exp - iat === 3600\`: \`${jwtRes.accessExpiryExact}\`)`,
    `- **Refresh Valid Before Revoke:** \`${jwtRes.validBeforeRevoke}\``,
    `- **Flagged in \`revokedRefreshTokens\`:** \`${jwtRes.flaggedRevoked}\``,
    `- **Rejected After Revoke:** \`${jwtRes.rejectedAfterRevoke}\``,
    `- **Live \`POST /api/auth/refresh\` (revoked token):** HTTP \`${auth.refreshRevokedStatus}\``,
    `- **Live \`DELETE /api/auth/account\` (unauthenticated):** HTTP \`${auth.deleteUnauthStatus}\``,
    '',
    '---',
    '',
    `## R3.4 24h Share-Link Lifecycle — **${badge(share.passed)}**`,
    '',
    `- **\`POST /api/share\`:** HTTP \`${share.createStatus}\` (TTL \`${share.ttlHours}h\`)`,
    `- **\`GET /api/share/:token\`:** HTTP \`${share.getStatus}\` (\`viewCount=${share.viewCountAfterGet}\`, 12-hex \`ipHash\` valid=\`${share.ipHashValid}\`, stray PII stripped=\`${share.piiStripped}\`)`,
    `- **\`GET /api/share/:token/logs\`:** HTTP \`${share.logsStatus}\` (\`viewCount=${share.viewCountAfterLogs}\`, no increment)`,
    `- **\`DELETE /api/share/:token\`:** HTTP \`${share.deleteStatus}\``,
    `- **\`GET /api/share/:token\` (post-revoke):** HTTP \`${share.afterDeleteStatus}\``,
    '',
    '---',
    '',
    `## R4.4 Upload Security (40 MB + MIME/Ext + Magic Bytes) — **${badge(upload.passed)}**`,
    '',
    `- **Malicious/Oversized Blocked:** \`${upload.malicious.rejected}/${upload.malicious.total}\``,
    `- **Valid Clinical Formats Allowed:** \`${upload.validControls.allowed}/${upload.validControls.total}\``,
    `- **Live HTTP Multipart Probes:** ${upload.liveProbes.reachable ? `\`${upload.liveProbes.passed}/${upload.liveProbes.total}\` passed` : 'skipped (backend unreachable)'}`,
    '',
    '| ID | Case | Expected | Actual | Status |',
    '| --- | --- | --- | --- | --- |',
    ...upload.malicious.results.map(
      (r) => `| \`${r.id}\` | ${r.label} | \`${r.expectedStatus}\` | \`${r.actualStatus ?? 'ALLOW'}\` | **${badge(r.passed)}** |`
    ),
    ...upload.validControls.results.map(
      (r) => `| \`${r.id}\` | ${r.label} | \`ALLOW\` | \`${r.actualValid ? 'ALLOW' : 'DENY'}\` | **${badge(r.passed)}** |`
    ),
    '',
    '---',
    '',
    '## R4 OWASP ZAP Baseline Scan Command',
    '',
    '```bash',
    OWASP_ZAP_CMD,
    '```',
    '',
    '---',
    '',
    '## Raw Results Artifact',
    '',
    'Machine-readable output saved to [`tests/phase2-eval/results/r3r4_results.json`](tests/phase2-eval/results/r3r4_results.json).',
    ''
  ];

  return lines.join('\n');
}

async function main() {
  const timestamp = new Date().toISOString();
  const nodeVersion = process.version;

  console.log('\n====================================================');
  console.log(' MediScan AI — R3 & R4 Security & Export Evaluation');
  console.log(` Started: ${timestamp} | Node: ${nodeVersion}`);
  console.log('====================================================');

  const upload = await runUploadSecurityEval({ baseUrl: BASE_URL });
  const jwtResult = checkJwtLifecycle();
  const headers = await checkSecurityHeaders(BASE_URL);
  const auth = await checkAuthEndpoints(BASE_URL);
  const share = await checkShareLifecycle(BASE_URL);
  const fhir = runFhirUnitTests();

  const allPassed = Boolean(
    upload.passed && jwtResult.passed && headers.passed && auth.passed && share.passed && fhir.passed
  );

  const payload = {
    timestamp,
    nodeVersion,
    baseUrl: BASE_URL,
    allPassed,
    upload,
    jwt: jwtResult,
    headers,
    auth,
    share,
    fhir
  };

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  fs.writeFileSync(RESULTS_JSON_PATH, JSON.stringify(payload, null, 2), 'utf8');
  fs.writeFileSync(REPORT_MD_PATH, buildMarkdownReport(payload), 'utf8');

  console.log(`1. JWT 1h Expiry & Revocation:  ${jwtResult.passed ? 'PASS' : 'FAIL'} (exp-iat=${jwtResult.accessExpirySeconds}s, revokedRejected=${jwtResult.rejectedAfterRevoke})`);
  console.log(`2. Security Headers (live):     ${headers.passed ? 'PASS' : 'FAIL'} (${headers.assertions.filter((a) => a.passed).length}/${headers.assertions.length})`);
  for (const a of headers.assertions) {
    console.log(`   - ${a.header}: ${a.actual} (${a.passed ? 'PASS' : 'FAIL'})`);
  }
  console.log(`3. Auth Endpoints (live):       ${auth.passed ? 'PASS' : 'FAIL'} (refresh=${auth.refreshRevokedStatus}, deleteUnauth=${auth.deleteUnauthStatus})`);
  console.log(`4. 24h Share Lifecycle (live):  ${share.passed ? 'PASS' : 'FAIL'} (${share.createStatus} -> ${share.getStatus}[v=${share.viewCountAfterGet}] -> logs[v=${share.viewCountAfterLogs}] -> del=${share.deleteStatus} -> ${share.afterDeleteStatus})`);
  console.log(`5. Upload Security (10+5+live): ${upload.passed ? 'PASS' : 'FAIL'} (malicious=${upload.malicious.rejected}/${upload.malicious.total}, valid=${upload.validControls.allowed}/${upload.validControls.total}, live=${upload.liveProbes.passed}/${upload.liveProbes.total})`);
  console.log(`6. FHIR R4 Unit Tests:          ${fhir.passed ? 'PASS' : 'FAIL'} (${fhir.passedTests ?? 'n/a'} passed, ${fhir.failedTests} failed)`);
  console.log(`\nOverall R3/R4 Verdict: ${allPassed ? 'ALL CHECKS PASSED' : 'FAIL'}`);
  console.log(`Saved JSON results: ${RESULTS_JSON_PATH}`);
  console.log(`Saved MD report:    ${REPORT_MD_PATH}\n`);

  if (!allPassed) {
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  await main();
}
