/**
 * Check 1 — Biomarker Extraction F1 Evaluation (target: F1 >= 0.92)
 *
 * Default mode uses the real deterministic `parseBiomarkersFromText` exported by
 * `backend/src/agents/medicalAnalysis.agent.js` (zero network calls).
 * Pass `--live-llm` to optionally evaluate the live Gemini 2.5 Flash pipeline
 * with rate-limiting.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  parseBiomarkersFromText,
  MedicalAnalysisAgent
} from '../../backend/src/agents/medicalAnalysis.agent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATASET_PATH = path.join(__dirname, 'datasets', 'reports_30.json');
const F1_THRESHOLD = 0.92;
const NUMERIC_REL_TOLERANCE = 0.05;

const BIOMARKER_ALIAS_MAP = new Map([
  ['hb', 'hemoglobin'],
  ['hgb', 'hemoglobin'],
  ['haemoglobin', 'hemoglobin'],
  ['hemoglobin', 'hemoglobin'],
  ['hemoglobin (hb)', 'hemoglobin'],
  ['wbc', 'wbc'],
  ['wbc count', 'wbc'],
  ['total wbc', 'wbc'],
  ['total leukocyte count', 'wbc'],
  ['tlc', 'wbc'],
  ['white blood cell count', 'wbc'],
  ['white blood cells', 'wbc'],
  ['rbc', 'rbc'],
  ['rbc count', 'rbc'],
  ['red blood cell count', 'rbc'],
  ['red blood cells', 'rbc'],
  ['plt', 'platelets'],
  ['platelet', 'platelets'],
  ['platelets', 'platelets'],
  ['platelet count', 'platelets'],
  ['hct', 'hematocrit'],
  ['pcv', 'hematocrit'],
  ['hematocrit', 'hematocrit'],
  ['haematocrit', 'hematocrit'],
  ['packed cell volume', 'hematocrit'],
  ['mcv', 'mcv'],
  ['mch', 'mch'],
  ['mchc', 'mchc'],
  ['rdw', 'rdw'],
  ['rdw cv', 'rdw'],
  ['esr', 'esr'],
  ['erythrocyte sedimentation rate', 'esr'],
  ['fasting glucose', 'fasting glucose'],
  ['fasting blood sugar', 'fasting glucose'],
  ['fbs', 'fasting glucose'],
  ['fpg', 'fasting glucose'],
  ['glucose fasting', 'fasting glucose'],
  ['postprandial glucose', 'postprandial glucose'],
  ['pp glucose', 'postprandial glucose'],
  ['ppbs', 'postprandial glucose'],
  ['random glucose', 'random glucose'],
  ['rbs', 'random glucose'],
  ['hba1c', 'hba1c'],
  ['hemoglobin a1c', 'hba1c'],
  ['glycated hemoglobin', 'hba1c'],
  ['total cholesterol', 'total cholesterol'],
  ['cholesterol total', 'total cholesterol'],
  ['ldl', 'ldl cholesterol'],
  ['ldl c', 'ldl cholesterol'],
  ['ldl cholesterol', 'ldl cholesterol'],
  ['hdl', 'hdl cholesterol'],
  ['hdl c', 'hdl cholesterol'],
  ['hdl cholesterol', 'hdl cholesterol'],
  ['vldl', 'vldl cholesterol'],
  ['vldl cholesterol', 'vldl cholesterol'],
  ['triglycerides', 'triglycerides'],
  ['tg', 'triglycerides'],
  ['non hdl cholesterol', 'non hdl cholesterol'],
  ['alt', 'alt'],
  ['sgpt', 'alt'],
  ['alt sgpt', 'alt'],
  ['alanine aminotransferase', 'alt'],
  ['ast', 'ast'],
  ['sgot', 'ast'],
  ['ast sgot', 'ast'],
  ['aspartate aminotransferase', 'ast'],
  ['alp', 'alp'],
  ['alkaline phosphatase', 'alp'],
  ['ggt', 'ggt'],
  ['gamma gt', 'ggt'],
  ['total bilirubin', 'total bilirubin'],
  ['bilirubin total', 'total bilirubin'],
  ['direct bilirubin', 'direct bilirubin'],
  ['bilirubin direct', 'direct bilirubin'],
  ['indirect bilirubin', 'indirect bilirubin'],
  ['total protein', 'total protein'],
  ['albumin', 'albumin'],
  ['serum albumin', 'albumin'],
  ['globulin', 'globulin'],
  ['a g ratio', 'a g ratio'],
  ['creatinine', 'creatinine'],
  ['serum creatinine', 'creatinine'],
  ['bun', 'bun'],
  ['blood urea nitrogen', 'bun'],
  ['urea', 'urea'],
  ['blood urea', 'urea'],
  ['egfr', 'egfr'],
  ['uric acid', 'uric acid'],
  ['serum uric acid', 'uric acid'],
  ['sodium', 'sodium'],
  ['na', 'sodium'],
  ['serum sodium', 'sodium'],
  ['potassium', 'potassium'],
  ['k', 'potassium'],
  ['serum potassium', 'potassium'],
  ['chloride', 'chloride'],
  ['cl', 'chloride'],
  ['bicarbonate', 'bicarbonate'],
  ['hco3', 'bicarbonate'],
  ['calcium', 'calcium'],
  ['serum calcium', 'calcium'],
  ['magnesium', 'magnesium'],
  ['phosphorus', 'phosphorus'],
  ['phosphate', 'phosphorus'],
  ['tsh', 'tsh'],
  ['free t4', 'free t4'],
  ['ft4', 'free t4'],
  ['free t3', 'free t3'],
  ['ft3', 'free t3'],
  ['total t4', 'total t4'],
  ['total t3', 'total t3'],
  ['t3', 't3'],
  ['t4', 't4'],
  ['serum iron', 'iron'],
  ['iron', 'iron'],
  ['ferritin', 'ferritin'],
  ['serum ferritin', 'ferritin'],
  ['tibc', 'tibc'],
  ['transferrin saturation', 'transferrin saturation'],
  ['vitamin d', 'vitamin d'],
  ['25 oh vitamin d', 'vitamin d'],
  ['vitamin d 25 oh', 'vitamin d'],
  ['vitamin b12', 'vitamin b12'],
  ['folate', 'folate'],
  ['folic acid', 'folate'],
  ['crp', 'crp'],
  ['hs crp', 'hs crp'],
  ['ldh', 'ldh'],
  ['psa', 'psa'],
  ['inr', 'inr'],
  ['pt', 'prothrombin time'],
  ['prothrombin time', 'prothrombin time'],
  ['aptt', 'aptt'],
  ['insulin', 'fasting insulin'],
  ['fasting insulin', 'fasting insulin'],
  ['homocysteine', 'homocysteine']
]);

export function normalizeBiomarkerName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw
    .toLowerCase()
    .replace(/[\u03bc\u00b5]/g, 'u')
    .replace(/\+/g, '')
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (BIOMARKER_ALIAS_MAP.has(s)) {
    return BIOMARKER_ALIAS_MAP.get(s);
  }

  // Strip trailing qualifier like "serum" / "plasma" / "count" if exact alias matches
  const stripped = s
    .replace(/^(?:serum|plasma|blood|whole blood)\s+/, '')
    .replace(/\s+count$/, '')
    .trim();
  if (BIOMARKER_ALIAS_MAP.has(stripped)) {
    return BIOMARKER_ALIAS_MAP.get(stripped);
  }

  return s;
}

export function normalizeUnitCanonical(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let u = raw
    .trim()
    .replace(/[\u03bc\u00b5]/g, 'u') // Greek mu & micro sign -> u
    .replace(/⁰/g, '0')
    .replace(/¹/g, '1')
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/⁴/g, '4')
    .replace(/⁵/g, '5')
    .replace(/⁶/g, '6')
    .replace(/⁷/g, '7')
    .replace(/⁸/g, '8')
    .replace(/⁹/g, '9')
    .replace(/\s+/g, '')
    .toLowerCase();

  // Normalize scientific notation prefixes for blood counts
  u = u.replace(/^(?:×|x|\*)?10\^?(\d+)\//, '10^$1/');

  // Normalize common synonyms
  if (u === 'seconds' || u === 'second' || u === 'secs' || u === 's') u = 'sec';
  if (u === 'ml/min/1.73m2') u = 'ml/min/1.73m2';
  if (u === 'miu/l' || u === 'uiu/ml') return u;
  if (u === 'mcg/dl' || u === 'ug/dl') u = 'ug/dl';
  if (u === 'mcg/l' || u === 'ug/l') u = 'ug/l';
  if (u === 'mm/hrs' || u === 'mm/h') u = 'mm/hr';
  if (u === 'k/ul') u = '10^3/ul';
  if (u === 'm/ul') u = '10^6/ul';

  return u;
}

export function numericValuesMatch(extractedVal, expectedVal, tolerance = NUMERIC_REL_TOLERANCE) {
  const a = Number(extractedVal);
  const b = Number(expectedVal);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (b === 0) return a === 0;
  return Math.abs(a - b) / Math.abs(b) <= tolerance;
}

export function namesMatch(extractedName, expectedName) {
  const a = normalizeBiomarkerName(extractedName);
  const b = normalizeBiomarkerName(expectedName);
  if (!a || !b) return false;
  if (a === b) return true;

  // Handle parenthetical forms like "ALT (SGPT)" matching "ALT" or "SGPT"
  const rawParts = String(extractedName || '')
    .split(/[/()]/)
    .map((p) => normalizeBiomarkerName(p))
    .filter(Boolean);
  if (rawParts.includes(b)) return true;

  const gtParts = String(expectedName || '')
    .split(/[/()]/)
    .map((p) => normalizeBiomarkerName(p))
    .filter(Boolean);
  if (gtParts.includes(a)) return true;

  return false;
}

export function unitsMatch(extractedUnit, expectedUnit) {
  const a = normalizeUnitCanonical(extractedUnit);
  const b = normalizeUnitCanonical(expectedUnit);
  if (!a && !b) return true;
  if (a === b) return true;
  // Treat eGFR mL/min/1.73m2 and mL/min as equivalent
  if (
    (a === 'ml/min/1.73m2' && b === 'ml/min') ||
    (a === 'ml/min' && b === 'ml/min/1.73m2')
  ) {
    return true;
  }
  return false;
}

function computeMetrics(tp, fp, fn) {
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return {
    tp,
    fp,
    fn,
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1: Number(f1.toFixed(4))
  };
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function extractWithLiveLLM(text) {
  const agent = new MedicalAnalysisAgent();
  const analysis = await agent.analyze(text, { language: 'en' });
  const list = Array.isArray(analysis?.biomarkers)
    ? analysis.biomarkers
    : Array.isArray(analysis?.parameters)
      ? analysis.parameters
      : [];
  return list.map((b) => ({
    name: b.name || b.parameter || '',
    value: typeof b.value === 'number' ? b.value : Number(String(b.value ?? '').replace(/,/g, '')),
    unit: b.unit || '',
    refMin: b.refMin ?? null,
    refMax: b.refMax ?? null
  }));
}

export async function runExtractionEval(options = {}) {
  const datasetPath = options.datasetPath || DEFAULT_DATASET_PATH;
  const useLiveLlm = Boolean(options.liveLlm);
  const raw = fs.readFileSync(datasetPath, 'utf8');
  const dataset = JSON.parse(raw);
  const reports = Array.isArray(dataset.reports) ? dataset.reports : [];

  let totalTp = 0;
  let totalFp = 0;
  let totalFn = 0;

  const bySource = {
    digital: { tp: 0, fp: 0, fn: 0, reports: 0 },
    scanned_ocr: { tp: 0, fp: 0, fn: 0, reports: 0 }
  };

  const perReport = [];
  const sampleMismatches = [];

  for (let idx = 0; idx < reports.length; idx++) {
    const report = reports[idx];
    const sourceKey = report.sourceType === 'scanned_ocr' ? 'scanned_ocr' : 'digital';
    bySource[sourceKey].reports += 1;

    let extracted;
    if (useLiveLlm) {
      extracted = await extractWithLiveLLM(report.text);
      if (idx < reports.length - 1) await sleep(1500);
    } else {
      extracted = parseBiomarkersFromText(report.text);
    }

    const groundTruth = Array.isArray(report.groundTruth) ? report.groundTruth : [];
    const matchedExtractedIndices = new Set();
    let reportTp = 0;
    let reportFn = 0;
    const reportMissing = [];
    const reportExtra = [];

    for (const gt of groundTruth) {
      let matchIdx = -1;
      for (let i = 0; i < extracted.length; i++) {
        if (matchedExtractedIndices.has(i)) continue;
        const ext = extracted[i];
        if (
          namesMatch(ext.name, gt.name) &&
          numericValuesMatch(ext.value, gt.value) &&
          unitsMatch(ext.unit, gt.unit)
        ) {
          matchIdx = i;
          break;
        }
      }

      if (matchIdx !== -1) {
        matchedExtractedIndices.add(matchIdx);
        reportTp += 1;
      } else {
        reportFn += 1;
        const nearCandidate = extracted.find(
          (ext, i) => !matchedExtractedIndices.has(i) && namesMatch(ext.name, gt.name)
        );
        const mismatch = {
          reportId: report.id,
          sourceType: report.sourceType,
          type: 'FN',
          expected: { name: gt.name, value: gt.value, unit: gt.unit },
          nearestExtracted: nearCandidate
            ? { name: nearCandidate.name, value: nearCandidate.value, unit: nearCandidate.unit }
            : null
        };
        reportMissing.push(mismatch);
        if (sampleMismatches.length < 25) sampleMismatches.push(mismatch);
      }
    }

    let reportFp = 0;
    for (let i = 0; i < extracted.length; i++) {
      if (matchedExtractedIndices.has(i)) continue;
      reportFp += 1;
      const ext = extracted[i];
      const fpEntry = {
        reportId: report.id,
        sourceType: report.sourceType,
        type: 'FP',
        extracted: { name: ext.name, value: ext.value, unit: ext.unit }
      };
      reportExtra.push(fpEntry);
      if (sampleMismatches.length < 25) sampleMismatches.push(fpEntry);
    }

    totalTp += reportTp;
    totalFp += reportFp;
    totalFn += reportFn;
    bySource[sourceKey].tp += reportTp;
    bySource[sourceKey].fp += reportFp;
    bySource[sourceKey].fn += reportFn;

    const rMetrics = computeMetrics(reportTp, reportFp, reportFn);
    perReport.push({
      id: report.id,
      sourceType: report.sourceType,
      groundTruthCount: groundTruth.length,
      extractedCount: extracted.length,
      ...rMetrics,
      missing: reportMissing,
      extra: reportExtra
    });
  }

  const overall = computeMetrics(totalTp, totalFp, totalFn);
  const digital = {
    reports: bySource.digital.reports,
    ...computeMetrics(bySource.digital.tp, bySource.digital.fp, bySource.digital.fn)
  };
  const scannedOcr = {
    reports: bySource.scanned_ocr.reports,
    ...computeMetrics(bySource.scanned_ocr.tp, bySource.scanned_ocr.fp, bySource.scanned_ocr.fn)
  };

  return {
    check: 'extraction',
    mode: useLiveLlm ? 'live-llm (gemini-2.5-flash)' : 'deterministic (parseBiomarkersFromText)',
    threshold: F1_THRESHOLD,
    totalReports: reports.length,
    totalGroundTruth: totalTp + totalFn,
    ...overall,
    passed: overall.f1 >= F1_THRESHOLD,
    breakdown: {
      digital,
      scanned_ocr: scannedOcr
    },
    sampleMismatches,
    perReport
  };
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const liveLlm = process.argv.includes('--live-llm');
  const result = await runExtractionEval({ liveLlm });
  console.log(`\n[Check 1: Biomarker Extraction] Mode: ${result.mode}`);
  console.log(
    `Reports: ${result.totalReports} (digital: ${result.breakdown.digital.reports}, scanned_ocr: ${result.breakdown.scanned_ocr.reports}) | Ground Truth: ${result.totalGroundTruth}`
  );
  console.log(
    `Overall: TP=${result.tp} FP=${result.fp} FN=${result.fn} | P=${result.precision.toFixed(4)} R=${result.recall.toFixed(4)} F1=${result.f1.toFixed(4)} (threshold >= ${result.threshold}) -> ${result.passed ? 'PASS' : 'FAIL'}`
  );
  console.log(
    `Digital: TP=${result.breakdown.digital.tp} FP=${result.breakdown.digital.fp} FN=${result.breakdown.digital.fn} | F1=${result.breakdown.digital.f1.toFixed(4)}`
  );
  console.log(
    `Scanned: TP=${result.breakdown.scanned_ocr.tp} FP=${result.breakdown.scanned_ocr.fp} FN=${result.breakdown.scanned_ocr.fn} | F1=${result.breakdown.scanned_ocr.f1.toFixed(4)}`
  );
  if (result.sampleMismatches.length > 0) {
    console.log(`\nSample mismatches (showing ${Math.min(10, result.sampleMismatches.length)} of ${result.sampleMismatches.length}):`);
    for (const m of result.sampleMismatches.slice(0, 10)) {
      console.log(`  - ${m.reportId} [${m.sourceType}] ${m.type}:`, JSON.stringify(m.type === 'FN' ? { expected: m.expected, nearestExtracted: m.nearestExtracted } : m.extracted));
    }
  }
  if (!result.passed) {
    process.exitCode = 1;
  }
}
