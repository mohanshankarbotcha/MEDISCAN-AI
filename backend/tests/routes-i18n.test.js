import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempTelemetryDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mediscan-routes-test-'));
process.env.MEDISCAN_TELEMETRY_DIR = tempTelemetryDir;

const { default: app } = await import('../src/index.js');
const { buildSystemInstruction, consumeGeminiStream } = await import('../src/controllers/chat.controller.js');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  fs.rmSync(tempTelemetryDir, { recursive: true, force: true });
});

describe('MediScan AI Backend Routes & i18n Integration', () => {
  it('GET /api/health returns healthy status', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'healthy');
    assert.equal(body.runtime, 'Node.js');
  });

  it('GET /api/analyze/samples returns sample medical and non-medical reports', async () => {
    const res = await fetch(`${baseUrl}/api/analyze/samples`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.samples));
    assert.ok(body.samples.length >= 3);
    const nonMed = body.samples.find((s) => s.id === 'non-medical-check');
    assert.ok(nonMed);
    assert.ok(nonMed.content.length > 0);
  });

  it('GET /api/validation/metrics starts honest with 0 runs and Pending run matrix', async () => {
    const res = await fetch(`${baseUrl}/api/validation/metrics`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.metrics.totalRuns, 0);
    assert.equal(body.metrics.medicalReportsPassed, 0);
    assert.equal(body.metrics.nonMedicalBlocked, 0);
    assert.equal(body.metrics.avgPipelineLatencyMs, null);
    assert.equal(body.metrics.avgLanguageSwitchMs, null);
    assert.ok(Array.isArray(body.matrix));
    assert.equal(body.matrix.length, 5);
    for (const row of body.matrix) {
      assert.equal(row.status, 'pending');
      assert.equal(row.measuredResult, 'Pending run');
    }
  });

  it('POST /api/analyze validates missing input with 400', async () => {
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'te' })
    });
    assert.equal(res.status, 400);
  });

  it('POST /api/analyze blocks non-medical JSON text with HTTP 422 regardless of language', async () => {
    const nonMedicalText = `GOLDEN PAWS PET SHOP — ANIMAL INVENTORY RECORD
Shop Name: Golden Paws Pet Paradise
Golden Retriever: 8 weeks, Price INR 45,000
Premium Dry Dog Food Royal Canin: 50 bags, INR 800
Invoice #INV-2026-091`;

    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: nonMedicalText,
        filename: 'pet-shop-invoice.txt',
        language: 'te'
      })
    });
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.isMedicalReport, false);
    assert.equal(body.isValidMedicalReport, false);
    assert.equal(body.code, 'INVALID_MEDICAL_CONTENT');
    assert.equal(body.risk_score, undefined);
  });

  it('POST /api/analyze blocks non-medical multipart/form-data upload with HTTP 422 and language field', async () => {
    const form = new FormData();
    const blob = new Blob([
      'SOFTWARE ENGINEER RESUME\nName: Alex Kumar\nExperience: 5 years React, Node.js, AWS, Docker\nEducation: B.Tech Computer Science'
    ], { type: 'text/plain' });
    form.append('file', blob, 'resume.txt');
    form.append('language', 'hi');

    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      body: form
    });
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.isValidMedicalReport, false);
    assert.equal(body.code, 'INVALID_MEDICAL_CONTENT');
  });

  it('POST /api/analyze/translate validates missing/invalid inputs with 400', async () => {
    const resMissingBody = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(resMissingBody.status, 400);
    const missingBodyJson = await resMissingBody.json();
    assert.equal(missingBodyJson.code, 'INVALID_ANALYSIS_RESULT');

    const resMissingLang = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysisResult: { detected_condition: 'Anemia' } })
    });
    assert.equal(resMissingLang.status, 400);
    const missingLangJson = await resMissingLang.json();
    assert.equal(missingLangJson.code, 'MISSING_TARGET_LANGUAGE');
  });

  it('POST /api/analyze/translate performs zero-LLM fast-path when targetLanguage matches current language', async () => {
    const sampleAnalysis = {
      isValidMedicalReport: true,
      fileId: '11111111-1111-4111-8111-111111111111',
      language: 'te',
      detected_condition: 'ఐరన్ లోపం అనీమియా (Iron Deficiency Anemia)',
      risk_score: 68,
      condition_level: 'Medium',
      clinical_explanation: 'మీ హిమోగ్లోబిన్ 8.4 g/dL గా ఉంది.',
      recommended_guidance: 'వైద్యుడిని సంప్రదించండి.',
      estimated_cost: 'INR 1,500 - INR 3,000',
      doctor_questions: ['నా ఐరన్ స్థాయిలు ఎందుకు తక్కువగా ఉన్నాయి?'],
      extracted_metrics: {
        'హీమోగ్లోబిన్ (Hb)': '⚠ 8.4 g/dL [Normal: 13.0 - 17.0 g/dL]'
      },
      detection_reasoning: 'Low Hb and Ferritin.'
    };

    const res = await fetch(`${baseUrl}/api/analyze/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        analysisResult: sampleAnalysis,
        targetLanguage: 'te-IN'
      })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.language, 'te');
    assert.equal(body.risk_score, 68);
    assert.equal(body.condition_level, 'Medium');
    assert.deepEqual(body.extracted_metrics, sampleAnalysis.extracted_metrics);
    assert.ok(typeof body.translatedAt === 'string' && body.translatedAt.length > 0);
  });

  it('POST /api/chat validates missing message and reportContext with 400', async () => {
    const badMsg = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ', language: 'ta' })
    });
    assert.equal(badMsg.status, 400);
    const badMsgJson = await badMsg.json();
    assert.equal(badMsgJson.code, 'INVALID_CHAT_INPUT');

    const badCtx = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Explain HbA1c', reportContext: {}, language: 'ta' })
    });
    assert.equal(badCtx.status, 400);
    const badCtxJson = await badCtx.json();
    assert.equal(badCtxJson.code, 'MISSING_REPORT_CONTEXT');
  });

  it('buildSystemInstruction appends ACTIVE LANGUAGE grounding while preserving medical units rule', () => {
    const prompt = buildSystemInstruction(
      {
        reportType: 'Diabetes Panel',
        primaryFocus: 'Elevated HbA1c',
        riskScore: 72,
        riskLevel: 'Medium',
        biomarkers: { HbA1c: '9.2 % [Normal: Below 5.7 %]' }
      },
      'ta'
    );
    assert.match(prompt, /ACTIVE LANGUAGE: Tamil \(தமிழ்\)/);
    assert.match(prompt, /Keep medical abbreviations and numeric values/);
    assert.match(prompt, /HbA1c: 9\.2 %/);
  });

  it('consumeGeminiStream suppresses streamResult.response rejection and retries pre-chunk stream errors safely', async () => {
    let unhandledTriggered = false;
    const onUnhandled = () => {
      unhandledTriggered = true;
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      let calls = 0;
      const mockModelRetry = {
        async generateContentStream() {
          calls += 1;
          if (calls === 1) {
            const response = Promise.reject(new Error('Failed to parse stream'));
            return {
              response,
              stream: (async function* () {
                throw new Error('Failed to parse stream');
              })()
            };
          }
          return {
            response: Promise.resolve({}),
            stream: (async function* () {
              yield { text: () => 'Recovered chunk' };
            })()
          };
        }
      };

      const deltas = [];
      const res = await consumeGeminiStream(mockModelRetry, [], {
        onDelta: (t) => deltas.push(t)
      });
      assert.equal(calls, 2);
      assert.deepEqual(deltas, ['Recovered chunk']);
      assert.ok(typeof res.firstChunkLatencyMs === 'number');

      const mockModelMidStreamFail = {
        async generateContentStream() {
          const response = Promise.reject(new Error('Failed to parse stream'));
          return {
            response,
            stream: (async function* () {
              yield { text: () => 'Partial' };
              throw new Error('Failed to parse stream');
            })()
          };
        }
      };

      const partialDeltas = [];
      await assert.rejects(
        () => consumeGeminiStream(mockModelMidStreamFail, [], { onDelta: (t) => partialDeltas.push(t) }),
        /Failed to parse stream/
      );
      assert.deepEqual(partialDeltas, ['Partial']);

      await new Promise((r) => setTimeout(r, 20));
      assert.equal(unhandledTriggered, false);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('POST /api/feedback validates ratings and persists feedback with real averages', async () => {
    const emptyRes = await fetch(`${baseUrl}/api/feedback`);
    assert.equal(emptyRes.status, 200);
    const emptyJson = await emptyRes.json();
    assert.equal(emptyJson.summary.totalCount, 0);
    assert.equal(emptyJson.summary.avgClarity, null);

    const invalidRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clarity: 6, translationAccuracy: 5, trust: 4, language: 'te' })
    });
    assert.equal(invalidRes.status, 400);
    const invalidJson = await invalidRes.json();
    assert.equal(invalidJson.code, 'INVALID_FEEDBACK_INPUT');

    const createRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clarity: 5,
        translationAccuracy: 4,
        trust: 5,
        language: 'te-IN',
        comment: 'Clear Telugu explanation with exact lab numbers.',
        reportType: 'Blood Panel (CBC)'
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.success, true);
    assert.equal(created.entry.language, 'te');
    assert.equal(created.entry.clarity, 5);
    assert.equal(created.summary.totalCount, 1);
    assert.equal(created.summary.avgClarity, 5);
    assert.equal(created.summary.avgTranslationAccuracy, 4);
    assert.equal(created.summary.avgTrust, 5);

    const listRes = await fetch(`${baseUrl}/api/feedback`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.summary.totalCount, 1);
    assert.equal(listJson.entries.length, 1);
    assert.equal(listJson.entries[0].comment, 'Clear Telugu explanation with exact lab numbers.');
  });

  it('POST /api/validation/record and GET /api/validation/metrics reflect real recorded runs', async () => {
    const invalidCatRes = await fetch(`${baseUrl}/api/validation/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'unknown_bucket', passed: true })
    });
    assert.equal(invalidCatRes.status, 400);

    const recordRes = await fetch(`${baseUrl}/api/validation/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'valid_lab_reports',
        passed: true,
        pipelineLatencyMs: 2450,
        language: 'te',
        piiRedactedCount: 3,
        measuredResult: 'CBC blood panel extracted cleanly'
      })
    });
    assert.equal(recordRes.status, 201);
    const recordJson = await recordRes.json();
    assert.equal(recordJson.success, true);
    // Includes 2 non-medical 422 gatekeeper runs earlier in this suite + 1 valid lab report run
    assert.equal(recordJson.metrics.nonMedicalBlocked, 2);
    assert.equal(recordJson.metrics.medicalReportsPassed, 1);
    assert.equal(recordJson.metrics.totalRuns, 3);
    assert.equal(recordJson.metrics.totalPiiRedacted, 3);

    const metricsRes = await fetch(`${baseUrl}/api/validation/metrics`);
    assert.equal(metricsRes.status, 200);
    const metricsJson = await metricsRes.json();
    const gatekeeperRow = metricsJson.matrix.find((m) => m.id === 'non_medical_gatekeeper');
    assert.equal(gatekeeperRow.status, 'pass');
    assert.equal(gatekeeperRow.passed, 2);
    assert.equal(gatekeeperRow.total, 2);
  });
});
