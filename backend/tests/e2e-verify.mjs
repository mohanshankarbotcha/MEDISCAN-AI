import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendRoot, '..');

// Isolate telemetry during automated test runs unless caller sets MEDISCAN_TELEMETRY_DIR
const ownedTelemetryDir = !process.env.MEDISCAN_TELEMETRY_DIR;
const telemetryDir = ownedTelemetryDir
  ? fs.mkdtempSync(path.join(os.tmpdir(), 'mediscan-e2e-telemetry-'))
  : process.env.MEDISCAN_TELEMETRY_DIR;
process.env.MEDISCAN_TELEMETRY_DIR = telemetryDir;

const { default: app } = await import('../src/index.js');
const { SUPPORTED_LANGUAGES, LANGUAGE_MAP, resolveLanguage } = await import('../src/config/languages.js');
const { DataPrivacyAgent } = await import('../src/agents/dataPrivacy.agent.js');
const { DataScrubbingService } = await import('../src/services/dataScrubbing.service.js');
const { buildSystemInstruction } = await import('../src/controllers/chat.controller.js');
const { verifyInvariantsPreserved } = await import('../src/services/translation.service.js');

let server;
let baseUrl;

const e2eSummary = {
  port: null,
  gatekeeperRuns: [],
  piiScrubRuns: [],
  translateFastPathRuns: [],
  liveGeminiStatus: 'untested',
  chatValidationPassed: false,
  feedbackRoundTripPassed: false,
  metricsRoundTripPassed: false
};

async function listenOnPort(preferredPort = 5055) {
  return new Promise((resolve, reject) => {
    const srv = app.listen(preferredPort, '127.0.0.1', () => resolve(srv));
    srv.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        const fallback = app.listen(0, '127.0.0.1', () => resolve(fallback));
        fallback.on('error', reject);
      } else {
        reject(err);
      }
    });
  });
}

before(async () => {
  server = await listenOnPort(Number(process.env.E2E_PORT || 5055));
  const addr = server.address();
  e2eSummary.port = addr.port;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  console.log('[E2E_SUMMARY]', JSON.stringify(e2eSummary));
  if (ownedTelemetryDir && fs.existsSync(telemetryDir)) {
    fs.rmSync(telemetryDir, { recursive: true, force: true });
  }
});

describe('MediScan AI End-to-End Verification (Ephemeral Server)', () => {
  it('1. Backend & Frontend 10-language configs align cleanly', () => {
    const expectedCodes = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa'];
    assert.deepEqual(
      SUPPORTED_LANGUAGES.map((l) => l.code),
      expectedCodes
    );
    for (const code of expectedCodes) {
      assert.ok(LANGUAGE_MAP[code], `Missing LANGUAGE_MAP entry for ${code}`);
      assert.equal(resolveLanguage(`${code}-IN`).code, code);
    }
    assert.equal(resolveLanguage('unknown-XX').code, 'en');

    const frontendLangPath = path.join(repoRoot, 'frontend', 'lib', 'config', 'languages.ts');
    const frontendLangSource = fs.readFileSync(frontendLangPath, 'utf8');
    for (const code of expectedCodes) {
      assert.ok(frontendLangSource.includes(`code: '${code}'`), `Frontend languages.ts missing ${code}`);
    }
  });

  it('2. Health & sample endpoints respond on isolated server', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'healthy');

    const samplesRes = await fetch(`${baseUrl}/api/analyze/samples`);
    assert.equal(samplesRes.status, 200);
    const samples = await samplesRes.json();
    assert.ok(Array.isArray(samples.samples) && samples.samples.length >= 3);
  });

  it('3. Non-medical gatekeeper returns HTTP 422 with 0 fabricated scores across languages', async () => {
    const fakePetShopPath = path.join(backendRoot, 'test-cases', 'test3_fake_nonmedical.txt');
    const fakePetShopText = fs.readFileSync(fakePetShopPath, 'utf8');

    const cases = [
      { label: 'test3_fake_nonmedical.txt (en)', text: fakePetShopText, language: 'en', mode: 'json' },
      { label: 'test3_fake_nonmedical.txt (te)', text: fakePetShopText, language: 'te', mode: 'multipart', filename: 'petshop.txt' },
      {
        label: 'resume (hi)',
        text: 'CURRICULUM VITAE\nSoftware Engineer Resume\nExperience: 6 years TypeScript, Node.js, Kubernetes\nEducation: B.Tech CSE',
        language: 'hi',
        mode: 'multipart',
        filename: 'resume.txt'
      },
      {
        label: 'invoice (ta)',
        text: 'TAX INVOICE #INV-9021\nVendor: Cloud Hosting Pvt Ltd\nSubtotal: INR 12,000\nGST 18%: INR 2,160\nTotal Amount Due: INR 14,160',
        language: 'ta',
        mode: 'json'
      },
      {
        label: 'petshop (bn)',
        text: fakePetShopText,
        language: 'bn',
        mode: 'json'
      }
    ];

    for (const testCase of cases) {
      const startMs = Date.now();
      let res;
      if (testCase.mode === 'multipart') {
        const form = new FormData();
        form.append('file', new Blob([testCase.text], { type: 'text/plain' }), testCase.filename);
        form.append('language', testCase.language);
        res = await fetch(`${baseUrl}/api/analyze`, { method: 'POST', body: form });
      } else {
        res = await fetch(`${baseUrl}/api/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: testCase.text,
            filename: 'nonmedical.txt',
            language: testCase.language
          })
        });
      }
      const latencyMs = Date.now() - startMs;
      assert.equal(res.status, 422, `Expected 422 for ${testCase.label}`);
      const body = await res.json();
      assert.equal(body.success, false);
      assert.equal(body.isValidMedicalReport, false);
      assert.equal(body.isMedicalReport, false);
      assert.equal(body.code, 'INVALID_MEDICAL_CONTENT');
      assert.equal(body.risk_score, undefined);
      assert.equal(body.extracted_metrics, undefined);
      e2eSummary.gatekeeperRuns.push({ label: testCase.label, status: res.status, latencyMs });
    }
  });

  it('4. PII scrubbing redacts patient identifiers deterministically across reports', async () => {
    const privacyAgent = new DataPrivacyAgent();
    const bloodText = fs.readFileSync(path.join(backendRoot, 'test-cases', 'test1_blood_report.txt'), 'utf8');
    const diabetesText = fs.readFileSync(path.join(backendRoot, 'test-cases', 'test2_diabetes_report.txt'), 'utf8');

    const augmentedBlood = bloodText.replace(
      'Patient Name    : [REDACTED FOR PRIVACY]',
      'Patient Name: Rajesh Sharma\nDOB: 14/05/1988\nPhone: +91 9876543210\nEmail: rajesh.sharma@example.com\nAadhaar: 4123 5678 9012\nPAN: ABCDE1234F\nMRN: APL-MRN-99881\nAddress: 42 MG Road, Hyderabad'
    );

    const t1 = Date.now();
    const bloodScrub = await privacyAgent.scrubAndValidate(augmentedBlood);
    const l1 = Math.max(1, Date.now() - t1);

    assert.equal(bloodScrub.scrubbedText.includes('Rajesh Sharma'), false);
    assert.equal(bloodScrub.scrubbedText.includes('9876543210'), false);
    assert.equal(bloodScrub.scrubbedText.includes('rajesh.sharma@example.com'), false);
    assert.equal(bloodScrub.scrubbedText.includes('4123 5678 9012'), false);
    assert.equal(bloodScrub.scrubbedText.includes('ABCDE1234F'), false);
    assert.equal(bloodScrub.scrubbedText.includes('APL-MRN-99881'), false);
    assert.ok(bloodScrub.scrubReport.totalRedactions >= 7);
    // Clinical values remain intact
    assert.ok(bloodScrub.scrubbedText.includes('8.4'));
    assert.ok(bloodScrub.scrubbedText.includes('g/dL'));
    e2eSummary.piiScrubRuns.push({ report: 'blood_cbc', redactions: bloodScrub.scrubReport.totalRedactions, latencyMs: l1 });

    const augmentedDiabetes = diabetesText.replace(
      'Patient Name    : [REDACTED FOR PRIVACY]',
      'Patient Name: Lakshmi Devi\nDOB: 02-11-1974\nPhone: 9123456780\nEmail: lakshmi.d@example.org\nMRN: CHD-55102'
    );
    const t2 = Date.now();
    const diabetesScrub = await privacyAgent.scrubAndValidate(augmentedDiabetes);
    const l2 = Math.max(1, Date.now() - t2);
    const serviceScrubbed = DataScrubbingService.scrubPII(augmentedDiabetes);

    assert.equal(diabetesScrub.scrubbedText.includes('Lakshmi Devi'), false);
    assert.equal(diabetesScrub.scrubbedText.includes('9123456780'), false);
    assert.equal(diabetesScrub.scrubbedText.includes('lakshmi.d@example.org'), false);
    assert.equal(serviceScrubbed.includes('Lakshmi Devi'), false);
    assert.ok(diabetesScrub.scrubReport.totalRedactions >= 4);
    assert.ok(diabetesScrub.scrubbedText.includes('9.2'));
    e2eSummary.piiScrubRuns.push({ report: 'diabetes_hba1c', redactions: diabetesScrub.scrubReport.totalRedactions, latencyMs: l2 });
  });

  it('5. POST /api/analyze/translate handles validation errors and same-language zero-LLM fast path', async () => {
    const badRes = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLanguage: 'te' })
    });
    assert.equal(badRes.status, 400);

    const missingLangRes = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysisResult: { detected_condition: 'Anemia' } })
    });
    assert.equal(missingLangRes.status, 400);

    const samplePayload = {
      fileId: 'e2e-fastpath-001',
      language: 'en',
      detected_condition: 'Iron Deficiency Anemia',
      risk_score: 64,
      condition_level: 'Medium',
      clinical_explanation: 'Hemoglobin is low at 8.4 g/dL with depleted ferritin.',
      recommended_guidance: 'Consult a hematologist and begin oral iron therapy.',
      estimated_cost: 'INR 1,500 - INR 3,500',
      cost_breakdown: {
        consultation: 'INR 500 - INR 1,000',
        confirmatory_tests: 'INR 600 - INR 1,500',
        follow_up_care: 'INR 400 - INR 1,000'
      },
      doctor_questions: ['How long should I take iron supplements?'],
      extracted_metrics: {
        'Hemoglobin (Hb)': '⚠ 8.4 g/dL [Normal: 13.0 - 17.0 g/dL]',
        'Serum Ferritin': '⚠ 6.2 ng/mL [Normal: 12 - 300 ng/mL]'
      },
      detection_reasoning: 'Low Hemoglobin and Ferritin with high TIBC.',
      agent_traces: [{ id: 'orchestrator', name: 'OrchestratorAgent', status: 'completed', durationMs: 2 }],
      scrub_report: { totalRedactions: 2, breakdown: { '[PATIENT-REDACTED]': 1, '[PHONE-REDACTED]': 1 } }
    };

    const startMs = Date.now();
    const fastRes = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysisResult: samplePayload, targetLanguage: 'en-US' })
    });
    const latencyMs = Date.now() - startMs;
    assert.equal(fastRes.status, 200);
    const fastBody = await fastRes.json();
    assert.equal(fastBody.success, true);
    assert.equal(fastBody.language, 'en');
    assert.ok(fastBody.translatedAt);
    const check = verifyInvariantsPreserved(samplePayload, fastBody);
    assert.equal(check.valid, true, `Invariant mismatch: ${check.mismatches.join(',')}`);
    e2eSummary.translateFastPathRuns.push({ from: 'en', to: 'en-US', latencyMs });
  });

  it('6. POST /api/chat validates input and grounds system prompt across all 10 languages', async () => {
    const missingMsg = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '', reportContext: { primaryFocus: 'Anemia' }, language: 'te' })
    });
    assert.equal(missingMsg.status, 400);

    const missingCtx = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Explain Hb', reportContext: {}, language: 'te' })
    });
    assert.equal(missingCtx.status, 400);

    for (const lang of SUPPORTED_LANGUAGES) {
      const instr = buildSystemInstruction(
        {
          reportType: 'Complete Blood Count',
          primaryFocus: 'Iron Deficiency Anemia',
          riskScore: 64,
          riskLevel: 'Medium',
          biomarkers: { Hemoglobin: '⚠ 8.4 g/dL [Normal: 13.0 - 17.0 g/dL]' }
        },
        lang.code
      );
      assert.ok(instr.includes(`ACTIVE LANGUAGE: ${lang.name} (${lang.nativeLabel})`));
      assert.ok(instr.includes('8.4 g/dL'));
    }
    e2eSummary.chatValidationPassed = true;
  });

  it('7. Live Gemini E2E: POST /api/analyze (te) -> /api/analyze/translate (hi -> en) -> POST /api/chat SSE (te)', async () => {
    const bloodText = fs.readFileSync(path.join(backendRoot, 'test-cases', 'test1_blood_report.txt'), 'utf8');

    const analyzeStart = Date.now();
    const analyzeRes = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: bloodText,
        filename: 'test1_blood_report.txt',
        language: 'te'
      })
    });
    const analyzeLatencyMs = Date.now() - analyzeStart;
    const analyzeBody = await analyzeRes.json();

    if (analyzeRes.status !== 200) {
      assert.ok([429, 500, 503].includes(analyzeRes.status), `Unexpected analyze status ${analyzeRes.status}: ${JSON.stringify(analyzeBody)}`);
      assert.ok(['AI_CONFIG_ERROR', 'AI_QUOTA_EXCEEDED', 'AI_UNAVAILABLE'].includes(analyzeBody.code));
      e2eSummary.liveGeminiStatus = `api_key_or_quota_blocked:${analyzeRes.status}:${analyzeBody.code}`;
      return;
    }

    assert.equal(analyzeBody.success, true);
    assert.equal(analyzeBody.isValidMedicalReport, true);
    assert.equal(analyzeBody.language, 'te');
    assert.ok(typeof analyzeBody.risk_score === 'number' && analyzeBody.risk_score >= 40 && analyzeBody.risk_score <= 90);
    assert.ok(['Low', 'Medium', 'High'].includes(analyzeBody.condition_level));
    assert.match(
      `${analyzeBody.detected_condition} ${analyzeBody.clinical_explanation}`,
      /[\u0C00-\u0C7F]/,
      'Expected Telugu script in live analyze output'
    );
    const metricValues = Object.values(analyzeBody.extracted_metrics || {});
    assert.ok(metricValues.length >= 3, 'Expected extracted_metrics biomarkers');
    assert.ok(metricValues.some((v) => String(v).includes('8.4')), 'Expected Hemoglobin 8.4 in extracted_metrics');
    // Verify parseBiomarkers compatibility: at least one metric has bracketed Normal range
    assert.ok(metricValues.some((v) => /\[.*?\]/.test(String(v))), 'Expected [Normal: ...] range format');

    // Switch te -> hi
    const hiStart = Date.now();
    const hiRes = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysisResult: analyzeBody, targetLanguage: 'hi' })
    });
    const hiLatencyMs = Date.now() - hiStart;
    const hiBody = await hiRes.json();
    if (hiRes.status === 200) {
      assert.equal(hiBody.language, 'hi');
      assert.match(
        `${hiBody.detected_condition} ${hiBody.clinical_explanation}`,
        /[\u0900-\u097F]/,
        'Expected Devanagari script in Hindi translation'
      );
      const hiCheck = verifyInvariantsPreserved(analyzeBody, hiBody);
      assert.equal(hiCheck.valid, true, `Invariant mismatch on hi switch: ${hiCheck.mismatches.join(',')}`);
    } else {
      assert.ok([429, 500, 503].includes(hiRes.status));
    }

    // Live SSE chat in Telugu
    const chatStart = Date.now();
    const chatRes = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'What is my hemoglobin level and what does it mean?',
        history: [],
        language: 'te',
        reportContext: {
          reportType: analyzeBody.report_type,
          primaryFocus: analyzeBody.detected_condition,
          riskScore: analyzeBody.risk_score,
          riskLevel: analyzeBody.condition_level,
          biomarkers: analyzeBody.extracted_metrics,
          clinicalExplanation: analyzeBody.clinical_explanation,
          recommendedGuidance: analyzeBody.recommended_guidance
        }
      })
    });
    if (chatRes.status === 200) {
      const sseRaw = await chatRes.text();
      const chatTotalMs = Date.now() - chatStart;
      assert.ok(sseRaw.includes('"type":"delta"'), 'Expected SSE delta events');
      assert.ok(sseRaw.includes('"type":"done"'), 'Expected SSE done event');
      const fullChatText = sseRaw
        .split('\n')
        .filter((line) => line.startsWith('data: '))
        .map((line) => {
          try {
            const evt = JSON.parse(line.slice(6));
            return evt.type === 'delta' ? evt.text : '';
          } catch {
            return '';
          }
        })
        .join('');
      assert.match(fullChatText, /[\u0C00-\u0C7F]/, 'Expected Telugu script in SSE chat response');
      assert.ok(fullChatText.includes('8.4'), 'Expected grounded 8.4 hemoglobin value in SSE chat response');
      e2eSummary.liveGeminiStatus = `live_passed(analyze=${analyzeLatencyMs}ms,translate_hi=${hiLatencyMs}ms,chat_sse=${chatTotalMs}ms)`;
    } else {
      e2eSummary.liveGeminiStatus = `analyze_passed(${analyzeLatencyMs}ms),chat_status_${chatRes.status}`;
    }
  });

  it('8. /api/validation/metrics, /api/validation/record, and /api/feedback round-trip accurately', async () => {
    const recRes = await fetch(`${baseUrl}/api/validation/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'pii_scrubbing',
        passed: true,
        latencyMs: 3,
        language: 'te',
        piiRedactedCount: 7,
        detail: 'E2E verified DataPrivacyAgent PII scrubbing'
      })
    });
    assert.equal(recRes.status, 201);

    const metricsRes = await fetch(`${baseUrl}/api/validation/metrics`);
    assert.equal(metricsRes.status, 200);
    const metrics = await metricsRes.json();
    assert.equal(metrics.success, true);
    assert.ok(metrics.metrics.nonMedicalBlocked >= 5);
    assert.ok(metrics.metrics.totalPiiRedacted >= 7);
    assert.equal(metrics.matrix.length, 5);
    e2eSummary.metricsRoundTripPassed = true;

    const fbPost = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clarity: 5,
        translationAccuracy: 5,
        trust: 5,
        language: 'te',
        comment: 'E2E verified feedback widget contract',
        reportType: 'Complete Blood Count (CBC) Report'
      })
    });
    assert.equal(fbPost.status, 201);

    const fbGet = await fetch(`${baseUrl}/api/feedback`);
    assert.equal(fbGet.status, 200);
    const fbJson = await fbGet.json();
    assert.equal(fbJson.success, true);
    assert.equal(fbJson.summary.totalCount, 1);
    assert.equal(fbJson.summary.avgClarity, 5);
    assert.equal(fbJson.summary.byLanguage.te.count, 1);
    e2eSummary.feedbackRoundTripPassed = true;
  });
});
