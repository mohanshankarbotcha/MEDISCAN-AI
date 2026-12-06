/**
 * REPORT PROCESSING AGENT — Midiscanai Multi-Agent System
 *
 * Responsibility: Handles file reading, OCR/PDF/TXT extraction, and the
 * mandatory two-stage clinical document gatekeeper (Stage 1 deterministic
 * token-safe rules + Stage 2 Gemini structured JSON Text/Vision verification).
 */

import fs from 'node:fs/promises';
import { extractRawTextFromImage } from '../utils/ocr.util.js';
import {
  extractRawTextFromPDF,
  extractRawTextFromTXT,
  assessMedicalText
} from '../utils/pdfParser.util.js';
import { DataScrubbingService } from '../services/dataScrubbing.service.js';
import { classifyMedicalDocument } from '../services/gemini.service.js';

const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasToken(text, key) {
  const escaped = escapeRegex(key.trim()).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(text);
}

export class ReportProcessingAgent {

  constructor() {
    this.agentId = 'REPORT_PROCESSING';
    this.reportTypes = [
      { label: 'Complete Blood Count (CBC) Report', keys: ['hemoglobin', 'haemoglobin', 'hematocrit', 'wbc', 'rbc', 'platelets', 'mchc', 'mcv', 'mch', 'neutrophils', 'cbc'] },
      { label: 'Blood Sugar / Diabetes Report', keys: ['glucose', 'hba1c', 'insulin', 'fasting', 'postprandial', 'diabetes', 'glycated'] },
      { label: 'Lipid Panel Report', keys: ['cholesterol', 'ldl', 'hdl', 'triglycerides', 'vldl', 'lipid'] },
      { label: 'Kidney Function Test', keys: ['creatinine', 'urea', 'bun', 'gfr', 'egfr', 'uric acid', 'kidney', 'renal'] },
      { label: 'Liver Function Test', keys: ['bilirubin', 'sgpt', 'sgot', 'alt', 'ast', 'alkaline phosphatase', 'liver', 'albumin'] },
      { label: 'Thyroid Function Test', keys: ['tsh', 't3', 't4', 'thyroxine', 'thyroid'] },
      { label: 'Cardiac / ECG Report', keys: ['ecg', 'ekg', 'sinus rhythm', 'cardiac', 'heart rate', 'bpm', 'arrhythmia'] },
      { label: 'Radiology / Imaging Report', keys: ['x-ray', 'xray', 'radiograph', 'mri', 'ct scan', 'ultrasound', 'opacity', 'fracture', 'lesion', 'pleural effusion'] },
      { label: 'Urine Analysis Report', keys: ['urine', 'urinalysis', 'protein', 'ketones', 'leucocytes', 'nitrite', 'microalbumin'] },
      { label: 'Prescription / Medication', keys: ['rx', 'prescription', 'tablet', 'capsule', 'dosage', 'twice daily', 'prescribed', 'metformin', 'atorvastatin'] }
    ];
  }

  /**
   * Processes and gatekeeps the uploaded file.
   * Returns a structured ReportProcessingResult; never passes non-medical
   * documents to downstream clinical agents.
   *
   * @param {string} filePath
   * @param {string} fileType
   * @returns {Promise<{
   *   isValidMedicalReport: boolean,
   *   detectedDocumentCategory: string,
   *   confidence: number,
   *   rejectionReason: string,
   *   extractedText: string,
   *   reportType: string,
   *   validationStage: 'stage1_deterministic' | 'stage2_gemini_text' | 'stage2_gemini_vision'
   * }>}
   */
  async process(filePath, fileType) {
    console.log(`[${this.agentId}] Processing file type: ${fileType}`);

    if (IMAGE_MIME_TYPES.includes(fileType)) {
      return await this._processImage(filePath, fileType);
    }
    if (fileType === 'application/pdf') {
      const rawText = await extractRawTextFromPDF(filePath);
      return await this._processTextDocument(rawText);
    }
    if (fileType === 'text/plain') {
      const rawText = await extractRawTextFromTXT(filePath);
      return await this._processTextDocument(rawText);
    }

    throw new Error(`UNSUPPORTED_TYPE: File type "${fileType}" is not supported. Upload PNG, JPG, WEBP, PDF, or TXT.`);
  }

  async _processTextDocument(rawText) {
    // Stage 1: Deterministic token-safe check (fast-rejects obvious resumes/invoices/pet-shop docs with 0 Gemini calls)
    const stage1 = assessMedicalText(rawText);
    if (!stage1.isMedical) {
      console.log(`[${this.agentId}] Stage 1 fast-reject: ${stage1.detectedDocumentCategory}`);
      return {
        isValidMedicalReport: false,
        detectedDocumentCategory: stage1.detectedDocumentCategory,
        confidence: stage1.confidence,
        rejectionReason: stage1.reason,
        extractedText: '',
        reportType: stage1.detectedDocumentCategory,
        validationStage: 'stage1_deterministic'
      };
    }

    // Stage 2: Scrub PII locally BEFORE sending text to Gemini Gatekeeper
    const scrubbedText = DataScrubbingService.scrubPII(rawText);
    const stage2 = await classifyMedicalDocument({ scrubbedText });

    if (!stage2.isValidMedicalReport) {
      console.log(`[${this.agentId}] Stage 2 text gate rejected: ${stage2.detectedDocumentCategory}`);
      return {
        isValidMedicalReport: false,
        detectedDocumentCategory: stage2.detectedDocumentCategory,
        confidence: stage2.confidence,
        rejectionReason: stage2.rejectionReason,
        extractedText: '',
        reportType: stage2.detectedDocumentCategory,
        validationStage: 'stage2_gemini_text'
      };
    }

    const reportType = this._detectReportType(rawText, stage2.detectedDocumentCategory);
    console.log(`[${this.agentId}] Stage 2 text gate approved — ${reportType}`);
    return {
      isValidMedicalReport: true,
      detectedDocumentCategory: stage2.detectedDocumentCategory,
      confidence: stage2.confidence,
      rejectionReason: '',
      extractedText: rawText,
      reportType,
      validationStage: 'stage2_gemini_text'
    };
  }

  async _processImage(filePath, fileType) {
    // Stage 1: Non-throwing Sharp decode check + Tesseract OCR
    const ocrResult = await extractRawTextFromImage(filePath);
    if (ocrResult.corruptError) {
      console.warn(`[${this.agentId}] Corrupt/unreadable image rejected: ${ocrResult.corruptError}`);
      return {
        isValidMedicalReport: false,
        detectedDocumentCategory: 'Unreadable or Corrupted Image',
        confidence: 1.0,
        rejectionReason: 'The uploaded image file could not be decoded or read. Please upload a valid, uncorrupted PNG, JPG, or WEBP medical report.',
        extractedText: '',
        reportType: 'Unreadable or Corrupted Image',
        validationStage: 'stage1_deterministic'
      };
    }

    // Scrub OCR text locally BEFORE sending to Gemini Vision
    const scrubbedOcrText = DataScrubbingService.scrubPII(ocrResult.cleanedText || '');
    const imageBuffer = await fs.readFile(filePath);
    const normalizedMime = fileType === 'image/jpg' ? 'image/jpeg' : fileType;

    // Stage 2: Mandatory Gemini Vision classification on the actual image pixels
    const stage2 = await classifyMedicalDocument({
      imageBuffer,
      mimeType: normalizedMime,
      ocrText: scrubbedOcrText
    });

    if (!stage2.isValidMedicalReport) {
      console.log(`[${this.agentId}] Stage 2 Vision gate rejected: ${stage2.detectedDocumentCategory}`);
      return {
        isValidMedicalReport: false,
        detectedDocumentCategory: stage2.detectedDocumentCategory,
        confidence: stage2.confidence,
        rejectionReason: stage2.rejectionReason,
        extractedText: '',
        reportType: stage2.detectedDocumentCategory,
        validationStage: 'stage2_gemini_vision'
      };
    }

    // Recover clinical text from Vision if local OCR extracted < 25 meaningful chars
    let finalText = ocrResult.cleanedText || '';
    if (ocrResult.meaningfulCharCount < 25) {
      if (stage2.extractedClinicalText && stage2.extractedClinicalText.length >= 20) {
        finalText = stage2.extractedClinicalText;
      }
    }

    if (finalText.trim().length < 20) {
      return {
        isValidMedicalReport: false,
        detectedDocumentCategory: 'Unreadable or Low-Resolution Medical Image',
        confidence: stage2.confidence,
        rejectionReason: 'The image appears related to healthcare, but no legible clinical measurements or findings could be extracted. Please upload a sharper, higher-resolution scan or text report.',
        extractedText: '',
        reportType: 'Unreadable Medical Image',
        validationStage: 'stage2_gemini_vision'
      };
    }

    const reportType = this._detectReportType(finalText, stage2.detectedDocumentCategory);
    console.log(`[${this.agentId}] Stage 2 Vision gate approved — ${reportType}`);
    return {
      isValidMedicalReport: true,
      detectedDocumentCategory: stage2.detectedDocumentCategory,
      confidence: stage2.confidence,
      rejectionReason: '',
      extractedText: finalText,
      reportType,
      validationStage: 'stage2_gemini_vision'
    };
  }

  _detectReportType(text, geminiCategory = '') {
    const safeText = typeof text === 'string' ? text : '';
    const score = (keys) => keys.filter(k => hasToken(safeText, k)).length;
    let best = { label: '', count: 1 };
    for (const type of this.reportTypes) {
      const count = score(type.keys);
      if (count > best.count) {
        best = { label: type.label, count };
      }
    }
    if (best.label) return best.label;
    if (geminiCategory && !geminiCategory.toLowerCase().includes('non-medical')) {
      return geminiCategory;
    }
    return 'General Medical Report';
  }
}
