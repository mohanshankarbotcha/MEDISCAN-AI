/**
 * Check 4 — PII Scrubbing Evaluation (target: 0 leaks across 20 reports)
 *
 * Imports the real `DataPrivacyAgent` from
 * `backend/src/agents/dataPrivacy.agent.js` and passes all 20 synthetic Indian
 * clinical reports through `agent.scrubAndValidate(report.text)`.
 *
 * Checks every `plantedIdentifiers` item via:
 * 1. Case-insensitive substring match against scrubbed text
 * 2. Normalized digits-only leak detection for phone / Aadhaar numbers
 *    (any identifier with >= 10 digits)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DataPrivacyAgent } from '../../backend/src/agents/dataPrivacy.agent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATASET_PATH = path.join(__dirname, 'datasets', 'pii_reports_20.json');

function extractDigitSequences(text) {
  const matches = String(text || '').match(/[+]?\d[\d\s().-]{6,}\d/g) || [];
  return matches.map((m) => m.replace(/\D/g, '')).filter((d) => d.length >= 8);
}

function checkIdentifierLeak(identifier, scrubbedText, scrubbedLower, scrubbedDigitRuns) {
  const idLower = String(identifier || '').toLowerCase();
  if (idLower && scrubbedLower.includes(idLower)) {
    return { leaked: true, matchType: 'substring' };
  }

  // Normalized digits-only check for phone numbers & Aadhaar (>= 10 digits)
  const idDigits = String(identifier || '').replace(/\D/g, '');
  if (idDigits.length >= 10) {
    const candidates = [idDigits];
    // For Indian numbers prefixed with 91 (12 digits), also check trailing 10-digit subscriber number
    if (idDigits.length === 12 && idDigits.startsWith('91')) {
      candidates.push(idDigits.slice(2));
    }
    for (const run of scrubbedDigitRuns) {
      for (const cand of candidates) {
        if (run.includes(cand)) {
          return { leaked: true, matchType: 'digits_normalized' };
        }
      }
    }
  }

  return { leaked: false, matchType: null };
}

export async function runPiiEval(options = {}) {
  const datasetPath = options.datasetPath || DEFAULT_DATASET_PATH;
  const raw = fs.readFileSync(datasetPath, 'utf8');
  const dataset = JSON.parse(raw);
  const reports = Array.isArray(dataset.reports) ? dataset.reports : [];

  const agent = new DataPrivacyAgent();
  let totalLeaks = 0;
  let totalIdentifiers = 0;
  let totalRedactions = 0;
  let reportsPassed = 0;

  const perReport = [];
  const leakDetails = [];
  let sampleRedacted = null;

  for (const report of reports) {
    const { scrubbedText, scrubReport } = await agent.scrubAndValidate(report.text);
    const scrubbedLower = scrubbedText.toLowerCase();
    const scrubbedDigitRuns = extractDigitSequences(scrubbedText);
    const identifiers = Array.isArray(report.plantedIdentifiers) ? report.plantedIdentifiers : [];

    totalIdentifiers += identifiers.length;
    totalRedactions += scrubReport?.totalRedactions ?? 0;

    const reportLeaks = [];
    for (const id of identifiers) {
      const check = checkIdentifierLeak(id, scrubbedText, scrubbedLower, scrubbedDigitRuns);
      if (check.leaked) {
        reportLeaks.push({ identifier: id, matchType: check.matchType });
        leakDetails.push({
          reportId: report.id,
          identifier: id,
          matchType: check.matchType
        });
      }
    }

    totalLeaks += reportLeaks.length;
    const reportPassed = reportLeaks.length === 0;
    if (reportPassed) reportsPassed += 1;

    if (!sampleRedacted && reportPassed) {
      sampleRedacted = {
        id: report.id,
        reportType: report.reportType,
        before: report.text,
        after: scrubbedText,
        redactions: scrubReport?.totalRedactions ?? 0,
        breakdown: scrubReport?.breakdown ?? {}
      };
    }

    perReport.push({
      id: report.id,
      reportType: report.reportType,
      identifiersCount: identifiers.length,
      redactions: scrubReport?.totalRedactions ?? 0,
      leaksCount: reportLeaks.length,
      leaks: reportLeaks,
      passed: reportPassed
    });
  }

  return {
    check: 'pii',
    threshold: 0,
    totalReports: reports.length,
    reportsPassed,
    totalIdentifiers,
    totalRedactions,
    totalLeaks,
    passed: totalLeaks === 0,
    leakDetails,
    sampleRedacted,
    perReport
  };
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const result = await runPiiEval();
  console.log(`\n[Check 4: PII Scrubbing]`);
  console.log(
    `Reports: ${result.reportsPassed}/${result.totalReports} clean | Identifiers: ${result.totalIdentifiers} | Redactions: ${result.totalRedactions} | Leaks: ${result.totalLeaks} (threshold == 0) -> ${result.passed ? 'PASS' : 'FAIL'}`
  );
  if (result.leakDetails.length > 0) {
    console.log(`\nLeaks (${result.leakDetails.length}):`);
    for (const l of result.leakDetails) {
      console.log(`  - ${l.reportId} [${l.matchType}]: "${l.identifier}"`);
    }
  }
  if (!result.passed) {
    process.exitCode = 1;
  }
}
