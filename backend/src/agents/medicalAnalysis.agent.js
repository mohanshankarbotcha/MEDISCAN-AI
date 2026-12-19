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

// Ordered longest/most-specific first so compound units match before shorter prefixes
const UNIT_PATTERN = [
  'mL\\/min\\/1\\.73\\s*m(?:2|²)',
  'ml\\/min\\/1\\.73\\s*m(?:2|²)',
  'cells\\/(?:cumm|cu\\.?\\s*mm|µL|uL|mm3|mm³)',
  'lakhs?\\/(?:cumm|cu\\.?\\s*mm|µL|uL)',
  'million\\/(?:cumm|cu\\.?\\s*mm|µL|uL)',
  'thousand\\/(?:cumm|cu\\.?\\s*mm|µL|uL)',
  '(?:×|x|X|\\*)\\s*10(?:\\^\\s*[0-9]+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+)\\s*\\/\\s*(?:µL|uL|L|mL|cumm)',
  '10\\^[0-9]+\\s*\\/\\s*(?:µL|uL|L|mL|cumm)',
  '10[⁰¹²³⁴⁵⁶⁷⁸⁹]+\\s*\\/\\s*(?:µL|uL|L|mL|cumm)',
  'mmol\\s*\\/\\s*mol',
  'mmol\\s*\\/\\s*L',
  'µmol\\s*\\/\\s*L',
  'umol\\s*\\/\\s*L',
  'nmol\\s*\\/\\s*L',
  'pmol\\s*\\/\\s*L',
  'µIU\\s*\\/\\s*mL',
  'uIU\\s*\\/\\s*mL',
  'mIU\\s*\\/\\s*mL',
  'mIU\\s*\\/\\s*L',
  'mEq\\s*\\/\\s*L',
  'mOsm\\s*\\/\\s*kg',
  'mg\\s*\\/\\s*24\\s*h(?:rs?)?',
  'g\\s*\\/\\s*24\\s*h(?:rs?)?',
  'mg\\s*\\/\\s*dL',
  'µg\\s*\\/\\s*dL',
  'ug\\s*\\/\\s*dL',
  'mcg\\s*\\/\\s*dL',
  'ng\\s*\\/\\s*dL',
  'pg\\s*\\/\\s*dL',
  'mg\\s*\\/\\s*L',
  'µg\\s*\\/\\s*L',
  'ug\\s*\\/\\s*L',
  'mcg\\s*\\/\\s*L',
  'ng\\s*\\/\\s*mL',
  'pg\\s*\\/\\s*mL',
  'ng\\s*\\/\\s*L',
  'g\\s*\\/\\s*dL',
  'g\\s*\\/\\s*L',
  'IU\\s*\\/\\s*mL',
  'IU\\s*\\/\\s*L',
  'U\\s*\\/\\s*mL',
  'U\\s*\\/\\s*L',
  'mL\\s*\\/\\s*min',
  'mm\\s*\\/\\s*hr?s?',
  'K\\s*\\/\\s*(?:µL|uL)',
  'M\\s*\\/\\s*(?:µL|uL)',
  '\\/\\s*(?:cumm|cu\\.?\\s*mm|hpf|HPF|lpf|LPF|µL|uL)',
  'mmHg',
  'bpm',
  'seconds?',
  'secs?',
  'sec',
  'ratio',
  'fL',
  'pg',
  '%',
  '°C',
  '°F'
].join('|');

const UNIT_REGEX_ANCHORED = new RegExp(`^(?:${UNIT_PATTERN})$`, 'i');
const VALUE_UNIT_START_REGEX = new RegExp(
  `^([+-]?\\d{1,3}(?:,\\d{2,3})*(?:\\.\\d+)?|[+-]?\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?(?=\\s|$|[()\\[\\],;|:/]|(?:Ref|Normal|Bio|Reference|Range|Below|Above|Up\\s*to|Upto|Less|Greater|More|[<>]))`,
  'i'
);

const SKIP_LINE_REGEX = new RegExp(
  '^(?:' +
    '(?:patient|pt\\.?(?=\\s*(?:name|id|no\\.?|age|sex|gender|dob|:))|full\\s+name|doctor|dr\\.?|physician|consultant|referr(?:ed|ing)|collected|received|reported|printed|sample|specimen|lab(?:oratory)?|hospital|clinic|diagnostic|pathology|department|center|centre|address|addr\\.?|residence|pin(?:code)?|postal|phone|ph\\.?|mobile|mob\\.?|tel(?:ephone)?|contact|email|e-mail|aadhaar|aadhar|uid|pan|mrn|uhid|pid|reg(?:istration)?|ip\\s*\\/?\\s*op|ipd|opd|bill|invoice|receipt|order|accession|barcode|visit|ward|bed|room|age|sex|gender|dob|d\\.?o\\.?b|date\\s+of\\s+birth|report\\s+date|sample\\s+date|collection\\s+date|date|time|page\\s+\\d+|end\\s+of\\s+report|nabl|cap|iso|license|signature|authoriz(?:ed|ing)|verifi(?:ed|cation)|method(?:ology)?|comment|comments|note|notes|interpretation|disclaimer|clinical\\s+notes?|summary|recommendations?|sr\\.?\\s*no|s\\.?\\s*no)\\b' +
    '|\\[(?:PATIENT|DOB|AGE|PHONE|AADHAAR|PAN|EMAIL|MRN|ADDRESS)-REDACTED\\]' +
    '|\\d{1,4}[-/.]\\d{1,2}[-/.]\\d{1,4}(?:\\s|$)' +
    '|\\d{1,2}:\\d{2}\\s*(?:AM|PM)?$' +
  ')',
  'i'
);

const HEADER_NAME_REGEX = /^(?:test(?:\s+name)?|parameter(?:\s+name)?|investigation(?:\s+name)?|analyte(?:\s+name)?|component(?:\s+name)?|assay(?:\s+name)?|description|biomarker|panel|profile|name|result|results|observed(?:\s+value)?|value|values|unit|units|reference(?:\s+range|\s+interval|\s+value)?|ref(?:\.?\s*range|\.?)|bio(?:logical)?\.?\s*ref(?:\.?\s*interval)?|normal(?:\s+range|\s+value)?|flag|status|remarks?|method|sr\.?\s*no|s\.?\s*no|page|report|patient|age|sex|gender|dob|date|phone|mobile|email|address|pin|pincode|sample\s*id|lab\s*id|mrn|uhid|patient\s*id|id|reg\s*no|ref\.?\s*by|referred\s*by)$/i;

const TRAILING_FLAG_REGEX = /(?:\s+(?:\[(?:HIGH|LOW|NORMAL|ABNORMAL|CRITICAL|H|L|CRIT)\]|\((?:HIGH|LOW|NORMAL|ABNORMAL|CRITICAL|H|L)\)|HIGH|LOW|NORMAL|ABNORMAL|CRITICAL|BORDERLINE|[HL!↑↓⚠*]))+\s*$/i;

const NUMBER_TOKEN = '\\d{1,3}(?:,\\d{2,3})*(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';

function parseNumericToken(token) {
  if (typeof token !== 'string') return null;
  const cleaned = token.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeOcrLine(line) {
  return String(line || '')
    .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, '-') // unicode dashes -> ASCII hyphen
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\uFF1C/g, '<')
    .replace(/\uFF1E/g, '>')
    .replace(/\u03BC/g, 'µ') // Greek mu -> micro sign
    .replace(/\u00A0/g, ' ') // non-breaking space
    .replace(/[•·]/g, ' ')
    .replace(/\t+/g, '   ')
    .trim();
}

function normalizeUnit(rawUnit) {
  if (!rawUnit || typeof rawUnit !== 'string') return '';
  return rawUnit
    .trim()
    .replace(/\u03BC/g, 'µ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*\*\s*/g, '*')
    .replace(/^x\s*10/i, 'x10')
    .replace(/^×\s*10/, '×10')
    .replace(/\s+hrs?$/i, 'hr')
    .replace(/\s+24\s*h$/i, '24h')
    .replace(/\s+/g, ' ');
}

function cleanBiomarkerName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  return rawName
    .replace(/^[\s|*_•·\-–—#]+/, '')
    .replace(/^\d{1,2}\s*[.)]\s+(?=[A-Za-z])/, '') // strip list numbering "1. Hemoglobin"
    .replace(/_/g, ' ')
    .replace(/[\s|:=–—\-]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isValidBiomarkerName(name) {
  if (!name || name.length < 2 || name.length > 72) return false;
  if (!/[A-Za-z]/.test(name)) return false;
  if (/\[[A-Z]+-REDACTED\]/i.test(name)) return false;
  if (HEADER_NAME_REGEX.test(name)) return false;
  if (SKIP_LINE_REGEX.test(name)) return false;
  if (UNIT_REGEX_ANCHORED.test(name)) return false;
  // Reject pure phone/date/ID-looking strings
  if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(name)) return false;
  if (/^\+?\d[\d\s-]{6,}$/.test(name)) return false;
  // Avoid prose sentences (too many words or ends in sentence period followed by word)
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 8) return false;
  return true;
}

function extractRefRange(rawRangeText) {
  if (!rawRangeText || typeof rawRangeText !== 'string') {
    return { refMin: null, refMax: null, matched: false };
  }

  let s = normalizeOcrLine(rawRangeText);
  // Strip wrappers and labels
  s = s.replace(/[()[\]|]/g, ' ');
  s = s.replace(
    /\b(?:biological\s+ref(?:erence)?\.?\s*(?:interval|range)?|bio\.?\s*ref\.?\s*(?:interval|range)?|reference\s*(?:range|interval|values?)?|ref\.?\s*(?:range|interval|values?)?|normal\s*(?:range|interval|values?)?|target\s*range|desirable\s*(?:range|level)?|optimal)\s*[:=-]?/gi,
    ' '
  );
  s = s.replace(TRAILING_FLAG_REGEX, ' ').trim();

  if (!s) return { refMin: null, refMax: null, matched: false };

  // Two-sided range: "12.0 - 16.5", "12.0 to 16.5", "150,000 - 450,000"
  const rangeMatch = s.match(
    new RegExp(`(?<![A-Za-z0-9.])(${NUMBER_TOKEN})\\s*(?:-|to)\\s*(${NUMBER_TOKEN})(?![0-9])`, 'i')
  );
  if (rangeMatch) {
    const refMin = parseNumericToken(rangeMatch[1]);
    const refMax = parseNumericToken(rangeMatch[2]);
    if (refMin !== null && refMax !== null && refMin <= refMax) {
      return { refMin, refMax, matched: true };
    }
  }

  // One-sided upper bound: "< 42", "<= 5.7", "Below 200", "Up to 150", "Less than 40"
  const upperMatch = s.match(
    new RegExp(`(?:<=|<|below|under|up\\s*to|upto|less\\s+than|not\\s+more\\s+than|max(?:imum)?\\s*[:=]?)\\s*(${NUMBER_TOKEN})`, 'i')
  );
  if (upperMatch) {
    const refMax = parseNumericToken(upperMatch[1]);
    if (refMax !== null) {
      return { refMin: null, refMax, matched: true };
    }
  }

  // One-sided lower bound: "> 40", ">= 60", "Above 40", "Greater than 60", "More than 60"
  const lowerMatch = s.match(
    new RegExp(`(?:>=|>|above|over|greater\\s+than|more\\s+than|at\\s+least|min(?:imum)?\\s*[:=]?)\\s*(${NUMBER_TOKEN})`, 'i')
  );
  if (lowerMatch) {
    const refMin = parseNumericToken(lowerMatch[1]);
    if (refMin !== null) {
      return { refMin, refMax: null, matched: true };
    }
  }

  return { refMin: null, refMax: null, matched: false };
}

function isPureRefRangeLine(line) {
  const cleaned = normalizeOcrLine(line)
    .replace(/^[|(\[\s]+/, '')
    .replace(/[|)\]\s]+$/, '')
    .trim();
  if (!cleaned) return false;
  if (/^(?:ref(?:erence)?\.?|bio(?:logical)?\.?\s*ref|normal|target|desirable|optimal)\b/i.test(cleaned)) {
    return extractRefRange(cleaned).matched;
  }
  const fullRangePattern = new RegExp(
    `^(?:(?:${NUMBER_TOKEN})\\s*(?:-|to)\\s*(${NUMBER_TOKEN})|(?:<=|<|>=|>|below|above|up\\s*to|upto|less\\s+than|greater\\s+than|more\\s+than)\\s*(${NUMBER_TOKEN}))(?:\\s*(?:${UNIT_PATTERN}))?$`,
    'i'
  );
  return fullRangePattern.test(cleaned);
}

/**
 * Deterministic reference-range classifier.
 *
 * Rules:
 * 1. If explicit `options.criticalLow` is provided and `value <= options.criticalLow`, returns 'critical'.
 * 2. If explicit `options.criticalHigh` is provided and `value >= options.criticalHigh`, returns 'critical'.
 * 3. By default (`options.useDefaultCritical` defaults to `false`), standard printed-bound checks return
 *    'low', 'normal', or 'high' only. When `options.useDefaultCritical === true` and both bounds are
 *    finite with `refMax > refMin`, values deviating by >= 0.5 * (refMax - refMin) beyond either bound
 *    are classified as 'critical'.
 * 4. If `refMin != null && value < refMin`, returns 'low'.
 * 5. If `refMax != null && value > refMax`, returns 'high'.
 * 6. Otherwise returns 'normal' (handles one-sided bounds and inclusive boundary equality cleanly).
 *
 * @param {number|string} value
 * @param {number|string|null|undefined} refMin
 * @param {number|string|null|undefined} refMax
 * @param {{ criticalLow?: number, criticalHigh?: number, useDefaultCritical?: boolean, criticalSpanRatio?: number }} [options]
 * @returns {'low'|'normal'|'high'|'critical'}
 */
export function classifyBiomarkerRange(value, refMin, refMax, options = {}) {
  const numVal = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(numVal)) {
    throw new TypeError(`Invalid biomarker numeric value: ${value}`);
  }

  const min =
    refMin !== null && refMin !== undefined && refMin !== '' && Number.isFinite(Number(refMin))
      ? Number(refMin)
      : null;
  const max =
    refMax !== null && refMax !== undefined && refMax !== '' && Number.isFinite(Number(refMax))
      ? Number(refMax)
      : null;

  const opts = options && typeof options === 'object' ? options : {};

  if (opts.criticalLow !== null && opts.criticalLow !== undefined && Number.isFinite(Number(opts.criticalLow))) {
    if (numVal <= Number(opts.criticalLow)) {
      return 'critical';
    }
  }
  if (opts.criticalHigh !== null && opts.criticalHigh !== undefined && Number.isFinite(Number(opts.criticalHigh))) {
    if (numVal >= Number(opts.criticalHigh)) {
      return 'critical';
    }
  }

  if (opts.useDefaultCritical === true && min !== null && max !== null && max > min) {
    const ratio = Number.isFinite(Number(opts.criticalSpanRatio)) && Number(opts.criticalSpanRatio) > 0
      ? Number(opts.criticalSpanRatio)
      : 0.5;
    const span = max - min;
    if (numVal <= min - ratio * span || numVal >= max + ratio * span) {
      return 'critical';
    }
  }

  if (min !== null && numVal < min) {
    return 'low';
  }
  if (max !== null && numVal > max) {
    return 'high';
  }
  return 'normal';
}

function parseValueUnitAndRemainder(segment) {
  let s = normalizeOcrLine(segment)
    .replace(/^[:=\-|]+\s*/, '')
    .replace(TRAILING_FLAG_REGEX, '')
    .trim();

  if (!s) return null;

  // Handle stray OCR space inside leading decimal like "12 . 5" -> "12.5"
  s = s.replace(/^(\d+)\s*\.\s*(\d+)/, '$1.$2');
  // Strip leading inequality flag on measured result if rare (e.g. "< 0.5") — keep value
  s = s.replace(/^[<>]=?\s*(?=\d)/, '');

  const match = s.match(VALUE_UNIT_START_REGEX);
  if (!match) return null;

  const value = parseNumericToken(match[1]);
  if (value === null) return null;

  const unit = normalizeUnit(match[2] || '');
  const remainder = s.slice(match[0].length).trim();

  return { value, unit, remainder };
}

function parsePipeDelimitedLine(normLine, rawLine) {
  const cells = normLine
    .split('|')
    .map((c) => c.trim())
    .filter((c, idx, arr) => {
      if ((idx === 0 || idx === arr.length - 1) && c === '') return false;
      return true;
    });

  if (cells.length < 2) return null;

  const name = cleanBiomarkerName(cells[0]);
  if (!isValidBiomarkerName(name)) return null;

  const valParsed = parseValueUnitAndRemainder(cells[1]);
  if (!valParsed) return null;

  let { value, unit, remainder } = valParsed;
  let refMin = null;
  let refMax = null;

  // Cell 2 could be unit, range, or combined
  const restCells = cells.slice(2);
  if (remainder) {
    const remRange = extractRefRange(remainder);
    if (remRange.matched) {
      refMin = remRange.refMin;
      refMax = remRange.refMax;
    }
  }

  for (const cell of restCells) {
    const cleanedCell = cell.replace(TRAILING_FLAG_REGEX, '').trim();
    if (!cleanedCell) continue;
    if (!unit && UNIT_REGEX_ANCHORED.test(cleanedCell)) {
      unit = normalizeUnit(cleanedCell);
      continue;
    }
    if (refMin === null && refMax === null) {
      const range = extractRefRange(cleanedCell);
      if (range.matched) {
        refMin = range.refMin;
        refMax = range.refMax;
        // Pick up unit inside ref cell only if result had no unit
        if (!unit) {
          const uMatch = cleanedCell.match(new RegExp(`(${UNIT_PATTERN})\\s*$`, 'i'));
          if (uMatch) unit = normalizeUnit(uMatch[1]);
        }
      }
    }
  }

  const status = classifyBiomarkerRange(value, refMin, refMax);
  return { name, value, unit, refMin, refMax, status, rawLine };
}

function parseSingleBiomarkerLine(rawLine) {
  const norm = normalizeOcrLine(rawLine);
  if (!norm) return null;

  // Strip outer border pipes first (e.g. "| ALT : 68 U/L (7 - 56) |") before counting internal column pipes
  const cleanedLine = norm.replace(/^\|+\s*/, '').replace(/\s*\|+$/, '').trim();
  if (!cleanedLine || SKIP_LINE_REGEX.test(cleanedLine)) return null;

  const internalPipeCount = (cleanedLine.match(/\|/g) || []).length;
  if (internalPipeCount >= 2) {
    return parsePipeDelimitedLine(norm, rawLine);
  }

  let namePart = '';
  let rightPart = '';

  // Strategy 1: Split on single internal pipe separating name | value ...
  if (internalPipeCount === 1) {
    const [left, right] = cleanedLine.split('|');
    namePart = left;
    rightPart = right;
  } else {
    // Strategy 2: Colon separator ONLY when the colon separates the biomarker label from the value
    // (NOT a trailing "Ref:" / "Normal:" label after an already-separated value column!)
    const colonMatch = cleanedLine.match(/^([^:]{2,72}):\s*([<>]=?\s*)?([+-]?\d.*)$/);
    const leftTrim = colonMatch ? colonMatch[1].trim() : '';
    const isTimeLike = colonMatch && /^\d{1,2}$/.test(leftTrim) && /^\d{2}(?:\s*(?:AM|PM))?$/i.test(colonMatch[3].trim());
    const leftIsRefLabel = /(?:^|\s{2,})(?:ref(?:erence)?\.?|normal|bio(?:logical)?\.?\s*ref|range)$/i.test(leftTrim);
    const leftHasColumnBreak = /[ \t]{2,}\S/.test(leftTrim) && /\d/.test(leftTrim);
    if (colonMatch && !isTimeLike && !leftIsRefLabel && !leftHasColumnBreak) {
      namePart = colonMatch[1];
      rightPart = `${colonMatch[2] || ''}${colonMatch[3]}`;
    } else {
      // Strategy 3: Multi-space column separation ("Hemoglobin   12.5   g/dL   12.0 - 16.5")
      const multiSpaceMatch = cleanedLine.match(/^(.+?)[ \t]{2,}((?:[<>]=?[ \t]*)?[+-]?\d.*)$/);
      if (multiSpaceMatch) {
        namePart = multiSpaceMatch[1];
        rightPart = multiSpaceMatch[2];
      } else {
        // Strategy 4: Single-space separation ("Hemoglobin 12.5 g/dL 12.0 - 16.5")
        const singleSpaceMatch = cleanedLine.match(
          /^([A-Za-z0-9().,/'\-+ ]{2,72}?)\s+([<>]=?\s*)?([+-]?\d{1,3}(?:,\d{2,3})*(?:\.\d+)?|[+-]?\d+(?:\.\d+)?)\s*(.*)$/
        );
        if (singleSpaceMatch) {
          namePart = singleSpaceMatch[1];
          rightPart = `${singleSpaceMatch[2] || ''}${singleSpaceMatch[3]} ${singleSpaceMatch[4]}`.trim();
        } else {
          return null;
        }
      }
    }
  }

  const name = cleanBiomarkerName(namePart);
  if (!isValidBiomarkerName(name)) return null;

  const valParsed = parseValueUnitAndRemainder(rightPart);
  if (!valParsed) return null;

  let { value, unit, remainder } = valParsed;

  // Guard: require either a recognized unit, a reference range, or a well-known unitless biomarker
  const refParsed = extractRefRange(remainder);
  const { refMin, refMax } = refParsed;

  const isUnitlessKnown = /\b(?:inr|ph|ratio|specific\s+gravity|sg|index|score|grade)\b/i.test(name);
  if (!unit && !refParsed.matched && !isUnitlessKnown) {
    return null;
  }

  // Fallback unit extraction if unit appeared right after the range (e.g. "70 - 99 mg/dL")
  if (!unit && refParsed.matched) {
    const trailingUnit = remainder
      .replace(TRAILING_FLAG_REGEX, '')
      .replace(/[()[\]]/g, ' ')
      .trim()
      .match(new RegExp(`(${UNIT_PATTERN})\\s*$`, 'i'));
    if (trailingUnit) {
      unit = normalizeUnit(trailingUnit[1]);
    }
  }

  // Guard against matching addresses/dates/metadata where a trailing non-unit word slipped through
  if (remainder && !refParsed.matched) {
    const strippedRem = remainder.replace(TRAILING_FLAG_REGEX, '').replace(/[()[\]]/g, '').trim();
    if (!unit && strippedRem.length > 0 && !UNIT_REGEX_ANCHORED.test(strippedRem)) {
      return null;
    }
    if (/\b(?:road|street|avenue|lane|nagar|colony|sector|years?|yrs?|old|male|female|tel|mobile|phone)\b/i.test(strippedRem)) {
      return null;
    }
  }

  // Clean stray OCR trailing flags in name just in case
  const status = classifyBiomarkerRange(value, refMin, refMax);
  return { name, value, unit, refMin, refMax, status, rawLine: rawLine.trim() };
}

/**
 * Pure deterministic biomarker parser for digital and OCR-noisy medical lab text.
 * Supports multi-column tables, colon/pipe/space-separated lines, one-sided and
 * two-sided reference bounds, unicode units, and multi-line OCR wrapping.
 *
 * @param {string} rawText
 * @returns {Array<{ name: string, value: number, unit: string, refMin: number|null, refMax: number|null, status: 'low'|'normal'|'high'|'critical', rawLine: string }>}
 */
export function parseBiomarkersFromText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return [];
  }

  const lines = rawText.split(/\r?\n/);
  const results = [];
  let pendingName = null;
  let pendingNameRaw = '';

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) {
      pendingName = null;
      pendingNameRaw = '';
      continue;
    }

    const norm = normalizeOcrLine(rawLine);

    // Case B: Line is strictly a reference range belonging to the previous extracted biomarker
    if (results.length > 0 && isPureRefRangeLine(norm)) {
      const prev = results[results.length - 1];
      if (prev.refMin === null && prev.refMax === null) {
        const ref = extractRefRange(norm);
        if (ref.matched) {
          prev.refMin = ref.refMin;
          prev.refMax = ref.refMax;
          prev.status = classifyBiomarkerRange(prev.value, prev.refMin, prev.refMax);
          prev.rawLine = `${prev.rawLine} | ${rawLine}`;
          pendingName = null;
          continue;
        }
      }
    }

    // Case A: Pending standalone biomarker name from previous line + value/unit on current line
    if (pendingName) {
      const valParsed = parseValueUnitAndRemainder(norm);
      if (valParsed) {
        const refParsed = extractRefRange(valParsed.remainder);
        const isUnitlessKnown = /\b(?:inr|ph|ratio|specific\s+gravity|sg|index|score|grade)\b/i.test(pendingName);
        if (valParsed.unit || refParsed.matched || isUnitlessKnown) {
          let unit = valParsed.unit;
          if (!unit && refParsed.matched) {
            const trailingUnit = valParsed.remainder
              .replace(TRAILING_FLAG_REGEX, '')
              .replace(/[()[\]]/g, ' ')
              .trim()
              .match(new RegExp(`(${UNIT_PATTERN})\\s*$`, 'i'));
            if (trailingUnit) unit = normalizeUnit(trailingUnit[1]);
          }
          const status = classifyBiomarkerRange(valParsed.value, refParsed.refMin, refParsed.refMax);
          results.push({
            name: pendingName,
            value: valParsed.value,
            unit,
            refMin: refParsed.refMin,
            refMax: refParsed.refMax,
            status,
            rawLine: `${pendingNameRaw} ${rawLine}`.trim()
          });
          pendingName = null;
          pendingNameRaw = '';
          continue;
        }
      }
      pendingName = null;
      pendingNameRaw = '';
    }

    // Normal single-line parse
    const parsed = parseSingleBiomarkerLine(rawLine);
    if (parsed) {
      results.push(parsed);
      continue;
    }

    // Potential standalone biomarker name for multi-line OCR wrapping
    if (!SKIP_LINE_REGEX.test(norm) && !/\d{2,}/.test(norm.replace(/B12|D3|CA-?125|25-OH|HbA1c|T3|T4|1,25/gi, ''))) {
      const candidateName = cleanBiomarkerName(norm.replace(/[:|]+$/, ''));
      if (isValidBiomarkerName(candidateName) && candidateName.split(/\s+/).length <= 5 && !/[.?!]$/.test(norm)) {
        pendingName = candidateName;
        pendingNameRaw = rawLine;
      }
    }
  }

  return results;
}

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
