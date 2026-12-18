/**
 * analyze.controller.js
 * Handles analysis requests. Pure Node.js.
 * Enforces strict gatekeeper 422 rejection payloads with zero fake medical fields,
 * zero Prisma persistence on rejected uploads, and guaranteed temp file cleanup.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v4 as uuidv4 } from 'uuid';
import { runAnalysis } from '../agents/orchestrator.agent.js';
import { ReportService, AnalysisService } from '../services/database.service.js';
import { resolveLanguage } from '../config/languages.js';
import { translateAnalysisResult } from '../services/translation.service.js';
import { recordValidationEvent } from './feedback.controller.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAMPLE_DEFINITIONS = [
  {
    id: 'blood-cbc',
    label: 'Blood Panel (CBC)',
    filename: 'test1_blood_report.txt',
    description: 'Complete blood count & iron studies with low hemoglobin and ferritin',
    fallbackContent: `APOLLO DIAGNOSTICS — LABORATORY REPORT\nComplete Blood Count (CBC)\nHemoglobin (Hb): 8.4 g/dL [Normal: 13.0 - 17.0] LOW\nRBC Count: 3.21 million/uL [Normal: 4.5 - 5.5] LOW\nMCV: 81.6 fL [Normal: 80.0 - 100.0]\nSerum Iron: 42 ug/dL [Normal: 60 - 170] LOW\nTIBC: 498 ug/dL [Normal: 250 - 370] HIGH\nSerum Ferritin: 6.2 ng/mL [Normal: 12 - 300] LOW`
  },
  {
    id: 'diabetes-hba1c',
    label: 'Diabetes / HbA1c Profile',
    filename: 'test2_diabetes_report.txt',
    description: 'Glycemic, lipid & kidney screening panel with elevated HbA1c',
    fallbackContent: `CITY HEALTH DIAGNOSTIC CENTRE — PATHOLOGY REPORT\nBlood Glucose & Diabetes Panel\nFasting Blood Glucose: 148 mg/dL [Normal: 70 - 99] HIGH\nPost-Prandial Glucose: 287 mg/dL [Normal: Below 140] HIGH\nHbA1c: 9.2 % [Normal: Below 5.7] HIGH\nLDL Cholesterol: 148 mg/dL [Normal: Below 100] HIGH\nTriglycerides: 312 mg/dL [Normal: Below 150] HIGH`
  },
  {
    id: 'non-medical-check',
    label: 'Non-Medical Document Check',
    filename: 'test3_fake_nonmedical.txt',
    description: 'Validation check showing rejection of non-clinical documents',
    fallbackContent: `GOLDEN PAWS PET SHOP — ANIMAL INVENTORY RECORD\nShop Name: Golden Paws Pet Paradise\nGolden Retriever: 8 weeks, Price INR 45,000\nPremium Dry Dog Food Royal Canin: 50 bags, INR 800`
  }
];

export async function getSamples(req, res) {
  try {
    const testCasesDir = path.resolve(__dirname, '../../test-cases');
    const samples = SAMPLE_DEFINITIONS.map(({ fallbackContent, ...sample }) => {
      const fullPath = path.join(testCasesDir, sample.filename);
      const content = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : fallbackContent;
      return {
        ...sample,
        sizeKb: parseFloat((Buffer.byteLength(content, 'utf8') / 1024).toFixed(2)),
        content
      };
    });
    return res.status(200).json({ samples });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load sample reports', message: err.message });
  }
}

export async function analyzeReport(req, res) {
  let ephemeralFilePath = null;
  const pipelineStartMs = Date.now();
  const language = resolveLanguage(req.body?.language);
  let activeFileId = req.body?.fileId;
  try {
    let uploadRecord = null;
    let pendingReportData = null;
    let targetFilePath = null;
    let targetFileType = null;

    if (req.file) {
      activeFileId = uuidv4();
      ephemeralFilePath = req.file.path;
      targetFilePath = req.file.path;
      targetFileType = req.file.mimetype;
      const fileSizeKb = parseFloat((req.file.size / 1024).toFixed(2));
      pendingReportData = {
        fileId: activeFileId,
        originalFilename: req.file.originalname,
        filePath: req.file.path,
        fileType: req.file.mimetype,
        fileSizeKb,
        uploadedAt: new Date()
      };
    } else if (typeof req.body?.text === 'string' && req.body.text.trim().length > 0) {
      activeFileId = uuidv4();
      const dir = path.join(os.tmpdir(), 'mediscan-uploads');
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const filename = typeof req.body.filename === 'string' && req.body.filename.trim()
        ? req.body.filename.trim()
        : `pasted-report-${activeFileId.slice(0, 8)}.txt`;
      const tempPath = path.join(dir, `${activeFileId}.txt`);
      fs.writeFileSync(tempPath, req.body.text, 'utf8');
      ephemeralFilePath = tempPath;
      targetFilePath = tempPath;
      targetFileType = 'text/plain';
      const fileSizeKb = parseFloat((Buffer.byteLength(req.body.text, 'utf8') / 1024).toFixed(2));
      pendingReportData = {
        fileId: activeFileId,
        originalFilename: filename,
        filePath: tempPath,
        fileType: 'text/plain',
        fileSizeKb,
        uploadedAt: new Date()
      };
    } else {
      if (!activeFileId || typeof activeFileId !== 'string') {
        return res.status(400).json({ error: 'Missing fileId', message: 'Please provide a valid fileId, file upload, or report text.' });
      }

      uploadRecord = await ReportService.findReportByFileId(activeFileId);
      if (!uploadRecord) {
        return res.status(404).json({ error: 'File not found', message: 'Uploaded file record not found. Please upload your report again.' });
      }

      if (!fs.existsSync(uploadRecord.filePath)) {
        return res.status(404).json({ error: 'File missing', message: 'The uploaded file is no longer on the server. Please upload again.' });
      }

      targetFilePath = uploadRecord.filePath;
      targetFileType = uploadRecord.fileType;
    }

    const result = await runAnalysis(targetFilePath, targetFileType, activeFileId, language);

    try {
      recordValidationEvent({
        category: 'valid_lab_reports',
        passed: true,
        latencyMs: result.processing_time_ms ?? (Date.now() - pipelineStartMs),
        language: result.language || language.code,
        piiRedactedCount: result.pii_redacted_count || 0,
        fileId: activeFileId,
        detail: `${result.report_type || 'Medical Report'} analyzed (${result.language || language.code})`,
        source: 'analyze'
      });
    } catch (_) {}

    // Only persist validated medical reports to Prisma (never rejected 422 uploads)
    if (pendingReportData) {
      uploadRecord = await ReportService.createReport(pendingReportData);
    }

    if (uploadRecord?.id) {
      await AnalysisService.saveAnalysisResult({
        fileId: activeFileId,
        reportId: uploadRecord.id,
        detected_condition: result.detected_condition,
        risk_score: result.risk_score,
        condition_level: result.condition_level,
        clinical_explanation: result.clinical_explanation,
        recommended_guidance: result.recommended_guidance,
        estimated_cost: result.estimated_cost,
        extracted_metrics: JSON.stringify(result.extracted_metrics),
        detection_reasoning: result.detection_reasoning,
        ai_model_used: result.ai_model_used || process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        processing_time_ms: result.processing_time_ms
      });
    }

    return res.status(200).json({
      success: true,
      isMedicalReport: true,
      isValidMedicalReport: true,
      ...result,
      language: result.language || language.code
    });

  } catch (err) {
    const msg = err.message || '';

    if (msg.startsWith('MEDICAL_VALIDATION_FAILED:') || err.code === 'INVALID_MEDICAL_CONTENT') {
      const cleanReason = err.rejectionReason || msg.replace('MEDICAL_VALIDATION_FAILED:', '').trim();
      try {
        recordValidationEvent({
          category: 'non_medical_gatekeeper',
          passed: true,
          latencyMs: Date.now() - pipelineStartMs,
          language: language.code,
          piiRedactedCount: 0,
          fileId: typeof activeFileId === 'string' ? activeFileId : null,
          detail: `Blocked ${err.detectedDocumentCategory || 'Non-Medical Document'} (HTTP 422)`,
          source: 'gatekeeper'
        });
      } catch (_) {}
      return res.status(422).json({
        success: false,
        isValidMedicalReport: false,
        isMedicalReport: false,
        error: 'Not a medical document',
        code: 'INVALID_MEDICAL_CONTENT',
        detectedDocumentCategory: err.detectedDocumentCategory || 'Non-Medical Document',
        confidence: typeof err.confidence === 'number' ? err.confidence : 0.95,
        message: 'Non-medical document detected. MediScan AI only analyzes authentic medical lab reports, blood panels, prescriptions, and diagnostic summaries.',
        rejectionReason: cleanReason,
        agentTraces: Array.isArray(err.agentTraces) ? err.agentTraces : []
      });
    }
    if (msg.startsWith('UNSUPPORTED_TYPE:')) {
      return res.status(415).json({ error: 'Unsupported file type', message: msg.replace('UNSUPPORTED_TYPE:', '').trim(), code: 'UNSUPPORTED_TYPE' });
    }
    if (msg.startsWith('PDF_EMPTY:') || msg.startsWith('TXT_EMPTY:')) {
      return res.status(422).json({ error: 'Empty or unreadable file', message: msg.split(':').slice(1).join(':').trim(), code: 'EMPTY_FILE' });
    }
    if (msg.startsWith('GEMINI_AUTH_ERROR:')) {
      return res.status(500).json({
        error: 'AI configuration error',
        message: 'Google Gemini API key is invalid or not configured. Please check the server configuration.',
        code: 'AI_CONFIG_ERROR'
      });
    }
    if (msg.startsWith('GEMINI_QUOTA_EXCEEDED:')) {
      return res.status(429).json({
        error: 'AI quota exceeded',
        message: 'Google Gemini API usage limit reached. Please try again later or upgrade your Google AI plan.',
        code: 'AI_QUOTA_EXCEEDED'
      });
    }
    if (msg.startsWith('GEMINI_SAFETY_BLOCK:')) {
      return res.status(422).json({
        error: 'Content safety filter triggered',
        message: 'The uploaded report was flagged by the AI safety system. Please ensure the document is a standard medical report.',
        code: 'SAFETY_BLOCK'
      });
    }
    if (msg.startsWith('GEMINI_FAILED:') || msg.startsWith('GEMINI_PARSE_FAILED:')) {
      return res.status(503).json({
        error: 'AI analysis temporarily unavailable',
        message: 'Google Gemini could not process your report right now. Please try again in a few seconds.',
        code: 'AI_UNAVAILABLE'
      });
    }
    if (msg.startsWith('ORCHESTRATOR_ERROR:') || msg.startsWith('ANALYSIS_PIPELINE_ERROR:')) {
      return res.status(500).json({
        error: 'Analysis pipeline error',
        message: 'An error occurred in the analysis pipeline. Please try again.',
        code: 'PIPELINE_ERROR'
      });
    }

    console.error('[Analyze Controller] Unhandled error:', err.stack);
    return res.status(500).json({
      error: 'Analysis failed',
      message: 'An unexpected error occurred. Please try again.',
      code: 'INTERNAL_ERROR'
    });
  } finally {
    if (ephemeralFilePath && fs.existsSync(ephemeralFilePath)) {
      try { fs.unlinkSync(ephemeralFilePath); } catch (_) {}
    }
  }
}

export async function translateAnalysis(req, res) {
  try {
    const { analysisResult, targetLanguage } = req.body || {};

    if (!analysisResult || typeof analysisResult !== 'object' || Array.isArray(analysisResult)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid analysisResult',
        message: 'A valid analysisResult object is required for translation.',
        code: 'INVALID_ANALYSIS_RESULT'
      });
    }

    const hasTargetLang =
      (typeof targetLanguage === 'string' && targetLanguage.trim().length > 0) ||
      (targetLanguage && typeof targetLanguage === 'object' && typeof targetLanguage.code === 'string' && targetLanguage.code.trim().length > 0);

    if (!hasTargetLang) {
      return res.status(400).json({
        success: false,
        error: 'Missing targetLanguage',
        message: 'targetLanguage is required (e.g., "te", "hi", "ta").',
        code: 'MISSING_TARGET_LANGUAGE'
      });
    }

    const resolvedTarget = resolveLanguage(targetLanguage);
    const resolvedSource = resolveLanguage(analysisResult.language || 'en');
    const startMs = Date.now();

    const translated = await translateAnalysisResult(analysisResult, resolvedTarget);
    const elapsedMs = Math.max(1, Date.now() - startMs);

    if (resolvedTarget.code !== resolvedSource.code) {
      try {
        recordValidationEvent({
          category: 'multilingual_switch',
          passed: true,
          latencyMs: elapsedMs,
          language: resolvedTarget.code,
          fileId: typeof analysisResult.fileId === 'string' ? analysisResult.fileId : null,
          detail: `Translated ${resolvedSource.code} -> ${resolvedTarget.code} in ${elapsedMs} ms`,
          source: 'translate'
        });
      } catch (_) {}
    }

    return res.status(200).json({
      success: true,
      ...translated
    });
  } catch (err) {
    const msg = err.message || '';
    if (err.status === 400 || msg.startsWith('TRANSLATION_INVALID_INPUT:')) {
      return res.status(400).json({
        success: false,
        error: 'Invalid translation request',
        message: err.message,
        code: err.code || 'INVALID_TRANSLATION_INPUT'
      });
    }
    if (msg.startsWith('GEMINI_AUTH_ERROR:')) {
      return res.status(500).json({
        success: false,
        error: 'AI configuration error',
        message: 'Google Gemini API key is invalid or not configured. Please check the server configuration.',
        code: 'AI_CONFIG_ERROR'
      });
    }
    if (msg.startsWith('GEMINI_QUOTA_EXCEEDED:')) {
      return res.status(429).json({
        success: false,
        error: 'AI quota exceeded',
        message: 'Google Gemini API usage limit reached. Please try again later.',
        code: 'AI_QUOTA_EXCEEDED'
      });
    }
    if (msg.startsWith('GEMINI_SAFETY_BLOCK:')) {
      return res.status(422).json({
        success: false,
        error: 'Content safety filter triggered',
        message: 'Translation was flagged by the AI safety system.',
        code: 'SAFETY_BLOCK'
      });
    }
    if (msg.startsWith('GEMINI_FAILED:') || msg.startsWith('GEMINI_PARSE_FAILED:')) {
      return res.status(503).json({
        success: false,
        error: 'Translation temporarily unavailable',
        message: 'Google Gemini could not translate your report right now. Please try again.',
        code: 'AI_UNAVAILABLE'
      });
    }

    console.error('[Analyze Controller] Translation error:', err.stack);
    return res.status(500).json({
      success: false,
      error: 'Translation failed',
      message: 'An unexpected error occurred while translating the report.',
      code: 'TRANSLATION_ERROR'
    });
  }
}

export async function getResults(req, res) {
  try {
    const { fileId } = req.params;
    const result = await AnalysisService.findResultByFileId(fileId);
    if (!result) {
      return res.status(404).json({ error: 'Result not found', message: 'No analysis result found for this file.' });
    }
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve results', message: err.message });
  }
}
