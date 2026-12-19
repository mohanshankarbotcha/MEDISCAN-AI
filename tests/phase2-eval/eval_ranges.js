/**
 * Check 2 — Reference-Range Comparison Accuracy (target: >= 98%)
 *
 * Imports the real `classifyBiomarkerRange` and `parseBiomarkersFromText` from
 * `backend/src/agents/medicalAnalysis.agent.js`.
 *
 * Evaluates:
 * 1. Direct classifier accuracy: `classifyBiomarkerRange(value, refMin, refMax, opts)`
 *    against `expectedStatus` for every groundTruth biomarker (passing
 *    `criticalLow`/`criticalHigh` only when explicitly present in the entry).
 * 2. End-to-end extracted-bound accuracy: matches parsed biomarkers from
 *    `parseBiomarkersFromText(report.text)` to groundTruth and compares
 *    `classifyBiomarkerRange(ext.value, ext.refMin, ext.refMax, opts)` vs `expectedStatus`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  classifyBiomarkerRange,
  parseBiomarkersFromText
} from '../../backend/src/agents/medicalAnalysis.agent.js';
import { namesMatch, numericValuesMatch, unitsMatch } from './eval_extraction.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATASET_PATH = path.join(__dirname, 'datasets', 'reports_30.json');
const ACCURACY_THRESHOLD = 98;

function buildCriticalOptions(gt) {
  const opts = {};
  if (gt.criticalLow !== undefined && gt.criticalLow !== null) {
    opts.criticalLow = gt.criticalLow;
  }
  if (gt.criticalHigh !== undefined && gt.criticalHigh !== null) {
    opts.criticalHigh = gt.criticalHigh;
  }
  return opts;
}

export async function runRangesEval(options = {}) {
  const datasetPath = options.datasetPath || DEFAULT_DATASET_PATH;
  const raw = fs.readFileSync(datasetPath, 'utf8');
  const dataset = JSON.parse(raw);
  const reports = Array.isArray(dataset.reports) ? dataset.reports : [];

  let exactMatches = 0;
  let totalChecked = 0;
  const mismatches = [];

  let e2eExactMatches = 0;
  let e2eMatchedCount = 0;
  let e2eUnmatchedCount = 0;
  const e2eMismatches = [];

  const statusBreakdown = {
    low: { total: 0, matched: 0 },
    normal: { total: 0, matched: 0 },
    high: { total: 0, matched: 0 },
    critical: { total: 0, matched: 0 }
  };

  for (const report of reports) {
    const groundTruth = Array.isArray(report.groundTruth) ? report.groundTruth : [];
    const extracted = parseBiomarkersFromText(report.text);
    const usedExt = new Set();

    for (const gt of groundTruth) {
      totalChecked += 1;
      const critOpts = buildCriticalOptions(gt);
      const predicted = classifyBiomarkerRange(gt.value, gt.refMin, gt.refMax, critOpts);

      if (statusBreakdown[gt.expectedStatus]) {
        statusBreakdown[gt.expectedStatus].total += 1;
      }

      if (predicted === gt.expectedStatus) {
        exactMatches += 1;
        if (statusBreakdown[gt.expectedStatus]) {
          statusBreakdown[gt.expectedStatus].matched += 1;
        }
      } else {
        mismatches.push({
          reportId: report.id,
          name: gt.name,
          value: gt.value,
          refMin: gt.refMin,
          refMax: gt.refMax,
          criticalOpts: Object.keys(critOpts).length ? critOpts : undefined,
          expectedStatus: gt.expectedStatus,
          predictedStatus: predicted
        });
      }

      // End-to-end check against extracted bounds
      let matchIdx = -1;
      for (let i = 0; i < extracted.length; i++) {
        if (usedExt.has(i)) continue;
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

      if (matchIdx === -1) {
        e2eUnmatchedCount += 1;
        e2eMismatches.push({
          reportId: report.id,
          name: gt.name,
          reason: 'unmatched_in_extraction',
          expectedStatus: gt.expectedStatus
        });
      } else {
        usedExt.add(matchIdx);
        e2eMatchedCount += 1;
        const ext = extracted[matchIdx];
        const e2ePredicted = classifyBiomarkerRange(ext.value, ext.refMin, ext.refMax, critOpts);
        if (e2ePredicted === gt.expectedStatus) {
          e2eExactMatches += 1;
        } else {
          e2eMismatches.push({
            reportId: report.id,
            name: gt.name,
            reason: 'status_mismatch',
            extracted: { value: ext.value, refMin: ext.refMin, refMax: ext.refMax },
            expected: { value: gt.value, refMin: gt.refMin, refMax: gt.refMax },
            expectedStatus: gt.expectedStatus,
            predictedStatus: e2ePredicted
          });
        }
      }
    }
  }

  const accuracy = totalChecked > 0 ? Number(((exactMatches / totalChecked) * 100).toFixed(2)) : 0;
  const e2eAccuracy = totalChecked > 0 ? Number(((e2eExactMatches / totalChecked) * 100).toFixed(2)) : 0;
  const e2eMatchedOnlyAccuracy =
    e2eMatchedCount > 0 ? Number(((e2eExactMatches / e2eMatchedCount) * 100).toFixed(2)) : 0;

  return {
    check: 'ranges',
    threshold: ACCURACY_THRESHOLD,
    totalReports: reports.length,
    totalChecked,
    exactMatches,
    accuracy,
    passed: accuracy >= ACCURACY_THRESHOLD,
    statusBreakdown,
    mismatches,
    endToEnd: {
      matchedExtracted: e2eMatchedCount,
      unmatchedExtracted: e2eUnmatchedCount,
      exactMatches: e2eExactMatches,
      accuracyAll: e2eAccuracy,
      accuracyMatchedOnly: e2eMatchedOnlyAccuracy,
      mismatches: e2eMismatches
    }
  };
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const result = await runRangesEval();
  console.log(`\n[Check 2: Reference-Range Comparison]`);
  console.log(
    `Direct Classifier: ${result.exactMatches}/${result.totalChecked} (${result.accuracy}%) (threshold >= ${result.threshold}%) -> ${result.passed ? 'PASS' : 'FAIL'}`
  );
  console.log(
    `End-to-End (extracted bounds): ${result.endToEnd.exactMatches}/${result.totalChecked} (${result.endToEnd.accuracyAll}% overall; ${result.endToEnd.exactMatches}/${result.endToEnd.matchedExtracted} = ${result.endToEnd.accuracyMatchedOnly}% among matched; ${result.endToEnd.unmatchedExtracted} unmatched)`
  );
  console.log(`Status Breakdown:`, JSON.stringify(result.statusBreakdown));
  if (result.mismatches.length > 0) {
    console.log(`\nDirect mismatches (${result.mismatches.length}):`);
    for (const m of result.mismatches.slice(0, 10)) {
      console.log(`  - ${m.reportId} ${m.name}: val=${m.value} [${m.refMin}, ${m.refMax}] expected=${m.expectedStatus} got=${m.predictedStatus}`);
    }
  }
  if (result.endToEnd.mismatches.length > 0) {
    console.log(`\nEnd-to-end mismatches (${result.endToEnd.mismatches.length}):`);
    for (const m of result.endToEnd.mismatches.slice(0, 10)) {
      console.log(`  - ${m.reportId} ${m.name} (${m.reason}):`, JSON.stringify(m));
    }
  }
  if (!result.passed) {
    process.exitCode = 1;
  }
}
