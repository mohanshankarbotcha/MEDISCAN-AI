'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileJson2,
  Info,
  Link2,
  Loader2,
  Printer,
  RefreshCw,
  Square,
  Trash2,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import {
  translateAnalysis,
  type AnalysisResponse,
  type ChatMessage,
} from '@/lib/api/mediscan';
import { useGeminiVoice } from '@/hooks/useGeminiVoice';
import { parseBiomarkers } from '@/lib/biomarkers';
import { DEFAULT_USER_ID, type StoredReport } from '@/lib/db';
import { downloadFhirBundle } from '@/lib/fhirExporter';
import { analysisToStoredReport } from '@/lib/reportStore';
import {
  getUiLabels,
  resolveLanguageCode,
  type SupportedLanguageCode,
} from '@/lib/config/languages';
import { buildRiskAlertScript, getUiStrings } from '@/lib/uiTranslations';
import { BiomarkerRangeBar } from './BiomarkerRangeBar';
import { StructuredDataViewer } from './StructuredDataViewer';
import { ReportGeminiChat } from './ReportGeminiChat';
import { LanguageSelector } from './LanguageSelector';
import { FeedbackWidget } from './FeedbackWidget';
import { DoctorRecommendations } from './DoctorRecommendations';

interface ResultsDashboardProps {
  result: AnalysisResponse;
  activeLanguage?: SupportedLanguageCode;
  onLanguageChange?: (language: SupportedLanguageCode) => void;
  onResultTranslated?: (translated: AnalysisResponse) => void;
  chatMessages: ChatMessage[];
  chatInput: string;
  isChatStreaming: boolean;
  chatError: string | null;
  onChatInputChange: (val: string) => void;
  onSendChatMessage: (text?: string, options?: { voiceMode?: boolean }) => void;
  onStopChatStreaming: () => void;
  onClearChat: () => void;
  onViewTrends?: () => void;
}

type BiomarkerFilter = 'all' | 'flagged' | 'normal';

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_~#]+/g, '')
    .replace(/^\s*[-•*]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateForSpeech(text: string, maxChars = 980): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) return cleaned;

  const sliced = cleaned.slice(0, maxChars);
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? '),
    sliced.lastIndexOf('। ')
  );
  if (lastSentenceEnd >= maxChars * 0.5) {
    return sliced.slice(0, lastSentenceEnd + 1).trim();
  }
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace >= maxChars * 0.5) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim();
}

function ensureSentence(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return '';
  return /[.!?।]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

function extractFirstSentence(text: string): string {
  const cleaned = stripMarkdownForSpeech(text);
  if (!cleaned) return '';

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '।') continue;
    const prev = i > 0 ? cleaned[i - 1] : '';
    const next = i + 1 < cleaned.length ? cleaned[i + 1] : '';
    if (ch === '.' && /\d/.test(prev) && /\d/.test(next)) continue;
    if (next && !/\s/.test(next)) continue;
    return cleaned.slice(0, i + 1).trim();
  }

  return cleaned;
}

function buildVoiceSummary(result: AnalysisResponse, language?: string): string {
  const langCode = (language || result.language || 'en')
    .toLowerCase()
    .split(/[-_]/)[0];

  const primaryFocus = stripMarkdownForSpeech(result.detected_condition || '')
    .replace(/[.!?।]+$/g, '')
    .trim();

  const clinicalExplanation = stripMarkdownForSpeech(result.clinical_explanation || '');

  const rawGuidance = (result.recommended_guidance || '').trim();
  const topGuidance = rawGuidance
    ? rawGuidance
        .split(/\n+|(?<=[.!?।])\s+/)
        .map((item) => stripMarkdownForSpeech(item))
        .filter((item) => item.length > 0)
        .slice(0, 2)
        .join(' ')
    : '';

  if (!primaryFocus && !clinicalExplanation && !topGuidance) {
    return '';
  }

  if (langCode === 'te') {
    const firstSentenceOfExplanation = extractFirstSentence(clinicalExplanation);
    const shortTopGuidance = rawGuidance
      ? rawGuidance
          .split(/\n+|(?<=[.!?।])\s+/)
          .map((item) => stripMarkdownForSpeech(item))
          .find((item) => item.length > 0) || ''
      : '';

    const teParts: string[] = [
      primaryFocus
        ? `నమస్కారం అండీ, మీ రిపోర్ట్ చూశాను. ముఖ్యంగా ${primaryFocus}.`
        : 'నమస్కారం అండీ, మీ రిపోర్ట్ చూశాను.',
    ];
    if (firstSentenceOfExplanation) {
      teParts.push(ensureSentence(firstSentenceOfExplanation));
    }
    if (shortTopGuidance) {
      teParts.push(`చిన్న జాగ్రత్తగా, ${ensureSentence(shortTopGuidance)}`);
    }

    const teCombined = teParts.join(' ').replace(/\s+/g, ' ').trim();
    const teTrimmed = truncateForSpeech(teCombined, 279).replace(/[,;:\s]+$/, '').trim();
    return teTrimmed ? ensureSentence(teTrimmed) : '';
  }

  const parts: string[] = [];

  if (langCode === 'en') {
    parts.push(
      primaryFocus
        ? `Hi, I have reviewed your report. The main thing to look at is ${primaryFocus}.`
        : 'Hi, I have reviewed your report.'
    );
    if (clinicalExplanation) {
      parts.push(ensureSentence(clinicalExplanation));
    }
    if (topGuidance) {
      parts.push(`A good next step is: ${ensureSentence(topGuidance)}`);
    }
  } else if (langCode === 'hi') {
    parts.push(
      primaryFocus
        ? `नमस्ते, मैंने आपकी रिपोर्ट देख ली है। इसमें मुख्य ध्यान देने वाली बात है ${primaryFocus}.`
        : 'नमस्ते, मैंने आपकी रिपोर्ट देख ली है।'
    );
    if (clinicalExplanation) {
      parts.push(ensureSentence(clinicalExplanation));
    }
    if (topGuidance) {
      parts.push(`आगे के लिए एक आसान सुझाव यह है: ${ensureSentence(topGuidance)}`);
    }
  } else {
    if (primaryFocus) {
      parts.push(ensureSentence(primaryFocus));
    }
    if (clinicalExplanation) {
      parts.push(ensureSentence(clinicalExplanation));
    }
    if (topGuidance) {
      parts.push(ensureSentence(topGuidance));
    }
  }

  const combined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return truncateForSpeech(combined, 790);
}

export function ResultsDashboard({
  result,
  activeLanguage,
  onLanguageChange,
  onResultTranslated,
  chatMessages,
  chatInput,
  isChatStreaming,
  chatError,
  onChatInputChange,
  onSendChatMessage,
  onStopChatStreaming,
  onClearChat,
  onViewTrends,
}: ResultsDashboardProps) {
  const [filter, setFilter] = useState<BiomarkerFilter>('all');
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const [fhirNotice, setFhirNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fhirNoticeTimerRef = useRef<number | null>(null);

  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [isRefreshingShare, setIsRefreshingShare] = useState(false);
  const [isRevokingShare, setIsRevokingShare] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareSession, setShareSession] = useState<{
    token: string;
    shareUrl: string;
    expiresAt: number;
    viewCount: number;
  } | null>(null);

  const [internalLanguage, setInternalLanguage] = useState<SupportedLanguageCode>(() =>
    resolveLanguageCode(result.language)
  );
  const [displayedResult, setDisplayedResult] = useState<AnalysisResponse>(result);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const translationCacheRef = useRef<Map<SupportedLanguageCode, AnalysisResponse>>(new Map());
  const reportSignatureRef = useRef<string>('');
  const activeRequestIdRef = useRef(0);

  const {
    isSynthesizing,
    isSpeaking,
    activeKey,
    voiceError,
    speak,
    stopSpeaking,
    clearError: clearVoiceError,
  } = useGeminiVoice();

  const activeVoiceKeyRef = useRef<string | null>(activeKey);
  activeVoiceKeyRef.current = activeKey;

  useEffect(() => {
    const signature = [
      result.fileId || '',
      result.processing_time_ms ?? '',
      result.risk_score,
      result.condition_level,
      result.scrub_report?.timestamp || '',
    ].join('|');

    const incomingLang = resolveLanguageCode(result.language);

    if (signature !== reportSignatureRef.current) {
      reportSignatureRef.current = signature;
      activeRequestIdRef.current += 1;
      setIsTranslating(false);
      setTranslationError(null);
      if (activeVoiceKeyRef.current === 'summary' || activeVoiceKeyRef.current === 'risk-alert') {
        stopSpeaking();
      }
      clearVoiceError();
      const freshCache = new Map<SupportedLanguageCode, AnalysisResponse>();
      freshCache.set(incomingLang, result);
      translationCacheRef.current = freshCache;
      setDisplayedResult(result);
      setInternalLanguage(incomingLang);
      setFhirNotice(null);
      setShareSession(null);
      setShareError(null);
      setShareCopied(false);
    } else {
      translationCacheRef.current.set(incomingLang, result);
      setDisplayedResult(result);
    }
  }, [result, stopSpeaking, clearVoiceError]);

  const currentLanguage = activeLanguage ?? internalLanguage;
  const labels = getUiLabels(currentLanguage);
  const t = getUiStrings(currentLanguage);
  const isR5Lang =
    currentLanguage === 'en' || currentLanguage === 'te' || currentLanguage === 'hi';

  const prevVoiceLanguageRef = useRef<SupportedLanguageCode>(currentLanguage);
  useEffect(() => {
    if (prevVoiceLanguageRef.current !== currentLanguage) {
      prevVoiceLanguageRef.current = currentLanguage;
      if (
        activeVoiceKeyRef.current === 'summary' ||
        activeVoiceKeyRef.current === 'risk-alert'
      ) {
        stopSpeaking();
      }
    }
  }, [currentLanguage, stopSpeaking]);

  const isSummarySynthesizing = activeKey === 'summary' && isSynthesizing;
  const isSummarySpeaking = activeKey === 'summary' && isSpeaking;
  const isAlertSynthesizing = activeKey === 'risk-alert' && isSynthesizing;
  const isAlertSpeaking = activeKey === 'risk-alert' && isSpeaking;
  const summaryTextPreview = useMemo(
    () => buildVoiceSummary(displayedResult, currentLanguage),
    [displayedResult, currentLanguage]
  );

  const handleToggleSummaryAudio = () => {
    if (isSummarySynthesizing || isSummarySpeaking) {
      stopSpeaking();
      return;
    }
    if (!summaryTextPreview) return;
    clearVoiceError();
    void speak(summaryTextPreview, currentLanguage, { key: 'summary' });
  };

  const parsedMetrics = useMemo(
    () => parseBiomarkers(displayedResult.extracted_metrics),
    [displayedResult.extracted_metrics]
  );

  const flaggedCount = useMemo(
    () => parsedMetrics.filter((m) => m.status !== 'normal').length,
    [parsedMetrics]
  );

  const doctorMatchReport = useMemo(
    () => ({
      primaryFocus: displayedResult.detected_condition || '',
      clinicalExplanation: displayedResult.clinical_explanation || '',
      biomarkers: parsedMetrics.map((m) => ({
        name: m.name,
        status:
          m.status === 'normal'
            ? 'normal'
            : m.direction === 'low'
            ? 'low'
            : m.direction === 'high'
            ? 'high'
            : m.status,
      })),
    }),
    [
      displayedResult.detected_condition,
      displayedResult.clinical_explanation,
      parsedMetrics,
    ]
  );

  const localizedRiskLevel =
    displayedResult.condition_level === 'High'
      ? t.dashboard.riskHigh
      : displayedResult.condition_level === 'Medium'
      ? t.dashboard.riskMedium
      : t.dashboard.riskLow;

  const riskAlertScript = useMemo(
    () =>
      buildRiskAlertScript(
        currentLanguage,
        displayedResult.condition_level,
        displayedResult.risk_score,
        flaggedCount
      ),
    [currentLanguage, displayedResult.condition_level, displayedResult.risk_score, flaggedCount]
  );

  const handleToggleAlertAudio = () => {
    if (isAlertSynthesizing || isAlertSpeaking) {
      stopSpeaking();
      return;
    }
    clearVoiceError();
    void speak(riskAlertScript, currentLanguage, { key: 'risk-alert' });
  };

  const filteredMetrics = useMemo(() => {
    if (filter === 'flagged') return parsedMetrics.filter((m) => m.status !== 'normal');
    if (filter === 'normal') return parsedMetrics.filter((m) => m.status === 'normal');
    return parsedMetrics;
  }, [parsedMetrics, filter]);

  const riskBadgeStyle =
    displayedResult.condition_level === 'High'
      ? 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]'
      : displayedResult.condition_level === 'Medium'
      ? 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]'
      : 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]';

  const piiCount =
    displayedResult.pii_redacted_count ?? displayedResult.scrub_report?.totalRedactions ?? 0;

  const questions = displayedResult.doctor_questions || [];

  const handleLanguageSwitch = async (nextLangRaw: SupportedLanguageCode) => {
    const nextLang = resolveLanguageCode(nextLangRaw);
    const displayedLang = resolveLanguageCode(displayedResult.language);
    if (nextLang === currentLanguage && displayedLang === nextLang) {
      return;
    }

    setTranslationError(null);
    if (activeVoiceKeyRef.current === 'summary') {
      stopSpeaking();
    }
    clearVoiceError();

    const cached = translationCacheRef.current.get(nextLang);
    if (cached) {
      setInternalLanguage(nextLang);
      setDisplayedResult(cached);
      onLanguageChange?.(nextLang);
      onResultTranslated?.(cached);
      return;
    }

    const requestId = ++activeRequestIdRef.current;
    setIsTranslating(true);
    try {
      const translated = await translateAnalysis(displayedResult, nextLang);
      if (activeRequestIdRef.current !== requestId) return;

      const resolvedTarget = resolveLanguageCode(translated.language ?? nextLang);
      const normalizedTranslated: AnalysisResponse = {
        ...translated,
        language: resolvedTarget,
      };
      translationCacheRef.current.set(resolvedTarget, normalizedTranslated);
      setInternalLanguage(resolvedTarget);
      setDisplayedResult(normalizedTranslated);
      onLanguageChange?.(resolvedTarget);
      onResultTranslated?.(normalizedTranslated);
    } catch (err: unknown) {
      if (activeRequestIdRef.current !== requestId) return;
      const message =
        err instanceof Error ? err.message : 'Unable to translate report right now.';
      setTranslationError(message);
    } finally {
      if (activeRequestIdRef.current === requestId) {
        setIsTranslating(false);
      }
    }
  };

  const handleCopyQuestions = async () => {
    if (questions.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        questions.map((q, idx) => `${idx + 1}. ${q}`).join('\n')
      );
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  useEffect(() => {
    return () => {
      if (fhirNoticeTimerRef.current !== null) {
        window.clearTimeout(fhirNoticeTimerRef.current);
      }
    };
  }, []);

  const buildStoredReportSnapshot = (): StoredReport => {
    const prepared = analysisToStoredReport(displayedResult, {
      language: currentLanguage,
    });
    return {
      ...prepared,
      userId: prepared.userId ?? DEFAULT_USER_ID,
      createdAt: prepared.createdAt ?? Date.now(),
    };
  };

  const handleExportFhir = () => {
    if (fhirNoticeTimerRef.current !== null) {
      window.clearTimeout(fhirNoticeTimerRef.current);
      fhirNoticeTimerRef.current = null;
    }

    try {
      const stored = buildStoredReportSnapshot();
      const { fileName, validation } = downloadFhirBundle(stored);

      if (!validation.valid) {
        setFhirNotice({
          type: 'error',
          text:
            validation.errors[0] ||
            'FHIR R4 validation failed. Please review extracted biomarkers.',
        });
        return;
      }

      setFhirNotice({
        type: 'success',
        text: `${t.dashboard.validFhirBadge} ✓ · ${fileName} (${validation.resourceCount})`,
      });
      fhirNoticeTimerRef.current = window.setTimeout(() => {
        setFhirNotice(null);
        fhirNoticeTimerRef.current = null;
      }, 4500);
    } catch (err: unknown) {
      setFhirNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to export FHIR R4 bundle right now.',
      });
    }
  };

  const handleCreateShareLink = async () => {
    if (isCreatingShare) return;
    setShareError(null);
    setIsCreatingShare(true);

    try {
      const stored = buildStoredReportSnapshot();
      const reportSnapshot = {
        primaryFocus: stored.primaryFocus,
        reportType: displayedResult.report_type || 'Medical Report',
        reportDate: stored.reportDate,
        language: stored.language,
        riskScore: stored.riskScore,
        riskLevel: stored.riskLevel,
        clinicalExplanation: stored.clinicalExplanation,
        recommendedGuidance: stored.recommendedGuidance,
        doctorQuestions: stored.doctorQuestions,
        biomarkers: stored.biomarkers.map((b) => ({
          name: b.displayName || b.name,
          value: b.normalizedValue,
          unit: b.normalizedUnit,
          rawValue: b.value,
          rawUnit: b.unit,
          ...(b.refMin !== undefined ? { refMin: b.refMin } : {}),
          ...(b.refMax !== undefined ? { refMax: b.refMax } : {}),
          status: b.status,
        })),
      };

      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportSnapshot }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        expiresAt?: number;
        viewCount?: number;
        error?: string;
      };

      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Unable to create 24h share link right now.');
      }

      const fullUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/share/${data.token}`
          : `/share/${data.token}`;

      setShareSession({
        token: data.token,
        shareUrl: fullUrl,
        expiresAt:
          typeof data.expiresAt === 'number'
            ? data.expiresAt
            : Date.now() + 24 * 60 * 60 * 1000,
        viewCount: typeof data.viewCount === 'number' ? data.viewCount : 0,
      });

      try {
        await navigator.clipboard?.writeText(fullUrl);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2500);
      } catch {
        // Clipboard permission denied or unavailable; link remains visible for manual copy
      }
    } catch (err: unknown) {
      setShareError(
        err instanceof Error
          ? err.message
          : 'Unable to create 24h share link right now.'
      );
    } finally {
      setIsCreatingShare(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareSession) return;
    try {
      await navigator.clipboard?.writeText(shareSession.shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRefreshShareViews = async () => {
    if (!shareSession || isRefreshingShare) return;
    setShareError(null);
    setIsRefreshingShare(true);
    try {
      const res = await fetch(
        `/api/share/${encodeURIComponent(shareSession.token)}/logs`,
        { method: 'GET' }
      );
      const data = (await res.json().catch(() => ({}))) as {
        viewCount?: number;
        expiresAt?: number;
        error?: string;
      };
      if (res.status === 410 || res.status === 404) {
        setShareSession(null);
        setShareError(data.error || 'This doctor share link has expired (24h limit).');
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || 'Unable to refresh view count.');
      }
      setShareSession((prev) =>
        prev
          ? {
              ...prev,
              viewCount:
                typeof data.viewCount === 'number' ? data.viewCount : prev.viewCount,
              expiresAt:
                typeof data.expiresAt === 'number' ? data.expiresAt : prev.expiresAt,
            }
          : null
      );
    } catch (err: unknown) {
      setShareError(
        err instanceof Error ? err.message : 'Unable to refresh view count.'
      );
    } finally {
      setIsRefreshingShare(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!shareSession || isRevokingShare) return;
    setShareError(null);
    setIsRevokingShare(true);
    try {
      const res = await fetch(
        `/api/share/${encodeURIComponent(shareSession.token)}`,
        { method: 'DELETE' }
      );
      if (!res.ok && res.status !== 404 && res.status !== 410) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Unable to revoke share link.');
      }
      setShareSession(null);
      setShareCopied(false);
    } catch (err: unknown) {
      setShareError(
        err instanceof Error ? err.message : 'Unable to revoke share link.'
      );
    } finally {
      setIsRevokingShare(false);
    }
  };

  const handleDownloadBrief = () => {
    const briefMarkdown = [
      `# MediScan AI — Clinical Summary (${currentLanguage})`,
      ``,
      `- **Report Type:** ${displayedResult.report_type || 'Clinical Report'}`,
      `- **Primary Focus:** ${displayedResult.detected_condition}`,
      `- **Risk Stratification:** ${displayedResult.condition_level} (${displayedResult.risk_score}/100)`,
      ``,
      `## ${labels.clinicalExplanation}`,
      displayedResult.clinical_explanation,
      ``,
      `## ${labels.recommendedGuidance}`,
      displayedResult.recommended_guidance,
      ``,
      `## ${labels.doctorQuestions}`,
      ...questions.map((q, i) => `${i + 1}. ${q}`),
      ``,
      `## ${labels.estimatedCost}`,
      displayedResult.estimated_cost,
      ``,
      `## Extracted Biomarkers`,
      ...Object.entries(displayedResult.extracted_metrics || {}).map(([k, v]) => `- **${k}:** ${v}`),
      ``,
      `---`,
      `*${labels.disclaimer}*`,
    ].join('\n');

    const blob = new Blob([briefMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mediscan-summary-${displayedResult.fileId?.slice(0, 8) || 'report'}-${currentLanguage}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="results"
      data-lang={currentLanguage}
      className="relative z-10 border-t border-hairline bg-canvas-soft/75 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="caption-uppercase text-[#57534e]">{t.dashboard.eyebrow}</span>
            <h2 className="display-lg mt-2 text-ink">
              {currentLanguage === 'en' ? (
                <>
                  Clinical findings &amp; <em className="font-light italic">biomarker profile.</em>
                </>
              ) : (
                labels.clinicalFindingsHeading
              )}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-surface-strong px-3.5 py-1.5 font-mono text-[12px] text-ink">
              {displayedResult.report_type || 'Medical Report'}
            </span>
            {displayedResult.processing_time_ms && (
              <span className="rounded-full border border-hairline bg-surface-card px-3.5 py-1.5 font-mono text-[12px] text-[#57534e]">
                {(displayedResult.processing_time_ms / 1000).toFixed(2)}s
              </span>
            )}
            <button
              type="button"
              onClick={handleDownloadBrief}
              aria-label={t.dashboard.downloadSummary}
              className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-hairline-strong cursor-pointer"
              title={t.dashboard.downloadSummary}
            >
              <Download size={14} />
              <span>{t.dashboard.downloadSummary}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label={t.dashboard.printReport}
              className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-hairline-strong cursor-pointer"
              title={t.dashboard.printReport}
            >
              <Printer size={14} />
              <span className="hidden sm:inline">{t.dashboard.printReport}</span>
            </button>
            {onViewTrends && (
              <button
                type="button"
                onClick={onViewTrends}
                className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3.5 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] cursor-pointer"
                title={t.dashboard.viewTrends}
              >
                <TrendingUp size={14} />
                <span>{t.dashboard.viewTrends}</span>
                <ArrowRight size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={handleExportFhir}
              className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3.5 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] cursor-pointer"
              title={t.dashboard.exportFhir}
            >
              <FileJson2 size={14} />
              <span>{t.dashboard.exportFhir}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCreateShareLink()}
              disabled={isCreatingShare}
              className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#292524] bg-[#292524] px-3.5 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              title={t.dashboard.shareLink}
            >
              {isCreatingShare ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{t.dashboard.creatingShare}</span>
                </>
              ) : (
                <>
                  <Link2 size={14} />
                  <span>{t.dashboard.shareLink}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleSummaryAudio}
              disabled={!isSummarySynthesizing && !isSummarySpeaking && (!summaryTextPreview || isTranslating)}
              aria-pressed={isSummarySpeaking || isSummarySynthesizing}
              aria-label={
                isSummarySynthesizing
                  ? t.dashboard.synthesizing
                  : isSummarySpeaking
                  ? t.dashboard.stopAudio
                  : t.dashboard.listenSummary
              }
              title={
                isSummarySynthesizing
                  ? t.dashboard.synthesizing
                  : isSummarySpeaking
                  ? t.dashboard.stopAudio
                  : t.dashboard.listenSummary
              }
              className={`no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                isSummarySpeaking || isSummarySynthesizing
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff] hover:bg-[#0c0a09]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
              }`}
            >
              {isSummarySynthesizing ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{t.dashboard.synthesizing}</span>
                </>
              ) : isSummarySpeaking ? (
                <>
                  <Square size={12} className="fill-current" />
                  <span>{t.dashboard.stopAudio}</span>
                </>
              ) : (
                <>
                  <Volume2 size={14} />
                  <span>{t.dashboard.listenSummary}</span>
                </>
              )}
            </button>
            <div className="no-print">
              <LanguageSelector
                value={currentLanguage}
                onChange={handleLanguageSwitch}
                isTranslating={isTranslating}
                compact
                align="right"
              />
            </div>
          </div>
        </div>

        {fhirNotice && (
          <div
            role={fhirNotice.type === 'error' ? 'alert' : 'status'}
            className={`no-print mb-6 flex items-center justify-between gap-3 rounded-xl border bg-[#ffffff] px-4 py-3 text-[13px] ${
              fhirNotice.type === 'error'
                ? 'border-[#dc2626]/30 text-[#dc2626]'
                : 'border-[#16a34a]/30 text-[#15803d]'
            }`}
          >
            <div className="flex items-center gap-2">
              {fhirNotice.type === 'error' ? (
                <AlertCircle size={15} className="shrink-0" />
              ) : (
                <Check size={15} className="shrink-0" />
              )}
              <span className="font-medium">{fhirNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFhirNotice(null)}
              className="text-[12px] font-medium text-[#292524] hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {shareError && (
          <div
            role="alert"
            className="no-print mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#dc2626]/30 bg-[#ffffff] px-4 py-3 text-[13px] text-[#dc2626]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{shareError}</span>
            </div>
            <button
              type="button"
              onClick={() => setShareError(null)}
              className="text-[12px] font-medium text-[#292524] hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {shareSession && (
          <div className="no-print mb-6 flex flex-col gap-3 rounded-xl border border-[#e7e5e4] bg-[#ffffff] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-[13px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0efed] px-2.5 py-1 font-mono text-[11px] font-medium text-[#292524]">
                <Link2 size={12} />
                24h Share Active
              </span>
              <a
                href={`/share/${encodeURIComponent(shareSession.token)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1 truncate font-mono text-[12px] font-medium text-[#292524] underline decoration-[#d6d3d1] underline-offset-2 hover:decoration-[#292524]"
              >
                <span className="truncate">/share/{shareSession.token}</span>
                <ExternalLink size={12} className="shrink-0" />
              </a>
              <span className="font-mono text-[11px] text-[#57534e]">
                {t.dashboard.shareExpires} ·{' '}
                {new Date(shareSession.expiresAt).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <div className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3 font-mono text-[11px] font-medium text-[#292524]">
                <span>
                  {shareSession.viewCount} {t.dashboard.shareViews}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRefreshShareViews()}
                  disabled={isRefreshingShare}
                  aria-label={t.dashboard.shareRefreshViews}
                  title={t.dashboard.shareRefreshViews}
                  className="ml-0.5 inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-[#57534e] transition-colors hover:text-[#292524] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    size={12}
                    className={isRefreshingShare ? 'animate-spin' : ''}
                  />
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3.5 text-[12px] font-medium text-[#292524] transition-colors hover:border-[#292524] cursor-pointer"
              >
                {shareCopied ? <Check size={13} /> : <Copy size={13} />}
                <span>{shareCopied ? t.dashboard.copied : labels.copy}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRevokeShareLink()}
                disabled={isRevokingShare}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#dc2626]/30 bg-[#ffffff] px-3.5 text-[12px] font-medium text-[#dc2626] transition-colors hover:bg-[#dc2626]/5 disabled:opacity-50 cursor-pointer"
              >
                {isRevokingShare ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Trash2 size={13} />
                )}
                <span>{t.dashboard.shareRevoke}</span>
              </button>
            </div>
          </div>
        )}

        {translationError && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#dc2626]/30 bg-[#ffffff] px-4 py-3 text-[13px] text-[#dc2626]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{translationError}</span>
            </div>
            <button
              type="button"
              onClick={() => setTranslationError(null)}
              className="text-[12px] font-medium text-[#292524] hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {voiceError && (
          <div
            role="alert"
            className="no-print mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#dc2626]/30 bg-[#ffffff] px-4 py-3 text-[13px] text-[#dc2626]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{voiceError}</span>
            </div>
            <button
              type="button"
              onClick={clearVoiceError}
              className="text-[12px] font-medium text-[#292524] hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 0. Prominent Risk Level Alert Banner with Spoken Alert Button */}
        <div
          role="region"
          aria-label={t.dashboard.alertBannerTitle}
          className={`mb-6 flex flex-col gap-4 rounded-2xl border bg-[#ffffff] p-5 sm:flex-row sm:items-center sm:justify-between ${
            displayedResult.condition_level === 'High'
              ? 'border-[#dc2626]/35'
              : displayedResult.condition_level === 'Medium'
              ? 'border-[#d97706]/35'
              : 'border-[#16a34a]/35'
          }`}
        >
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="caption-uppercase text-[#57534e]">
                {t.dashboard.alertBannerTitle}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${riskBadgeStyle}`}
              >
                {localizedRiskLevel}
              </span>
              <span className="font-mono text-[12px] font-medium text-[#292524]">
                {displayedResult.risk_score}/100
              </span>
            </div>
            <p className="text-[15px] leading-relaxed text-[#292524]">{riskAlertScript}</p>
          </div>

          <button
            type="button"
            onClick={handleToggleAlertAudio}
            aria-pressed={isAlertSpeaking || isAlertSynthesizing}
            aria-label={
              isAlertSynthesizing
                ? t.dashboard.synthesizing
                : isAlertSpeaking
                ? t.dashboard.stopAudio
                : t.dashboard.listenAlert
            }
            className="no-print inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] cursor-pointer"
          >
            {isAlertSynthesizing ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>{t.dashboard.synthesizing}</span>
              </>
            ) : isAlertSpeaking ? (
              <>
                <Square size={13} className="fill-current" />
                <span>{t.dashboard.stopAudio}</span>
              </>
            ) : (
              <>
                <Volume2 size={16} />
                <span>{t.dashboard.listenAlert}</span>
              </>
            )}
          </button>
        </div>

        {/* 1. Top 4-Column Metric Strip */}
        <div className="grid grid-cols-1 divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-white/94 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="p-6">
            <p className="caption-uppercase text-[#57534e]">
              {isR5Lang ? t.dashboard.primaryFocus : labels.detectedPrimaryFocus}
            </p>
            <p className="display-sm mt-2 text-ink">{displayedResult.detected_condition}</p>
          </div>

          <div className="p-6">
            <p className="caption-uppercase text-[#57534e]">
              {isR5Lang ? t.dashboard.outOfRangeSummary : labels.outOfRangeBiomarkers}
            </p>
            <p className="display-sm mt-2 text-ink">
              {flaggedCount} / {parsedMetrics.length}
            </p>
          </div>

          <div className="p-6">
            <p className="caption-uppercase text-[#57534e]">
              {isR5Lang ? t.dashboard.riskScore : labels.riskStratification}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span className="display-sm text-ink">{displayedResult.risk_score}/100</span>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[12px] font-medium ${riskBadgeStyle}`}
              >
                {localizedRiskLevel}
              </span>
            </div>
          </div>

          <div className="p-6">
            <p className="caption-uppercase text-[#57534e]">{labels.piiScrubbed}</p>
            <p className="display-sm mt-2 text-ink">
              {piiCount > 0
                ? `${piiCount} Identifier${piiCount === 1 ? '' : 's'} Redacted`
                : '0 Found (Pre-Scrubbed)'}
            </p>
          </div>
        </div>

        {/* 2. Biomarker Range Visualizer */}
        <div className="mt-8 rounded-2xl border border-hairline bg-white/94 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline-soft pb-4">
            <div>
              <p className="caption-uppercase text-[#57534e]">{labels.biomarkerVisualizer}</p>
              <h3 className="title-md mt-1 text-ink">
                {t.dashboard.biomarkersTitle}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `${labels.filterAll} (${parsedMetrics.length})` },
                  { id: 'flagged', label: `${labels.filterFlagged} (${flaggedCount})` },
                  {
                    id: 'normal',
                    label: `${t.dashboard.statusNormal} (${parsedMetrics.length - flaggedCount})`,
                  },
                ] as { id: BiomarkerFilter; label: string }[]
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`min-h-[40px] rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    filter === pill.id
                      ? 'bg-primary text-on-primary'
                      : 'border border-hairline text-[#292524] hover:border-[#292524]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {filteredMetrics.length > 0 ? (
            <div className="mt-2 w-full overflow-x-auto divide-y divide-hairline-soft">
              {filteredMetrics.map((metric) => (
                <BiomarkerRangeBar key={metric.name} metric={metric} />
              ))}
            </div>
          ) : (
            <p className="body-sm py-8 text-center text-[#57534e]">
              No biomarkers match this filter.
            </p>
          )}
        </div>

        {/* 3. 2x2 Clinical Insights Grid */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Card 1: Plain-Language Clinical Explanation */}
          <div className="editorial-card p-6 sm:p-8">
            <span className="caption-uppercase text-[#57534e]">
              {isR5Lang ? t.dashboard.clinicalExplanation : labels.clinicalExplanation}
            </span>
            <h3 className="title-md mt-2 text-ink">
              {isR5Lang ? t.dashboard.clinicalExplanation : 'What these findings indicate'}
            </h3>
            <p className="body-md mt-3 text-body">{displayedResult.clinical_explanation}</p>
            {displayedResult.detection_reasoning && (
              <div className="mt-4 border-t border-hairline-soft pt-4">
                <p className="caption-uppercase text-[#57534e]">DETECTION REASONING</p>
                <p className="body-sm mt-1.5 text-[#57534e]">{displayedResult.detection_reasoning}</p>
              </div>
            )}
          </div>

          {/* Card 2: Recommended Next Steps & Specialist Routing */}
          <div className="editorial-card p-6 sm:p-8">
            <span className="caption-uppercase text-[#57534e]">
              {isR5Lang ? t.dashboard.guidanceTitle : labels.recommendedGuidance}
            </span>
            <h3 className="title-md mt-2 text-ink">
              {isR5Lang ? t.dashboard.guidanceTitle : 'Recommended guidance'}
            </h3>
            <p className="body-md mt-3 text-body">{displayedResult.recommended_guidance}</p>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-hairline-soft pt-4">
              <span className="rounded-full bg-surface-strong px-3 py-1 font-mono text-[12px] text-ink">
                {localizedRiskLevel}
              </span>
              <span className="rounded-full bg-surface-strong px-3 py-1 font-mono text-[12px] text-ink">
                {t.dashboard.riskScore}: {displayedResult.risk_score}/100
              </span>
            </div>
          </div>

          {/* Card 3: Questions to Ask Your Doctor */}
          <div className="editorial-card p-6 sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="caption-uppercase text-[#57534e]">
                  {isR5Lang ? t.dashboard.doctorQuestionsTitle : 'CONSULTATION PREP'}
                </span>
                <h3 className="title-md mt-2 text-ink">
                  {isR5Lang ? t.dashboard.doctorQuestionsTitle : labels.doctorQuestions}
                </h3>
              </div>
              {questions.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyQuestions}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline px-3.5 font-mono text-[12px] text-ink hover:border-hairline-strong cursor-pointer no-print"
                >
                  {copiedQuestions ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedQuestions ? t.dashboard.copied : t.dashboard.copyQuestions}</span>
                </button>
              )}
            </div>

            <ul className="mt-4 space-y-2.5">
              {questions.map((question, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 border-b border-hairline-soft pb-2.5 last:border-b-0 last:pb-0"
                >
                  <span className="mt-0.5 font-mono text-[12px] text-muted">
                    0{idx + 1}
                  </span>
                  <span className="body-sm text-body-strong">{question}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Card 4: Estimated Follow-Up Cost (India Context) */}
          <div className="editorial-card p-6 sm:p-8">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="caption-uppercase text-muted">
                  INDIA CONTEXT · ESTIMATE ONLY
                </span>
                <h3 className="title-md mt-2 text-ink">{labels.estimatedCost}</h3>
              </div>
              <span className="rounded-full bg-surface-strong px-2.5 py-1 font-mono text-[11px] text-muted">
                INR (₹)
              </span>
            </div>

            <p className="body-md mt-3 text-body">{displayedResult.estimated_cost}</p>

            {displayedResult.cost_breakdown && (
              <div className="mt-4 divide-y divide-hairline-soft border-t border-hairline-soft pt-2">
                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-muted">Specialist consultation</span>
                  <span className="font-mono font-medium text-ink">
                    {displayedResult.cost_breakdown.consultation}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-muted">Confirmatory lab tests</span>
                  <span className="font-mono font-medium text-ink">
                    {displayedResult.cost_breakdown.confirmatory_tests}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-muted">Initial medication / follow-up</span>
                  <span className="font-mono font-medium text-ink">
                    {displayedResult.cost_breakdown.follow_up_care}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3.5. Recommended Specialists & Hospitals (Local AP Directory) */}
        <DoctorRecommendations
          report={doctorMatchReport}
          selectedLanguage={currentLanguage}
        />

        {/* 4. Interactive Gemini Report Assistant (Inline) */}
        <ReportGeminiChat
          result={displayedResult}
          activeLanguage={currentLanguage}
          messages={chatMessages}
          input={chatInput}
          isStreaming={isChatStreaming}
          error={chatError}
          onInputChange={onChatInputChange}
          onSendMessage={onSendChatMessage}
          onStopStreaming={onStopChatStreaming}
          onClearChat={onClearChat}
          mode="inline"
        />

        {/* 5. Structured Output / JSON Inspector */}
        <StructuredDataViewer result={displayedResult} />

        {/* 6. Post-Analysis User Feedback Loop */}
        <FeedbackWidget
          activeLanguage={currentLanguage}
          reportType={displayedResult.report_type}
          fileId={displayedResult.fileId}
          className="mt-10 no-print"
        />

        {/* 7. Mandatory Medical Disclaimer Banner */}
        <div className="mt-10 flex items-start gap-3 rounded-xl border border-hairline bg-surface-strong px-5 py-4">
          <Info size={18} className="mt-0.5 shrink-0 text-body-strong" />
          <p className="body-sm text-[#292524]">
            {isR5Lang ? t.dashboard.disclaimer : labels.disclaimer}
          </p>
        </div>
      </div>
    </section>
  );
}
