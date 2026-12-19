/**
 * R4.4 — Upload Security Verification Script
 *
 * Imports the real `validateUploadFile` from
 * `backend/src/middleware/upload.middleware.js` and verifies:
 *   - All 10 invalid / oversized / spoofed file cases are rejected (413 / 415)
 *   - All 5 valid clinical file formats are allowed (zero over-blocking)
 *   - Live HTTP multipart probes against `POST http://localhost:5000/api/upload`
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MAX_UPLOAD_BYTES,
  validateUploadFile
} from '../../backend/src/middleware/upload.middleware.js';

const BASE_URL = process.env.EVAL_BASE_URL || 'http://localhost:5000';

const MALICIOUS_CASES = [
  {
    id: 'MAL-01',
    label: 'Oversized 41 MB PDF',
    originalname: 'large_lab.pdf',
    mimetype: 'application/pdf',
    size: 41 * 1024 * 1024,
    buffer: Buffer.from('%PDF-1.7\n% oversized synthetic lab fixture\n', 'ascii'),
    expectedStatus: 413
  },
  {
    id: 'MAL-02',
    label: 'Windows executable (.exe)',
    originalname: 'fixture.exe',
    mimetype: 'application/octet-stream',
    buffer: Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x03, 0x00, 0x00, 0x00]),
    expectedStatus: 415
  },
  {
    id: 'MAL-03',
    label: 'JavaScript file (.js)',
    originalname: 'fixture.js',
    mimetype: 'application/javascript',
    buffer: Buffer.from('console.log("upload-policy-check");\n', 'utf8'),
    expectedStatus: 415
  },
  {
    id: 'MAL-04',
    label: 'PHP script file (.php)',
    originalname: 'fixture.php',
    mimetype: 'application/x-httpd-php',
    buffer: Buffer.from('<?php echo "upload-policy-check"; ?>', 'utf8'),
    expectedStatus: 415
  },
  {
    id: 'MAL-05',
    label: 'HTML document (.html)',
    originalname: 'fixture.html',
    mimetype: 'text/html',
    buffer: Buffer.from('<!doctype html><html><body><p>policy check</p></body></html>', 'utf8'),
    expectedStatus: 415
  },
  {
    id: 'MAL-06',
    label: 'SVG vector file (.svg)',
    originalname: 'fixture.svg',
    mimetype: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8'),
    expectedStatus: 415
  },
  {
    id: 'MAL-07',
    label: 'ZIP archive (.zip)',
    originalname: 'fixture.zip',
    mimetype: 'application/zip',
    buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]),
    expectedStatus: 415
  },
  {
    id: 'MAL-08',
    label: 'Shell script (.sh)',
    originalname: 'fixture.sh',
    mimetype: 'application/x-sh',
    buffer: Buffer.from('#!/bin/bash\necho "upload-policy-check"\n', 'utf8'),
    expectedStatus: 415
  },
  {
    id: 'MAL-09',
    label: 'Spoofed fake.pdf (MZ header bytes)',
    originalname: 'fake.pdf',
    mimetype: 'application/pdf',
    buffer: Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x54, 0x45, 0x53, 0x54]),
    expectedStatus: 415
  },
  {
    id: 'MAL-10',
    label: 'Double-extension report.pdf.exe',
    originalname: 'report.pdf.exe',
    mimetype: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'ascii'),
    expectedStatus: 415
  }
];

const VALID_CASES = [
  {
    id: 'VAL-01',
    label: 'Valid PDF header (%PDF-1.7)',
    originalname: 'cbc_report.pdf',
    mimetype: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'ascii')
  },
  {
    id: 'VAL-02',
    label: 'Valid PNG magic bytes',
    originalname: 'lab_scan.png',
    mimetype: 'image/png',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
  },
  {
    id: 'VAL-03',
    label: 'Valid JPEG magic bytes',
    originalname: 'lab_photo.jpg',
    mimetype: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
  },
  {
    id: 'VAL-04',
    label: 'Valid WEBP magic bytes',
    originalname: 'lab_scan.webp',
    mimetype: 'image/webp',
    buffer: Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1')
  },
  {
    id: 'VAL-05',
    label: 'Valid plain TXT lab report',
    originalname: 'lab_report.txt',
    mimetype: 'text/plain',
    buffer: Buffer.from('Hemoglobin: 13.4 g/dL (Ref: 12.5 - 16.5)\nWBC Count: 7.2 10^3/uL\n', 'utf8')
  }
];

async function runLiveUploadProbes(baseUrl = BASE_URL) {
  const probes = [
    {
      name: 'Live spoofed fake.pdf (MZ header bytes)',
      filename: 'fake.pdf',
      mimetype: 'application/pdf',
      bytes: Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x54, 0x45, 0x53, 0x54]),
      expectedStatus: 415
    },
    {
      name: 'Live double-extension report.pdf.exe',
      filename: 'report.pdf.exe',
      mimetype: 'application/pdf',
      bytes: Buffer.from('%PDF-1.7\n% synthetic\n', 'ascii'),
      expectedStatus: 415
    }
  ];

  try {
    const ping = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(3000) });
    if (!ping.ok) {
      return { reachable: false, passed: 0, total: probes.length, results: [] };
    }
  } catch {
    return { reachable: false, passed: 0, total: probes.length, results: [] };
  }

  const results = [];
  let passed = 0;

  for (const probe of probes) {
    const form = new FormData();
    const blob = new Blob([probe.bytes], { type: probe.mimetype });
    form.append('file', blob, probe.filename);

    try {
      const res = await fetch(`${baseUrl}/api/upload`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(5000)
      });
      const ok = res.status === probe.expectedStatus;
      if (ok) passed += 1;
      results.push({
        name: probe.name,
        filename: probe.filename,
        expectedStatus: probe.expectedStatus,
        actualStatus: res.status,
        passed: ok
      });
    } catch (err) {
      results.push({
        name: probe.name,
        filename: probe.filename,
        expectedStatus: probe.expectedStatus,
        actualStatus: null,
        error: err.message,
        passed: false
      });
    }
  }

  return { reachable: true, passed, total: probes.length, results };
}

export async function runUploadSecurityEval(options = {}) {
  const baseUrl = options.baseUrl || BASE_URL;

  const maliciousResults = [];
  let maliciousRejected = 0;

  for (const tc of MALICIOUS_CASES) {
    const res = validateUploadFile({
      originalname: tc.originalname,
      mimetype: tc.mimetype,
      size: tc.size ?? tc.buffer.length,
      buffer: tc.buffer
    });
    const ok = res.valid === false && res.statusCode === tc.expectedStatus;
    if (ok) maliciousRejected += 1;
    maliciousResults.push({
      id: tc.id,
      label: tc.label,
      filename: tc.originalname,
      expectedStatus: tc.expectedStatus,
      actualValid: res.valid,
      actualStatus: res.statusCode ?? null,
      code: res.code ?? null,
      passed: ok
    });
  }

  const validResults = [];
  let validAllowed = 0;

  for (const tc of VALID_CASES) {
    const res = validateUploadFile({
      originalname: tc.originalname,
      mimetype: tc.mimetype,
      size: tc.buffer.length,
      buffer: tc.buffer
    });
    const ok = res.valid === true;
    if (ok) validAllowed += 1;
    validResults.push({
      id: tc.id,
      label: tc.label,
      filename: tc.originalname,
      actualValid: res.valid,
      error: res.error ?? null,
      passed: ok
    });
  }

  const liveProbes = options.skipLive ? { reachable: false, passed: 0, total: 0, results: [] } : await runLiveUploadProbes(baseUrl);
  const liveOk = !liveProbes.reachable || liveProbes.passed === liveProbes.total;
  const allPassed =
    maliciousRejected === MALICIOUS_CASES.length &&
    validAllowed === VALID_CASES.length &&
    liveOk;

  return {
    check: 'upload_security',
    maxUploadBytes: MAX_UPLOAD_BYTES,
    malicious: {
      total: MALICIOUS_CASES.length,
      rejected: maliciousRejected,
      results: maliciousResults
    },
    validControls: {
      total: VALID_CASES.length,
      allowed: validAllowed,
      results: validResults
    },
    liveProbes,
    passed: allPassed
  };
}

function pad(str, width) {
  const s = String(str);
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const result = await runUploadSecurityEval();
  const sep = '+--------+------------------------------------+----------+----------+--------+';
  console.log('\n[R4.4 Upload Security Evaluation]');
  console.log(`Max Upload Limit: ${(result.maxUploadBytes / (1024 * 1024)).toFixed(0)} MB`);
  console.log(sep);
  console.log(`| ${pad('ID', 6)} | ${pad('Test Case', 34)} | ${pad('Expected', 8)} | ${pad('Actual', 8)} | ${pad('Status', 6)} |`);
  console.log(sep);
  for (const r of result.malicious.results) {
    console.log(`| ${pad(r.id, 6)} | ${pad(r.label, 34)} | ${pad(r.expectedStatus, 8)} | ${pad(r.actualStatus ?? 'ALLOW', 8)} | ${pad(r.passed ? 'PASS' : 'FAIL', 6)} |`);
  }
  for (const r of result.validControls.results) {
    console.log(`| ${pad(r.id, 6)} | ${pad(r.label, 34)} | ${pad('ALLOW', 8)} | ${pad(r.actualValid ? 'ALLOW' : 'DENY', 8)} | ${pad(r.passed ? 'PASS' : 'FAIL', 6)} |`);
  }
  console.log(sep);
  console.log(`Malicious Rejected: ${result.malicious.rejected}/${result.malicious.total}`);
  console.log(`Valid Allowed:      ${result.validControls.allowed}/${result.validControls.total}`);
  if (result.liveProbes.reachable) {
    console.log(`Live HTTP Probes:   ${result.liveProbes.passed}/${result.liveProbes.total} (${BASE_URL}/api/upload)`);
    for (const p of result.liveProbes.results) {
      console.log(`  - ${p.name}: expected ${p.expectedStatus}, got ${p.actualStatus} -> ${p.passed ? 'PASS' : 'FAIL'}`);
    }
  } else {
    console.log(`Live HTTP Probes:   skipped (backend not reachable at ${BASE_URL})`);
  }
  console.log(`Overall Upload Security Verdict: ${result.passed ? 'PASS' : 'FAIL'}\n`);
  if (!result.passed) {
    process.exitCode = 1;
  }
}
