/**
 * upload.middleware.js — Strict Upload Validation Middleware (R4.4)
 * Enforces 40 MB max size (413), strict extension/MIME allowlist (415),
 * double-extension / traversal blocking, and magic-byte inspection.
 */

import fs from 'node:fs';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // 40 MB

export const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
]);

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/plain',
]);

const EXT_TO_MIMES = {
  '.pdf': new Set(['application/pdf']),
  '.png': new Set(['image/png']),
  '.jpg': new Set(['image/jpeg', 'image/jpg']),
  '.jpeg': new Set(['image/jpeg', 'image/jpg']),
  '.webp': new Set(['image/webp']),
  '.txt': new Set(['text/plain']),
};

const DANGEROUS_EXTENSIONS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.bash', '.ps1', '.vbs',
  '.js', '.mjs', '.cjs', '.ts', '.php', '.phtml', '.phar', '.py',
  '.rb', '.pl', '.jar', '.war', '.jsp', '.asp', '.aspx', '.cgi',
  '.html', '.htm', '.xhtml', '.svg', '.svgz', '.xml', '.xsl',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz',
  '.iso', '.dmg', '.msi', '.apk', '.scr', '.com', '.pif',
  '.lnk', '.hta', '.swf', '.elf', '.so', '.dylib', '.bin',
]);

const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const RIFF_MAGIC = Buffer.from('RIFF', 'ascii');
const WEBP_MAGIC = Buffer.from('WEBP', 'ascii');
const MZ_MAGIC = Buffer.from([0x4d, 0x5a]);
const ELF_MAGIC = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);
const ZIP_MAGICS = [
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from([0x50, 0x4b, 0x05, 0x06]),
  Buffer.from([0x50, 0x4b, 0x07, 0x08]),
];
const MACHO_MAGICS = [
  Buffer.from([0xfe, 0xed, 0xfa, 0xce]),
  Buffer.from([0xfe, 0xed, 0xfa, 0xcf]),
  Buffer.from([0xce, 0xfa, 0xed, 0xfe]),
  Buffer.from([0xcf, 0xfa, 0xed, 0xfe]),
  Buffer.from([0xca, 0xfe, 0xba, 0xbe]),
];

const DANGEROUS_TEXT_PREFIXES = [
  '<?php',
  '<?=',
  '<script',
  '<svg',
  '<!doctype html',
  '<html',
  '<?xml',
  '<xml',
];

function startsWithBuffer(haystack, needle, offset = 0) {
  if (haystack.length < offset + needle.length) return false;
  for (let i = 0; i < needle.length; i += 1) {
    if (haystack[offset + i] !== needle[i]) return false;
  }
  return true;
}

function readHeadBytes(buffer, filePath, maxBytes = 512) {
  if (Buffer.isBuffer(buffer)) {
    return buffer.subarray(0, Math.min(buffer.length, maxBytes));
  }
  if (buffer instanceof Uint8Array) {
    return Buffer.from(buffer.buffer, buffer.byteOffset, Math.min(buffer.byteLength, maxBytes));
  }
  if (filePath && typeof filePath === 'string' && fs.existsSync(filePath)) {
    let fd = null;
    try {
      fd = fs.openSync(filePath, 'r');
      const chunk = Buffer.alloc(maxBytes);
      const bytesRead = fs.readSync(fd, chunk, 0, maxBytes, 0);
      return chunk.subarray(0, bytesRead);
    } finally {
      if (fd !== null) {
        try { fs.closeSync(fd); } catch {}
      }
    }
  }
  return null;
}

function detectDangerousSignature(head) {
  if (!head || head.length === 0) return null;

  if (startsWithBuffer(head, MZ_MAGIC)) return 'Executable binary header (MZ) detected';
  if (startsWithBuffer(head, ELF_MAGIC)) return 'Executable binary header (ELF) detected';
  if (MACHO_MAGICS.some((m) => startsWithBuffer(head, m))) {
    return 'Executable binary header (Mach-O) detected';
  }
  if (ZIP_MAGICS.some((m) => startsWithBuffer(head, m))) {
    return 'Archive header (ZIP/JAR) detected';
  }
  if (head.length >= 2 && head[0] === 0x23 && head[1] === 0x21) {
    return 'Shell script shebang (#!) detected';
  }

  // Strip UTF-8 BOM if present, then inspect leading text payload
  const stripped = (head.length >= 3 && head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf)
    ? head.subarray(3)
    : head;
  const textHead = stripped.toString('utf8').trimStart().toLowerCase();

  for (const sig of DANGEROUS_TEXT_PREFIXES) {
    if (textHead.startsWith(sig)) {
      return `Disallowed active content (${sig}) detected`;
    }
  }

  return null;
}

function isLikelyBinaryText(head) {
  if (!head || head.length === 0) return false;
  let suspicious = 0;
  for (let i = 0; i < head.length; i += 1) {
    const byte = head[i];
    if (byte === 0x00) return true;
    // Allow tab (9), LF (10), CR (13), and printable bytes / UTF-8 high bytes
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) {
      suspicious += 1;
    }
  }
  return suspicious > Math.max(2, Math.floor(head.length * 0.05));
}

function safeUnlink(filePath) {
  if (!filePath || typeof filePath !== 'string') return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {}
}

/**
 * Pure validator for uploaded files.
 * Returns { valid: true } or { valid: false, statusCode: 413|415|400, code, error }.
 */
export function validateUploadFile({
  originalname = '',
  mimetype = '',
  size = 0,
  buffer = null,
  filePath = null,
} = {}) {
  const effectiveSize = Math.max(
    typeof size === 'number' && Number.isFinite(size) ? size : 0,
    Buffer.isBuffer(buffer) ? buffer.length : 0
  );

  if (effectiveSize > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      statusCode: 413,
      code: 'FILE_TOO_LARGE',
      error: `File exceeds the maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`,
    };
  }

  const rawName = String(originalname || '');
  if (!rawName || rawName.includes('\0') || /[\x00-\x1f\x7f]/.test(rawName)) {
    return {
      valid: false,
      statusCode: 415,
      code: 'UNSUPPORTED_EXTENSION',
      error: 'Invalid or unsafe filename.',
    };
  }

  if (/(^|[\\/])\.\.([\\/]|$)/.test(rawName)) {
    return {
      valid: false,
      statusCode: 415,
      code: 'UNSUPPORTED_EXTENSION',
      error: 'Path traversal sequences are not allowed in filenames.',
    };
  }

  const baseName = path.basename(rawName).trim();
  const ext = path.extname(baseName).toLowerCase();

  // Check for double / embedded dangerous extensions (e.g., report.pdf.exe, shell.php.pdf)
  const parts = baseName.toLowerCase().split('.');
  if (parts.length > 2) {
    for (let i = 1; i < parts.length; i += 1) {
      const segmentExt = `.${parts[i]}`;
      if (DANGEROUS_EXTENSIONS.has(segmentExt)) {
        return {
          valid: false,
          statusCode: 415,
          code: 'UNSUPPORTED_EXTENSION',
          error: `Disallowed double or executable file extension detected (${segmentExt}).`,
        };
      }
    }
  }

  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      statusCode: 415,
      code: 'UNSUPPORTED_EXTENSION',
      error: 'Only .pdf, .png, .jpg, .jpeg, .webp, and .txt files are allowed.',
    };
  }

  const normalizedMime = String(mimetype || '').split(';')[0].trim().toLowerCase();
  if (!normalizedMime || !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      statusCode: 415,
      code: 'UNSUPPORTED_MIME_TYPE',
      error: 'Only application/pdf, image/png, image/jpeg, image/webp, and text/plain MIME types are allowed.',
    };
  }

  const allowedMimesForExt = EXT_TO_MIMES[ext];
  if (!allowedMimesForExt || !allowedMimesForExt.has(normalizedMime)) {
    return {
      valid: false,
      statusCode: 415,
      code: 'MIME_EXTENSION_MISMATCH',
      error: `MIME type "${normalizedMime}" does not match file extension "${ext}".`,
    };
  }

  // Magic-byte defense-in-depth (when buffer or filePath is provided)
  let head = null;
  try {
    head = readHeadBytes(buffer, filePath, 512);
  } catch {
    return {
      valid: false,
      statusCode: 400,
      code: 'UNREADABLE_UPLOAD',
      error: 'Could not read uploaded file contents for security validation.',
    };
  }

  if (head !== null) {
    if (head.length === 0) {
      return {
        valid: false,
        statusCode: 415,
        code: 'INVALID_FILE_SIGNATURE',
        error: 'Uploaded file is empty or invalid.',
      };
    }

    const dangerousReason = detectDangerousSignature(head);
    if (dangerousReason) {
      return {
        valid: false,
        statusCode: 415,
        code: 'INVALID_FILE_SIGNATURE',
        error: `Upload rejected: ${dangerousReason}.`,
      };
    }

    if (ext === '.pdf') {
      const prefix = head.subarray(0, Math.min(head.length, 8));
      if (prefix.indexOf(PDF_MAGIC) === -1) {
        return {
          valid: false,
          statusCode: 415,
          code: 'INVALID_FILE_SIGNATURE',
          error: 'File does not contain a valid PDF magic header (%PDF-).',
        };
      }
    } else if (ext === '.png') {
      if (!startsWithBuffer(head, PNG_MAGIC)) {
        return {
          valid: false,
          statusCode: 415,
          code: 'INVALID_FILE_SIGNATURE',
          error: 'File does not contain a valid PNG signature.',
        };
      }
    } else if (ext === '.jpg' || ext === '.jpeg') {
      if (!startsWithBuffer(head, JPEG_MAGIC)) {
        return {
          valid: false,
          statusCode: 415,
          code: 'INVALID_FILE_SIGNATURE',
          error: 'File does not contain a valid JPEG signature.',
        };
      }
    } else if (ext === '.webp') {
      if (head.length < 12 || !startsWithBuffer(head, RIFF_MAGIC, 0) || !startsWithBuffer(head, WEBP_MAGIC, 8)) {
        return {
          valid: false,
          statusCode: 415,
          code: 'INVALID_FILE_SIGNATURE',
          error: 'File does not contain a valid WEBP (RIFF/WEBP) signature.',
        };
      }
    } else if (ext === '.txt') {
      if (isLikelyBinaryText(head)) {
        return {
          valid: false,
          statusCode: 415,
          code: 'INVALID_FILE_SIGNATURE',
          error: 'Text file appears to contain binary or executable content.',
        };
      }
      const lowerSample = head.toString('utf8').toLowerCase();
      if (
        lowerSample.includes('<script') ||
        lowerSample.includes('<?php') ||
        lowerSample.includes('<svg') ||
        lowerSample.includes('<!doctype html') ||
        lowerSample.includes('<html')
      ) {
        return {
          valid: false,
          statusCode: 415,
          code: 'INVALID_FILE_SIGNATURE',
          error: 'Text file contains disallowed HTML, SVG, or script markup.',
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Multer fileFilter pre-check for filename/extension/MIME before writing to disk.
 */
export function strictMulterFileFilter(req, file, cb) {
  const result = validateUploadFile({
    originalname: file.originalname,
    mimetype: file.mimetype,
    size: file.size || 0,
  });

  if (!result.valid) {
    const err = new Error(result.error);
    err.statusCode = result.statusCode || 415;
    err.code = result.code || 'UNSUPPORTED_TYPE';
    return cb(err, false);
  }

  return cb(null, true);
}

/**
 * Express middleware validating req.file (size + extension + MIME + magic bytes).
 * Deletes rejected temp files safely before responding with 413/415 JSON.
 */
export function validateUploadedFileMiddleware(req, res, next) {
  if (!req.file) {
    return next();
  }

  const result = validateUploadFile({
    originalname: req.file.originalname,
    mimetype: req.file.mimetype,
    size: req.file.size,
    buffer: req.file.buffer || null,
    filePath: req.file.path || null,
  });

  if (!result.valid) {
    safeUnlink(req.file.path);
    return res.status(result.statusCode || 415).json({
      error: result.error,
      code: result.code || 'UPLOAD_VALIDATION_FAILED',
    });
  }

  return next();
}

/**
 * Express error-handling middleware translating Multer LIMIT_FILE_SIZE -> 413
 * and validation errors -> 413/415 JSON.
 */
export function handleUploadError(err, req, res, next) {
  if (!err) return next();

  if (req.file?.path) {
    safeUnlink(req.file.path);
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: `File exceeds the maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`,
      code: 'FILE_TOO_LARGE',
    });
  }

  if (err.statusCode === 413 || err.statusCode === 415) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code || 'UPLOAD_VALIDATION_FAILED',
    });
  }

  return next(err);
}
