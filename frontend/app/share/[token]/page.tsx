'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';

type BiomarkerStatus = 'low' | 'normal' | 'high' | 'critical';

interface SharedBiomarker {
  name: string;
  displayName?: string;
  value?: number;
  unit?: string;
  normalizedValue?: number;
  normalizedUnit?: string;
  refMin?: number;
  refMax?: number;
  referenceText?: string;
  status?: string;
}

interface SharedReportSnapshot {
  primaryFocus?: string;
  detected_condition?: string;
  reportType?: string;
  report_type?: string;
  fileName?: string;
  reportDate?: string;
  riskScore?: number;
  risk_score?: number;
  riskLevel?: string;
  condition_level?: string;
  clinicalExplanation?: string;
  clinical_explanation?: string;
  recommendedGuidance?: string[] | string;
  recommended_guidance?: string[] | string;
  doctorQuestions?: string[];
  doctor_questions?: string[];
  biomarkers?: SharedBiomarker[];
}

interface ShareViewLogEntry {
  viewedAt: string | number;
  userAgent?: string;
  ipHash?: string;
}

interface SharePayload {
  token: string;
  reportSnapshot: SharedReportSnapshot;
  createdAt: string | number;
  expiresAt: string | number;
  viewCount: number;
  views: ShareViewLogEntry[];
}

type NormalizedMarker = {
  name: string;
  valueDisplay: string;
  rawConversionNote: string | null;
  referenceDisplay: string;
  status: BiomarkerStatus;
};

function toTimestampMs(value: string | number | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatCountdown(expiresAtMs: number | null, nowMs: number): {
  label: string;
  isExpired: boolean;
} {
  if (expiresAtMs === null) {
    return { label: '24h link', isExpired: false };
  }
  const remaining = expiresAtMs - nowMs;
  if (remaining <= 0) {
    return { label: 'Expired', isExpired: true };
  }
  const totalMinutes = Math.ceil(remaining / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return { label: `Expires in ${hours}h ${minutes}m`, isExpired: false };
  }
  return { label: `Expires in ${Math.max(1, minutes)}m`, isExpired: false };
}

function formatDateTime(value: string | number | undefined): string {
  const ms = toTimestampMs(value);
  if (ms === null) return String(value ?? 'Unknown');
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

function formatValue(val: number | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

function normalizeRiskLevel(raw: unknown): 'Low' | 'Medium' | 'High' {
  const lower = String(raw ?? '').trim().toLowerCase();
  if (lower === 'high' || lower === 'critical' || lower === 'severe') return 'High';
  if (lower === 'medium' || lower === 'moderate' || lower === 'elevated') return 'Medium';
  return 'Low';
}

function normalizeBiomarkerStatus(raw: unknown): BiomarkerStatus {
  const lower = String(raw ?? '').trim().toLowerCase();
  if (lower === 'critical') return 'critical';
  if (lower === 'high' || lower === 'elevated') return 'high';
  if (lower === 'low') return 'low';
  return 'normal';
}

function getRiskBadgeClass(level: 'Low' | 'Medium' | 'High'): string {
  if (level === 'High') {
    return 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]';
  }
  if (level === 'Medium') {
    return 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]';
  }
  return 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]';
}

function getStatusBadgeClass(status: BiomarkerStatus): string {
  if (status === 'critical' || status === 'high') {
    return 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]';
  }
  if (status === 'low') {
    return 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]';
  }
  return 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]';
}

function normalizeGuidanceList(raw: string[] | string | undefined): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, '').trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeMarkers(raw: SharedBiomarker[] | undefined): NormalizedMarker[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object' && typeof item.name === 'string')
    .map((bm) => {
      const displayVal =
        typeof bm.normalizedValue === 'number' && Number.isFinite(bm.normalizedValue)
          ? bm.normalizedValue
          : bm.value;
      const displayUnit = (bm.normalizedUnit || bm.unit || '').trim();
      const rawUnit = (bm.unit || '').trim();
      const converted =
        typeof bm.normalizedValue === 'number' &&
        typeof bm.value === 'number' &&
        rawUnit.toLowerCase() !== displayUnit.toLowerCase() &&
        Math.abs(bm.normalizedValue - bm.value) > 1e-6;

      let referenceDisplay = bm.referenceText?.trim() || 'Lab reference';
      if (
        typeof bm.refMin === 'number' &&
        Number.isFinite(bm.refMin) &&
        typeof bm.refMax === 'number' &&
        Number.isFinite(bm.refMax)
      ) {
        referenceDisplay =
          bm.refMin <= 0
            ? `Below ${formatValue(bm.refMax)}${displayUnit ? ` ${displayUnit}` : ''}`
            : `${formatValue(bm.refMin)} – ${formatValue(bm.refMax)}${displayUnit ? ` ${displayUnit}` : ''}`;
      } else if (typeof bm.refMax === 'number' && Number.isFinite(bm.refMax)) {
        referenceDisplay = `Below ${formatValue(bm.refMax)}${displayUnit ? ` ${displayUnit}` : ''}`;
      } else if (typeof bm.refMin === 'number' && Number.isFinite(bm.refMin)) {
        referenceDisplay = `Above ${formatValue(bm.refMin)}${displayUnit ? ` ${displayUnit}` : ''}`;
      }

      return {
        name: bm.displayName?.trim() || bm.name.trim(),
        valueDisplay: `${formatValue(displayVal)}${displayUnit ? ` ${displayUnit}` : ''}`,
        rawConversionNote: converted
          ? `Raw: ${formatValue(bm.value)}${rawUnit ? ` ${rawUnit}` : ''}`
          : null,
        referenceDisplay,
        status: normalizeBiomarkerStatus(bm.status),
      };
    });
}

function BrandMark() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 text-[#0c0a09] focus:outline-none">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="6"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <path
          d="M5.5 12.5H8.5L10.3 8.5L13.2 15.8L15.3 11.2L16.5 12.5H18.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[16px] font-medium tracking-[-0.01em]">MediScan AI</span>
    </Link>
  );
}

export default function SharedDoctorReportPage() {
  const params = useParams();
  const token = useMemo(() => {
    const raw = params?.token;
    if (Array.isArray(raw)) return raw[0] ?? '';
    return typeof raw === 'string' ? raw : '';
  }, [params]);

  const [shareData, setShareData] = useState<SharePayload | null>(null);
  const [statusState, setStatusState] = useState<'loading' | 'ready' | 'expired' | 'error'>(
    'loading'
  );
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [markerFilter, setMarkerFilter] = useState<'all' | 'flagged'>('all');
  const [showViewLog, setShowViewLog] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!token) {
      setStatusState('expired');
      setErrorMessage('This doctor share link has expired (24h limit).');
      return;
    }

    let cancelled = false;
    setStatusState('loading');
    setErrorMessage('');

    fetch(`/api/share/${encodeURIComponent(token)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        let body: Record<string, unknown> = {};
        try {
          body = (await res.json()) as Record<string, unknown>;
        } catch {
          // Ignore non-JSON error body
        }

        if (cancelled) return;

        if (res.status === 410 || res.status === 404) {
          setShareData(null);
          setStatusState('expired');
          setErrorMessage(
            typeof body.error === 'string' && body.error.trim()
              ? body.error
              : 'This doctor share link has expired (24h limit).'
          );
          return;
        }

        if (!res.ok) {
          setShareData(null);
          setStatusState('error');
          setErrorMessage(
            typeof body.error === 'string' && body.error.trim()
              ? body.error
              : 'Unable to load this shared clinical summary right now.'
          );
          return;
        }

        const payload = body as unknown as SharePayload;
        setShareData(payload);
        setNowMs(Date.now());
        setStatusState('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setShareData(null);
        setStatusState('error');
        setErrorMessage('Network error while retrieving this shared summary.');
      });

    return () => {
      cancelled = true;
    };
  }, [token, reloadTick]);

  // Refresh the 24h expiration countdown every 30 seconds while viewing
  useEffect(() => {
    if (statusState !== 'ready' || !shareData) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, [statusState, shareData]);

  const expiresAtMs = useMemo(
    () => (shareData ? toTimestampMs(shareData.expiresAt) : null),
    [shareData]
  );

  const countdown = useMemo(
    () => formatCountdown(expiresAtMs, nowMs),
    [expiresAtMs, nowMs]
  );

  const snapshot = shareData?.reportSnapshot || {};
  const primaryFocus =
    snapshot.primaryFocus?.trim() ||
    snapshot.detected_condition?.trim() ||
    'Clinical Lab Summary';
  const reportType =
    snapshot.reportType?.trim() ||
    snapshot.report_type?.trim() ||
    snapshot.fileName?.trim() ||
    'Anonymized Report';
  const reportDate = snapshot.reportDate?.trim() || 'Date not specified';
  const riskScoreRaw = Number(snapshot.riskScore ?? snapshot.risk_score ?? 0);
  const riskScore = Number.isFinite(riskScoreRaw)
    ? Math.max(0, Math.min(100, riskScoreRaw))
    : 0;
  const riskLevel = normalizeRiskLevel(snapshot.riskLevel ?? snapshot.condition_level);
  const clinicalExplanation =
    snapshot.clinicalExplanation?.trim() ||
    snapshot.clinical_explanation?.trim() ||
    'No clinical explanation provided in this snapshot.';
  const guidanceItems = useMemo(
    () =>
      normalizeGuidanceList(
        snapshot.recommendedGuidance ?? snapshot.recommended_guidance
      ),
    [snapshot.recommendedGuidance, snapshot.recommended_guidance]
  );
  const doctorQuestions = useMemo(() => {
    const raw = snapshot.doctorQuestions ?? snapshot.doctor_questions ?? [];
    return Array.isArray(raw)
      ? raw.map((q) => (typeof q === 'string' ? q.trim() : '')).filter(Boolean)
      : [];
  }, [snapshot.doctorQuestions, snapshot.doctor_questions]);

  const allMarkers = useMemo(
    () => normalizeMarkers(snapshot.biomarkers),
    [snapshot.biomarkers]
  );
  const flaggedMarkers = useMemo(
    () => allMarkers.filter((m) => m.status !== 'normal'),
    [allMarkers]
  );
  const visibleMarkers = markerFilter === 'flagged' ? flaggedMarkers : allMarkers;
  const views = Array.isArray(shareData?.views) ? shareData.views : [];
  const viewCount =
    typeof shareData?.viewCount === 'number' ? shareData.viewCount : views.length;

  const isExpiredState =
    statusState === 'expired' || (statusState === 'ready' && countdown.isExpired);

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#4e4e4e]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#e7e5e4] bg-[#f5f5f5]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3 py-1 text-[12px] font-medium text-[#292524]">
              <Lock size={12} strokeWidth={1.9} />
              <span>Read-Only Shared Summary</span>
            </span>
          </div>

          {statusState === 'ready' && !countdown.isExpired && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 font-mono text-[11px] font-medium text-[#292524]">
                <Eye size={12} strokeWidth={1.8} />
                <span>
                  {viewCount} {viewCount === 1 ? 'view' : 'views'} logged
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 font-mono text-[11px] font-medium text-[#777169]">
                <Clock size={12} strokeWidth={1.8} />
                <span>{countdown.label}</span>
              </span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] px-4 py-10 sm:px-6 sm:py-12">
        {/* Loading State */}
        {statusState === 'loading' && (
          <div className="space-y-5" aria-busy="true" aria-label="Loading shared report">
            <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-8">
              <div className="h-3 w-40 animate-pulse rounded-full bg-[#f0efed]" />
              <div className="mt-4 h-9 w-2/3 animate-pulse rounded-lg bg-[#f0efed]" />
              <div className="mt-3 h-4 w-1/2 animate-pulse rounded-full bg-[#f0efed]" />
            </div>
            <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-8">
              <div className="h-4 w-48 animate-pulse rounded-full bg-[#f0efed]" />
              <div className="mt-4 space-y-3">
                <div className="h-10 w-full animate-pulse rounded-xl bg-[#fafafa]" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-[#fafafa]" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-[#fafafa]" />
              </div>
            </div>
          </div>
        )}

        {/* Expired / Revoked / 410 / 404 State */}
        {isExpiredState && (
          <div className="mx-auto max-w-[540px] rounded-2xl border border-[#e7e5e4] bg-[#ffffff] px-6 py-12 text-center sm:px-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f0efed] text-[#d97706]">
              <Clock size={22} strokeWidth={1.7} />
            </div>
            <h1 className="mt-5 font-serif text-[30px] font-light leading-[1.15] text-[#0c0a09]">
              Share link expired
            </h1>
            <p className="mt-2.5 text-[15px] leading-[1.55] text-[#4e4e4e]">
              {errorMessage || 'This doctor share link has expired (24h limit).'}
            </p>
            <p className="mt-2 text-[13px] leading-[1.5] text-[#777169]">
              For patient privacy, MediScan AI share links expire automatically after 24 hours
              and can be revoked immediately at any time by the sender.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09]"
              >
                <ArrowLeft size={14} />
                <span>Open MediScan AI</span>
              </Link>
            </div>
          </div>
        )}

        {/* Unexpected Error State */}
        {statusState === 'error' && (
          <div className="mx-auto max-w-[540px] rounded-2xl border border-[#dc2626]/25 bg-[#ffffff] px-6 py-12 text-center sm:px-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#dc2626]/10 text-[#dc2626]">
              <AlertTriangle size={22} strokeWidth={1.7} />
            </div>
            <h1 className="mt-5 font-serif text-[28px] font-light leading-[1.15] text-[#0c0a09]">
              Unable to load summary
            </h1>
            <p className="mt-2.5 text-[15px] leading-[1.55] text-[#4e4e4e]">{errorMessage}</p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="inline-flex h-10 items-center justify-center rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] cursor-pointer"
              >
                Retry
              </button>
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-5 text-[14px] font-medium text-[#292524] transition-colors hover:border-[#292524]"
              >
                Open MediScan AI
              </Link>
            </div>
          </div>
        )}

        {/* Valid Shared Clinical View */}
        {statusState === 'ready' && shareData && !countdown.isExpired && (
          <div className="space-y-6">
            {/* Anonymized Clinical Header */}
            <section className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="caption-uppercase text-[#777169]">
                  Anonymized Patient Summary
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-2.5 py-0.5 text-[11px] font-medium text-[#292524]">
                  <ShieldCheck size={11} />
                  <span>Zero PII Shared</span>
                </span>
                <span className="font-mono text-[11px] text-[#777169]">{reportDate}</span>
              </div>

              <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="display-lg text-[#0c0a09]">{primaryFocus}</h1>
                  <p className="mt-1.5 text-[14px] text-[#777169]">{reportType}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5 rounded-2xl border border-[#e7e5e4] bg-[#fafafa] px-4 py-3">
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#777169]">
                      Risk Score
                    </p>
                    <p className="font-serif text-[26px] font-light leading-none text-[#0c0a09]">
                      {riskScore}
                      <span className="font-mono text-[13px] text-[#777169]">/100</span>
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-[12px] font-medium ${getRiskBadgeClass(
                      riskLevel
                    )}`}
                  >
                    {riskLevel}
                  </span>
                </div>
              </div>
            </section>

            {/* Biomarkers / Out-of-Range Table */}
            <section className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0efed] pb-4">
                <div>
                  <span className="caption-uppercase text-[#777169]">
                    Laboratory Biomarkers
                  </span>
                  <h2 className="title-md mt-1 text-[#0c0a09]">
                    {flaggedMarkers.length} of {allMarkers.length} flagged out of range
                  </h2>
                </div>

                {allMarkers.length > 0 && flaggedMarkers.length > 0 && (
                  <div className="no-print flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMarkerFilter('all')}
                      className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        markerFilter === 'all'
                          ? 'bg-[#292524] text-[#ffffff]'
                          : 'border border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
                      }`}
                    >
                      All ({allMarkers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarkerFilter('flagged')}
                      className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        markerFilter === 'flagged'
                          ? 'bg-[#292524] text-[#ffffff]'
                          : 'border border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
                      }`}
                    >
                      Out of Range ({flaggedMarkers.length})
                    </button>
                  </div>
                )}
              </div>

              {visibleMarkers.length === 0 ? (
                <p className="py-6 text-[14px] text-[#777169]">
                  No biomarker rows match this filter in the shared snapshot.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#e7e5e4] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#777169]">
                        <th className="py-2.5 pr-4">Biomarker</th>
                        <th className="py-2.5 pr-4">Measured Value</th>
                        <th className="py-2.5 pr-4">Reference Range</th>
                        <th className="py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0efed] text-[14px]">
                      {visibleMarkers.map((bm, idx) => {
                        const isFlagged = bm.status !== 'normal';
                        return (
                          <tr
                            key={`${bm.name}-${idx}`}
                            className={isFlagged ? 'bg-[#fafafa]' : undefined}
                          >
                            <td className="py-3 pr-4 font-medium text-[#0c0a09]">{bm.name}</td>
                            <td className="py-3 pr-4 font-mono text-[#292524]">
                              <span>{bm.valueDisplay}</span>
                              {bm.rawConversionNote && (
                                <span className="ml-2 inline-block rounded-full bg-[#f0efed] px-2 py-0.5 text-[11px] text-[#777169]">
                                  {bm.rawConversionNote}
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-4 font-mono text-[13px] text-[#777169]">
                              {bm.referenceDisplay}
                            </td>
                            <td className="py-3 text-right">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${getStatusBadgeClass(
                                  bm.status
                                )}`}
                              >
                                {bm.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Clinical Explanation & Guidance */}
            <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 sm:p-8">
                <span className="caption-uppercase text-[#777169]">
                  Clinical Explanation
                </span>
                <h2 className="title-md mt-2 text-[#0c0a09]">Plain-language summary</h2>
                <p className="mt-3 text-[15px] leading-[1.6] text-[#4e4e4e]">
                  {clinicalExplanation}
                </p>
              </div>

              <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 sm:p-8">
                <span className="caption-uppercase text-[#777169]">
                  Recommended Guidance
                </span>
                <h2 className="title-md mt-2 text-[#0c0a09]">Suggested next steps</h2>
                {guidanceItems.length > 0 ? (
                  <ul className="mt-3 space-y-2.5 text-[15px] leading-[1.55] text-[#4e4e4e]">
                    {guidanceItems.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#292524]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[14px] text-[#777169]">
                    No additional guidance notes were included in this snapshot.
                  </p>
                )}
              </div>
            </section>

            {/* Patient's Questions for the Doctor */}
            {doctorQuestions.length > 0 && (
              <section className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 sm:p-8">
                <span className="caption-uppercase text-[#777169]">Consultation Prep</span>
                <h2 className="title-md mt-2 text-[#0c0a09]">
                  Patient&apos;s questions for the doctor
                </h2>
                <ol className="mt-4 space-y-2.5">
                  {doctorQuestions.map((question, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 border-b border-[#f0efed] pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <span className="mt-0.5 font-mono text-[12px] text-[#777169]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[15px] leading-[1.5] text-[#292524]">{question}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* Expandable Access View Log */}
            <section className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff]">
              <button
                type="button"
                onClick={() => setShowViewLog((prev) => !prev)}
                aria-expanded={showViewLog}
                className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-[#fafafa] cursor-pointer rounded-2xl"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <Eye size={15} className="text-[#292524]" />
                  <span className="text-[14px] font-medium text-[#0c0a09]">
                    Access View Log ({viewCount})
                  </span>
                  <span className="font-mono text-[11px] text-[#777169]">
                    SHA-256 IP hash audit trail
                  </span>
                </div>
                {showViewLog ? (
                  <ChevronUp size={16} className="text-[#777169]" />
                ) : (
                  <ChevronDown size={16} className="text-[#777169]" />
                )}
              </button>

              {showViewLog && (
                <div className="border-t border-[#e7e5e4] px-6 py-4">
                  <p className="mb-3 text-[12px] text-[#777169]">
                    Created {formatDateTime(shareData.createdAt)} · Expires{' '}
                    {formatDateTime(shareData.expiresAt)}. Raw IP addresses are never stored.
                  </p>
                  {views.length === 0 ? (
                    <p className="text-[13px] text-[#777169]">No access entries logged yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] border-collapse text-left text-[12px]">
                        <thead>
                          <tr className="border-b border-[#e7e5e4] font-mono uppercase tracking-[0.05em] text-[#777169]">
                            <th className="py-2 pr-4">Timestamp</th>
                            <th className="py-2 pr-4">IP Hash</th>
                            <th className="py-2">User Agent</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f0efed]">
                          {[...views].reverse().map((entry, idx) => (
                            <tr key={`${entry.viewedAt}-${idx}`}>
                              <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[#292524]">
                                {formatDateTime(entry.viewedAt)}
                              </td>
                              <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[#777169]">
                                {entry.ipHash || '—'}
                              </td>
                              <td className="max-w-[320px] truncate py-2.5 text-[#4e4e4e]">
                                {entry.userAgent || 'Unknown client'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Footer Disclaimer */}
            <footer className="flex flex-col justify-between gap-4 rounded-2xl border border-[#e7e5e4] bg-[#f0efed] px-5 py-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <Info size={16} className="mt-0.5 shrink-0 text-[#292524]" />
                <p className="text-[13px] leading-[1.5] text-[#292524]">
                  <strong>Decision-Support Aid Only:</strong> This anonymized summary is for
                  educational review and is not a medical diagnosis or prescription.
                </p>
              </div>
              <Link
                href="/"
                className="no-print inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-[#292524] px-4 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09]"
              >
                Open MediScan AI
              </Link>
            </footer>
          </div>
        )}
      </main>
    </div>
  );
}
