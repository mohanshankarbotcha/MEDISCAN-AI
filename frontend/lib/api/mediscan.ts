export interface AgentTraceStep {
  id: string;
  name: string;
  role: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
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
  agent_traces?: AgentTraceStep[];
  agent_log?: string[];
  agents_used?: string[];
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

export class MediscanApiError extends Error {
  code: string;
  status: number;
  isMedicalReport?: boolean;

  constructor(message: string, code = 'API_ERROR', status = 500, isMedicalReport?: boolean) {
    super(message);
    this.name = 'MediscanApiError';
    this.code = code;
    this.status = status;
    this.isMedicalReport = isMedicalReport;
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

export async function analyzeFile(file: File): Promise<AnalysisResponse> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze'),
    { method: 'POST', body: formData },
    90000
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new MediscanApiError(
      data.message || data.error || 'Analysis failed.',
      data.code || (response.status === 422 ? 'INVALID_MEDICAL_CONTENT' : 'ANALYSIS_FAILED'),
      response.status,
      data.isMedicalReport
    );
  }
  return data as AnalysisResponse;
}

export async function analyzeReport(fileId: string): Promise<AnalysisResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId }),
    },
    90000
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new MediscanApiError(
      data.message || data.error || 'Analysis failed.',
      data.code || (response.status === 422 ? 'INVALID_MEDICAL_CONTENT' : 'ANALYSIS_FAILED'),
      response.status,
      data.isMedicalReport
    );
  }
  return data as AnalysisResponse;
}

export async function analyzeRawText(
  text: string,
  filename = 'clinical-report.txt'
): Promise<AnalysisResponse> {
  const response = await fetchWithTimeout(
    apiUrl('/api/analyze'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, filename }),
    },
    90000
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new MediscanApiError(
      data.message || data.error || 'Analysis failed.',
      data.code || (response.status === 422 ? 'INVALID_MEDICAL_CONTENT' : 'ANALYSIS_FAILED'),
      response.status,
      data.isMedicalReport
    );
  }
  return data as AnalysisResponse;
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
