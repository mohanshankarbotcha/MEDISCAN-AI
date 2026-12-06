/**
 * ocr.util.js
 * Pure Node.js OCR using Tesseract.js + Sharp image preprocessing.
 * Provides both non-throwing raw extraction (for multi-stage Vision gating)
 * and backwards-compatible validated extraction (for aiAgent.service.js).
 */

import { createWorker } from 'tesseract.js';
import sharp from 'sharp';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessMedicalText } from './pdfParser.util.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUNDLED_LANG_DIR = path.resolve(__dirname, '../../');

/**
 * Preprocesses image using Sharp for maximum OCR accuracy.
 * Converts supported formats (PNG, JPG, JPEG, WEBP) into high-contrast PNG.
 * @param {string} filePath
 * @returns {Promise<string>} preprocessed file path
 */
export async function preprocessImage(filePath) {
  const baseName = path.basename(filePath, path.extname(filePath));
  const outputPath = path.join(os.tmpdir(), `${baseName}_prep_${Date.now()}.png`);
  try {
    await sharp(filePath)
      .rotate()
      .greyscale()
      .normalise()
      .linear(1.8, -40)
      .sharpen({ sigma: 2, flat: 0.5, jagged: 0.5 })
      .resize({ width: 1400, fit: 'contain', background: 'white' })
      .toFormat('png')
      .toFile(outputPath);
    return outputPath;
  } catch (err) {
    console.error('[OCR] Preprocessing failed, using original:', err.message);
    return filePath;
  }
}

/**
 * Validates extracted OCR text contains medical content using Stage 1 token-safe rules.
 * @param {string} text
 * @returns {{ isMedical: boolean, reason: string }}
 */
export function validateMedicalContent(text) {
  const safeText = typeof text === 'string' ? text : '';
  if (safeText.trim().length < 30) {
    return {
      isMedical: false,
      reason: 'The uploaded image contains no readable medical text. Please upload a clear medical document, lab report, or prescription.'
    };
  }
  const assessment = assessMedicalText(safeText);
  return {
    isMedical: assessment.isMedical,
    reason: assessment.reason
  };
}

/**
 * Non-throwing raw OCR extraction for images.
 * Validates image readability via Sharp metadata first, then runs Tesseract OCR.
 * Never throws on corrupted/unreadable images or sparse OCR text — returns structured metadata.
 *
 * @param {string} filePath
 * @returns {Promise<{ rawText: string, cleanedText: string, meaningfulCharCount: number, corruptError?: string }>}
 */
export async function extractRawTextFromImage(filePath) {
  let prepPath = null;
  let worker = null;

  try {
    let meta;
    try {
      meta = await sharp(filePath).metadata();
    } catch (metaErr) {
      return {
        rawText: '',
        cleanedText: '',
        meaningfulCharCount: 0,
        corruptError: `Image metadata decode failed: ${metaErr.message || 'Invalid or corrupted image file'}`
      };
    }

    if (!meta || !meta.width || !meta.height) {
      return {
        rawText: '',
        cleanedText: '',
        meaningfulCharCount: 0,
        corruptError: 'Image dimensions are invalid or unreadable.'
      };
    }

    prepPath = await preprocessImage(filePath);
    const hasBundledTrainedData = fs.existsSync(path.join(BUNDLED_LANG_DIR, 'eng.traineddata'));
    const workerOptions = {
      cachePath: os.tmpdir(),
      cacheMethod: 'none',
      ...(hasBundledTrainedData ? { langPath: BUNDLED_LANG_DIR, gzip: false } : {})
    };

    try {
      worker = await createWorker('eng', 1, workerOptions);
      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        tessjs_create_pdf: '0',
        tessjs_create_hocr: '0'
      });
      const result = await worker.recognize(prepPath);
      const rawText = result?.data?.text || '';
      const cleanedText = rawText
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length >= 2)
        .join('\n');
      const meaningfulCharCount = cleanedText.replace(/[^a-zA-Z0-9]/g, '').length;

      return {
        rawText,
        cleanedText,
        meaningfulCharCount
      };
    } catch (ocrErr) {
      console.error('[OCR] Tesseract recognition failed:', ocrErr.message);
      return {
        rawText: '',
        cleanedText: '',
        meaningfulCharCount: 0,
        corruptError: `OCR recognition failed: ${ocrErr.message || 'Unreadable image data'}`
      };
    }
  } catch (err) {
    console.error('[OCR] Unexpected extraction error:', err.message);
    return {
      rawText: '',
      cleanedText: '',
      meaningfulCharCount: 0,
      corruptError: `Image processing failed: ${err.message || 'Unknown error'}`
    };
  } finally {
    if (worker) {
      try { await worker.terminate(); } catch (_) {}
    }
    if (prepPath && prepPath !== filePath && fs.existsSync(prepPath)) {
      try { fs.unlinkSync(prepPath); } catch (_) {}
    }
  }
}

/**
 * Backwards-compatible image text extractor (used by aiAgent.service.js).
 * Throws MEDICAL_VALIDATION_FAILED if the image is unreadable or lacks medical content.
 * @param {string} filePath
 * @returns {Promise<string>} validated medical text
 */
export async function extractTextFromImage(filePath) {
  const { cleanedText, corruptError } = await extractRawTextFromImage(filePath);
  if (corruptError) {
    throw new Error(`MEDICAL_VALIDATION_FAILED: The uploaded image could not be decoded or read (${corruptError}). Please upload a valid, uncorrupted PNG, JPG, or WEBP medical report.`);
  }
  const validation = validateMedicalContent(cleanedText);
  if (!validation.isMedical) {
    throw new Error(`MEDICAL_VALIDATION_FAILED: ${validation.reason}`);
  }
  return cleanedText;
}
