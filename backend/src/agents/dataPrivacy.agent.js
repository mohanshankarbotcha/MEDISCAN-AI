/**
 * DATA PRIVACY AGENT — Midiscanai Multi-Agent System
 *
 * Responsibility: HIPAA-compliant PII scrubbing before any medical text
 * is sent to an external AI API. Removes patient names, dates of birth,
 * Aadhaar numbers, PAN numbers, phone numbers, email addresses, medical
 * record numbers, and home addresses from the extracted text. Returns the
 * scrubbed text and a report showing what was redacted. This agent ensures
 * no patient-identifying information leaves the server.
 *
 * Built by BMS
 */

const REDACTION_TOKENS = Object.freeze([
  '[PATIENT-REDACTED]',
  '[DOB-REDACTED]',
  '[AGE-REDACTED]',
  '[PHONE-REDACTED]',
  '[AADHAAR-REDACTED]',
  '[PAN-REDACTED]',
  '[EMAIL-REDACTED]',
  '[MRN-REDACTED]',
  '[ADDRESS-REDACTED]'
]);

// Non-patient label prefixes that should not trigger generic "Name:" redaction
const NON_PATIENT_NAME_PREFIX = '(?<!\\b(?:Test|Lab|Laboratory|Parameter|Hospital|Facility|Report|Assay|Component|Panel|Analyte|Investigation|Sample|Specimen|File|Method|Department|Clinic|Center|Centre|Drug|Medicine|Brand|Generic|Machine|Analyzer|Device|Kit|Reagent|Company|Test\\s+Parameter|Profile|Package|Service|Branch|Institution|Institute)\\s+)';

// Clinical/metadata tokens that end a name value when placed on the same line
const NAME_STOP_LOOKAHEAD = '(?=\\s*(?:\\||\\t|\\r?\\n|$|,\\s*(?:Age|Sex|Gender|DOB|D\\.?O\\.?B|Date|ID|MRN|UHID|PID|Phone|Mobile|Tel|Contact|Email|Address|PIN|Pincode|Sample|Lab\\s*ID|Reg\\b)|\\s{2,}(?:Age|Sex|Gender|DOB|D\\.?O\\.?B|Report|Sample|Collection|Date|ID|MRN|UHID|PID|Phone|Mobile|Tel|Contact|Email|Address|PIN|Pincode|Lab\\s*ID|Reg\\b|Ref\\.?\\s*By|Referred)))';

// Common single words following titles (Mr./Ms./Dr./etc.) that are clinical/header terms, not person names
const NON_PERSON_TITLE_STOP = '(?!(?:Age|Sex|Gender|DOB|Date|Report|Sample|Collection|Lab|Hospital|Clinic|Phone|Mobile|Tel|Email|Address|PIN|MRN|UHID|ID|Hemoglobin|Glucose|HbA1c|Creatinine|Cholesterol|Normal|High|Low|Critical|Pending|Final|Verified|Signature|Page|Result|Reference|Interval|Range|Unit|Units|Test|Panel|Method|Specimen|Serum|Plasma|Blood|Urine|Fasting|Random|Post)\\b)';

/**
 * Pure PII scrubbing function used by DataPrivacyAgent and evaluation suites.
 * Redacts patient names, titles, DOB, age, phones, emails, Aadhaar, PAN,
 * hospital/government IDs, addresses, and labeled PIN codes while preserving
 * clinical measurements, reference ranges, and report dates.
 *
 * @param {string} text
 * @returns {string}
 */
export function scrubPII(text) {
  if (typeof text !== 'string' || !text) {
    return typeof text === 'string' ? text : '';
  }

  let scrubbed = text;

  // 1. Email addresses (before name/ID patterns to avoid partial redactions)
  scrubbed = scrubbed.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    '[EMAIL-REDACTED]'
  );

  // 2. Labeled Aadhaar / UIDAI (before generic ID and phone patterns)
  scrubbed = scrubbed.replace(
    /\b(?:Aadhaar|Aadhar|UIDAI|UID)(?:\s*(?:No\.?|Number|ID|#))?\s*[:=-]\s*(?:[Xx*\d]{4}[\s-]?[Xx*\d]{4}[\s-]?\d{4}|\d{12})\b/gi,
    'Aadhaar: [AADHAAR-REDACTED]'
  );

  // 3. Labeled PAN (before generic ID patterns)
  scrubbed = scrubbed.replace(
    /\bPAN(?:\s*(?:No\.?|Number|ID|Card))?\s*[:=-]\s*[A-Za-z]{5}\d{4}[A-Za-z]\b/gi,
    'PAN: [PAN-REDACTED]'
  );

  // 4. Labeled government & hospital IDs (MRN, UHID, Patient ID, Reg No, IP/OP No, Lab ID, ABHA, etc.)
  scrubbed = scrubbed.replace(
    /\b(?:MRN|Medical\s+Record\s*(?:No\.?|Number|#)|Record\s*(?:No\.?|Number|#)|UHID|Patient\s*ID|Pt\.?\s*ID|PID|Reg(?:istration)?\.?\s*(?:No\.?|Number|#)|IP\s*\/\s*OP\s*(?:No\.?|Number|ID|#)|IPD\s*\/\s*OPD\s*(?:No\.?|Number|ID|#)|(?:IP|OP|IPD|OPD)\s*(?:No\.?|Number|ID|#)|Lab\s*(?:ID|No\.?|Number|#)|Sample\s*(?:ID|No\.?|Number|#)|Specimen\s*(?:ID|No\.?|Number|#)|Accession\s*(?:No\.?|Number|ID|#)|Barcode(?:\s*(?:ID|No\.?))?|Health\s*ID|ABHA(?:\s*(?:ID|No\.?|Number))?|Ayushman\s*ID|Insurance\s*(?:ID|No\.?)|Policy\s*(?:No\.?|Number|#)|Episode\s*(?:No\.?|ID)|Visit\s*(?:ID|No\.?)|Encounter\s*(?:ID|No\.?)|Order\s*(?:ID|No\.?)|Bill\s*(?:No\.?|Number|#)|Invoice\s*(?:No\.?|Number|#)|Hospital\s*(?:ID|No\.?)|Case\s*(?:No\.?|ID)|File\s*(?:No\.?|ID)|Ref\.?\s*ID|ID\s*(?:No\.?|Number))\s*[:=-]\s*(?!\[[A-Z]+-REDACTED\])[A-Za-z0-9][A-Za-z0-9/_-]{2,}\b/gi,
    'ID: [MRN-REDACTED]'
  );

  // 5. Unlabeled Aadhaar (12-digit spaced/hyphenated/contiguous; does not match YYYY-MM-DD dates)
  scrubbed = scrubbed.replace(
    /(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?!\d)|(?<!\d)\d{12}(?!\d)/g,
    '[AADHAAR-REDACTED]'
  );

  // 6. Unlabeled PAN (strict uppercase 5 letters + 4 digits + 1 letter)
  scrubbed = scrubbed.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN-REDACTED]');

  // 7. Labeled Phone / Mobile / Tel / Contact (covers mobiles & Indian landlines)
  scrubbed = scrubbed.replace(
    /\b(?:Phone|Ph\.?(?:\s*No\.?)?|Mobile|Mob\.?(?:\s*No\.?)?|Tel(?:ephone)?\.?(?:\s*No\.?)?|Contact(?:\s*No\.?|\s*Number)?|Cell(?:\s*No\.?)?|WhatsApp)\s*[:=-]\s*(?!\[[A-Z]+-REDACTED\])\+?\d[\d\s().-]{6,17}\d\b/gi,
    'Phone: [PHONE-REDACTED]'
  );

  // 8. Unlabeled Indian phone / mobile numbers (+91 / 91 / 0 prefix, spaced or hyphenated)
  scrubbed = scrubbed.replace(
    /(?<!\d)(?:\+91[\s.-]?|91[\s.-]|0)?[6-9]\d{4}[\s.-]?\d{5}(?!\d)|(?<!\d)(?:\+91[\s.-]?|91[\s.-]|0)?[6-9]\d{2}[\s.-]\d{3}[\s.-]\d{4}(?!\d)|(?<!\d)(?:\+91[\s.-]?|0)?[6-9]\d{3}[\s.-]\d{3}[\s.-]\d{3}(?!\d)/g,
    '[PHONE-REDACTED]'
  );

  // 9. Date of Birth (preserves Report Date / Sample Date / Collection Date)
  scrubbed = scrubbed.replace(
    /\b(?:DOB|D\.O\.B\.?|Date\s*of\s*Birth|Birth\s*Date)\s*[:=-]\s*(?:\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9},?\s+\d{4})/gi,
    'DOB: [DOB-REDACTED]'
  );

  // 10. Labeled Age / Age/Sex / Age/Gender
  scrubbed = scrubbed.replace(
    /\b(?:Age(?:\s*\/\s*(?:Sex|Gender))?)\s*[:=-]\s*\d{1,3}\s*(?:years?|yrs?|y)?(?:\s*\/\s*(?:M|F|Male|Female|Other|O))?\b/gi,
    'Age: [AGE-REDACTED]'
  );

  // 11. Labeled Patient Name fields (handles Indian multi-word names, initials, hyphenated, ALL CAPS; never crosses newlines)
  const explicitPatientLabelRegex = new RegExp(
    `\\b(?:Patient(?:'s)?[ \\t]*Name|Name[ \\t]+of[ \\t]+Patient|Full[ \\t]*Name|Pt\\.?[ \\t]*Name|Patient|Pt\\.?)\\s*[:=-][ \\t]*(?!\\[PATIENT-REDACTED\\])(?:(?:Mr|Mrs|Ms|Miss|Dr|Prof|Shri|Smt|Kumari|Master|Baby[ \\t]+of)\\.?[ \\t]+)?[A-Za-z][A-Za-z.'-]*(?:[ \\t]+(?:S\\/o|D\\/o|W\\/o|[A-Za-z][A-Za-z.'-]*)){0,6}${NAME_STOP_LOOKAHEAD}`,
    'gi'
  );
  scrubbed = scrubbed.replace(explicitPatientLabelRegex, (match) => {
    const val = match.replace(/^[^:=-]+[:=-]\s*/, '').trim();
    // Guard against accidentally redacting pure lab values/dates
    if (/^\d/.test(val) || /\b(?:mg\/dL|g\/dL|mmol\/L|U\/L|IU\/L|mIU\/L)\b/i.test(val)) {
      return match;
    }
    return 'Patient Name: [PATIENT-REDACTED]';
  });

  // 12. Generic "Name:" label (guarded against Test Name / Lab Name / Parameter Name / etc.; never crosses newlines)
  const genericNameLabelRegex = new RegExp(
    `${NON_PATIENT_NAME_PREFIX}\\bName[ \\t]*[:=-][ \\t]*(?!\\[PATIENT-REDACTED\\])(?:(?:Mr|Mrs|Ms|Miss|Dr|Prof|Shri|Smt|Kumari|Master)\\.?[ \\t]+)?[A-Za-z][A-Za-z.'-]*(?:[ \\t]+(?:S\\/o|D\\/o|W\\/o|[A-Za-z][A-Za-z.'-]*)){0,5}${NAME_STOP_LOOKAHEAD}`,
    'gi'
  );
  scrubbed = scrubbed.replace(genericNameLabelRegex, (match) => {
    const val = match.replace(/^[^:=-]+[:=-]\s*/, '').trim();
    if (/^\d/.test(val) || /\b(?:mg\/dL|g\/dL|mmol\/L|U\/L|IU\/L|mIU\/L)\b/i.test(val)) {
      return match;
    }
    return 'Patient Name: [PATIENT-REDACTED]';
  });

  // 13. Titled person names anywhere in text (horizontal whitespace only so lines never merge)
  const titledNameRegex = new RegExp(
    `\\b(?:Mr|Mrs|Ms|Miss|Dr|Prof|Shri|Smt|Kumari|Master)\\.?[ \\t]+${NON_PERSON_TITLE_STOP}[A-Z][a-zA-Z.'-]*(?:[ \\t]+${NON_PERSON_TITLE_STOP}[A-Z][a-zA-Z.'-]*){0,3}`,
    'g'
  );
  scrubbed = scrubbed.replace(titledNameRegex, '[PATIENT-REDACTED]');

  // 14. Labeled Address / Residence fields
  scrubbed = scrubbed.replace(
    /\b(?:Residential\s+Address|Home\s+Address|Street\s+Address|Mailing\s+Address|Address|Addr\.?|Residence|Residing\s+at)\s*[:=-]\s*(?!\[ADDRESS-REDACTED\])[^\r\n|]+/gi,
    'Address: [ADDRESS-REDACTED]'
  );

  // 15. Labeled Indian PIN / Postal codes
  scrubbed = scrubbed.replace(
    /\b(?:PIN(?:\s*Code)?|Pincode|Postal\s*Code|Zip(?:\s*Code)?)\s*[:=-]?\s*\d{6}\b/gi,
    'PIN: [ADDRESS-REDACTED]'
  );

  // 16. Unlabeled street addresses (house/flat number + Indian/standard street suffix)
  scrubbed = scrubbed.replace(
    /\b(?:Flat\s*(?:No\.?)?|House\s*(?:No\.?)?|H\.?\s*No\.?|Plot\s*(?:No\.?)?|Door\s*(?:No\.?)?|D\.?\s*No\.?)\s*[:#.-]?\s*[A-Za-z0-9/-]+[^\r\n|]*/gi,
    '[ADDRESS-REDACTED]'
  );
  scrubbed = scrubbed.replace(
    /\b\d{1,5}[A-Za-z]?(?:[/,-]\d{1,4}[A-Za-z]?)?[,\s]+(?:[A-Za-z0-9.'-]+[,\s]+){1,6}(?:Road|Rd\.?|Street|St\.?|Avenue|Ave\.?|Lane|Ln\.?|Nagar|Colony|Sector|Layout|Marg|Enclave|Vihar|Puram|Extension|Ext\.?|Apartments?|Apts?\.?|Residency|Cross)\b[^\r\n|]*/gi,
    '[ADDRESS-REDACTED]'
  );

  return scrubbed;
}

/**
 * Counts redaction tokens inserted into scrubbed text.
 *
 * @param {string} original
 * @param {string} scrubbed
 * @returns {{ totalRedactions: number, breakdown: Record<string, number>, timestamp: string }}
 */
export function generateScrubReport(original, scrubbed) {
  const counts = {};
  let totalRedactions = 0;
  for (const token of REDACTION_TOKENS) {
    const escaped = token.replace(/[[\]]/g, '\\$&');
    const count = (scrubbed.match(new RegExp(escaped, 'g')) || []).length;
    if (count > 0) {
      counts[token] = count;
      totalRedactions += count;
    }
  }
  return { totalRedactions, breakdown: counts, timestamp: new Date().toISOString() };
}

export class DataPrivacyAgent {

  constructor() {
    this.agentId = 'DATA_PRIVACY';
  }

  async scrubAndValidate(text) {
    console.log(`[${this.agentId}] Starting PII scrubbing`);
    const scrubbedText = this._scrubPII(text);
    const scrubReport = this._generateScrubReport(text, scrubbedText);
    console.log(`[${this.agentId}] PII scrubbing complete — ${scrubReport.totalRedactions} items redacted`);
    return { scrubbedText, scrubReport };
  }

  _scrubPII(text) {
    return scrubPII(text);
  }

  _generateScrubReport(original, scrubbed) {
    return generateScrubReport(original, scrubbed);
  }
}
