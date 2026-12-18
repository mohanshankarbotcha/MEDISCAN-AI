/**
 * RECOMMENDATION AGENT — Midiscanai Multi-Agent System
 *
 * Responsibility: Reviews the medical analysis and risk assessment results
 * and generates or validates patient-friendly recommended guidance and
 * estimated cost. Ensures recommendations are specific, actionable, and
 * relevant to the detected condition and risk level. Also validates that
 * estimated_cost always contains a real INR range and never returns
 * "Not determined" placeholders.
 *
 * Built by BMS
 */

import { callGeminiJSON, validateApiKey } from '../services/gemini.service.js';
import { resolveLanguage } from '../config/languages.js';

export class RecommendationAgent {

  constructor() {
    this.agentId = 'RECOMMENDATION';
    this.costFallbacks = {
      'Blood': 'INR 500 to INR 2,000 for follow-up blood tests, specialist consultation, and prescribed supplements.',
      'Diabetes': 'INR 1,200 to INR 4,000 for endocrinologist consultation, HbA1c test, glucose monitoring kit, and initial medication.',
      'Kidney': 'INR 1,500 to INR 5,000 for nephrologist consultation, urine and serum tests, and dietary management.',
      'Liver': 'INR 1,000 to INR 3,500 for hepatologist consultation, liver panel repeat tests, and prescribed medication.',
      'Thyroid': 'INR 800 to INR 2,500 for endocrinologist consultation, TSH follow-up test, and thyroid medication if prescribed.',
      'Cardiac': 'INR 2,000 to INR 8,000 for cardiologist consultation, ECG, echocardiogram, and cardiac medication.',
      'Lipid': 'INR 800 to INR 2,500 for physician consultation, lipid profile repeat test, and statin medication if prescribed.',
      'General': 'INR 500 to INR 2,000 for physician consultation and follow-up tests based on findings.'
    };
  }

  async recommend(analysisResult = {}, riskResult = {}, reportType = 'General', languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    console.log(`[${this.agentId}] Generating recommendations for risk level: ${riskResult.condition_level} (language: ${language.code})`);

    let sourceAnalysis = analysisResult || {};
    const needsGuidance = !this._hasValidGuidance(sourceAnalysis.recommended_guidance);
    const needsCost = !this._hasValidCost(sourceAnalysis.estimated_cost);
    const needsQuestions = !this._hasValidDoctorQuestions(sourceAnalysis.doctor_questions);

    if (language.code !== 'en' && (needsGuidance || needsCost || needsQuestions) && validateApiKey()) {
      try {
        const localized = await callGeminiJSON(
          this._buildSystemPrompt(language),
          this._buildUserPrompt(sourceAnalysis, riskResult, reportType, language),
          { maxOutputTokens: 1024, temperature: 0.1 }
        );
        sourceAnalysis = {
          ...sourceAnalysis,
          recommended_guidance: needsGuidance ? localized.recommended_guidance : sourceAnalysis.recommended_guidance,
          estimated_cost: needsCost ? localized.estimated_cost : sourceAnalysis.estimated_cost,
          doctor_questions: needsQuestions ? localized.doctor_questions : sourceAnalysis.doctor_questions,
          cost_breakdown: sourceAnalysis.cost_breakdown || localized.cost_breakdown
        };
      } catch (err) {
        console.warn(`[${this.agentId}] Localized fallback generation skipped (${err.message}); using deterministic fallback.`);
      }
    }

    const recommendedGuidance = this._validateGuidance(sourceAnalysis.recommended_guidance, riskResult.condition_level, reportType);
    const estimatedCost = this._validateCost(sourceAnalysis.estimated_cost, reportType);
    const doctorQuestions = this._validateDoctorQuestions(sourceAnalysis.doctor_questions, sourceAnalysis, reportType);
    const costBreakdown = this._validateCostBreakdown(sourceAnalysis.cost_breakdown, reportType);
    console.log(`[${this.agentId}] Recommendations finalized`);
    return {
      recommended_guidance: recommendedGuidance,
      estimated_cost: estimatedCost,
      doctor_questions: doctorQuestions,
      cost_breakdown: costBreakdown
    };
  }

  _buildLanguageDirective(languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    if (language.code === 'en') {
      return `TARGET OUTPUT LANGUAGE: English (English)
Write "recommended_guidance", "estimated_cost", and "doctor_questions" in clear, compassionate, everyday English suitable for a patient or family member. Keep all JSON keys, INR currency amounts, numbers, and clinical abbreviations exact.`;
    }
    return `TARGET OUTPUT LANGUAGE: ${language.name} (${language.nativeLabel})
Write ALL human-readable text fields ("recommended_guidance", "estimated_cost" explanatory text, and "doctor_questions") in natural, compassionate, everyday ${language.name} (${language.nativeLabel}) suitable for a patient or family member with no medical background.
Keep all JSON keys ("recommended_guidance", "estimated_cost", "doctor_questions", "cost_breakdown", "consultation", "confirmatory_tests", "follow_up_care"), numbers in ASCII digits, "INR" currency amounts, clinical abbreviations (e.g., HbA1c, FBS, CBC), and "condition_level" ("Low" | "Medium" | "High") strictly in English.`;
  }

  _buildSystemPrompt(languageInput = 'en') {
    const directive = this._buildLanguageDirective(languageInput);
    return `You are the MediScan AI RecommendationAgent. Generate concise, actionable, patient-friendly next steps, doctor-visit questions, and realistic India INR cost estimates. Respond with raw JSON only.

${directive}`;
  }

  _buildUserPrompt(analysisResult = {}, riskResult = {}, reportType = 'General', languageInput = 'en') {
    const language = resolveLanguage(languageInput);
    const directive = this._buildLanguageDirective(language);
    return `Generate patient guidance for a ${reportType} report.
Detected Condition: ${analysisResult.detected_condition || 'Clinical finding'}
Risk Score: ${riskResult.risk_score ?? 0}/100
Condition Level: ${riskResult.condition_level || 'Low'}

${directive}

Return raw JSON with keys:
- "recommended_guidance" (max 2 sentences in ${language.name})
- "estimated_cost" (realistic INR range sentence in ${language.name}, keeping "INR" and ASCII amounts)
- "doctor_questions" (array of 3-4 concise questions in ${language.name})
- "cost_breakdown" ({ "consultation": "INR ...", "confirmatory_tests": "INR ...", "follow_up_care": "INR ..." })`;
  }

  _hasValidGuidance(guidance) {
    return typeof guidance === 'string' && !guidance.includes('Not determined') && guidance.trim().length >= 20;
  }

  _hasValidCost(cost) {
    if (typeof cost !== 'string' || cost.includes('Not determined') || cost.trim().length < 10) {
      return false;
    }
    const lower = cost.toLowerCase();
    return lower.includes('inr') || cost.includes('₹');
  }

  _hasValidDoctorQuestions(questions) {
    if (!Array.isArray(questions)) return false;
    const cleaned = questions.filter(q => typeof q === 'string' && q.trim().length >= 8);
    return cleaned.length >= 2;
  }

  _validateDoctorQuestions(questions, analysisResult, reportType) {
    if (Array.isArray(questions)) {
      const cleaned = questions
        .filter(q => typeof q === 'string' && q.trim().length >= 8)
        .map(q => q.trim())
        .slice(0, 4);
      if (cleaned.length >= 2) return cleaned;
    }

    const condition = analysisResult?.detected_condition || reportType || 'these findings';
    return [
      `Which specific values in this ${reportType || 'report'} require immediate follow-up versus routine monitoring?`,
      `What confirmatory lab tests should be repeated, and in how many weeks, to track ${condition}?`,
      `Are dietary adjustments sufficient on their own, or is targeted medication or supplementation recommended?`,
      `What warning symptoms should prompt an earlier follow-up visit before my next scheduled appointment?`
    ];
  }

  _validateCostBreakdown(breakdown, reportType) {
    if (
      breakdown &&
      typeof breakdown === 'object' &&
      typeof breakdown.consultation === 'string' &&
      typeof breakdown.confirmatory_tests === 'string' &&
      typeof breakdown.follow_up_care === 'string'
    ) {
      return breakdown;
    }

    const lower = (reportType || '').toLowerCase();
    if (lower.includes('diabetes') || lower.includes('glucose')) {
      return {
        consultation: 'INR 500 – INR 1,500',
        confirmatory_tests: 'INR 450 – INR 1,200',
        follow_up_care: 'INR 400 – INR 1,300'
      };
    }
    if (lower.includes('blood') || lower.includes('cbc')) {
      return {
        consultation: 'INR 400 – INR 1,000',
        confirmatory_tests: 'INR 350 – INR 950',
        follow_up_care: 'INR 250 – INR 800'
      };
    }
    return {
      consultation: 'INR 400 – INR 1,200',
      confirmatory_tests: 'INR 350 – INR 1,000',
      follow_up_care: 'INR 300 – INR 900'
    };
  }

  _validateGuidance(guidance, conditionLevel, reportType) {
    if (!this._hasValidGuidance(guidance)) {
      const urgency = conditionLevel === 'High' ? 'See a doctor urgently within 24-48 hours.' : conditionLevel === 'Medium' ? 'Schedule a doctor appointment within 1-2 weeks.' : 'Monitor your health and follow up with your doctor in 4-6 weeks.';
      return `${urgency} Follow a balanced diet, stay hydrated, exercise moderately, and take all prescribed medications as directed.`;
    }
    return guidance;
  }

  _validateCost(cost, reportType) {
    if (!this._hasValidCost(cost)) {
      const safeType = reportType || '';
      const reportKey = Object.keys(this.costFallbacks).find(k => safeType.toLowerCase().includes(k.toLowerCase())) || 'General';
      return this.costFallbacks[reportKey];
    }
    return cost;
  }
}
