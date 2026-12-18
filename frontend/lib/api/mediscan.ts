import {
  resolveLanguageCode,
  type SupportedLanguageCode,
} from '@/lib/config/languages';

export interface AgentTraceStep {
  id: string;
  name: string;
  role: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'skipped';
  startOffsetMs: number;
  durationMs: number;
  detail: string;
}

export interface CostBreakdown {
  consultation: string;
  confirmatory_tests: string;
  follow_up_care: string;
}

export interface CostEstimate {
  summary: string;
  breakdown?: CostBreakdown;
}

export interface ScrubReport {
  totalRedactions: number;
  breakdown: Record<string, number>;
  timestamp: string;
}

export interface BiomarkerMetric {
  name: string;
  rawValue: string;
  measuredDisplay: string;
  numericValue: number | null;
  unit: string;
  referenceText: string;
  min: number | null;
  max: number | null;
  status: 'normal' | 'borderline' | 'out_of_range';
  direction: 'low' | 'high' | 'normal';
  positionPct: number;
}

export interface AnalysisResponse {
  success?: boolean;
  isMedicalReport?: boolean;
  isValidMedicalReport?: boolean;
  fileId?: string;
  detected_condition: string;
  risk_score: number;
  condition_level: 'Low' | 'Medium' | 'High';
  clinical_explanation: string;
  recommended_guidance: string;
  estimated_cost: string;
  cost_breakdown?: CostBreakdown;
  doctor_questions?: string[];
  extracted_metrics: Record<string, string>;
  detection_reasoning: string;
  report_type?: string;
  ai_model_used?: string;
  processing_time_ms?: number;
  pii_redacted_count?: number;
  scrub_report?: ScrubReport;
  scrubbed_text_snippet?: string;
  agent_traces?: AgentTraceStep[];
  agent_log?: string[];
  agents_used?: string[];
  language?: SupportedLanguageCode;
  translatedAt?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface ReportChatContext {
  reportType?: string;
  primaryFocus?: string;
  riskScore?: number;
  riskLevel?: string;
  biomarkers?: Record<string, string>;
  clinicalExplanation?: string;
  recommendedGuidance?: string;
  detectionReasoning?: string;
  estimatedCost?: string;
  doctorQuestions?: string[];
  scrubbedTextSnippet?: string;
}

export interface StreamReportChatOptions {
  message: string;
  history: Array<{
    role: 'user' | 'model' | 'assistant';
    content: string;
  }>;
  reportContext: ReportChatContext;
  language?: SupportedLanguageCode;
  voiceMode?: boolean;
  signal?: AbortSignal;
  onDelta: (text: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
}

export type StreamChatMessageOptions = StreamReportChatOptions;

export interface SynthesizeVoiceParams {
  text: string;
  language?: string;
  voiceName?: string;
  signal?: AbortSignal;
}

export interface SynthesizeVoiceResult {
  blob: Blob;
  mimeType: string;
  language: string;
}

export type ValidationMatrixStatus = 'pending' | 'pass' | 'partial' | 'fail';

export interface ValidationMatrixRow {
  id: string;
  category: string;
  scenario: string;
  expected: string;
  passed: number;
  total: number;
  measuredResult: string;
  status: ValidationMatrixStatus;
  avgLatencyMs: number | null;
}

export interface ValidationRunEntry {
  id: string;
  category: string;
  passed: boolean;
  latencyMs: number | null;
  language: string | null;
  piiRedactedCount: number;
  detail: string;
  timestamp: string;
}

export interface ValidationMetricsSummary {
  totalRuns: number;
  medicalReportsPassed: number;
  nonMedicalBlocked: number;
  nonMedicalTotal: number;
  avgPipelineLatencyMs: number | null;
  avgLanguageSwitchMs: number | null;
  totalPiiRedacted: number;
  languagesTested: string[];
  dbAuditCount: number;
  lastUpdated: string | null;
}

export interface ValidationMetricsResponse {
  success: boolean;
  metrics: ValidationMetricsSummary;
  matrix: ValidationMatrixRow[];
  recentRuns: ValidationRunEntry[];
}

export interface RecordValidationRunPayload {
  category: string;
  passed: boolean;
  isMedicalReport?: boolean;
  blockedNonMedical?: boolean;
  pipelineLatencyMs?: number;
  languageSwitchMs?: number;
  latencyMs?: number;
  piiRedactedCount?: number;
  language?: string;
  measuredResult?: string;
  detail?: string;
  fileId?: string;
  source?: string;
}

export interface FeedbackEntry {
  id: string;
  clarity: number;
  translationAccuracy: number;
  trust: number;
  language: SupportedLanguageCode | string;
  comment?: string;
  reportType?: string;
  fileId?: string;
  timestamp: string;
  createdAt: string;
}

export interface FeedbackLanguageBreakdown {
  count: number;
  avgClarity: number;
  avgTranslationAccuracy: number;
  avgTrust: number;
}

export interface FeedbackSummary {
  totalCount: number;
  avgClarity: number | null;
  avgTranslationAccuracy: number | null;
  avgTrust: number | null;
  byLanguage: Record<string, FeedbackLanguageBreakdown>;
}

export interface FeedbackListResponse {
  success: boolean;
  summary: FeedbackSummary;
  entries: FeedbackEntry[];
}

export interface SubmitFeedbackPayload {
  clarity: number;
  translationAccuracy: number;
  trust: number;
  language?: SupportedLanguageCode | string;
  comment?: string;
  reportType?: string;
  fileId?: string;
}

export interface SubmitFeedbackResponse {
  success: boolean;
  entry: FeedbackEntry;
  summary: FeedbackSummary;
}

export interface UploadResult {
  fileId: string;
  originalFilename: string;
  fileType: string;
  fileSizeKb: number;
  uploadedAt: string;
}

export interface SampleReport {
  id: string;
  label: string;
  filename: string;
  description: string;
  sizeKb: number;
  content: string;
}

export interface MediscanApiErrorDetails {
  isMedicalReport?: boolean;
  isValidMedicalReport?: boolean;
  detectedDocumentCategory?: string;
  rejectionReason?: string;
  agentTraces?: AgentTraceStep[];
  fallback?: boolean;
}

export class MediscanApiError extends Error {
  code: string;
  status: number;
  isMedicalReport?: boolean;
  isValidMedicalReport?: boolean;
  detectedDocumentCategory?: string;
  rejectionReason?: string;
  agentTraces?: AgentTraceStep[];
  fallback?: boolean;

  constructor(
    message: string,
    code = 'API_ERROR',
    status = 500,
    details?: boolean | MediscanApiErrorDetails
  ) {
    super(message);
    this.name = 'MediscanApiError';
    this.code = code;
    this.status = status;

    if (typeof details === 'boolean') {
      this.isMedicalReport = details;
      this.isValidMedicalReport = details;
    } else if (details) {
      this.isMedicalReport = details.isMedicalReport;
      this.isValidMedicalReport = details.isValidMedicalReport ?? details.isMedicalReport;
      this.detectedDocumentCategory = details.detectedDocumentCategory;
      this.rejectionReason = details.rejectionReason;
      this.agentTraces = details.agentTraces;
      this.fallback = details.fallback;
    }
  }
}

export const getApiBaseUrl = (): string => {
  // Server-side runtime calls (SSR / Server Actions) can use Vercel Service Binding
  if (typeof window === 'undefined' && process.env.BACKEND_URL) {
    return process.env.BACKEND_URL.replace(/\/+$/, '').replace(/\/api$/, '');
  }
  // Browser calls route through Vercel's /api/* rewrite on the same domain
  return (process.env.NEXT_PUBLIC_API_URL || '')
    .replace(/\/+$/, '')
    .replace(/\/api$/, '');
};

function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new MediscanApiError(
        'Request timed out while waiting for clinical parsing. Please try again.',
        'TIMEOUT',
        408
      );
    }
    throw new MediscanApiError(
      'Unable to reach the MediScan AI backend service. Please verify the API is running and try again.',
      'NETWORK_ERROR',
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadReport(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetchWithTimeout(
    apiUrl('/api/upload'),
    { method: 'POST', body: formData },
    25000
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new MediscanApiError(
      data.message || data.error || 'File upload failed.',
      data.code || 'UPLOAD_FAILED',
      response.status
    );
  }
  return data as UploadResult;
}

function buildAnalyzeApiError(
  data: Record<string, unknown>,
  status: number
): MediscanApiError {
  const message =
    (typeof data.message === 'string' && data.message) ||
    (typeof data.error === 'string' && data.error) ||
    'Analysis failed.';
  const code =
    (typeof data.code === 'string' && data.code) ||
    (status === 422 ? 'INVALID_MEDICAL_CONTENT' : 'ANALYSIS_FAILED');
  const isMedicalReport =
    typeof data.isMedicalReport === 'boolean' ? data.isMedicalReport : undefined;
  const isValidMedicalReport =
    typeof data.isValidMedicalReport === 'boolean'
      ? data.isValidMedicalReport
      : isMedicalReport;
  const detectedDocumentCategory =
    typeof data.detectedDocumentCategory === 'string'
      ? data.detectedDocumentCategory
      : undefined;
  const rejectionReason =
    typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined;
  const rawTraces = Array.isArray(data.agentTraces)
    ? data.agentTraces
    : Array.isArray(data.agent_traces)
    ? data.agent_traces
    : undefined;

  return new MediscanApiError(message, code, status, {
    isMedicalReport,
    isValidMedicalReport,
    detectedDocumentCategory,
    rejectionReason,
    agentTraces: rawTraces as AgentTraceStep[] | undefined,
  });
}

export async function analyzeFile(
  file: File,
  language: SupportedLanguageCode = 'en'
): Promise<AnalysisResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', resolveLanguageCode(language));
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze'),
    { method: 'POST', body: formData },
    90000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw buildAnalyzeApiError(data, response.status);
  }
  return data as unknown as AnalysisResponse;
}

export async function analyzeReport(
  fileId: string,
  language: SupportedLanguageCode = 'en'
): Promise<AnalysisResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, language: resolveLanguageCode(language) }),
    },
    90000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw buildAnalyzeApiError(data, response.status);
  }
  return data as unknown as AnalysisResponse;
}

export async function analyzeRawText(
  text: string,
  filename = 'clinical-report.txt',
  language: SupportedLanguageCode = 'en'
): Promise<AnalysisResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        filename,
        language: resolveLanguageCode(language),
      }),
    },
    90000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw buildAnalyzeApiError(data, response.status);
  }
  return data as unknown as AnalysisResponse;
}

export async function translateAnalysis(
  analysisResult: AnalysisResponse,
  targetLanguage: SupportedLanguageCode
): Promise<AnalysisResponse> {
  const normalizedTarget = resolveLanguageCode(targetLanguage);
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze/translate'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        analysisResult,
        targetLanguage: normalizedTarget,
      }),
    },
    45000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.error === 'string' && data.error) ||
      'Unable to translate analysis report.';
    const code = typeof data.code === 'string' ? data.code : 'TRANSLATION_FAILED';
    throw new MediscanApiError(message, code, response.status);
  }
  return data as unknown as AnalysisResponse;
}

export async function getResults(fileId: string): Promise<AnalysisResponse> {
  const response = await fetchWithTimeout(
    apiUrl(`/api/results/${fileId}`),
    { method: 'GET' },
    10000
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new MediscanApiError(
      data.message || data.error || 'Failed to retrieve results.',
      data.code || 'FETCH_FAILED',
      response.status
    );
  }
  return data as AnalysisResponse;
}

export async function fetchSampleReports(): Promise<SampleReport[]> {
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze/samples'),
    { method: 'GET' },
    10000
  );
  const data = await response.json().catch(() => ({ samples: [] }));
  if (!response.ok) {
    throw new MediscanApiError(
      data.message || 'Unable to load sample reports.',
      'SAMPLES_FAILED',
      response.status
    );
  }
  return (data.samples || []) as SampleReport[];
}

export async function deleteUploadedFile(fileId: string): Promise<void> {
  await fetchWithTimeout(
    apiUrl(`/api/upload/${fileId}`),
    { method: 'DELETE' },
    10000
  );
}

export function buildReportChatContext(result: AnalysisResponse): ReportChatContext {
  return {
    reportType: result.report_type,
    primaryFocus: result.detected_condition,
    riskScore: result.risk_score,
    riskLevel: result.condition_level,
    biomarkers: result.extracted_metrics,
    clinicalExplanation: result.clinical_explanation,
    recommendedGuidance: result.recommended_guidance,
    detectionReasoning: result.detection_reasoning,
    estimatedCost: result.estimated_cost,
    doctorQuestions: result.doctor_questions,
    scrubbedTextSnippet: result.scrubbed_text_snippet,
  };
}

function processSseBlock(
  block: string,
  callbacks: Pick<StreamReportChatOptions, 'onDelta' | 'onDone' | 'onError'>,
  state: { doneCalled: boolean; errorCalled: boolean }
): boolean {
  const trimmedBlock = block.trim();
  if (!trimmedBlock) return false;

  const dataLines = trimmedBlock
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^\s/, ''));

  if (dataLines.length === 0) return false;

  const payload = dataLines.join('\n').trim();
  if (!payload || payload === '[DONE]') {
    if (!state.doneCalled) {
      state.doneCalled = true;
      callbacks.onDone?.();
    }
    return true;
  }

  let parsed: { type?: string; text?: string; message?: string };
  try {
    parsed = JSON.parse(payload) as { type?: string; text?: string; message?: string };
  } catch {
    return false;
  }

  if (parsed.type === 'delta' && typeof parsed.text === 'string') {
    callbacks.onDelta(parsed.text);
  } else if (parsed.type === 'done') {
    if (!state.doneCalled) {
      state.doneCalled = true;
      callbacks.onDone?.();
    }
    return true;
  } else if (parsed.type === 'error') {
    state.errorCalled = true;
    callbacks.onError?.(parsed.message || 'Unable to generate response.');
    return true;
  }

  return false;
}

export async function streamReportChat({
  message,
  history,
  reportContext,
  language,
  voiceMode,
  signal,
  onDelta,
  onDone,
  onError,
}: StreamReportChatOptions): Promise<void> {
  let response: Response;
  try {
    response = await fetch(apiUrl('/api/chat'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        message,
        history,
        reportContext,
        ...(language ? { language: resolveLanguageCode(language) } : {}),
        ...(typeof voiceMode === 'boolean' ? { voiceMode } : {}),
      }),
      signal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new MediscanApiError(
      'Unable to reach the MediScan AI chat assistant. Please verify the backend is running.',
      'NETWORK_ERROR',
      0
    );
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const errMsg =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.error === 'string' && data.error) ||
      'Unable to start Gemini report chat.';
    const errCode = typeof data.code === 'string' ? data.code : 'CHAT_FAILED';
    throw new MediscanApiError(errMsg, errCode, response.status);
  }

  if (!response.body) {
    throw new MediscanApiError(
      'Streaming response body is unavailable.',
      'STREAM_UNAVAILABLE',
      500
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  const state = { doneCalled: false, errorCalled: false };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let boundaryIdx = buffer.indexOf('\n\n');
      while (boundaryIdx !== -1) {
        const block = buffer.slice(0, boundaryIdx);
        buffer = buffer.slice(boundaryIdx + 2);
        const shouldStop = processSseBlock(block, { onDelta, onDone, onError }, state);
        if (shouldStop) {
          await reader.cancel().catch(() => undefined);
          return;
        }
        boundaryIdx = buffer.indexOf('\n\n');
      }
    }

    buffer += decoder.decode().replace(/\r\n/g, '\n');
    if (buffer.trim()) {
      for (const block of buffer.split('\n\n')) {
        const shouldStop = processSseBlock(block, { onDelta, onDone, onError }, state);
        if (shouldStop) return;
      }
    }

    if (!state.doneCalled && !state.errorCalled && !signal?.aborted) {
      state.doneCalled = true;
      onDone?.();
    }
  } finally {
    reader.releaseLock();
  }
}

export const streamChatMessage = streamReportChat;

export async function synthesizeVoice(
  params: SynthesizeVoiceParams
): Promise<SynthesizeVoiceResult> {
  const normalizedLanguage = resolveLanguageCode(params.language);

  let response: Response;
  try {
    response = await fetch(apiUrl('/api/voice/speak'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: params.text,
        language: normalizedLanguage,
      }),
      signal: params.signal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new MediscanApiError(
      'Unable to reach the MediScan AI voice service. Please verify the backend is running.',
      'NETWORK_ERROR',
      0,
      { fallback: true }
    );
  }

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const errMsg =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.error === 'string' && data.error) ||
      'Unable to synthesize voice audio.';
    const errCode = typeof data.code === 'string' ? data.code : 'VOICE_SYNTHESIS_FAILED';
    const fallback = typeof data.fallback === 'boolean' ? data.fallback : true;
    throw new MediscanApiError(errMsg, errCode, response.status, { fallback });
  }

  if (contentType.toLowerCase().includes('application/json')) {
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const errMsg =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.error === 'string' && data.error) ||
      'Voice synthesis returned an unexpected JSON response.';
    throw new MediscanApiError(errMsg, 'VOICE_SYNTHESIS_FAILED', 502, {
      fallback: typeof data.fallback === 'boolean' ? data.fallback : true,
    });
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new MediscanApiError(
      'Voice synthesis returned empty audio data.',
      'VOICE_EMPTY_AUDIO',
      502,
      { fallback: true }
    );
  }

  const mimeType =
    contentType.split(';')[0].trim() || blob.type || 'audio/mpeg';

  return {
    blob,
    mimeType,
    language: normalizedLanguage,
  };
}

export async function fetchValidationMetrics(): Promise<ValidationMetricsResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/validation/metrics'),
    { method: 'GET' },
    10000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new MediscanApiError(
      (typeof data.message === 'string' && data.message) ||
        'Unable to load validation metrics.',
      (typeof data.code === 'string' && data.code) || 'VALIDATION_METRICS_FAILED',
      response.status
    );
  }
  return data as unknown as ValidationMetricsResponse;
}

export async function recordValidationRun(
  payload: RecordValidationRunPayload
): Promise<ValidationMetricsResponse & { recorded?: ValidationRunEntry }> {
  const response = await fetchWithTimeout(
    apiUrl('/api/validation/record'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    10000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new MediscanApiError(
      (typeof data.message === 'string' && data.message) ||
        'Unable to record validation run.',
      (typeof data.code === 'string' && data.code) || 'VALIDATION_RECORD_FAILED',
      response.status
    );
  }
  return data as unknown as ValidationMetricsResponse & {
    recorded?: ValidationRunEntry;
  };
}

export async function fetchFeedback(): Promise<FeedbackListResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/feedback'),
    { method: 'GET' },
    10000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new MediscanApiError(
      (typeof data.message === 'string' && data.message) ||
        'Unable to load feedback summary.',
      (typeof data.code === 'string' && data.code) || 'FEEDBACK_FETCH_FAILED',
      response.status
    );
  }
  return data as unknown as FeedbackListResponse;
}

export async function submitFeedback(
  payload: SubmitFeedbackPayload
): Promise<SubmitFeedbackResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/feedback'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        ...(payload.language
          ? { language: resolveLanguageCode(payload.language) }
          : {}),
      }),
    },
    10000
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new MediscanApiError(
      (typeof data.message === 'string' && data.message) ||
        'Unable to submit feedback.',
      (typeof data.code === 'string' && data.code) || 'FEEDBACK_SUBMIT_FAILED',
      response.status
    );
  }
  return data as unknown as SubmitFeedbackResponse;
}
