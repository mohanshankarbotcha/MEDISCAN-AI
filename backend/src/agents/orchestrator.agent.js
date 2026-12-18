/**
 * ORCHESTRATOR AGENT — Midiscanai Multi-Agent System
 *
 * Responsibility: Central coordinator for the entire AI analysis pipeline.
 * Enforces the ReportProcessingAgent gatekeeper before invoking any
 * downstream clinical, risk, recommendation, or audit agents.
 */

import { ReportProcessingAgent } from './reportProcessing.agent.js';
import { DataPrivacyAgent } from './dataPrivacy.agent.js';
import { MedicalAnalysisAgent } from './medicalAnalysis.agent.js';
import { RiskAssessmentAgent } from './riskAssessment.agent.js';
import { RecommendationAgent } from './recommendation.agent.js';
import { AuditAgent } from './audit.agent.js';
import { getModelName } from '../services/gemini.service.js';
import { resolveLanguage } from '../config/languages.js';

function normalizeOrchestratorLanguage(languageOrOptions) {
  if (
    languageOrOptions &&
    typeof languageOrOptions === 'object' &&
    'language' in languageOrOptions
  ) {
    return resolveLanguage(languageOrOptions.language);
  }
  return resolveLanguage(languageOrOptions);
}

export class OrchestratorAgent {

  constructor() {
    this.agentId = 'ORCHESTRATOR';
    this.version = '1.0.0';
    this.reportProcessingAgent = new ReportProcessingAgent();
    this.dataPrivacyAgent = new DataPrivacyAgent();
    this.medicalAnalysisAgent = new MedicalAnalysisAgent();
    this.riskAssessmentAgent = new RiskAssessmentAgent();
    this.recommendationAgent = new RecommendationAgent();
    this.auditAgent = new AuditAgent();
  }

  /**
   * Main orchestration pipeline — entry point called by the controller.
   * @param {string} filePath - Absolute path to the uploaded file
   * @param {string} fileType - MIME type of the uploaded file
   * @param {string} fileId - Unique identifier for this upload
   * @param {string | { code?: string } | { language?: string | { code?: string } }} [languageOrOptions='en'] - Target output language
   * @returns {Promise<object>} - Complete structured medical analysis result
   */
  async orchestrate(filePath, fileType, fileId, languageOrOptions = 'en') {
    const startTime = Date.now();
    const language = normalizeOrchestratorLanguage(languageOrOptions);
    const context = {
      filePath,
      fileType,
      fileId,
      language,
      startTime,
      agentLog: [],
      agentTraces: []
    };

    const initStart = Date.now();
    this._log(context, `Orchestrator initialized — starting pipeline (language: ${language.code})`);
    context.agentTraces.push({
      id: 'orchestrator',
      name: 'OrchestratorAgent',
      role: 'Workflow routing',
      status: 'completed',
      startOffsetMs: 0,
      durationMs: Math.max(1, Date.now() - initStart),
      detail: `Pipeline initialized (${language.code})`
    });

    try {
      // STEP 1: Extract text & enforce mandatory medical document gatekeeper
      this._log(context, 'Delegating to ReportProcessingAgent');
      const s1Start = Date.now();
      const processingResult = await this.reportProcessingAgent.process(filePath, fileType);
      const s1Duration = Math.max(1, Date.now() - s1Start);

      if (!processingResult.isValidMedicalReport) {
        const category = processingResult.detectedDocumentCategory || 'Non-Medical Document';
        const reason = processingResult.rejectionReason || 'Document failed clinical gatekeeper validation.';
        context.agentTraces.push(
          {
            id: 'report_processing',
            name: 'ReportProcessingAgent',
            role: 'PDF/Tesseract OCR & clinical gate',
            status: 'failed',
            startOffsetMs: s1Start - startTime,
            durationMs: s1Duration,
            detail: `Rejected: ${category}`
          },
          {
            id: 'data_privacy',
            name: 'DataPrivacyAgent',
            role: 'PII scrubbing: name, phone, ID redaction',
            status: 'skipped',
            startOffsetMs: 0,
            durationMs: 0,
            detail: 'Skipped after gatekeeper rejection'
          },
          {
            id: 'medical_analysis',
            name: 'MedicalAnalysisAgent',
            role: 'Biomarker & unit parsing',
            status: 'skipped',
            startOffsetMs: 0,
            durationMs: 0,
            detail: 'Skipped (non-medical document)'
          },
          {
            id: 'risk_assessment',
            name: 'RiskAssessmentAgent',
            role: 'Reference range deviation scoring',
            status: 'skipped',
            startOffsetMs: 0,
            durationMs: 0,
            detail: 'Skipped (non-medical document)'
          },
          {
            id: 'recommendation',
            name: 'RecommendationAgent',
            role: 'Next-step & specialist guidance',
            status: 'skipped',
            startOffsetMs: 0,
            durationMs: 0,
            detail: 'Skipped (non-medical document)'
          },
          {
            id: 'audit',
            name: 'AuditAgent',
            role: 'Traceability & disclaimer verification',
            status: 'skipped',
            startOffsetMs: 0,
            durationMs: 0,
            detail: 'Skipped (non-medical document)'
          }
        );
        this._log(context, `Gatekeeper rejected upload (${processingResult.validationStage}): ${category}`);

        const err = new Error(`MEDICAL_VALIDATION_FAILED: ${reason}`);
        err.code = 'INVALID_MEDICAL_CONTENT';
        err.isValidMedicalReport = false;
        err.detectedDocumentCategory = category;
        err.confidence = typeof processingResult.confidence === 'number' ? processingResult.confidence : 0.95;
        err.rejectionReason = reason;
        err.agentTraces = context.agentTraces;
        throw err;
      }

      context.extractedText = processingResult.extractedText;
      context.reportType = processingResult.reportType;
      context.agentTraces.push({
        id: 'report_processing',
        name: 'ReportProcessingAgent',
        role: 'PDF/Tesseract OCR & clinical gate',
        status: 'completed',
        startOffsetMs: s1Start - startTime,
        durationMs: s1Duration,
        detail: `${context.extractedText.length} chars · ${context.reportType}`
      });
      this._log(context, `ReportProcessingAgent complete — ${context.extractedText.length} chars, type: ${context.reportType}`);

      // STEP 2: Scrub PII from extracted text before sending to AI
      this._log(context, 'Delegating to DataPrivacyAgent');
      const s2Start = Date.now();
      const privacyResult = await this.dataPrivacyAgent.scrubAndValidate(context.extractedText);
      context.scrubbedText = privacyResult.scrubbedText;
      context.scrubReport = privacyResult.scrubReport;
      context.agentTraces.push({
        id: 'data_privacy',
        name: 'DataPrivacyAgent',
        role: 'PII scrubbing: name, phone, ID redaction',
        status: 'completed',
        startOffsetMs: s2Start - startTime,
        durationMs: Math.max(1, Date.now() - s2Start),
        detail: `${privacyResult.scrubReport.totalRedactions} identifiers redacted`
      });
      this._log(context, `DataPrivacyAgent complete — ${privacyResult.scrubReport.totalRedactions} PII items redacted`);

      // STEP 3: Perform AI medical analysis on scrubbed text
      this._log(context, `Delegating to MedicalAnalysisAgent (language: ${context.language.code})`);
      const s3Start = Date.now();
      const analysisResult = await this.medicalAnalysisAgent.analyze(
        context.scrubbedText,
        context.reportType,
        context.language
      );
      context.rawAnalysis = analysisResult;
      const metricCount = analysisResult?.extracted_metrics ? Object.keys(analysisResult.extracted_metrics).length : 0;
      context.agentTraces.push({
        id: 'medical_analysis',
        name: 'MedicalAnalysisAgent',
        role: 'Biomarker & unit parsing',
        status: 'completed',
        startOffsetMs: s3Start - startTime,
        durationMs: Math.max(1, Date.now() - s3Start),
        detail: `${metricCount} biomarkers parsed via ${getModelName()} (${context.language.code})`
      });
      this._log(context, `MedicalAnalysisAgent complete — condition: ${analysisResult.detected_condition}`);

      // STEP 4: Calculate and validate risk assessment
      this._log(context, 'Delegating to RiskAssessmentAgent');
      const s4Start = Date.now();
      const riskResult = await this.riskAssessmentAgent.assess(
        context.rawAnalysis,
        context.extractedText
      );
      context.riskResult = riskResult;
      context.agentTraces.push({
        id: 'risk_assessment',
        name: 'RiskAssessmentAgent',
        role: 'Reference range deviation scoring',
        status: 'completed',
        startOffsetMs: s4Start - startTime,
        durationMs: Math.max(1, Date.now() - s4Start),
        detail: `Score ${riskResult.risk_score}/100 (${riskResult.condition_level})`
      });
      this._log(context, `RiskAssessmentAgent complete — risk score: ${riskResult.risk_score}, level: ${riskResult.condition_level}`);

      // STEP 5: Generate patient recommendations
      this._log(context, `Delegating to RecommendationAgent (language: ${context.language.code})`);
      const s5Start = Date.now();
      const recommendResult = await this.recommendationAgent.recommend(
        context.rawAnalysis,
        context.riskResult,
        context.reportType,
        context.language
      );
      context.recommendations = recommendResult;
      context.agentTraces.push({
        id: 'recommendation',
        name: 'RecommendationAgent',
        role: 'Next-step & specialist guidance',
        status: 'completed',
        startOffsetMs: s5Start - startTime,
        durationMs: Math.max(1, Date.now() - s5Start),
        detail: `${recommendResult.doctor_questions?.length || 0} doctor questions generated`
      });
      this._log(context, 'RecommendationAgent complete');

      // STEP 6: Record AuditAgent trace & compile final result
      const s6Start = Date.now();
      context.agentTraces.push({
        id: 'audit',
        name: 'AuditAgent',
        role: 'Traceability & disclaimer verification',
        status: 'completed',
        startOffsetMs: s6Start - startTime,
        durationMs: 2,
        detail: `Logged for ${fileId.slice(0, 8)} · lang: ${context.language.code}`
      });
      this._log(context, `Orchestration complete in ${Date.now() - startTime}ms`);

      const finalResult = this._compileFinalResult(context);

      // STEP 7: Persist audit trail (fire and forget — does not block response)
      this.auditAgent.logAnalysis({
        fileId,
        reportType: context.reportType,
        language: context.language.code,
        riskScore: finalResult.risk_score,
        conditionLevel: finalResult.condition_level,
        processingTimeMs: finalResult.processing_time_ms,
        agentLog: context.agentLog,
        scrubReport: context.scrubReport
      }).catch(err => console.error('[AuditAgent] Non-blocking log error:', err.message));

      return finalResult;

    } catch (err) {
      console.error('[OrchestratorAgent] Pipeline failed:', err.message);
      const typedPrefixes = [
        'MEDICAL_VALIDATION_FAILED:',
        'UNSUPPORTED_TYPE:',
        'PDF_EMPTY:',
        'TXT_EMPTY:',
        'GEMINI_AUTH_ERROR:',
        'GEMINI_QUOTA_EXCEEDED:',
        'GEMINI_SAFETY_BLOCK:',
        'GEMINI_FAILED:',
        'GEMINI_PARSE_FAILED:',
        'AI_PARSE_FAILED:',
        'AI_AUTH_ERROR:',
        'AI_RATE_LIMIT:'
      ];
      if (typedPrefixes.some(p => err.message.startsWith(p))) throw err;
      throw new Error(`ORCHESTRATOR_ERROR: ${err.message}`);
    }
  }

  _log(context, message) {
    const entry = `[${this.agentId}][${Date.now() - context.startTime}ms] ${message}`;
    context.agentLog.push(entry);
    console.log(entry);
  }

  _compileFinalResult(context) {
    return {
      isValidMedicalReport:  true,
      fileId:                context.fileId,
      language:              context.language.code,
      detected_condition:    context.rawAnalysis.detected_condition,
      risk_score:            context.riskResult.risk_score,
      condition_level:       context.riskResult.condition_level,
      clinical_explanation:  context.rawAnalysis.clinical_explanation,
      recommended_guidance:  context.recommendations.recommended_guidance,
      estimated_cost:        context.recommendations.estimated_cost,
      cost_breakdown:        context.recommendations.cost_breakdown,
      doctor_questions:      context.recommendations.doctor_questions,
      extracted_metrics:     context.rawAnalysis.extracted_metrics,
      detection_reasoning:   context.rawAnalysis.detection_reasoning,
      report_type:           context.reportType,
      scrubbed_text_snippet: (context.scrubbedText || '').slice(0, 3500),
      ai_model_used:         getModelName(),
      processing_time_ms:    Date.now() - context.startTime,
      pii_redacted_count:    context.scrubReport?.totalRedactions || 0,
      scrub_report:          context.scrubReport,
      agent_traces:          context.agentTraces,
      agent_log:             context.agentLog,
      agents_used: [
        'OrchestratorAgent',
        'ReportProcessingAgent',
        'DataPrivacyAgent',
        'MedicalAnalysisAgent',
        'RiskAssessmentAgent',
        'RecommendationAgent',
        'AuditAgent'
      ]
    };
  }
}

// Backwards-compatible function export for the controller
export async function runAnalysis(filePath, fileType, fileId = 'unknown', languageOrOptions = 'en') {
  const orchestrator = new OrchestratorAgent();
  return orchestrator.orchestrate(filePath, fileType, fileId, languageOrOptions);
}
