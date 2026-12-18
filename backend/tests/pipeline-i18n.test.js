import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SUPPORTED_LANGUAGES,
  LANGUAGE_MAP,
  SUPPORTED_LANGUAGE_CODES,
  DEFAULT_LANGUAGE_CODE,
  resolveLanguage,
  isSupportedLanguage
} from '../src/config/languages.js';
import { MedicalAnalysisAgent } from '../src/agents/medicalAnalysis.agent.js';
import { RecommendationAgent } from '../src/agents/recommendation.agent.js';
import { OrchestratorAgent } from '../src/agents/orchestrator.agent.js';
import { AuditAgent } from '../src/agents/audit.agent.js';
import {
  translateAnalysisResult,
  extractTranslatableFields,
  buildTranslationPrompts,
  preservesCostInvariants,
  mergeTranslatedFields,
  verifyInvariantsPreserved
} from '../src/services/translation.service.js';

const EXPECTED_CODES = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa'];

const SAMPLE_ANALYSIS_RESULT = {
  isValidMedicalReport: true,
  fileId: 'file-1234-abcd',
  language: 'en',
  detected_condition: 'Iron Deficiency Anemia — Hemoglobin 8.4 g/dL (Normal: 13.0-17.0 g/dL)',
  risk_score: 62,
  condition_level: 'Medium',
  clinical_explanation:
    'Your hemoglobin is 8.4 g/dL, which is well below the normal range of 13.0-17.0 g/dL. This indicates reduced oxygen-carrying capacity, commonly caused by iron deficiency.',
  recommended_guidance:
    'Consult a general physician or hematologist within 1-2 weeks for iron therapy evaluation. Include iron-rich foods with vitamin C to support absorption.',
  estimated_cost:
    'INR 800 to INR 2,500 covering physician consultation, repeat CBC/ferritin tests, and iron supplements.',
  cost_breakdown: {
    consultation: 'INR 400 – INR 1,000',
    confirmatory_tests: 'INR 350 – INR 950',
    follow_up_care: 'INR 250 – INR 800'
  },
  doctor_questions: [
    'Do I need oral iron tablets or intravenous iron based on my ferritin level?',
    'How many weeks should I repeat my CBC and Hemoglobin test?',
    'Should we investigate underlying causes for low serum iron?'
  ],
  extracted_metrics: {
    'Hemoglobin (Hb)': '⚠ 8.4 g/dL [Normal: 13.0 - 17.0 g/dL]',
    'RBC Count': '⚠ 3.21 million/uL [Normal: 4.5 - 5.5]',
    'MCV': '81.6 fL [Normal: 80.0 - 100.0]'
  },
  detection_reasoning:
    'Hemoglobin at 8.4 g/dL and RBC at 3.21 million/uL are both below reference bounds. Together these indicate microcytic or iron-deficiency anemia.',
  report_type: 'Complete Blood Count (CBC) Report',
  ai_model_used: 'gemini-2.5-flash',
  processing_time_ms: 1420,
  pii_redacted_count: 3,
  scrub_report: {
    totalRedactions: 3,
    breakdown: { name: 1, phone: 1, id: 1 },
    timestamp: '2026-12-18T10:00:00.000Z'
  },
  agent_traces: [
    {
      id: 'orchestrator',
      name: 'OrchestratorAgent',
      role: 'Workflow routing',
      status: 'completed',
      startOffsetMs: 0,
      durationMs: 2,
      detail: 'Pipeline initialized (en)'
    },
    {
      id: 'report_processing',
      name: 'ReportProcessingAgent',
      role: 'PDF/Tesseract OCR & clinical gate',
      status: 'completed',
      startOffsetMs: 2,
      durationMs: 45,
      detail: '420 chars · Complete Blood Count (CBC) Report'
    }
  ],
  agent_log: ['[ORCHESTRATOR][0ms] Orchestrator initialized']
};

test('languages.js exports all 10 supported languages with valid metadata', () => {
  assert.equal(DEFAULT_LANGUAGE_CODE, 'en');
  assert.equal(SUPPORTED_LANGUAGES.length, 10);
  assert.deepEqual(SUPPORTED_LANGUAGE_CODES, EXPECTED_CODES);

  for (const code of EXPECTED_CODES) {
    const lang = LANGUAGE_MAP[code];
    assert.ok(lang, `Missing language in LANGUAGE_MAP: ${code}`);
    assert.equal(lang.code, code);
    assert.equal(typeof lang.name, 'string');
    assert.ok(lang.name.length > 0);
    assert.equal(typeof lang.nativeLabel, 'string');
    assert.ok(lang.nativeLabel.length > 0);
    assert.equal(lang.direction, 'ltr');
  }
});

test('resolveLanguage() normalizes regional locales and defaults unknown codes to English', () => {
  assert.equal(resolveLanguage('te').code, 'te');
  assert.equal(resolveLanguage('te-IN').code, 'te');
  assert.equal(resolveLanguage('hi_IN').code, 'hi');
  assert.equal(resolveLanguage('  TA-lk ').code, 'ta');
  assert.equal(resolveLanguage({ code: 'kn' }).code, 'kn');

  assert.equal(resolveLanguage('fr').code, 'en');
  assert.equal(resolveLanguage('').code, 'en');
  assert.equal(resolveLanguage(null).code, 'en');
  assert.equal(resolveLanguage(undefined).code, 'en');
  assert.equal(resolveLanguage(123).code, 'en');

  assert.equal(isSupportedLanguage('gu-IN'), true);
  assert.equal(isSupportedLanguage('pa'), true);
  assert.equal(isSupportedLanguage('xx'), false);
});

test('MedicalAnalysisAgent injects TARGET OUTPUT LANGUAGE and invariant rules into prompts', () => {
  const agent = new MedicalAnalysisAgent();

  const teSys = agent._buildSystemPrompt('te-IN');
  const teUser = agent._buildUserPrompt('Hemoglobin: 8.4 g/dL', 'Complete Blood Count (CBC) Report', 'te');

  assert.match(teSys, /TARGET OUTPUT LANGUAGE: Telugu \(తెలుగు\)/);
  assert.match(teSys, /"Low", "Medium", or "High"/);
  assert.match(teSys, /\[Normal:/);

  assert.match(teUser, /TARGET OUTPUT LANGUAGE: Telugu \(తెలుగు\)/);
  assert.match(teUser, /"detected_condition"/);
  assert.match(teUser, /"extracted_metrics"/);
  assert.match(teUser, /Hemoglobin: 8\.4 g\/dL/);

  const enSys = agent._buildSystemPrompt('en');
  assert.match(enSys, /TARGET OUTPUT LANGUAGE: English \(English\)/);
});

test('RecommendationAgent builds localized prompts and preserves valid localized fields', async () => {
  const agent = new RecommendationAgent();
  const sysPrompt = agent._buildSystemPrompt('hi-IN');
  const userPrompt = agent._buildUserPrompt(
    { detected_condition: 'High HbA1c' },
    { risk_score: 75, condition_level: 'High' },
    'Blood Sugar / Diabetes Report',
    'hi'
  );

  assert.match(sysPrompt, /TARGET OUTPUT LANGUAGE: Hindi \(हिन्दी\)/);
  assert.match(userPrompt, /TARGET OUTPUT LANGUAGE: Hindi \(हिन्दी\)/);
  assert.match(userPrompt, /Hindi/);

  const out = await agent.recommend(
    {
      recommended_guidance: 'तुरंत एंडोक्रिनोलॉजिस्ट से मिलें और नियमित रूप से शुगर की जांच करें।',
      estimated_cost: 'एंडोक्रिनोलॉजिस्ट परामर्श और जांच के लिए ₹1,200 से ₹4,000।',
      doctor_questions: [
        'क्या मुझे HbA1c दोबारा कब कराना चाहिए?',
        'क्या मुझे दवा की खुराक बदलने की जरूरत है?'
      ],
      cost_breakdown: {
        consultation: 'INR 500 – INR 1,500',
        confirmatory_tests: 'INR 450 – INR 1,200',
        follow_up_care: 'INR 400 – INR 1,300'
      }
    },
    { risk_score: 75, condition_level: 'High' },
    'Diabetes',
    'hi'
  );

  assert.equal(out.recommended_guidance.includes('एंडोक्रिनोलॉजिस्ट'), true);
  assert.equal(out.estimated_cost.includes('₹1,200'), true);
  assert.equal(out.doctor_questions.length, 2);
});

test('OrchestratorAgent keeps gatekeeper/privacy language-agnostic and forwards language downstream', async () => {
  const orchestrator = new OrchestratorAgent();

  let gatekeeperArgs = null;
  let privacyArgs = null;
  let analysisArgs = null;
  let recommendArgs = null;
  let auditArgs = null;

  orchestrator.reportProcessingAgent = {
    async process(...args) {
      gatekeeperArgs = args;
      return {
        isValidMedicalReport: true,
        detectedDocumentCategory: 'Complete Blood Count (CBC) Report',
        confidence: 0.99,
        rejectionReason: '',
        extractedText: 'Hemoglobin 8.4 g/dL [Normal: 13.0 - 17.0]',
        reportType: 'Complete Blood Count (CBC) Report',
        validationStage: 'stage2_gemini_text'
      };
    }
  };

  orchestrator.dataPrivacyAgent = {
    async scrubAndValidate(...args) {
      privacyArgs = args;
      return {
        scrubbedText: 'Hemoglobin 8.4 g/dL [Normal: 13.0 - 17.0]',
        scrubReport: { totalRedactions: 1, breakdown: { name: 1 }, timestamp: '2026-12-18T10:00:00.000Z' }
      };
    }
  };

  orchestrator.medicalAnalysisAgent = {
    async analyze(...args) {
      analysisArgs = args;
      return {
        detected_condition: 'రక్తహీనత — Hemoglobin 8.4 g/dL',
        risk_score: 58,
        condition_level: 'Medium',
        clinical_explanation: 'మీ హిమోగ్లోబిన్ స్థాయి సాధారణం కంటే తక్కువగా ఉంది.',
        recommended_guidance: 'రెండు వారాల్లో వైద్యుడిని సంప్రదించండి మరియు ఐరన్ అధికంగా ఉండే ఆహారం తీసుకోండి.',
        estimated_cost: 'INR 800 to INR 2,000 వైద్యుల సంప్రదింపు మరియు పరీక్షలకు.',
        extracted_metrics: {
          'హీమోగ్లోబిన్ (Hb)': '⚠ 8.4 g/dL [Normal: 13.0 - 17.0 g/dL]'
        },
        detection_reasoning: '8.4 g/dL విలువ తక్కువగా ఉంది.',
        doctor_questions: [
          'నాకు ఐరన్ టాబ్లెట్లు అవసరమా?',
          'మళ్లీ ఎప్పుడు రక్త పరీక్ష చేయించాలి?'
        ],
        cost_breakdown: {
          consultation: 'INR 400 – INR 1,000',
          confirmatory_tests: 'INR 350 – INR 950',
          follow_up_care: 'INR 250 – INR 800'
        }
      };
    }
  };

  orchestrator.recommendationAgent = {
    async recommend(...args) {
      recommendArgs = args;
      return {
        recommended_guidance: args[0].recommended_guidance,
        estimated_cost: args[0].estimated_cost,
        doctor_questions: args[0].doctor_questions,
        cost_breakdown: args[0].cost_breakdown
      };
    }
  };

  orchestrator.auditAgent = {
    async logAnalysis(payload) {
      auditArgs = payload;
    }
  };

  const result = await orchestrator.orchestrate('/tmp/report.txt', 'text/plain', 'file-abc-123', 'te-IN');

  assert.deepEqual(gatekeeperArgs, ['/tmp/report.txt', 'text/plain']);
  assert.deepEqual(privacyArgs, ['Hemoglobin 8.4 g/dL [Normal: 13.0 - 17.0]']);
  assert.equal(analysisArgs[2].code, 'te');
  assert.equal(recommendArgs[3].code, 'te');
  assert.equal(auditArgs.language, 'te');
  assert.equal(result.language, 'te');
  assert.equal(result.condition_level, 'Medium');
});

test('AuditAgent.logAnalysis records normalized language in audit telemetry', async () => {
  const audit = new AuditAgent();
  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  let entry;
  try {
    entry = await audit.logAnalysis({
      fileId: 'file-audit-1',
      reportType: 'CBC',
      riskScore: 42,
      conditionLevel: 'Medium',
      processingTimeMs: 500,
      agentLog: [],
      scrubReport: { totalRedactions: 0 },
      language: 'ta-IN'
    });
  } finally {
    console.log = origLog;
  }

  assert.equal(entry.language, 'ta');
  assert.equal(entry.fileId, 'file-audit-1');
  assert.match(logs.join('\n'), /language: ta/);
});

test('translation.service.js zero-LLM fast path returns immediately without calling Gemini', async () => {
  let llmCalls = 0;
  const mockGenerateJSON = async () => {
    llmCalls += 1;
    return {};
  };

  const sameLang = await translateAnalysisResult(SAMPLE_ANALYSIS_RESULT, 'en-US', {
    generateJSON: mockGenerateJSON
  });
  assert.equal(llmCalls, 0);
  assert.equal(sameLang.language, 'en');
  assert.ok(sameLang.translatedAt);
  assert.equal(sameLang.detected_condition, SAMPLE_ANALYSIS_RESULT.detected_condition);

  const teluguAlready = await translateAnalysisResult(
    { ...SAMPLE_ANALYSIS_RESULT, language: 'te' },
    'te-IN',
    { generateJSON: mockGenerateJSON }
  );
  assert.equal(llmCalls, 0);
  assert.equal(teluguAlready.language, 'te');
});

test('translation.service.js rejects invalid analysisResult inputs cleanly', async () => {
  await assert.rejects(
    () => translateAnalysisResult(null, 'te'),
    (err) => err.code === 'INVALID_ANALYSIS_RESULT' && err.status === 400
  );
  await assert.rejects(
    () => translateAnalysisResult([], 'hi'),
    (err) => err.code === 'INVALID_ANALYSIS_RESULT' && err.status === 400
  );
});

test('translation.service.js translates human-readable fields while preserving all invariants', async () => {
  const fields = extractTranslatableFields(SAMPLE_ANALYSIS_RESULT);
  assert.deepEqual(fields.metric_labels, ['Hemoglobin (Hb)', 'RBC Count', 'MCV']);
  assert.equal(fields.doctor_questions.length, 3);

  const { systemPrompt, userPrompt } = buildTranslationPrompts(fields, resolveLanguage('te'));
  assert.match(systemPrompt, /Telugu \(తెలుగు\)/);
  assert.match(userPrompt, /TARGET OUTPUT LANGUAGE: Telugu \(తెలుగు\)/);

  let llmCalls = 0;
  const mockGenerateJSON = async () => {
    llmCalls += 1;
    return {
      detected_condition: 'ఐరన్ లోపం రక్తహీనత — Hemoglobin 8.4 g/dL (Normal: 13.0-17.0 g/dL)',
      clinical_explanation: 'మీ హిమోగ్లోబిన్ 8.4 g/dL వద్ద ఉంది, ఇది సాధారణ 13.0-17.0 g/dL కంటే తక్కువ.',
      recommended_guidance: '1-2 వారాల్లో వైద్యుడిని సంప్రదించండి. ఐరన్ మరియు విటమిన్ C ఉన్న ఆహారం తీసుకోండి.',
      estimated_cost: 'వైద్యుల సంప్రదింపు, పరీక్షలు మరియు మందులకు INR 800 నుండి INR 2,500 వరకు.',
      detection_reasoning: 'Hemoglobin 8.4 g/dL మరియు RBC 3.21 million/uL తక్కువగా ఉన్నాయి.',
      doctor_questions: [
        'నాకు ఐరన్ మాత్రలు అవసరమా?',
        'ఎన్ని వారాల తర్వాత మళ్లీ CBC పరీక్ష చేయించుకోవాలి?',
        'తక్కువ ఐరన్ కారణాన్ని తనిఖీ చేయాలా?'
      ],
      metric_labels: [
        'హీమోగ్లోబిన్ (Hb)',
        'ఆర్‌బీసీ కౌంట్ (RBC Count)',
        'ఎంసీవీ (MCV)'
      ]
    };
  };

  const translated = await translateAnalysisResult(SAMPLE_ANALYSIS_RESULT, 'te-IN', {
    generateJSON: mockGenerateJSON
  });

  assert.equal(llmCalls, 1);
  assert.equal(translated.language, 'te');
  assert.ok(translated.translatedAt);
  assert.equal(translated.detected_condition.includes('ఐరన్ లోపం రక్తహీనత'), true);
  assert.equal(translated.doctor_questions.length, 3);
  assert.deepEqual(Object.keys(translated.extracted_metrics), [
    'హీమోగ్లోబిన్ (Hb)',
    'ఆర్‌బీసీ కౌంట్ (RBC Count)',
    'ఎంసీవీ (MCV)'
  ]);

  const invariantCheck = verifyInvariantsPreserved(SAMPLE_ANALYSIS_RESULT, translated);
  assert.equal(invariantCheck.valid, true, `Invariant mismatches: ${invariantCheck.mismatches.join(', ')}`);
});

test('mergeTranslatedFields & preservesCostInvariants guard against dropped INR/numbers or duplicate labels', () => {
  assert.equal(
    preservesCostInvariants('INR 800 to INR 2,500', 'వైద్య ఖర్చులు INR 800 నుండి INR 2,500 వరకు.'),
    true
  );
  assert.equal(
    preservesCostInvariants('INR 800 to INR 2,500', 'కొంత ఖర్చు అవుతుంది.'),
    false
  );

  const merged = mergeTranslatedFields(
    SAMPLE_ANALYSIS_RESULT,
    {
      estimated_cost: 'No numbers here',
      metric_labels: ['లోపించిన లేబుల్', 'లోపించిన లేబుల్', ''],
      doctor_questions: ['ప్రశ్న 1']
    },
    'te'
  );

  assert.equal(merged.estimated_cost, SAMPLE_ANALYSIS_RESULT.estimated_cost);
  assert.equal(Object.keys(merged.extracted_metrics).length, 3);
  assert.deepEqual(
    Object.values(merged.extracted_metrics),
    Object.values(SAMPLE_ANALYSIS_RESULT.extracted_metrics)
  );
  assert.equal(merged.doctor_questions.length, 3);
  assert.equal(merged.doctor_questions[0], 'ప్రశ్న 1');
  assert.equal(merged.doctor_questions[1], SAMPLE_ANALYSIS_RESULT.doctor_questions[1]);
});
