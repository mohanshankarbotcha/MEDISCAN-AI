import {
  DEFAULT_USER_ID,
  getLocalDb,
  type NormalizedBiomarker,
  type StoredAudioClip,
  type StoredChatMessage,
  type StoredReport,
} from '@/lib/db';
import type { AnalysisResponse } from '@/lib/api/mediscan';
import { parseBiomarkers } from '@/lib/biomarkers';
import { resolveLanguageCode } from '@/lib/config/languages';
import {
  convertReferenceBound,
  normalizeBiomarkerValue,
} from '@/lib/unitNormalizer';

const MAX_CACHED_AUDIO_CLIPS = 150;
const EXPORT_SCHEMA_VERSION = 1;

export type SaveReportInput = Omit<StoredReport, 'id' | 'userId' | 'createdAt'> & {
  userId?: string;
  createdAt?: number;
};

export type SaveChatMessageInput = Omit<StoredChatMessage, 'id' | 'userId' | 'createdAt'> & {
  userId?: string;
  createdAt?: number;
};

export interface AnalysisToStoredReportOptions {
  reportId?: string;
  userId?: string;
  patientLabel?: string;
  reportDate?: string;
  fileName?: string;
  language?: string;
  createdAt?: number;
}

export interface LocalDataBackupPayload {
  version: number;
  exportedAt: string;
  userId: string;
  audioCacheCount: number;
  reports: StoredReport[];
  chatMessages: StoredChatMessage[];
}

function resolveUserId(explicitUserId?: string, fallbackUserId?: string): string {
  const candidate = explicitUserId?.trim() || fallbackUserId?.trim();
  return candidate || DEFAULT_USER_ID;
}

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > new Date().getFullYear() + 1) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const candidate = new Date(year, month - 1, day);
  return (
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day
  );
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function parseDateStringToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY (with sane fallback if month > 12)
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (isValidCalendarDate(year, second, first)) {
      return `${year}-${String(second).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
    }
    if (isValidCalendarDate(year, first, second)) {
      return `${year}-${String(first).padStart(2, '0')}-${String(second).padStart(2, '0')}`;
    }
    return null;
  }

  // "14 Mar 2026" or "March 14, 2026"
  const dayFirstNamed = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (dayFirstNamed) {
    const day = Number(dayFirstNamed[1]);
    const month = MONTH_NAME_MAP[dayFirstNamed[2].toLowerCase()];
    const year = Number(dayFirstNamed[3]);
    if (month && isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const monthFirstNamed = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (monthFirstNamed) {
    const month = MONTH_NAME_MAP[monthFirstNamed[1].toLowerCase()];
    const day = Number(monthFirstNamed[2]);
    const year = Number(monthFirstNamed[3]);
    if (month && isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

function extractReportDateFromText(text: string | undefined): string | null {
  if (!text) return null;

  const labelledPattern =
    /(?:report\s*date|sample\s*date|collection\s*date|collected(?:\s*on)?|test\s*date|date\s*of\s*(?:report|test|collection)|date)\s*[:\-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]{3,9},?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i;
  const labelledMatch = text.match(labelledPattern);
  if (labelledMatch?.[1]) {
    const parsed = parseDateStringToIso(labelledMatch[1]);
    if (parsed) return parsed;
  }

  const isoStandalone = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoStandalone?.[1]) {
    const parsed = parseDateStringToIso(isoStandalone[1]);
    if (parsed) return parsed;
  }

  return null;
}

function resolveReportDate(
  explicitDate: string | undefined,
  analysis: AnalysisResponse
): string {
  if (explicitDate) {
    const parsedExplicit = parseDateStringToIso(explicitDate);
    if (parsedExplicit) return parsedExplicit;
    const prefixIso = explicitDate.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (prefixIso?.[1]) {
      const parsedPrefix = parseDateStringToIso(prefixIso[1]);
      if (parsedPrefix) return parsedPrefix;
    }
  }

  const fromSnippet = extractReportDateFromText(analysis.scrubbed_text_snippet);
  if (fromSnippet) return fromSnippet;

  const fromReasoning = extractReportDateFromText(analysis.detection_reasoning);
  if (fromReasoning) return fromReasoning;

  return formatLocalIsoDate(new Date());
}

function generateReportId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function classifyNormalizedStatus(
  value: number,
  min: number | null,
  max: number | null,
  direction: 'low' | 'high' | 'normal',
  rawStatus: 'normal' | 'borderline' | 'out_of_range'
): NormalizedBiomarker['status'] {
  if (min !== null && max !== null && max > min) {
    if (min > 0 && value < min * 0.6) return 'critical';
    if (max > 0 && value > max * 1.5) return 'critical';
    if (value < min) return 'low';
    if (value > max) return 'high';
    return 'normal';
  }

  if (rawStatus === 'out_of_range' || rawStatus === 'borderline') {
    return direction === 'low' ? 'low' : 'high';
  }

  return 'normal';
}

function splitGuidanceItems(rawGuidance: string | undefined): string[] {
  if (!rawGuidance || typeof rawGuidance !== 'string') return [];

  const lines = rawGuidance
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, '').trim())
    .filter(Boolean);

  if (lines.length > 0) return lines;
  const trimmed = rawGuidance.trim();
  return trimmed ? [trimmed] : [];
}

function normalizeRiskLevel(level: unknown): 'Low' | 'Medium' | 'High' {
  if (level === 'Low' || level === 'Medium' || level === 'High') {
    return level;
  }
  const normalized = String(level ?? '').trim().toLowerCase();
  if (normalized === 'high' || normalized === 'critical' || normalized === 'severe') {
    return 'High';
  }
  if (normalized === 'medium' || normalized === 'moderate' || normalized === 'elevated') {
    return 'Medium';
  }
  return 'Low';
}

function cloneToPlainRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') return {};
  try {
    return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  } catch {
    return { ...(value as Record<string, unknown>) };
  }
}

export function analysisToStoredReport(
  analysis: AnalysisResponse,
  options?: AnalysisToStoredReportOptions
): SaveReportInput {
  const reportId =
    options?.reportId?.trim() ||
    (typeof analysis.fileId === 'string' && analysis.fileId.trim()) ||
    generateReportId();

  const fileName =
    options?.fileName?.trim() ||
    (analysis.report_type ? `${analysis.report_type}.report` : 'Medical Report');

  const language = resolveLanguageCode(options?.language || analysis.language || 'en');
  const riskScoreRaw = Number(analysis.risk_score);
  const riskScore = Number.isFinite(riskScoreRaw)
    ? Math.max(0, Math.min(100, riskScoreRaw))
    : 0;
  const riskLevel = normalizeRiskLevel(analysis.condition_level);

  const parsedBiomarkers = parseBiomarkers(analysis.extracted_metrics);
  const biomarkers: NormalizedBiomarker[] = [];

  for (const item of parsedBiomarkers) {
    if (item.numericValue === null || !Number.isFinite(item.numericValue)) {
      continue;
    }

    const normalized = normalizeBiomarkerValue(
      item.name,
      item.numericValue,
      item.unit
    );
    const refMin =
      item.min !== null && Number.isFinite(item.min)
        ? convertReferenceBound(
            item.name,
            item.min,
            item.unit,
            normalized.normalizedUnit
          )
        : undefined;
    const refMax =
      item.max !== null && Number.isFinite(item.max)
        ? convertReferenceBound(
            item.name,
            item.max,
            item.unit,
            normalized.normalizedUnit
          )
        : undefined;

    const status = classifyNormalizedStatus(
      normalized.normalizedValue,
      refMin ?? null,
      refMax ?? null,
      item.direction,
      item.status
    );

    biomarkers.push({
      name: item.name,
      displayName: item.name,
      value: item.numericValue,
      unit: item.unit,
      normalizedValue: normalized.normalizedValue,
      normalizedUnit: normalized.normalizedUnit,
      ...(refMin !== undefined ? { refMin } : {}),
      ...(refMax !== undefined ? { refMax } : {}),
      status,
      plainNote: item.rawValue,
    });
  }

  const doctorQuestions = Array.isArray(analysis.doctor_questions)
    ? analysis.doctor_questions
        .map((q) => (typeof q === 'string' ? q.trim() : ''))
        .filter(Boolean)
    : [];

  return {
    reportId,
    ...(options?.userId ? { userId: options.userId.trim() } : {}),
    ...(typeof options?.createdAt === 'number' && Number.isFinite(options.createdAt)
      ? { createdAt: options.createdAt }
      : {}),
    patientLabel: options?.patientLabel?.trim() || 'Self',
    reportDate: resolveReportDate(options?.reportDate, analysis),
    fileName,
    language,
    riskScore,
    riskLevel,
    primaryFocus:
      analysis.detected_condition?.trim() ||
      analysis.report_type?.trim() ||
      'General Clinical Findings',
    clinicalExplanation: analysis.clinical_explanation?.trim() || '',
    recommendedGuidance: splitGuidanceItems(analysis.recommended_guidance),
    doctorQuestions,
    biomarkers,
    rawAnalysisJson: cloneToPlainRecord(analysis),
  };
}

export function storedReportToAnalysis(report: StoredReport): AnalysisResponse {
  const raw = cloneToPlainRecord(report.rawAnalysisJson);

  const fallbackMetrics: Record<string, string> = {};
  for (const bm of report.biomarkers || []) {
    if (bm.plainNote) {
      fallbackMetrics[bm.name] = bm.plainNote;
    } else {
      const refPart =
        bm.refMin !== undefined && bm.refMax !== undefined
          ? ` [Normal: ${bm.refMin} - ${bm.refMax}${bm.normalizedUnit ? ` ${bm.normalizedUnit}` : ''}]`
          : '';
      fallbackMetrics[bm.name] = `${bm.value}${bm.unit ? ` ${bm.unit}` : ''}${refPart}`;
    }
  }

  const rawMetrics =
    raw.extracted_metrics && typeof raw.extracted_metrics === 'object'
      ? (raw.extracted_metrics as Record<string, string>)
      : fallbackMetrics;

  const rawRiskScore = Number(raw.risk_score);
  const risk_score = Number.isFinite(rawRiskScore) ? rawRiskScore : report.riskScore;

  const rawQuestions = Array.isArray(raw.doctor_questions)
    ? raw.doctor_questions.filter((q): q is string => typeof q === 'string')
    : report.doctorQuestions;

  const rawLanguage = typeof raw.language === 'string' ? raw.language : report.language;

  return {
    ...(raw as Partial<AnalysisResponse>),
    success: typeof raw.success === 'boolean' ? raw.success : true,
    isMedicalReport:
      typeof raw.isMedicalReport === 'boolean' ? raw.isMedicalReport : true,
    isValidMedicalReport:
      typeof raw.isValidMedicalReport === 'boolean' ? raw.isValidMedicalReport : true,
    fileId:
      typeof raw.fileId === 'string' && raw.fileId.trim()
        ? raw.fileId
        : report.reportId,
    detected_condition:
      typeof raw.detected_condition === 'string' && raw.detected_condition.trim()
        ? raw.detected_condition
        : report.primaryFocus,
    risk_score,
    condition_level: normalizeRiskLevel(raw.condition_level ?? report.riskLevel),
    clinical_explanation:
      typeof raw.clinical_explanation === 'string'
        ? raw.clinical_explanation
        : report.clinicalExplanation,
    recommended_guidance:
      typeof raw.recommended_guidance === 'string'
        ? raw.recommended_guidance
        : report.recommendedGuidance.join('\n'),
    estimated_cost: typeof raw.estimated_cost === 'string' ? raw.estimated_cost : '',
    doctor_questions: rawQuestions,
    extracted_metrics: rawMetrics,
    detection_reasoning:
      typeof raw.detection_reasoning === 'string' ? raw.detection_reasoning : '',
    language: resolveLanguageCode(rawLanguage),
  };
}

export async function saveAnalyzedReport(
  report: SaveReportInput,
  userId?: string
): Promise<StoredReport> {
  const resolvedUserId = resolveUserId(userId, report.userId);
  const createdAt =
    typeof report.createdAt === 'number' && Number.isFinite(report.createdAt)
      ? report.createdAt
      : Date.now();

  const localDb = getLocalDb();
  if (!localDb) {
    return { ...report, userId: resolvedUserId, createdAt };
  }

  return localDb.transaction('rw', localDb.reports, async () => {
    const existing = await localDb.reports
      .where('reportId')
      .equals(report.reportId)
      .first();

    if (existing && existing.userId !== resolvedUserId) {
      throw new Error(
        `Report ID "${report.reportId}" already exists under a different local profile.`
      );
    }

    const record: StoredReport = {
      ...report,
      ...(existing?.id !== undefined ? { id: existing.id } : {}),
      userId: resolvedUserId,
      createdAt,
    };

    const savedId = await localDb.reports.put(record);
    return {
      ...record,
      id: typeof savedId === 'number' ? savedId : existing?.id,
    };
  });
}

export async function getTimelineReports(
  userId = DEFAULT_USER_ID
): Promise<StoredReport[]> {
  const localDb = getLocalDb();
  if (!localDb) return [];

  const resolvedUserId = resolveUserId(userId);
  const reports = await localDb.reports
    .where('userId')
    .equals(resolvedUserId)
    .toArray();

  return reports.sort((a, b) => {
    const dateDiff = a.reportDate.localeCompare(b.reportDate);
    if (dateDiff !== 0) return dateDiff;
    const timeDiff = a.createdAt - b.createdAt;
    if (timeDiff !== 0) return timeDiff;
    return (a.id ?? 0) - (b.id ?? 0);
  });
}

export async function getReportById(
  reportId: string,
  userId = DEFAULT_USER_ID
): Promise<StoredReport | undefined> {
  const localDb = getLocalDb();
  if (!localDb || !reportId) return undefined;

  const resolvedUserId = resolveUserId(userId);
  const report = await localDb.reports.where('reportId').equals(reportId).first();
  if (!report || report.userId !== resolvedUserId) {
    return undefined;
  }
  return report;
}

export async function deleteReportById(
  reportId: string,
  userId = DEFAULT_USER_ID
): Promise<void> {
  const localDb = getLocalDb();
  if (!localDb || !reportId) return;

  const resolvedUserId = resolveUserId(userId);
  await localDb.transaction('rw', localDb.reports, localDb.chatMessages, async () => {
    const existing = await localDb.reports
      .where('reportId')
      .equals(reportId)
      .first();

    if (existing && existing.userId !== resolvedUserId) {
      return;
    }

    if (existing?.id !== undefined) {
      await localDb.reports.delete(existing.id);
    }

    await localDb.chatMessages
      .where('reportId')
      .equals(reportId)
      .and((msg) => msg.userId === resolvedUserId)
      .delete();
  });
}

export async function saveChatMessage(
  msg: SaveChatMessageInput,
  userId?: string
): Promise<StoredChatMessage> {
  const resolvedUserId = resolveUserId(userId, msg.userId);
  const createdAt =
    typeof msg.createdAt === 'number' && Number.isFinite(msg.createdAt)
      ? msg.createdAt
      : Date.now();

  const record: StoredChatMessage = {
    reportId: msg.reportId,
    userId: resolvedUserId,
    role: msg.role,
    content: msg.content,
    language: msg.language,
    createdAt,
  };

  const localDb = getLocalDb();
  if (!localDb) return record;

  const savedId = await localDb.chatMessages.add(record);
  return {
    ...record,
    id: typeof savedId === 'number' ? savedId : undefined,
  };
}

export async function getChatMessages(
  reportId: string,
  userId = DEFAULT_USER_ID
): Promise<StoredChatMessage[]> {
  const localDb = getLocalDb();
  if (!localDb || !reportId) return [];

  const resolvedUserId = resolveUserId(userId);
  const messages = await localDb.chatMessages
    .where('reportId')
    .equals(reportId)
    .and((msg) => msg.userId === resolvedUserId)
    .toArray();

  return messages.sort((a, b) => {
    const timeDiff = a.createdAt - b.createdAt;
    if (timeDiff !== 0) return timeDiff;
    return (a.id ?? 0) - (b.id ?? 0);
  });
}

export async function getCachedAudioBlob(
  key: string,
  userId = DEFAULT_USER_ID
): Promise<StoredAudioClip | undefined> {
  const localDb = getLocalDb();
  if (!localDb || !key) return undefined;

  const resolvedUserId = resolveUserId(userId);
  const clip = await localDb.audioCache.get(key);
  if (!clip || clip.userId !== resolvedUserId) {
    return undefined;
  }
  return clip;
}

export async function saveCachedAudioBlob(
  key: string,
  blob: Blob,
  mimeType: string,
  userId = DEFAULT_USER_ID
): Promise<void> {
  const localDb = getLocalDb();
  if (!localDb || !key || !blob || blob.size === 0) return;

  const resolvedUserId = resolveUserId(userId);
  const resolvedMimeType = mimeType?.trim() || blob.type || 'audio/mpeg';

  await localDb.transaction('rw', localDb.audioCache, async () => {
    await localDb.audioCache.put({
      key,
      userId: resolvedUserId,
      blob,
      mimeType: resolvedMimeType,
      createdAt: Date.now(),
    });

    const userClips = await localDb.audioCache
      .where('userId')
      .equals(resolvedUserId)
      .sortBy('createdAt');

    const overflow = userClips.length - MAX_CACHED_AUDIO_CLIPS;
    if (overflow > 0) {
      const oldestKeys = userClips.slice(0, overflow).map((clip) => clip.key);
      await localDb.audioCache.bulkDelete(oldestKeys);
    }
  });
}

export async function exportAllLocalDataAsJson(
  userId = DEFAULT_USER_ID
): Promise<string> {
  const resolvedUserId = resolveUserId(userId);
  const localDb = getLocalDb();

  if (!localDb) {
    const emptyPayload: LocalDataBackupPayload = {
      version: EXPORT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      userId: resolvedUserId,
      audioCacheCount: 0,
      reports: [],
      chatMessages: [],
    };
    return JSON.stringify(emptyPayload, null, 2);
  }

  const [reports, chatMessagesRaw, audioCacheCount] = await Promise.all([
    getTimelineReports(resolvedUserId),
    localDb.chatMessages.where('userId').equals(resolvedUserId).toArray(),
    localDb.audioCache.where('userId').equals(resolvedUserId).count(),
  ]);

  const chatMessages = chatMessagesRaw.sort((a, b) => {
    const timeDiff = a.createdAt - b.createdAt;
    if (timeDiff !== 0) return timeDiff;
    return (a.id ?? 0) - (b.id ?? 0);
  });

  const payload: LocalDataBackupPayload = {
    version: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    userId: resolvedUserId,
    audioCacheCount,
    reports,
    chatMessages,
  };

  return JSON.stringify(payload, null, 2);
}

export async function downloadLocalDataBackup(
  userId = DEFAULT_USER_ID
): Promise<string | null> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return null;
  }

  const json = await exportAllLocalDataAsJson(userId);
  const dateStamp = formatLocalIsoDate(new Date());
  const fileName = `mediscan-local-backup-${dateStamp}.json`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);

  return fileName;
}

export async function deleteAllLocalUserData(
  userId = DEFAULT_USER_ID
): Promise<void> {
  const localDb = getLocalDb();
  if (!localDb) return;

  const resolvedUserId = resolveUserId(userId);
  await localDb.transaction(
    'rw',
    localDb.reports,
    localDb.chatMessages,
    localDb.audioCache,
    async () => {
      await Promise.all([
        localDb.reports.where('userId').equals(resolvedUserId).delete(),
        localDb.chatMessages.where('userId').equals(resolvedUserId).delete(),
        localDb.audioCache.where('userId').equals(resolvedUserId).delete(),
      ]);
    }
  );
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  try {
    const storage = navigator.storage;
    if (!storage || typeof storage.persist !== 'function') {
      return false;
    }

    if (typeof storage.persisted === 'function') {
      const alreadyPersisted = await storage.persisted();
      if (alreadyPersisted) return true;
    }

    return Boolean(await storage.persist());
  } catch {
    return false;
  }
}
