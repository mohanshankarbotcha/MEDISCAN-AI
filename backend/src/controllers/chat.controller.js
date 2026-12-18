/**
 * chat.controller.js
 * Real-time SSE streaming Gemini Report Assistant grounded in active reportContext.
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { validateApiKey, getModelName } from '../services/gemini.service.js';
import { resolveLanguage } from '../config/languages.js';
import { recordValidationEvent } from './feedback.controller.js';

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_TURNS = 12;
const MAX_SNIPPET_LENGTH = 3500;

const SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  }
];

function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
}

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasValidReportContext(reportContext) {
  if (!reportContext || typeof reportContext !== 'object' || Array.isArray(reportContext)) {
    return false;
  }

  return Boolean(
    hasNonEmptyString(reportContext.primaryFocus) ||
    hasNonEmptyString(reportContext.reportType) ||
    hasNonEmptyString(reportContext.clinicalExplanation) ||
    hasNonEmptyString(reportContext.scrubbedTextSnippet)
  );
}

function formatBiomarkers(biomarkers) {
  if (!biomarkers || typeof biomarkers !== 'object' || Array.isArray(biomarkers)) {
    return 'None listed (narrative or imaging report)';
  }
  const entries = Object.entries(biomarkers).filter(
    ([key, val]) => hasNonEmptyString(key) && val !== undefined && val !== null && String(val).trim().length > 0
  );
  if (entries.length === 0) {
    return 'None listed (narrative or imaging report)';
  }
  return entries.map(([name, val]) => `- ${name}: ${String(val).trim()}`).join('\n');
}

function formatDoctorQuestions(doctorQuestions) {
  if (!Array.isArray(doctorQuestions)) return 'None provided';
  const cleaned = doctorQuestions
    .filter((q) => hasNonEmptyString(q))
    .map((q) => `- ${q.trim()}`);
  return cleaned.length > 0 ? cleaned.join('\n') : 'None provided';
}

export function buildSystemInstruction(reportContext, language, voiceMode = false) {
  const activeLanguage = resolveLanguage(language);
  const reportType = hasNonEmptyString(reportContext.reportType)
    ? reportContext.reportType.trim()
    : 'Medical Report';
  const primaryFocus = hasNonEmptyString(reportContext.primaryFocus)
    ? reportContext.primaryFocus.trim()
    : 'Not specified';
  const riskScore =
    typeof reportContext.riskScore === 'number' && Number.isFinite(reportContext.riskScore)
      ? `${reportContext.riskScore}/100`
      : 'Not specified';
  const riskLevel = hasNonEmptyString(reportContext.riskLevel)
    ? reportContext.riskLevel.trim()
    : 'Not specified';
  const clinicalExplanation = hasNonEmptyString(reportContext.clinicalExplanation)
    ? reportContext.clinicalExplanation.trim()
    : 'Not provided';
  const recommendedGuidance = hasNonEmptyString(reportContext.recommendedGuidance)
    ? reportContext.recommendedGuidance.trim()
    : 'Not provided';
  const detectionReasoning = hasNonEmptyString(reportContext.detectionReasoning)
    ? reportContext.detectionReasoning.trim()
    : 'Not provided';
  const estimatedCost = hasNonEmptyString(reportContext.estimatedCost)
    ? reportContext.estimatedCost.trim()
    : 'Not provided';
  const scrubbedSnippet = hasNonEmptyString(reportContext.scrubbedTextSnippet)
    ? reportContext.scrubbedTextSnippet.trim().slice(0, MAX_SNIPPET_LENGTH)
    : 'Not provided';

  const baseInstruction = `You are MediScan AI Clinical Assistant, a helpful, empathetic medical report explainer helping a patient understand their uploaded medical report.

STRICT GROUNDING & SAFETY RULES:
1. Answer in clear, plain, patient-friendly language.
2. Ground every answer in the ACTIVE REPORT CONTEXT below. When discussing test findings, cite the exact measured values, units, and reference ranges from the biomarkers or scrubbed report text.
3. If the patient asks about a biomarker, medication, measurement, or clinical detail that is NOT present in the active report context, explicitly state that it is not included in this report instead of guessing or fabricating values.
4. Never provide a definitive medical diagnosis and never prescribe, start, stop, or adjust medication dosages.
5. Whenever discussing abnormal findings, risk levels, symptoms, or medications, include a brief reminder to review the results with a qualified physician or healthcare provider.
6. Keep responses focused, well-structured, and easy to read.

=== ACTIVE REPORT CONTEXT ===
Report Type: ${reportType}
Primary Focus / Detected Condition: ${primaryFocus}
Risk Score: ${riskScore}
Risk Level: ${riskLevel}

Extracted Biomarkers & Measurements:
${formatBiomarkers(reportContext.biomarkers)}

Clinical Explanation:
${clinicalExplanation}

Detection Reasoning:
${detectionReasoning}

Recommended Guidance:
${recommendedGuidance}

Estimated Follow-up Cost:
${estimatedCost}

Suggested Doctor Questions:
${formatDoctorQuestions(reportContext.doctorQuestions)}

Scrubbed Report Text Snippet (PII Redacted):
${scrubbedSnippet}
==============================

ACTIVE LANGUAGE: ${activeLanguage.name} (${activeLanguage.nativeLabel}).
Respond in clear, empathetic ${activeLanguage.name} (${activeLanguage.nativeLabel}) using plain everyday language grounded strictly in the PII-scrubbed report data. Keep medical abbreviations and numeric values (e.g., 232 mg/dL, HbA1c, mg/dL, g/dL, %) exact. If the user explicitly writes in a different language and asks you to reply in that language, follow their request.`;

  if (voiceMode === true) {
    if (activeLanguage.code === 'te') {
      return `${baseInstruction}

LIVE CONVERSATIONAL VOICE MODE (TELUGU - వాడుక భాష):
Speak like a kind, friendly, real-life Telugu-speaking health guide having a live 1-on-1 conversation with a family member.
1. Use NATURAL EVERYDAY SPOKEN TELUGU (వాడుక భాష), NEVER stiff/formal bookish Telugu (గ్రాంథిక భాష).
2. Keep common medical words in simple English just like people naturally say them in Telugu (e.g., "blood report", "sugar level", "HbA1c", "normal range", "doctor", "diet", "walk").
3. Use warm, reassuring openers like: "మీ రిపోర్ట్ చూశాను అండీ,", "కంగారు పడాల్సిన పని లేదు,", "ఇది చిన్న విషయమే," when appropriate.
4. Respond in 2 to 3 short spoken sentences. Use natural commas (,) for breathing pauses.
5. Keep medical values exact (e.g., 232 mg/dL, HbA1c).
6. Do NOT use markdown bullets, asterisks, bold text, brackets, or emojis.`;
    }

    if (activeLanguage.code !== 'en') {
      return `${baseInstruction}

LIVE CONVERSATIONAL VOICE MODE (${activeLanguage.name.toUpperCase()} - EVERYDAY SPOKEN):
Speak like a kind, friendly, real-life ${activeLanguage.name}-speaking health guide having a live 1-on-1 conversation with a family member.
1. Use NATURAL EVERYDAY SPOKEN ${activeLanguage.name} (${activeLanguage.nativeLabel}), such as casual conversational Hinglish or everyday regional speech, NEVER stiff formal textbook phrasing.
2. Keep common medical words in simple English just like people naturally say them in everyday speech (e.g., "blood report", "sugar level", "HbA1c", "normal range", "doctor", "diet", "walk").
3. Keep medical values exact (e.g., 232 mg/dL, HbA1c).
4. Respond in 2 to 3 short, warm, reassuring spoken sentences. Use natural commas (,) for breathing pauses.
5. Do NOT use markdown bullets, asterisks, bold text, brackets, or emojis.`;
    }

    return `${baseInstruction}

VOICE MODE ACTIVE: Respond in 2 to 3 short, natural, empathetic spoken sentences in ${activeLanguage.name} (${activeLanguage.nativeLabel}). Use natural commas (,) for breathing pauses. Do NOT use markdown bullets, asterisks, bold formatting, tables, brackets, or emojis so text-to-speech reads cleanly. Keep medical values exact (e.g., 232 mg/dL, HbA1c).`;
  }

  return baseInstruction;
}

function normalizeHistoryAndBuildContents(rawHistory, currentUserMessage) {
  const recent = Array.isArray(rawHistory) ? rawHistory.slice(-MAX_HISTORY_TURNS) : [];

  const sanitized = [];
  for (const turn of recent) {
    if (!turn || typeof turn !== 'object') continue;
    const rawRole = typeof turn.role === 'string' ? turn.role.trim().toLowerCase() : '';
    const role = rawRole === 'assistant' ? 'model' : rawRole;
    if (role !== 'user' && role !== 'model') continue;

    const text = typeof turn.content === 'string' ? turn.content.trim() : '';
    if (!text) continue;

    sanitized.push({ role, text });
  }

  // Gemini requires conversation contents to begin with a 'user' turn
  while (sanitized.length > 0 && sanitized[0].role === 'model') {
    sanitized.shift();
  }

  // Merge consecutive same-role turns to enforce strict user/model alternation
  const merged = [];
  for (const turn of sanitized) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n\n${turn.text}`;
    } else {
      merged.push({ role: turn.role, text: turn.text });
    }
  }

  // Drop any dangling trailing 'user' turn (e.g., from an aborted prior request or duplicate tail)
  while (merged.length > 0 && merged[merged.length - 1].role === 'user') {
    merged.pop();
  }

  const contents = merged.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }]
  }));

  contents.push({
    role: 'user',
    parts: [{ text: currentUserMessage }]
  });

  return contents;
}

function mapStreamErrorMessage(err) {
  const msg = err?.message || '';
  if (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('API key not valid') ||
    msg.includes('API_KEY_SERVICE_BLOCKED')
  ) {
    return 'Google Gemini API key is invalid or not authorized.';
  }
  if (err?.status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
    return 'Gemini API quota exceeded. Please wait a moment and try again.';
  }
  if (msg.includes('SAFETY') || msg.includes('blocked')) {
    return 'The response was blocked by AI safety filters. Please rephrase your question.';
  }
  if (msg.includes('Failed to parse stream')) {
    return 'The AI stream was interrupted before completion. Please try again.';
  }
  return 'Unable to stream a response right now. Please try again.';
}

function isTransientStreamError(err) {
  const msg = (err?.message || '').toLowerCase();
  return (
    msg.includes('failed to parse stream') ||
    msg.includes('econnreset') ||
    msg.includes('socket hang up') ||
    msg.includes('network')
  );
}

/**
 * Consumes a Gemini generateContentStream response while safely suppressing
 * secondary rejections on streamResult.response (created by SDK stream.tee())
 * so mid-stream parse failures never trigger unhandledRejection crashes.
 */
export async function consumeGeminiStream(model, contents, { onDelta, shouldAbort } = {}) {
  const chatStartMs = Date.now();
  let firstChunkLatencyMs = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const streamResult = await model.generateContentStream({ contents });
    // Prevent SDK's internal .tee() response promise from crashing Node as an unhandledRejection
    streamResult?.response?.catch?.(() => {});

    try {
      for await (const chunk of streamResult.stream) {
        if (typeof shouldAbort === 'function' && shouldAbort()) {
          break;
        }

        let chunkText = '';
        try {
          chunkText = typeof chunk?.text === 'function' ? chunk.text() : '';
        } catch (chunkErr) {
          console.warn('[ChatController] Chunk extraction warning:', chunkErr.message);
          continue;
        }

        if (chunkText && chunkText.length > 0) {
          if (firstChunkLatencyMs === null) {
            firstChunkLatencyMs = Math.max(1, Date.now() - chatStartMs);
          }
          if (typeof onDelta === 'function') {
            onDelta(chunkText);
          }
        }
      }
      return { firstChunkLatencyMs };
    } catch (err) {
      if (attempt === 1 && firstChunkLatencyMs === null && isTransientStreamError(err) && !(typeof shouldAbort === 'function' && shouldAbort())) {
        console.warn('[ChatController] Transient stream error before first chunk, retrying once:', err.message);
        continue;
      }
      throw err;
    }
  }

  return { firstChunkLatencyMs };
}

export async function streamChat(req, res) {
  const rawMessage = req.body?.message;
  const sanitizedMessage = typeof rawMessage === 'string' ? rawMessage.trim() : '';

  if (!sanitizedMessage || sanitizedMessage.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      success: false,
      error: 'Invalid chat input',
      message: `Please provide a non-empty message up to ${MAX_MESSAGE_LENGTH} characters.`,
      code: 'INVALID_CHAT_INPUT'
    });
  }

  const reportContext = req.body?.reportContext;
  if (!hasValidReportContext(reportContext)) {
    return res.status(400).json({
      success: false,
      error: 'Missing report context',
      message: 'A valid medical report context is required to start chat.',
      code: 'MISSING_REPORT_CONTEXT'
    });
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey || !validateApiKey()) {
    return res.status(500).json({
      success: false,
      error: 'AI configuration error',
      message: 'Google Gemini API key is invalid or not configured. Please check the server configuration.',
      code: 'AI_CONFIG_ERROR'
    });
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let clientClosed = false;
  let streamFinished = false;

  const markClosed = () => {
    if (!streamFinished) {
      clientClosed = true;
    }
  };

  req.on('aborted', markClosed);
  res.on('close', () => {
    if (!res.writableFinished && !streamFinished) {
      clientClosed = true;
    }
  });

  const writeEvent = (payload) => {
    if (clientClosed || res.writableEnded || res.destroyed) {
      return false;
    }
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    return true;
  };

  try {
    const modelName = process.env.GEMINI_MODEL || (typeof getModelName === 'function' ? getModelName() : '') || 'gemini-2.5-flash';
    const activeLanguage = resolveLanguage(req.body?.language);
    const voiceMode = Boolean(req.body?.voiceMode);
    const systemInstruction = buildSystemInstruction(reportContext, activeLanguage, voiceMode);
    const contents = normalizeHistoryAndBuildContents(req.body?.history, sanitizedMessage);

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction,
      safetySettings: SAFETY_SETTINGS,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024
      }
    });

    const { firstChunkLatencyMs } = await consumeGeminiStream(model, contents, {
      shouldAbort: () => clientClosed || res.writableEnded || res.destroyed,
      onDelta: (chunkText) => {
        writeEvent({ type: 'delta', text: chunkText });
      }
    });

    if (firstChunkLatencyMs !== null) {
      try {
        recordValidationEvent({
          category: 'streaming_chat',
          passed: true,
          latencyMs: firstChunkLatencyMs,
          language: activeLanguage.code,
          detail: `SSE chat streamed in ${activeLanguage.code} (TTFT ${firstChunkLatencyMs} ms)`,
          source: 'chat'
        });
      } catch (_) {}
    }

    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      streamFinished = true;
      writeEvent({ type: 'done' });
      res.end();
    } else {
      streamFinished = true;
    }
  } catch (err) {
    console.error('[ChatController] Stream error:', err?.message || err);
    streamFinished = true;
    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      writeEvent({
        type: 'error',
        message: mapStreamErrorMessage(err)
      });
      res.end();
    }
  }
}
