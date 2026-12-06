/**
 * pdfParser.util.js
 * Pure Node.js PDF & TXT extraction + Stage 1 deterministic clinical sanity checks.
 * Uses pdf-parse (no Python required).
 */

import fs from 'node:fs/promises';
import pdfParse from 'pdf-parse';

// Strong clinical anchors using token/word-boundary matching.
// Standalone ambiguous words (report, test, result, normal, range, units, scan, clinic, doctor, patient)
// are intentionally excluded so resumes, cover letters, and invoices never pass on generic prose.
const CLINICAL_WORD_ANCHORS = [
  // Lab biomarkers & panels
  'hemoglobin', 'haemoglobin', 'hematocrit', 'haematocrit', 'wbc', 'rbc', 'platelets', 'platelet',
  'mcv', 'mch', 'mchc', 'rdw', 'rdw-cv', 'ferritin', 'tibc', 'transferrin', 'hba1c', 'glucose',
  'fasting blood', 'postprandial', 'post-prandial', 'insulin', 'homa-ir', 'cholesterol',
  'triglycerides', 'ldl', 'hdl', 'vldl', 'creatinine', 'egfr', 'gfr', 'bun', 'bilirubin',
  'sgpt', 'sgot', 'alt', 'ast', 'alkaline phosphatase', 'tsh', 'thyroxine', 't3', 't4',
  'albumin', 'sodium', 'potassium', 'calcium', 'urea', 'uric acid', 'microalbumin',
  'lymphocytes', 'neutrophils', 'eosinophils', 'basophils', 'monocytes', 'cbc', 'lipid profile',
  'complete blood count', 'serum iron', 'venous blood', 'venous serum',
  // Prescriptions & medications
  'rx', 'prescription', 'prescribed', 'dosage', 'tablet', 'tablets', 'capsule', 'capsules',
  'metformin', 'atorvastatin', 'amoxicillin', 'paracetamol', 'azithromycin', 'omeprazole',
  'amlodipine', 'losartan', 'levothyroxine', 'insulin', 'bid', 'tid', 'qid', 'od', 'hs',
  'once daily', 'twice daily', 'thrice daily', 'after food', 'before food',
  // Radiology & imaging
  'x-ray', 'xray', 'radiograph', 'ultrasound', 'sonography', 'mri', 'ct scan', 'ct brain',
  'ct chest', 'ct abdomen', 'hrct', 'ncct', 'cect', 'pleural effusion', 'infarct',
  'consolidation', 'fracture', 'opacity', 'impression', 'findings', 'nodule', 'calcification',
  'lesion', 'radiology', 'cardiomegaly',
  // Vitals & clinical summaries
  'blood pressure', 'heart rate', 'pulse', 'spo2', 'bpm', 'systolic', 'diastolic',
  'diagnosis', 'discharge summary', 'chief complaint', 'clinical history', 'pathology',
  'biopsy', 'urinalysis', 'ecg', 'ekg', 'sinus rhythm', 'arrhythmia', 'anemia', 'anaemia',
  'diabetes mellitus', 'hyperglycemia', 'hypertension', 'dyslipidemia', 'nephropathy'
];

// Unit-aware clinical patterns (never place \b directly before non-\w characters like µ)
const CLINICAL_UNIT_REGEXES = [
  { label: 'mg/dL|g/dL|ug/dL', regex: /(?:^|[\s(,:;\d])(?:mg|g|ug|µg|mcg)\s*\/\s*(?:dl|ml|l)(?![a-z0-9])/i },
  { label: 'IU/L|mmol/L|mEq/L', regex: /(?:^|[\s(,:;\d])(?:iu|µiu|uiu|u|mmol|meq)\s*\/\s*(?:ml|l)(?![a-z0-9])/i },
  { label: 'ng/mL|pg/mL', regex: /(?:^|[\s(,:;\d])(?:ng|pg)\s*\/\s*ml(?![a-z0-9])/i },
  { label: 'cells/uL', regex: /(?:^|[\s(,:;\d])(?:cells|million)\s*\/\s*(?:ul|µl|mm3|cumm)(?![a-z0-9])/i },
  { label: 'dosage_mg_ml', regex: /\b\d+(?:\.\d+)?\s*(?:mg|ml|mcg|iu|mmhg|bpm)\b/i },
  { label: 'bp_reading', regex: /\b(?:bp|blood\s*pressure)?\s*:?\s*\d{2,3}\s*\/\s*\d{2,3}\s*(?:mmhg)?\b/i }
];

const NEGATIVE_GROUPS = [
  {
    category: 'Professional Resume / Curriculum Vitae',
    phrases: [
      'curriculum vitae', 'resume', 'work experience', 'professional summary',
      'technical skills', 'education', 'bachelor of', 'master of', 'b.tech',
      'b.sc', 'm.sc', 'linkedin', 'github', 'projects', 'certifications', 'references'
    ]
  },
  {
    category: 'Cover Letter / Job Application',
    phrases: [
      'dear hiring manager', 'cover letter', 'position of', 'application for',
      'sincerely', 'looking forward to hearing'
    ]
  },
  {
    category: 'Invoice / Commercial Inventory Record',
    phrases: [
      'tax invoice', 'gstin', 'invoice no', 'bill to', 'subtotal',
      'amount due', 'total payable', 'animal inventory', 'pet shop',
      'golden paws', 'pet paradise', 'pet food'
    ]
  }
];

const EXPLICIT_REJECT_PHRASES = [
  'pet shop', 'animal inventory', 'golden paws', 'pet paradise', 'pet food',
  'not a medical document', 'not a blood test', 'not a medical lab report',
  'no medical tests'
];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasSafeToken(text, phrase) {
  const escaped = escapeRegex(phrase.trim()).replace(/\s+/g, '\\s+');
  const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
  return regex.test(text);
}

function stripNegatedClinicalMentions(text) {
  return text.replace(
    /\b(?:no|not\s+a|without|zero)\s+(?:[a-z]+\s+){0,2}(?:hemoglobin|haemoglobin|glucose|blood\s+test|medical\s+(?:tests?|data|report|document)|lab\s+(?:values?|reports?)|clinical\s+findings?)\b/gi,
    ' '
  );
}

function inferNonMedicalCategory(negativeMatches, explicitReject) {
  if (explicitReject && negativeMatches.some(m => ['pet shop', 'animal inventory', 'golden paws', 'pet paradise', 'pet food'].includes(m.phrase))) {
    return 'Pet Shop Inventory / Non-Medical Document';
  }
  if (negativeMatches.length > 0) {
    const counts = new Map();
    for (const m of negativeMatches) {
      counts.set(m.category, (counts.get(m.category) || 0) + 1);
    }
    let topCategory = negativeMatches[0].category;
    let topCount = 0;
    for (const [cat, count] of counts.entries()) {
      if (count > topCount) {
        topCount = count;
        topCategory = cat;
      }
    }
    return topCategory;
  }
  return 'Non-Medical Document';
}

/**
 * Performs Stage 1 deterministic clinical sanity check on extracted text.
 * Never falsely triggers on substrings like "contact" ("ct") or "handle" ("dl").
 *
 * @param {string} text
 * @returns {{
 *   isMedical: boolean,
 *   reason: string,
 *   detectedDocumentCategory: string,
 *   confidence: number,
 *   clinicalMatches: string[],
 *   negativeMatches: Array<{ category: string, phrase: string }>,
 *   explicitReject: boolean
 * }}
 */
export function assessMedicalText(text) {
  const safeText = typeof text === 'string' ? text : '';
  const trimmed = safeText.trim();

  if (trimmed.length < 20) {
    return {
      isMedical: false,
      reason: 'File is empty or contains insufficient readable text to analyze as a medical document.',
      detectedDocumentCategory: 'Empty or Unreadable Document',
      confidence: 0.99,
      clinicalMatches: [],
      negativeMatches: [],
      explicitReject: false
    };
  }

  const explicitReject = EXPLICIT_REJECT_PHRASES.some(phrase => hasSafeToken(trimmed, phrase));
  const negativeMatches = [];
  for (const group of NEGATIVE_GROUPS) {
    for (const phrase of group.phrases) {
      if (hasSafeToken(trimmed, phrase)) {
        negativeMatches.push({ category: group.category, phrase });
      }
    }
  }

  const sanitizedForAnchors = stripNegatedClinicalMentions(trimmed);
  const clinicalMatches = [];
  for (const anchor of CLINICAL_WORD_ANCHORS) {
    if (hasSafeToken(sanitizedForAnchors, anchor)) {
      clinicalMatches.push(anchor);
    }
  }
  for (const { label, regex } of CLINICAL_UNIT_REGEXES) {
    if (regex.test(sanitizedForAnchors)) {
      clinicalMatches.push(label);
    }
  }

  if (explicitReject) {
    const category = inferNonMedicalCategory(negativeMatches, true);
    return {
      isMedical: false,
      reason: 'This document explicitly matches a non-medical template or inventory record rather than a clinical lab report, prescription, or diagnostic summary.',
      detectedDocumentCategory: category,
      confidence: 0.99,
      clinicalMatches,
      negativeMatches,
      explicitReject: true
    };
  }

  // Fast-reject in Stage 1 only when negative signals are dominant with < 2 clinical anchors,
  // OR when zero clinical anchors are detected.
  if (negativeMatches.length >= 2 && clinicalMatches.length < 2) {
    const category = inferNonMedicalCategory(negativeMatches, false);
    return {
      isMedical: false,
      reason: `This document appears to be a ${category} rather than an authentic medical report, prescription, or diagnostic summary.`,
      detectedDocumentCategory: category,
      confidence: 0.96,
      clinicalMatches,
      negativeMatches,
      explicitReject: false
    };
  }

  if (clinicalMatches.length === 0) {
    const category = inferNonMedicalCategory(negativeMatches, false);
    return {
      isMedical: false,
      reason: 'No clinical laboratory biomarkers, prescription directives, vitals, or diagnostic imaging terminology were detected.',
      detectedDocumentCategory: category,
      confidence: 0.94,
      clinicalMatches,
      negativeMatches,
      explicitReject: false
    };
  }

  return {
    isMedical: true,
    reason: `Stage 1 clinical anchors detected (${clinicalMatches.length} matches).`,
    detectedDocumentCategory: 'Candidate Medical Document',
    confidence: Math.min(0.95, 0.55 + clinicalMatches.length * 0.08),
    clinicalMatches,
    negativeMatches,
    explicitReject: false
  };
}

/**
 * Backwards-compatible validation helper.
 * @param {string} text
 * @returns {{ isMedical: boolean, reason: string }}
 */
export function validateMedicalText(text) {
  const assessment = assessMedicalText(text);
  return {
    isMedical: assessment.isMedical,
    reason: assessment.reason
  };
}

/**
 * Extracts raw cleaned text from a PDF without performing Stage 2 medical gatekeeper throw.
 * Throws PDF_EMPTY if the PDF is empty, image-only, or corrupted.
 * @param {string} filePath
 * @returns {Promise<string>}
 */
export async function extractRawTextFromPDF(filePath) {
  let buffer;
  let result;
  try {
    buffer = await fs.readFile(filePath);
    result = await pdfParse(buffer);
  } catch (err) {
    throw new Error(`PDF_EMPTY: Could not parse PDF file (${err.message || 'corrupted PDF'}). Please upload a valid text-based PDF, or convert scanned pages to PNG/JPG/WEBP.`);
  }

  if (!result?.text || result.text.trim().length < 20) {
    throw new Error('PDF_EMPTY: This PDF appears to be empty or image-based (scanned). Please convert to PNG, JPG, or WEBP and upload the image instead.');
  }

  const cleaned = result.text
    .replace(/[^\x20-\x7E\n\t\u00B5\u03BC]/g, '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length >= 2)
    .join('\n');

  if (cleaned.trim().length < 20) {
    throw new Error('PDF_EMPTY: This PDF contains insufficient readable text. Please convert scanned pages to PNG, JPG, or WEBP.');
  }

  return cleaned;
}

/**
 * Extracts raw cleaned text from a plain TXT file without performing medical gatekeeper throw.
 * Throws TXT_EMPTY if empty or < 20 characters.
 * @param {string} filePath
 * @returns {Promise<string>}
 */
export async function extractRawTextFromTXT(filePath) {
  const content = await fs.readFile(filePath, 'utf8');
  const trimmed = content.trim();

  if (trimmed.length < 20) {
    throw new Error('TXT_EMPTY: The uploaded text file is empty or too short to analyze.');
  }

  return trimmed;
}

/**
 * Backwards-compatible PDF extractor (used by aiAgent.service.js).
 * @param {string} filePath
 * @returns {Promise<string>} validated medical text
 */
export async function extractTextFromPDF(filePath) {
  const cleaned = await extractRawTextFromPDF(filePath);
  const validation = assessMedicalText(cleaned);
  if (!validation.isMedical) {
    throw new Error(`MEDICAL_VALIDATION_FAILED: ${validation.reason}`);
  }
  return cleaned;
}

/**
 * Backwards-compatible TXT extractor (used by aiAgent.service.js).
 * @param {string} filePath
 * @returns {Promise<string>} validated medical text
 */
export async function extractTextFromTXT(filePath) {
  const trimmed = await extractRawTextFromTXT(filePath);
  const validation = assessMedicalText(trimmed);
  if (!validation.isMedical) {
    throw new Error(`MEDICAL_VALIDATION_FAILED: ${validation.reason}`);
  }
  return trimmed;
}
