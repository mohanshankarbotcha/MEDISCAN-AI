import { DEFAULT_USER_ID, type StoredReport } from '@/lib/db';
import { saveAnalyzedReport, type SaveReportInput } from '@/lib/reportStore';
import { normalizeBiomarkerValue } from '@/lib/unitNormalizer';

export const DEMO_PATIENT_LABEL = 'Synthetic Patient A';

export const DEMO_REPORT_IDS = [
  'demo-r1-2026-01',
  'demo-r1-2026-04',
  'demo-r1-2026-07',
] as const;

interface DemoBiomarkerSpec {
  name: string;
  value: number;
  unit: string;
  refMin: number;
  refMax: number;
  status: 'low' | 'normal' | 'high' | 'critical';
  plainNote: string;
}

function buildDemoBiomarker(spec: DemoBiomarkerSpec) {
  const normalized = normalizeBiomarkerValue(spec.name, spec.value, spec.unit);
  return {
    name: spec.name,
    displayName: spec.name,
    value: spec.value,
    unit: spec.unit,
    normalizedValue: normalized.normalizedValue,
    normalizedUnit: normalized.normalizedUnit,
    refMin: spec.refMin,
    refMax: spec.refMax,
    status: spec.status,
    plainNote: spec.plainNote,
  };
}

function buildDemoReportDefinitions(): SaveReportInput[] {
  const janExtractedMetrics: Record<string, string> = {
    'Fasting Glucose': '5.4 mmol/L [Normal: 3.9 - 5.5 mmol/L]',
    HbA1c: '5.6 % [Normal: Below 5.7 %]',
    Hemoglobin: '13.2 g/dL [Normal: 12.5 - 16.5 g/dL]',
    'Total Cholesterol': '192 mg/dL [Normal: 125 - 200 mg/dL]',
  };

  const aprExtractedMetrics: Record<string, string> = {
    'Fasting Glucose': '⚠ 128 mg/dL [Normal: 70 - 99 mg/dL]',
    HbA1c: '⚠ 6.3 % [Normal: Below 5.7 %]',
    Hemoglobin: '⚠ 12.1 g/dL [Normal: 12.5 - 16.5 g/dL]',
    'Total Cholesterol': '⚠ 218 mg/dL [Normal: 125 - 200 mg/dL]',
  };

  const julExtractedMetrics: Record<string, string> = {
    'Fasting Glucose': '⚠ 8.2 mmol/L [Normal: 3.9 - 5.5 mmol/L]',
    HbA1c: '⚠ 49 mmol/mol [Normal: Below 39 mmol/mol]',
    Hemoglobin: '12.8 g/dL [Normal: 12.5 - 16.5 g/dL]',
    'Total Cholesterol': '⚠ 205 mg/dL [Normal: 125 - 200 mg/dL]',
  };

  const janRawAnalysis: Record<string, unknown> = {
    success: true,
    isMedicalReport: true,
    isValidMedicalReport: true,
    fileId: DEMO_REPORT_IDS[0],
    report_type: 'Metabolic & CBC Baseline Panel',
    detected_condition: 'Healthy Baseline Metabolic Profile',
    risk_score: 18,
    condition_level: 'Low',
    clinical_explanation:
      'All four core markers—fasting glucose (reported in mmol/L), HbA1c, hemoglobin, and total cholesterol—are within standard adult reference ranges. This serves as a reliable baseline for future comparisons.',
    recommended_guidance:
      'Maintain regular aerobic activity (150 minutes per week) and balanced whole-food meals.\nRepeat preventive metabolic screening in 3 to 6 months to track long-term consistency.\nStay hydrated and preserve consistent sleep routines before future fasting labs.',
    estimated_cost: 'INR 800 – 1,500 (routine follow-up)',
    doctor_questions: [
      'How frequently should I repeat my fasting glucose and HbA1c panel?',
      'Are there any early lifestyle habits to protect my baseline cholesterol level?',
    ],
    extracted_metrics: janExtractedMetrics,
    detection_reasoning: 'Synthetic baseline report dated 2026-01-15 with mixed-unit lab reporting (glucose in mmol/L).',
    language: 'en',
  };

  const aprRawAnalysis: Record<string, unknown> = {
    success: true,
    isMedicalReport: true,
    isValidMedicalReport: true,
    fileId: DEMO_REPORT_IDS[1],
    report_type: 'Metabolic & CBC Follow-Up Panel',
    detected_condition: 'Rising Glycemic Markers & Mild Low Hemoglobin',
    risk_score: 54,
    condition_level: 'Medium',
    clinical_explanation:
      'Fasting glucose rose sharply to 128 mg/dL (+31.6% vs. January normalized baseline of 97.3 mg/dL), crossing into the elevated range alongside HbA1c (6.3%) and total cholesterol (218 mg/dL). Hemoglobin dipped slightly below the lower reference bound at 12.1 g/dL.',
    recommended_guidance:
      'Schedule a clinician review to evaluate rising fasting glucose and HbA1c trends.\nCheck iron/ferritin and B12 levels to clarify the mild dip in hemoglobin.\nLimit refined carbohydrates and saturated fats, and track weekly fasting checks.',
    estimated_cost: 'INR 1,500 – 3,000 (consultation + iron studies)',
    doctor_questions: [
      'My fasting glucose rose by over 30% since January—what confirmatory tests should we run?',
      'Could the mild hemoglobin dip relate to iron, vitamin B12, or dietary changes?',
      'Do I need lipid counseling or medication review given total cholesterol of 218 mg/dL?',
    ],
    extracted_metrics: aprExtractedMetrics,
    detection_reasoning: 'Synthetic follow-up report dated 2026-04-12 crossing glucose, HbA1c, hemoglobin, and cholesterol reference bounds.',
    language: 'en',
  };

  const julRawAnalysis: Record<string, unknown> = {
    success: true,
    isMedicalReport: true,
    isValidMedicalReport: true,
    fileId: DEMO_REPORT_IDS[2],
    report_type: 'Metabolic & CBC Review Panel',
    detected_condition: 'Persistent Elevated Glucose & HbA1c (Mixed-Unit Lab)',
    risk_score: 68,
    condition_level: 'High',
    clinical_explanation:
      'This international-format lab reports fasting glucose in mmol/L (8.2 mmol/L → 147.7 mg/dL) and HbA1c in IFCC mmol/mol (49 mmol/mol → 6.63%). Both glycemic markers continue trending upward despite partial cholesterol improvement (205 mg/dL) and hemoglobin recovering back inside normal limits (12.8 g/dL).',
    recommended_guidance:
      'Arrange a prompt physician consultation to discuss a structured glycemic management plan.\nContinue iron-supportive nutrition that helped hemoglobin recover to 12.8 g/dL.\nBring this longitudinal summary showing mixed-unit trends from Jan to Jul 2026 to your visit.',
    estimated_cost: 'INR 2,000 – 4,500 (physician follow-up + care plan)',
    doctor_questions: [
      'With HbA1c now equivalent to 6.63% (49 mmol/mol), should we start targeted treatment?',
      'How do we sustain my hemoglobin recovery while addressing rising fasting glucose?',
      'When should we recheck a full lipid panel and renal markers (creatinine / eGFR)?',
    ],
    extracted_metrics: julExtractedMetrics,
    detection_reasoning: 'Synthetic review report dated 2026-07-18 using international mmol/L and mmol/mol units to demonstrate live normalization.',
    language: 'en',
  };

  return [
    {
      reportId: DEMO_REPORT_IDS[0],
      patientLabel: DEMO_PATIENT_LABEL,
      reportDate: '2026-01-15',
      fileName: 'Baseline_Lab_Panel_Jan2026.pdf',
      language: 'en',
      riskScore: 18,
      riskLevel: 'Low',
      primaryFocus: 'Healthy Baseline Metabolic Profile',
      clinicalExplanation: String(janRawAnalysis.clinical_explanation),
      recommendedGuidance: String(janRawAnalysis.recommended_guidance).split('\n'),
      doctorQuestions: janRawAnalysis.doctor_questions as string[],
      biomarkers: [
        buildDemoBiomarker({
          name: 'Fasting Glucose',
          value: 5.4,
          unit: 'mmol/L',
          refMin: 70,
          refMax: 99,
          status: 'normal',
          plainNote: janExtractedMetrics['Fasting Glucose'],
        }),
        buildDemoBiomarker({
          name: 'HbA1c',
          value: 5.6,
          unit: '%',
          refMin: 0,
          refMax: 5.7,
          status: 'normal',
          plainNote: janExtractedMetrics.HbA1c,
        }),
        buildDemoBiomarker({
          name: 'Hemoglobin',
          value: 13.2,
          unit: 'g/dL',
          refMin: 12.5,
          refMax: 16.5,
          status: 'normal',
          plainNote: janExtractedMetrics.Hemoglobin,
        }),
        buildDemoBiomarker({
          name: 'Total Cholesterol',
          value: 192,
          unit: 'mg/dL',
          refMin: 125,
          refMax: 200,
          status: 'normal',
          plainNote: janExtractedMetrics['Total Cholesterol'],
        }),
      ],
      rawAnalysisJson: janRawAnalysis,
      createdAt: Date.parse('2026-01-15T09:00:00Z'),
    },
    {
      reportId: DEMO_REPORT_IDS[1],
      patientLabel: DEMO_PATIENT_LABEL,
      reportDate: '2026-04-12',
      fileName: 'Follow_Up_Panel_Apr2026.pdf',
      language: 'en',
      riskScore: 54,
      riskLevel: 'Medium',
      primaryFocus: 'Rising Glycemic Markers & Mild Low Hemoglobin',
      clinicalExplanation: String(aprRawAnalysis.clinical_explanation),
      recommendedGuidance: String(aprRawAnalysis.recommended_guidance).split('\n'),
      doctorQuestions: aprRawAnalysis.doctor_questions as string[],
      biomarkers: [
        buildDemoBiomarker({
          name: 'Fasting Glucose',
          value: 128,
          unit: 'mg/dL',
          refMin: 70,
          refMax: 99,
          status: 'high',
          plainNote: aprExtractedMetrics['Fasting Glucose'],
        }),
        buildDemoBiomarker({
          name: 'HbA1c',
          value: 6.3,
          unit: '%',
          refMin: 0,
          refMax: 5.7,
          status: 'high',
          plainNote: aprExtractedMetrics.HbA1c,
        }),
        buildDemoBiomarker({
          name: 'Hemoglobin',
          value: 12.1,
          unit: 'g/dL',
          refMin: 12.5,
          refMax: 16.5,
          status: 'low',
          plainNote: aprExtractedMetrics.Hemoglobin,
        }),
        buildDemoBiomarker({
          name: 'Total Cholesterol',
          value: 218,
          unit: 'mg/dL',
          refMin: 125,
          refMax: 200,
          status: 'high',
          plainNote: aprExtractedMetrics['Total Cholesterol'],
        }),
      ],
      rawAnalysisJson: aprRawAnalysis,
      createdAt: Date.parse('2026-04-12T09:00:00Z'),
    },
    {
      reportId: DEMO_REPORT_IDS[2],
      patientLabel: DEMO_PATIENT_LABEL,
      reportDate: '2026-07-18',
      fileName: 'Latest_Review_Panel_Jul2026.pdf',
      language: 'en',
      riskScore: 68,
      riskLevel: 'High',
      primaryFocus: 'Persistent Elevated Glucose & HbA1c (Mixed-Unit Lab)',
      clinicalExplanation: String(julRawAnalysis.clinical_explanation),
      recommendedGuidance: String(julRawAnalysis.recommended_guidance).split('\n'),
      doctorQuestions: julRawAnalysis.doctor_questions as string[],
      biomarkers: [
        buildDemoBiomarker({
          name: 'Fasting Glucose',
          value: 8.2,
          unit: 'mmol/L',
          refMin: 70,
          refMax: 99,
          status: 'high',
          plainNote: julExtractedMetrics['Fasting Glucose'],
        }),
        buildDemoBiomarker({
          name: 'HbA1c',
          value: 49,
          unit: 'mmol/mol',
          refMin: 0,
          refMax: 5.7,
          status: 'high',
          plainNote: julExtractedMetrics.HbA1c,
        }),
        buildDemoBiomarker({
          name: 'Hemoglobin',
          value: 12.8,
          unit: 'g/dL',
          refMin: 12.5,
          refMax: 16.5,
          status: 'normal',
          plainNote: julExtractedMetrics.Hemoglobin,
        }),
        buildDemoBiomarker({
          name: 'Total Cholesterol',
          value: 205,
          unit: 'mg/dL',
          refMin: 125,
          refMax: 200,
          status: 'high',
          plainNote: julExtractedMetrics['Total Cholesterol'],
        }),
      ],
      rawAnalysisJson: julRawAnalysis,
      createdAt: Date.parse('2026-07-18T09:00:00Z'),
    },
  ];
}

export async function seedDemoTimelineReports(
  userId = DEFAULT_USER_ID
): Promise<StoredReport[]> {
  const definitions = buildDemoReportDefinitions();
  const saved: StoredReport[] = [];

  for (const reportInput of definitions) {
    const record = await saveAnalyzedReport(reportInput, userId);
    saved.push(record);
  }

  return saved;
}
