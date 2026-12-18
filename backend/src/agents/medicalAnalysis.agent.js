/**
 * MEDICAL ANALYSIS AGENT — Midiscanai Multi-Agent System
 *
 * Responsibility: Calls Google Gemini API with the scrubbed medical text
 * and returns the raw structured analysis. Uses the centralized
 * GeminiService for all API calls. Handles prompt construction,
 * response parsing, and validation.
 *
 * Provider: Google Gemini API (replaces OpenRouter)
 * Model: gemini-2.5-flash (configured via GEMINI_MODEL env var)
 *
 * Built by BMS
 */

import { callGeminiJSON, getModelName } from '../services/gemini.service.js';
import { resolveLanguage } from '../config/languages.js';

export class MedicalAnalysisAgent {

  constructor() {
    this.agentId = 'MEDICAL_ANALYSIS';
  }

  async analyze(scrubbedText, reportType, languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    console.log(`[${this.agentId}] Calling Google Gemini — model: ${getModelName()} — language: ${language.code}`);
    const systemPrompt = this._buildSystemPrompt(language);
    const userPrompt = this._buildUserPrompt(scrubbedText, reportType, language);
    const result = await callGeminiJSON(systemPrompt, userPrompt);
    console.log(`[${this.agentId}] Gemini analysis complete — condition: ${result.detected_condition}`);
    return result;
  }

  _buildLanguageDirective(languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    if (language.code === 'en') {
      return `TARGET OUTPUT LANGUAGE: English (English)
Write all human-readable text fields ("detected_condition", "clinical_explanation", "recommended_guidance", "estimated_cost", "detection_reasoning", "doctor_questions") in natural, compassionate, everyday English suitable for a patient or family member with no medical background. Keep all JSON keys, numbers, units (mg/dL, g/dL, %, etc.), INR currency values, "risk_score", and "condition_level" ("Low" | "Medium" | "High") exact.`;
    }

    return `TARGET OUTPUT LANGUAGE: ${language.name} (${language.nativeLabel})
Write ALL human-readable text fields ("detected_condition", "clinical_explanation", "recommended_guidance", "estimated_cost" explanatory text, "detection_reasoning", "doctor_questions", and the display label keys of "extracted_metrics") in natural, compassionate, everyday ${language.name} (${language.nativeLabel}) suitable for a patient or family member with no medical background.
STRICT INVARIANT RULES (NEVER TRANSLATE):
- Keep ALL JSON object keys strictly in English ("detected_condition", "risk_score", "condition_level", "clinical_explanation", "recommended_guidance", "estimated_cost", "extracted_metrics", "detection_reasoning", "doctor_questions", "cost_breakdown", "consultation", "confirmatory_tests", "follow_up_care").
- Keep "risk_score" as an integer 0 to 100 and "condition_level" strictly as "Low", "Medium", or "High" in English.
- Keep all numbers in ASCII digits (0-9), lab units (mg/dL, g/dL, mmol/L, fL, U/L, %), clinical abbreviations in parentheses (e.g., HbA1c, FBS, CBC, LDL, TSH), and INR currency codes/amounts ("INR 800", "INR 2,500") in English.
- For "extracted_metrics": localize each metric key with its clinical English abbreviation in parentheses, and keep EVERY metric value strictly in the exact English parseable format: "[optional ⚠ ]<number> <unit> [Normal: <range or Below/Above bound>]" (e.g., "⚠ 8.2 g/dL [Normal: 12.0-16.0 g/dL]"). Never translate "Normal:", "Below", "Above", or lab units inside metric values.`;
  }

  _buildSystemPrompt(languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    const langInstruction = this._buildLanguageDirective(language);
    return `You are MediScan AI, a professional clinical medical report analysis agent built by BMS. Analyze medical reports and return results in simple clear patient-friendly language. Maximum 2 sentences per text field. Write like a doctor explaining to a patient — not academic language. Every field must contain real specific information from the report. Respond with raw JSON only — no markdown, no code fences, no extra text. The first character of your response must be { and the last must be }.

${langInstruction}`;
  }

  _buildUserPrompt(text, reportType, languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    const langInstruction = this._buildLanguageDirective(language);
    const localizedNote = language.code === 'en'
      ? ''
      : `\nWrite human-readable descriptions in ${language.name} (${language.nativeLabel}) while strictly keeping JSON keys, numbers, units, INR amounts, "condition_level", and "[Normal: ...]" bounds in English.\n`;

    return `Analyze this medical report classified as: ${reportType}

${langInstruction}
${localizedNote}
Return a raw JSON object with these keys:

"detected_condition" — condition name plus the single most important abnormal value. Max 15 words. Example: "Iron Deficiency Anemia — Hemoglobin 8.2 g/dL (Normal: 12-16 g/dL)" (localized condition name with clinical abbreviation/value preserved if non-English). Never just the condition name alone.

"risk_score" — integer 0 to 100 based on how far values deviate from normal ranges. 0-30 mild or none, 31-70 moderate needs doctor, 71-100 severe needs urgent care.

"condition_level" — exactly "Low" if 0-30, exactly "Medium" if 31-70, exactly "High" if 71-100. Must match risk_score. Keep strictly in English.

"clinical_explanation" — maximum 2 sentences in ${language.name} (${language.nativeLabel}). Sentence 1: which value is abnormal and by how much. Sentence 2: what this means for the patient in plain words. No medical jargon.

"recommended_guidance" — maximum 2 sentences in ${language.name} (${language.nativeLabel}). Sentence 1: most important single action the patient must take right now with specialist type and urgency. Sentence 2: one specific lifestyle or dietary change relevant to this condition.

"estimated_cost" — specific INR cost range for this exact condition in ${language.name} (${language.nativeLabel}), keeping the ASCII text "INR" and ASCII numeric amounts exact. Include consultation, tests, and medication estimate. Never write "Not determined". Example: "INR 800 to INR 2,500 covering specialist consultation, repeat blood tests, and prescribed supplements."

"extracted_metrics" — JSON object where each key is a clean human-readable metric name in ${language.name} (${language.nativeLabel}) with the clinical English abbreviation in parentheses when non-English, and each value is strictly formatted in English as the measured result plus normal range in brackets. Mark abnormal values with ⚠ prefix. Example value: "⚠ 8.2 g/dL [Normal: 12.0-16.0 g/dL]".

"detection_reasoning" — maximum 2 sentences in ${language.name} (${language.nativeLabel}). Sentence 1: exact metric values that triggered this diagnosis. Sentence 2: why those values point to this condition and not something else.

"doctor_questions" — JSON array of 3 to 4 concise, plain-language questions in ${language.name} (${language.nativeLabel}) the patient should ask their doctor based on the specific abnormal values in this report.

"cost_breakdown" — JSON object with 3 short INR range strings keeping keys and "INR" amounts in English: { "consultation": "INR ...", "confirmatory_tests": "INR ...", "follow_up_care": "INR ..." }.

Medical report text:
${text}`;
  }
}
