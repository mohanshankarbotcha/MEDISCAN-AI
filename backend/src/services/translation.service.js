/**
 * translation.service.js — Gemini 2.5 Flash Structured JSON Re-Translation
 *
 * Provides fast post-analysis translation for POST /api/analyze/translate
 * without re-running OCR or the 7-agent pipeline.
 * Preserves all JSON keys, numeric values, units, INR amounts, risk_score,
 * condition_level, agent_traces, scrub_report, and extracted_metrics values.
 */

import { callGeminiJSON } from './gemini.service.js';
import { resolveLanguage } from '../config/languages.js';

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Extracts only the human-readable fields that should be translated by Gemini,
 * keeping all invariant metadata, traces, scores, and metric bounds out of LLM scope.
 *
 * @param {object} analysisResult
 * @returns {{
 *   detected_condition: string,
 *   clinical_explanation: string,
 *   recommended_guidance: string,
 *   estimated_cost: string,
 *   detection_reasoning: string,
 *   doctor_questions: string[],
 *   metric_labels: string[]
 * }}
 */
export function extractTranslatableFields(analysisResult) {
  const metrics =
    analysisResult?.extracted_metrics && typeof analysisResult.extracted_metrics === 'object'
      ? analysisResult.extracted_metrics
      : {};

  return {
    detected_condition: isNonEmptyString(analysisResult?.detected_condition)
      ? analysisResult.detected_condition
      : '',
    clinical_explanation: isNonEmptyString(analysisResult?.clinical_explanation)
      ? analysisResult.clinical_explanation
      : '',
    recommended_guidance: isNonEmptyString(analysisResult?.recommended_guidance)
      ? analysisResult.recommended_guidance
      : '',
    estimated_cost: isNonEmptyString(analysisResult?.estimated_cost)
      ? analysisResult.estimated_cost
      : '',
    detection_reasoning: isNonEmptyString(analysisResult?.detection_reasoning)
      ? analysisResult.detection_reasoning
      : '',
    doctor_questions: Array.isArray(analysisResult?.doctor_questions)
      ? analysisResult.doctor_questions.map((q) => String(q ?? ''))
      : [],
    metric_labels: Object.keys(metrics)
  };
}

/**
 * Builds the system and user prompts for Gemini 2.5 Flash structured JSON translation.
 *
 * @param {ReturnType<typeof extractTranslatableFields>} translatableFields
 * @param {{ code: string, name: string, nativeLabel: string }} targetLanguage
 * @returns {{ systemPrompt: string, userPrompt: string }}
 */
export function buildTranslationPrompts(translatableFields, targetLanguage) {
  const language = resolveLanguage(targetLanguage);

  const systemPrompt = `You are a clinical medical translator for MediScan AI.
Translate the provided structured JSON patient report fields into natural, compassionate, everyday ${language.name} (${language.nativeLabel}) suitable for a patient or caregiver with no medical background.

STRICT RULES:
1. Respond with valid raw JSON only matching the exact input schema keys.
2. Keep all JSON keys strictly in English: "detected_condition", "clinical_explanation", "recommended_guidance", "estimated_cost", "detection_reasoning", "doctor_questions", "metric_labels".
3. Keep all numbers in ASCII digits (0-9), lab units (mg/dL, g/dL, mmol/L, fL, U/L, %), clinical abbreviations (e.g., HbA1c, FBS, CBC, TSH, LDL), and "INR" currency markers/amounts exact.
4. Preserve the exact array length and order of "doctor_questions" (${translatableFields.doctor_questions.length} items) and "metric_labels" (${translatableFields.metric_labels.length} items).
5. For "metric_labels", translate each biomarker label into ${language.name} (${language.nativeLabel}) while keeping the clinical abbreviation or English name in parentheses (e.g., "హీమోగ్లోబిన్ (Hb)").`;

  const userPrompt = `TARGET OUTPUT LANGUAGE: ${language.name} (${language.nativeLabel})

Translate the values in this JSON object into ${language.name} (${language.nativeLabel}) while keeping all numbers, units, INR amounts, clinical abbreviations, and JSON keys exact:

${JSON.stringify(translatableFields, null, 2)}`;

  return { systemPrompt, userPrompt };
}

/**
 * Checks that a translated estimated_cost string still preserves currency marker
 * and numeric values from the original estimated_cost.
 *
 * @param {string} originalCost
 * @param {string} translatedCost
 * @returns {boolean}
 */
export function preservesCostInvariants(originalCost, translatedCost) {
  if (!isNonEmptyString(translatedCost)) return false;

  const origLower = (originalCost || '').toLowerCase();
  const transLower = translatedCost.toLowerCase();
  const origHasCurrency = origLower.includes('inr') || (originalCost || '').includes('₹');
  if (origHasCurrency && !transLower.includes('inr') && !translatedCost.includes('₹')) {
    return false;
  }

  const origNumbers = (originalCost || '').match(/\d[\d,]*(?:\.\d+)?/g) || [];
  for (const numToken of origNumbers) {
    const normalized = numToken.replace(/,/g, '');
    const transDigitsOnly = translatedCost.replace(/,/g, '');
    if (!transDigitsOnly.includes(normalized)) {
      return false;
    }
  }
  return true;
}

/**
 * Merges Gemini-translated human-readable fields back onto the original
 * analysisResult while guaranteeing all invariant clinical data stays untouched.
 *
 * @param {object} originalResult
 * @param {object} translatedFields
 * @param {{ code: string, name: string, nativeLabel: string } | string} targetLanguage
 * @returns {object}
 */
export function mergeTranslatedFields(originalResult, translatedFields = {}, targetLanguage) {
  const language = resolveLanguage(targetLanguage);
  const safeTranslated =
    translatedFields && typeof translatedFields === 'object' ? translatedFields : {};

  const merged = {
    ...originalResult,
    language: language.code,
    translatedAt: new Date().toISOString()
  };

  if (isNonEmptyString(safeTranslated.detected_condition)) {
    merged.detected_condition = safeTranslated.detected_condition.trim();
  }
  if (isNonEmptyString(safeTranslated.clinical_explanation)) {
    merged.clinical_explanation = safeTranslated.clinical_explanation.trim();
  }
  if (isNonEmptyString(safeTranslated.recommended_guidance)) {
    merged.recommended_guidance = safeTranslated.recommended_guidance.trim();
  }
  if (isNonEmptyString(safeTranslated.detection_reasoning)) {
    merged.detection_reasoning = safeTranslated.detection_reasoning.trim();
  }
  if (
    isNonEmptyString(safeTranslated.estimated_cost) &&
    preservesCostInvariants(originalResult.estimated_cost, safeTranslated.estimated_cost)
  ) {
    merged.estimated_cost = safeTranslated.estimated_cost.trim();
  }

  if (Array.isArray(originalResult.doctor_questions)) {
    const incomingQuestions = Array.isArray(safeTranslated.doctor_questions)
      ? safeTranslated.doctor_questions
      : [];
    merged.doctor_questions = originalResult.doctor_questions.map((origQuestion, idx) => {
      const candidate = incomingQuestions[idx];
      return isNonEmptyString(candidate) ? candidate.trim() : origQuestion;
    });
  }

  if (
    originalResult.extracted_metrics &&
    typeof originalResult.extracted_metrics === 'object' &&
    !Array.isArray(originalResult.extracted_metrics)
  ) {
    const entries = Object.entries(originalResult.extracted_metrics);
    const incomingLabels = Array.isArray(safeTranslated.metric_labels)
      ? safeTranslated.metric_labels
      : [];
    const rebuiltMetrics = {};

    entries.forEach(([origKey, origValue], idx) => {
      const candidateLabel = incomingLabels[idx];
      let targetKey = isNonEmptyString(candidateLabel) ? candidateLabel.trim() : origKey;
      if (Object.prototype.hasOwnProperty.call(rebuiltMetrics, targetKey)) {
        targetKey = Object.prototype.hasOwnProperty.call(rebuiltMetrics, origKey)
          ? `${targetKey} (${origKey})`
          : origKey;
      }
      // Strictly preserve original metric value string (number, unit, ⚠, [Normal: ...])
      rebuiltMetrics[targetKey] = origValue;
    });

    merged.extracted_metrics = rebuiltMetrics;
  }

  return merged;
}

/**
 * Verifies that all strictly invariant fields between original and translated
 * analysis results match 100%.
 *
 * @param {object} original
 * @param {object} translated
 * @returns {{ valid: boolean, mismatches: string[] }}
 */
export function verifyInvariantsPreserved(original, translated) {
  const mismatches = [];

  if (original?.risk_score !== translated?.risk_score) {
    mismatches.push('risk_score');
  }
  if (original?.condition_level !== translated?.condition_level) {
    mismatches.push('condition_level');
  }
  if (JSON.stringify(original?.cost_breakdown) !== JSON.stringify(translated?.cost_breakdown)) {
    mismatches.push('cost_breakdown');
  }
  if (JSON.stringify(original?.agent_traces) !== JSON.stringify(translated?.agent_traces)) {
    mismatches.push('agent_traces');
  }
  if (JSON.stringify(original?.scrub_report) !== JSON.stringify(translated?.scrub_report)) {
    mismatches.push('scrub_report');
  }

  const origMetricValues = Object.values(original?.extracted_metrics || {});
  const transMetricValues = Object.values(translated?.extracted_metrics || {});
  if (JSON.stringify(origMetricValues) !== JSON.stringify(transMetricValues)) {
    mismatches.push('extracted_metrics_values');
  }

  return { valid: mismatches.length === 0, mismatches };
}

/**
 * Translates an existing analysisResult into targetLanguage using Gemini 2.5 Flash.
 * Returns immediately with zero LLM calls when targetLanguage matches current language.
 *
 * @param {object} analysisResult - Existing structured dashboard JSON
 * @param {string | { code?: string }} targetLanguage - Target language code or object
 * @param {{ generateJSON?: Function }} [options] - Optional overrides (e.g., for testing)
 * @returns {Promise<object>} - Updated analysisResult with `language` and `translatedAt`
 */
export async function translateAnalysisResult(analysisResult, targetLanguage, options = {}) {
  if (!analysisResult || typeof analysisResult !== 'object' || Array.isArray(analysisResult)) {
    const err = new Error('TRANSLATION_INVALID_INPUT: analysisResult must be a valid analysis object.');
    err.code = 'INVALID_ANALYSIS_RESULT';
    err.status = 400;
    throw err;
  }

  const resolvedTarget = resolveLanguage(targetLanguage);
  const resolvedCurrent = resolveLanguage(analysisResult.language || 'en');

  // Zero-LLM fast path when already in the target language
  if (resolvedTarget.code === resolvedCurrent.code) {
    return {
      ...analysisResult,
      language: resolvedTarget.code,
      translatedAt: analysisResult.translatedAt || new Date().toISOString()
    };
  }

  const translatableFields = extractTranslatableFields(analysisResult);
  const { systemPrompt, userPrompt } = buildTranslationPrompts(translatableFields, resolvedTarget);
  const generateJSON = typeof options.generateJSON === 'function' ? options.generateJSON : callGeminiJSON;

  const translatedPayload = await generateJSON(systemPrompt, userPrompt, {
    maxOutputTokens: 2048,
    temperature: 0.1
  });

  return mergeTranslatedFields(analysisResult, translatedPayload, resolvedTarget);
}
