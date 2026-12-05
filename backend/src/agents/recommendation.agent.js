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

  async recommend(analysisResult, riskResult, reportType) {
    console.log(`[${this.agentId}] Generating recommendations for risk level: ${riskResult.condition_level}`);
    const recommendedGuidance = this._validateGuidance(analysisResult.recommended_guidance, riskResult.condition_level, reportType);
    const estimatedCost = this._validateCost(analysisResult.estimated_cost, reportType);
    const doctorQuestions = this._validateDoctorQuestions(analysisResult.doctor_questions, analysisResult, reportType);
    const costBreakdown = this._validateCostBreakdown(analysisResult.cost_breakdown, reportType);
    console.log(`[${this.agentId}] Recommendations finalized`);
    return {
      recommended_guidance: recommendedGuidance,
      estimated_cost: estimatedCost,
      doctor_questions: doctorQuestions,
      cost_breakdown: costBreakdown
    };
  }

  _validateDoctorQuestions(questions, analysisResult, reportType) {
    if (Array.isArray(questions)) {
      const cleaned = questions
        .filter(q => typeof q === 'string' && q.trim().length >= 10)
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
    if (!guidance || typeof guidance !== 'string' || guidance.includes('Not determined') || guidance.trim().length < 20) {
      const urgency = conditionLevel === 'High' ? 'See a doctor urgently within 24-48 hours.' : conditionLevel === 'Medium' ? 'Schedule a doctor appointment within 1-2 weeks.' : 'Monitor your health and follow up with your doctor in 4-6 weeks.';
      return `${urgency} Follow a balanced diet, stay hydrated, exercise moderately, and take all prescribed medications as directed.`;
    }
    return guidance;
  }

  _validateCost(cost, reportType) {
    if (!cost || typeof cost !== 'string' || cost.includes('Not determined') || cost.trim().length < 10 || !cost.toLowerCase().includes('inr')) {
      const reportKey = Object.keys(this.costFallbacks).find(k => reportType.toLowerCase().includes(k.toLowerCase())) || 'General';
      return this.costFallbacks[reportKey];
    }
    return cost;
  }
}
