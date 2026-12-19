export type BiomarkerStatus = 'low' | 'normal' | 'high' | 'critical';

export interface NormalizedPoint {
  normalizedValue: number;
  status: BiomarkerStatus;
}

export interface NormalizedValueResult {
  normalizedValue: number;
  normalizedUnit: string;
  wasConverted: boolean;
}

export interface TrendDeltaResult {
  percentChange: number;
  crossedBound: boolean;
  significantChange: boolean;
  direction: 'up' | 'down' | 'stable';
}

const GLUCOSE_MMOL_TO_MGDL = 18.0182;
const CHOLESTEROL_MMOL_TO_MGDL = 38.67;
const TRIGLYCERIDES_MMOL_TO_MGDL = 88.57;
const HBA1C_SLOPE = 10.929;
const HBA1C_INTERCEPT = 2.15;
const HEMOGLOBIN_GL_TO_GDL = 0.1;
const CREATININE_UMOL_TO_MGDL = 88.4;

type BiomarkerFamily =
  | 'glucose'
  | 'cholesterol'
  | 'triglycerides'
  | 'hba1c'
  | 'hemoglobin'
  | 'creatinine'
  | 'other';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function normalizeUnitToken(unit: string): string {
  return unit
    .trim()
    .toLowerCase()
    .replace(/\u00b5|\u03bc/g, 'u')
    .replace(/\s+/g, '');
}

function canonicalUnitDisplay(unitToken: string, rawUnit: string): string {
  if (unitToken === 'mg/dl') return 'mg/dL';
  if (unitToken === 'g/dl') return 'g/dL';
  if (unitToken === 'g/l') return 'g/L';
  if (unitToken === 'mmol/l') return 'mmol/L';
  if (unitToken === 'mmol/mol') return 'mmol/mol';
  if (unitToken === 'umol/l') return 'µmol/L';
  if (unitToken === '%') return '%';
  return rawUnit.trim();
}

function detectBiomarkerFamily(name: string): BiomarkerFamily {
  const lower = name.trim().toLowerCase();
  // Check HbA1c BEFORE Hemoglobin so "HbA1c" never matches "\bhb\b".
  if (/(hba1c|hb\s*a1c|\ba1c\b|glycated\s*h)/i.test(lower)) {
    return 'hba1c';
  }
  if (/(glucose|blood\s*sugar|\bfbs\b|\bppbs\b|\brbs\b|glycem)/i.test(lower)) {
    return 'glucose';
  }
  if (/triglyceride/i.test(lower)) {
    return 'triglycerides';
  }
  if (/(cholesterol|\bldl\b|\bhdl\b|\bvldl\b)/i.test(lower)) {
    return 'cholesterol';
  }
  if (/(hemoglobin|haemoglobin|\bhgb\b|\bhb\b)/i.test(lower)) {
    return 'hemoglobin';
  }
  if (/creatinine/i.test(lower)) {
    return 'creatinine';
  }
  return 'other';
}

export function canonicalBiomarkerKey(name: string): string {
  const lower = name.trim().toLowerCase();
  if (!lower) return '';

  // Specific keys first so distinct biomarkers never collide.
  if (/(hba1c|hb\s*a1c|\ba1c\b|glycated\s*h)/i.test(lower)) {
    return 'hba1c';
  }
  if (/(non[-\s]?hdl)/i.test(lower)) {
    return 'non_hdl_cholesterol';
  }
  if (/\bvldl\b/i.test(lower)) {
    return 'vldl_cholesterol';
  }
  if (/\bhdl\b/i.test(lower)) {
    return 'hdl_cholesterol';
  }
  if (/\bldl\b/i.test(lower)) {
    return 'ldl_cholesterol';
  }
  if (/triglyceride/i.test(lower)) {
    return 'triglycerides';
  }
  if (/(total\s*chol|cholesterol)/i.test(lower)) {
    return 'total_cholesterol';
  }
  if (
    /\bfbs\b/i.test(lower) ||
    (/fasting/i.test(lower) && /(glucose|sugar)/i.test(lower))
  ) {
    return 'fasting_glucose';
  }
  if (
    /\bppbs\b/i.test(lower) ||
    (/(post[-\s]?prandial|\bpp\b)/i.test(lower) && /(glucose|sugar)/i.test(lower))
  ) {
    return 'postprandial_glucose';
  }
  if (
    /\brbs\b/i.test(lower) ||
    (/random/i.test(lower) && /(glucose|sugar)/i.test(lower))
  ) {
    return 'random_glucose';
  }
  if (/(glucose|blood\s*sugar)/i.test(lower)) {
    return 'glucose';
  }
  if (/(hemoglobin|haemoglobin|\bhgb\b|\bhb\b)/i.test(lower)) {
    return 'hemoglobin';
  }
  if (/creatinine/i.test(lower)) {
    return 'creatinine';
  }

  return lower
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getMmolToMgdlFactor(family: BiomarkerFamily): number {
  if (family === 'cholesterol') return CHOLESTEROL_MMOL_TO_MGDL;
  if (family === 'triglycerides') return TRIGLYCERIDES_MMOL_TO_MGDL;
  return GLUCOSE_MMOL_TO_MGDL;
}

export function convertUnit(
  value: number,
  fromUnit: string,
  toUnit: string,
  biomarkerName = ''
): number {
  if (!Number.isFinite(value)) return value;

  const fromToken = normalizeUnitToken(fromUnit);
  const toToken = normalizeUnitToken(toUnit);
  if (!fromToken || !toToken || fromToken === toToken) {
    return value;
  }

  const family = detectBiomarkerFamily(biomarkerName);

  // mmol/L <-> mg/dL (Glucose, Cholesterol/LDL/HDL, Triglycerides)
  if (fromToken === 'mmol/l' && toToken === 'mg/dl') {
    const factor = getMmolToMgdlFactor(family);
    return roundTo(value * factor, 1);
  }
  if (fromToken === 'mg/dl' && toToken === 'mmol/l') {
    const factor = getMmolToMgdlFactor(family);
    return roundTo(value / factor, 1);
  }

  // HbA1c: IFCC mmol/mol <-> NGSP %
  if (fromToken === 'mmol/mol' && toToken === '%') {
    return roundTo(value / HBA1C_SLOPE + HBA1C_INTERCEPT, 2);
  }
  if (fromToken === '%' && toToken === 'mmol/mol') {
    return roundTo((value - HBA1C_INTERCEPT) * HBA1C_SLOPE, 1);
  }

  // Hemoglobin: g/L <-> g/dL
  if (fromToken === 'g/l' && toToken === 'g/dl') {
    return roundTo(value * HEMOGLOBIN_GL_TO_GDL, 2);
  }
  if (fromToken === 'g/dl' && toToken === 'g/l') {
    return roundTo(value / HEMOGLOBIN_GL_TO_GDL, 1);
  }

  // Creatinine: µmol/L <-> mg/dL
  if (fromToken === 'umol/l' && toToken === 'mg/dl') {
    return roundTo(value / CREATININE_UMOL_TO_MGDL, 2);
  }
  if (fromToken === 'mg/dl' && toToken === 'umol/l') {
    return roundTo(value * CREATININE_UMOL_TO_MGDL, 1);
  }

  return value;
}

export function normalizeBiomarkerValue(
  name: string,
  value: number,
  unit: string
): NormalizedValueResult {
  const unitToken = normalizeUnitToken(unit);
  const family = detectBiomarkerFamily(name);

  if (
    unitToken === 'mmol/l' &&
    (family === 'glucose' || family === 'cholesterol' || family === 'triglycerides')
  ) {
    return {
      normalizedValue: convertUnit(value, unit, 'mg/dL', name),
      normalizedUnit: 'mg/dL',
      wasConverted: true,
    };
  }

  if (unitToken === 'mmol/mol' && family === 'hba1c') {
    return {
      normalizedValue: convertUnit(value, unit, '%', name),
      normalizedUnit: '%',
      wasConverted: true,
    };
  }

  if (unitToken === 'g/l' && family === 'hemoglobin') {
    return {
      normalizedValue: convertUnit(value, unit, 'g/dL', name),
      normalizedUnit: 'g/dL',
      wasConverted: true,
    };
  }

  if (unitToken === 'umol/l' && family === 'creatinine') {
    return {
      normalizedValue: convertUnit(value, unit, 'mg/dL', name),
      normalizedUnit: 'mg/dL',
      wasConverted: true,
    };
  }

  return {
    normalizedValue: value,
    normalizedUnit: canonicalUnitDisplay(unitToken, unit),
    wasConverted: false,
  };
}

export function convertReferenceBound(
  name: string,
  refValue: number,
  rawUnit: string,
  targetUnit: string
): number {
  const fromToken = normalizeUnitToken(rawUnit);
  const toToken = normalizeUnitToken(targetUnit);
  // Keep a synthetic 0 lower bound from "Below X" thresholds at 0 for affine HbA1c conversion.
  if (fromToken === 'mmol/mol' && toToken === '%' && refValue <= 0) {
    return 0;
  }
  return convertUnit(refValue, rawUnit, targetUnit, name);
}

export function computeTrendDelta(
  prev: NormalizedPoint,
  curr: NormalizedPoint
): TrendDeltaResult {
  const crossedBound = prev.status !== curr.status;
  const diff = curr.normalizedValue - prev.normalizedValue;
  const isFlat = Math.abs(diff) < 1e-6;
  const direction: TrendDeltaResult['direction'] = isFlat
    ? 'stable'
    : diff > 0
      ? 'up'
      : 'down';

  if (
    prev.normalizedValue === 0 ||
    !Number.isFinite(prev.normalizedValue) ||
    !Number.isFinite(curr.normalizedValue)
  ) {
    return {
      percentChange: 0,
      crossedBound,
      significantChange: false,
      direction,
    };
  }

  const rawPercent = (diff / Math.abs(prev.normalizedValue)) * 100;
  const percentChange = roundTo(rawPercent, 1);
  const significantChange = Math.abs(rawPercent) > 20;

  return {
    percentChange,
    crossedBound,
    significantChange,
    direction,
  };
}
