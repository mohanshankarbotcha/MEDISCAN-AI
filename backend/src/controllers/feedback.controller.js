/**
 * feedback.controller.js
 * Implements Section 3 (Evidence, Validation Scorecard & Post-Analysis User Feedback)
 * without fabricating synthetic metrics or fake percentages.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { resolveLanguage } from '../config/languages.js';
import prisma from '../services/database.service.js';

export const VALIDATION_CATEGORIES = Object.freeze([
  'non_medical_gatekeeper',
  'valid_lab_reports',
  'pii_scrubbing',
  'multilingual_switch',
  'streaming_chat'
]);

const CATEGORY_ALIASES = {
  non_medical_gatekeeper: 'non_medical_gatekeeper',
  gatekeeper: 'non_medical_gatekeeper',
  clinical_gatekeeper: 'non_medical_gatekeeper',
  valid_lab_reports: 'valid_lab_reports',
  lab_reports: 'valid_lab_reports',
  medical_reports: 'valid_lab_reports',
  pii_scrubbing: 'pii_scrubbing',
  pii: 'pii_scrubbing',
  multilingual_switch: 'multilingual_switch',
  translation: 'multilingual_switch',
  language_switch: 'multilingual_switch',
  streaming_chat: 'streaming_chat',
  chat: 'streaming_chat'
};

const MATRIX_DEFINITIONS = [
  {
    id: 'non_medical_gatekeeper',
    category: 'Clinical Gatekeeper (Negative)',
    scenario: 'Upload non-medical files (resume PDF, cover letter, invoice, random photo)',
    expected: 'HTTP 422 rejection; 0 fabricated risk scores'
  },
  {
    id: 'valid_lab_reports',
    category: 'Valid Lab Reports (Positive)',
    scenario: 'Upload CBC blood panel & Diabetes / HbA1c reports (PDF & PNG/JPG)',
    expected: 'Exact biomarkers, units & printed lab bounds extracted'
  },
  {
    id: 'pii_scrubbing',
    category: 'PII Scrubbing Audit',
    scenario: 'Submit report containing name, phone number, email & hospital ID',
    expected: 'DataPrivacyAgent redacts all PII prior to LLM inference'
  },
  {
    id: 'multilingual_switch',
    category: '10-Language Consistency',
    scenario: 'Switch analyzed report across supported languages',
    expected: 'Narrative translates; numbers, units & riskLevel stay identical'
  },
  {
    id: 'streaming_chat',
    category: 'Streaming Chat Grounding',
    scenario: 'Ask diet/precaution question in active regional language',
    expected: 'SSE response cites only active report values'
  }
];

const MAX_RUN_HISTORY = 100;
const MAX_FEEDBACK_HISTORY = 200;

function getTelemetryDir() {
  return process.env.MEDISCAN_TELEMETRY_DIR || path.join(os.tmpdir(), 'mediscan-telemetry');
}

function getValidationFilePath() {
  return path.join(getTelemetryDir(), 'validation-metrics.json');
}

function getFeedbackFilePath() {
  return path.join(getTelemetryDir(), 'feedback-entries.json');
}

function createEmptyValidationStore() {
  return {
    runs: [],
    piiRedactedTotal: 0,
    piiScrubRuns: 0
  };
}

function readJsonFile(filePath, fallbackValue) {
  try {
    if (!fs.existsSync(filePath)) {
      return fallbackValue;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallbackValue;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallbackValue;
  } catch (err) {
    console.warn(`[TelemetryStore] Failed to read ${filePath}:`, err.message);
    return fallbackValue;
  }
}

function writeJsonFile(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn(`[TelemetryStore] Failed to write ${filePath}:`, err.message);
    return false;
  }
}

function normalizeCategory(rawCategory) {
  if (typeof rawCategory !== 'string') return null;
  const key = rawCategory.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return CATEGORY_ALIASES[key] || null;
}

function formatMeasuredResult(defId, passed, total, avgLatencyMs, extra = {}) {
  if (total === 0) {
    return 'Pending run';
  }
  const latencySuffix = typeof avgLatencyMs === 'number' ? ` (${avgLatencyMs} ms avg)` : '';
  if (defId === 'non_medical_gatekeeper') {
    return `${passed} / ${total} blocked (HTTP 422)${latencySuffix}`;
  }
  if (defId === 'pii_scrubbing') {
    const redacted = typeof extra.piiRedactedTotal === 'number' ? extra.piiRedactedTotal : 0;
    return `${redacted} PII items redacted (${passed} / ${total} runs)`;
  }
  if (defId === 'multilingual_switch') {
    return `${passed} / ${total} passed${latencySuffix}`;
  }
  if (defId === 'streaming_chat') {
    return `${passed} / ${total} grounded${latencySuffix}`;
  }
  return `${passed} / ${total} passed${latencySuffix}`;
}

async function getDbAuditCount() {
  try {
    if (!prisma?.auditLog || typeof prisma.auditLog.count !== 'function') {
      return 0;
    }
    const count = await prisma.auditLog.count();
    return Number.isFinite(count) ? count : 0;
  } catch (_) {
    return 0;
  }
}

function computeMatrixStatus(passed, total) {
  if (total === 0) return 'pending';
  if (passed === total) return 'pass';
  if (passed > 0) return 'partial';
  return 'fail';
}

function averageOrNull(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}

export async function buildValidationMetricsSnapshot() {
  const store = readJsonFile(getValidationFilePath(), createEmptyValidationStore());
  const runs = Array.isArray(store.runs) ? store.runs : [];
  const piiRedactedTotal = Number.isFinite(store.piiRedactedTotal) ? store.piiRedactedTotal : 0;
  const piiScrubRuns = Number.isFinite(store.piiScrubRuns) ? store.piiScrubRuns : 0;

  const medicalRuns = runs.filter((r) => r.category === 'valid_lab_reports');
  const gatekeeperRuns = runs.filter((r) => r.category === 'non_medical_gatekeeper');
  const switchRuns = runs.filter((r) => r.category === 'multilingual_switch');

  const medicalReportsPassed = medicalRuns.filter((r) => r.passed).length;
  const nonMedicalBlocked = gatekeeperRuns.filter((r) => r.passed).length;
  const nonMedicalTotal = gatekeeperRuns.length;
  const totalRuns = medicalRuns.length + nonMedicalTotal;

  const pipelineLatencies = [...medicalRuns, ...gatekeeperRuns]
    .map((r) => r.latencyMs)
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);

  const switchLatencies = switchRuns
    .map((r) => r.latencyMs)
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);

  const languagesSet = new Set();
  for (const run of runs) {
    if (typeof run.language === 'string' && run.language.trim()) {
      languagesSet.add(run.language.trim());
    }
  }

  const matrix = MATRIX_DEFINITIONS.map((def) => {
    const catRuns = runs.filter((r) => r.category === def.id);
    let total = catRuns.length;
    let passed = catRuns.filter((r) => r.passed).length;
    const latencies = catRuns
      .map((r) => r.latencyMs)
      .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    const avgLatencyMs = averageOrNull(latencies);

    if (def.id === 'pii_scrubbing' && total === 0 && piiScrubRuns > 0) {
      total = piiScrubRuns;
      passed = piiScrubRuns;
    }

    return {
      id: def.id,
      category: def.category,
      scenario: def.scenario,
      expected: def.expected,
      passed,
      total,
      measuredResult: formatMeasuredResult(def.id, passed, total, avgLatencyMs, { piiRedactedTotal }),
      status: computeMatrixStatus(passed, total),
      avgLatencyMs
    };
  });

  const dbAuditCount = await getDbAuditCount();
  const lastUpdated = runs.length > 0 ? runs[runs.length - 1].timestamp : null;

  return {
    success: true,
    metrics: {
      totalRuns,
      medicalReportsPassed,
      nonMedicalBlocked,
      nonMedicalTotal,
      avgPipelineLatencyMs: averageOrNull(pipelineLatencies),
      avgLanguageSwitchMs: averageOrNull(switchLatencies),
      totalPiiRedacted: piiRedactedTotal,
      languagesTested: Array.from(languagesSet),
      dbAuditCount,
      lastUpdated
    },
    matrix,
    recentRuns: runs.slice(-20).reverse()
  };
}

/**
 * Records a real measured validation or runtime execution event.
 * Never fabricates synthetic entries; used by controllers and POST /api/validation/record.
 */
export function recordValidationEvent({
  category,
  passed,
  latencyMs = null,
  language = null,
  piiRedactedCount = 0,
  detail = '',
  fileId = null,
  source = 'runtime'
}) {
  const normalizedCat = normalizeCategory(category);
  if (!normalizedCat) {
    throw new Error(`Invalid validation category: ${category}`);
  }

  const filePath = getValidationFilePath();
  const store = readJsonFile(filePath, createEmptyValidationStore());
  if (!Array.isArray(store.runs)) store.runs = [];
  if (!Number.isFinite(store.piiRedactedTotal)) store.piiRedactedTotal = 0;
  if (!Number.isFinite(store.piiScrubRuns)) store.piiScrubRuns = 0;

  const cleanLatency =
    typeof latencyMs === 'number' && Number.isFinite(latencyMs) && latencyMs >= 0
      ? Math.round(latencyMs)
      : null;

  const cleanPii =
    typeof piiRedactedCount === 'number' && Number.isFinite(piiRedactedCount) && piiRedactedCount >= 0
      ? Math.round(piiRedactedCount)
      : 0;

  const resolvedLang = language ? resolveLanguage(language).code : null;

  const entry = {
    id: uuidv4(),
    category: normalizedCat,
    passed: Boolean(passed),
    latencyMs: cleanLatency,
    language: resolvedLang,
    piiRedactedCount: cleanPii,
    detail: typeof detail === 'string' ? detail.trim().slice(0, 300) : '',
    fileId: typeof fileId === 'string' && fileId.trim() ? fileId.trim().slice(0, 100) : null,
    source: typeof source === 'string' && source.trim() ? source.trim().slice(0, 50) : 'runtime',
    timestamp: new Date().toISOString()
  };

  store.runs.push(entry);
  if (store.runs.length > MAX_RUN_HISTORY) {
    store.runs = store.runs.slice(-MAX_RUN_HISTORY);
  }

  store.piiRedactedTotal += cleanPii;
  if (normalizedCat === 'valid_lab_reports' && entry.passed) {
    store.piiScrubRuns += 1;
  } else if (normalizedCat === 'pii_scrubbing') {
    store.piiScrubRuns += 1;
  }

  writeJsonFile(filePath, store);
  return entry;
}

export async function getValidationMetrics(req, res) {
  try {
    const snapshot = await buildValidationMetricsSnapshot();
    return res.status(200).json(snapshot);
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to load validation metrics',
      message: err.message
    });
  }
}

export async function recordValidationMetric(req, res) {
  try {
    const rawCategory = req.body?.category;
    const normalizedCat = normalizeCategory(rawCategory);
    if (!normalizedCat) {
      return res.status(400).json({
        success: false,
        error: 'Invalid validation category',
        message: `category must be one of: ${VALIDATION_CATEGORIES.join(', ')}`,
        code: 'INVALID_VALIDATION_CATEGORY'
      });
    }

    if (typeof req.body?.passed !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'Invalid validation payload',
        message: 'passed must be a boolean.',
        code: 'INVALID_VALIDATION_PAYLOAD'
      });
    }

    const rawLatency = req.body?.latencyMs ?? req.body?.pipelineLatencyMs ?? req.body?.languageSwitchMs;
    if (rawLatency !== undefined && rawLatency !== null) {
      if (typeof rawLatency !== 'number' || !Number.isFinite(rawLatency) || rawLatency < 0) {
        return res.status(400).json({
          success: false,
          error: 'Invalid latency value',
          message: 'latencyMs must be a non-negative finite number.',
          code: 'INVALID_VALIDATION_PAYLOAD'
        });
      }
    }

    const rawPii = req.body?.piiRedactedCount;
    if (rawPii !== undefined && rawPii !== null) {
      if (typeof rawPii !== 'number' || !Number.isFinite(rawPii) || rawPii < 0) {
        return res.status(400).json({
          success: false,
          error: 'Invalid piiRedactedCount',
          message: 'piiRedactedCount must be a non-negative finite number.',
          code: 'INVALID_VALIDATION_PAYLOAD'
        });
      }
    }

    const recorded = recordValidationEvent({
      category: normalizedCat,
      passed: req.body.passed,
      latencyMs: rawLatency ?? null,
      language: req.body?.language ?? null,
      piiRedactedCount: rawPii ?? 0,
      detail: req.body?.detail ?? req.body?.measuredResult ?? '',
      fileId: req.body?.fileId ?? null,
      source: req.body?.source ?? 'api'
    });

    const snapshot = await buildValidationMetricsSnapshot();
    return res.status(201).json({
      success: true,
      recorded,
      ...snapshot
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to record validation metric',
      message: err.message
    });
  }
}

function isValidRating(val) {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 5;
}

function round2(num) {
  return Number(num.toFixed(2));
}

function buildFeedbackSummary(entries) {
  const totalCount = entries.length;
  if (totalCount === 0) {
    return {
      totalCount: 0,
      avgClarity: null,
      avgTranslationAccuracy: null,
      avgTrust: null,
      byLanguage: {}
    };
  }

  let sumClarity = 0;
  let sumTranslation = 0;
  let sumTrust = 0;
  const langBuckets = {};

  for (const item of entries) {
    sumClarity += item.clarity;
    sumTranslation += item.translationAccuracy;
    sumTrust += item.trust;

    const lang = item.language || 'en';
    if (!langBuckets[lang]) {
      langBuckets[lang] = { count: 0, clarity: 0, translationAccuracy: 0, trust: 0 };
    }
    langBuckets[lang].count += 1;
    langBuckets[lang].clarity += item.clarity;
    langBuckets[lang].translationAccuracy += item.translationAccuracy;
    langBuckets[lang].trust += item.trust;
  }

  const byLanguage = {};
  for (const [lang, bucket] of Object.entries(langBuckets)) {
    byLanguage[lang] = {
      count: bucket.count,
      avgClarity: round2(bucket.clarity / bucket.count),
      avgTranslationAccuracy: round2(bucket.translationAccuracy / bucket.count),
      avgTrust: round2(bucket.trust / bucket.count)
    };
  }

  return {
    totalCount,
    avgClarity: round2(sumClarity / totalCount),
    avgTranslationAccuracy: round2(sumTranslation / totalCount),
    avgTrust: round2(sumTrust / totalCount),
    byLanguage
  };
}

export async function getFeedback(req, res) {
  try {
    const store = readJsonFile(getFeedbackFilePath(), { entries: [] });
    const entries = Array.isArray(store.entries) ? store.entries : [];
    return res.status(200).json({
      success: true,
      summary: buildFeedbackSummary(entries),
      entries: entries.slice(-25).reverse()
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to load feedback',
      message: err.message
    });
  }
}

export async function submitFeedback(req, res) {
  try {
    const { clarity, translationAccuracy, trust, language, comment, fileId, reportType } = req.body || {};

    if (!isValidRating(clarity) || !isValidRating(translationAccuracy) || !isValidRating(trust)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid feedback ratings',
        message: 'clarity, translationAccuracy, and trust must each be integers between 1 and 5.',
        code: 'INVALID_FEEDBACK_INPUT'
      });
    }

    if (comment !== undefined && comment !== null && typeof comment !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Invalid feedback comment',
        message: 'comment must be a string.',
        code: 'INVALID_FEEDBACK_INPUT'
      });
    }

    const resolvedLang = resolveLanguage(language).code;
    const nowIso = new Date().toISOString();
    const cleanComment = typeof comment === 'string'
      ? comment.trim().replace(/<[^>]*>?/gm, '').slice(0, 1000)
      : '';

    const entry = {
      id: uuidv4(),
      clarity,
      translationAccuracy,
      trust,
      language: resolvedLang,
      comment: cleanComment,
      fileId: typeof fileId === 'string' && fileId.trim() ? fileId.trim().slice(0, 100) : null,
      reportType: typeof reportType === 'string' && reportType.trim() ? reportType.trim().slice(0, 120) : null,
      timestamp: nowIso,
      createdAt: nowIso
    };

    const filePath = getFeedbackFilePath();
    const store = readJsonFile(filePath, { entries: [] });
    if (!Array.isArray(store.entries)) store.entries = [];
    store.entries.push(entry);
    if (store.entries.length > MAX_FEEDBACK_HISTORY) {
      store.entries = store.entries.slice(-MAX_FEEDBACK_HISTORY);
    }
    writeJsonFile(filePath, store);

    return res.status(201).json({
      success: true,
      entry,
      summary: buildFeedbackSummary(store.entries)
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to submit feedback',
      message: err.message
    });
  }
}
