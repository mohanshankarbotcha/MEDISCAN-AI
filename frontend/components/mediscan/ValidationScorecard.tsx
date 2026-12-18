'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  fetchValidationMetrics,
  type ValidationMatrixRow,
  type ValidationMatrixStatus,
  type ValidationMetricsResponse,
} from '@/lib/api/mediscan';

export interface ValidationScorecardProps {
  /** Changing this value triggers a fresh fetch from GET /api/validation/metrics. */
  refreshTrigger?: unknown;
  /** 'embedded' fits inside ResultsDashboard; 'section' wraps in a full-width page section. */
  variant?: 'embedded' | 'section';
  className?: string;
}

const STATUS_BADGE_MAP: Record<
  ValidationMatrixStatus,
  { label: string; className: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  pass: {
    label: 'Pass',
    className: 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]',
    Icon: CheckCircle2,
  },
  partial: {
    label: 'Partial',
    className: 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]',
    Icon: AlertCircle,
  },
  fail: {
    label: 'Fail',
    className: 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]',
    Icon: XCircle,
  },
  pending: {
    label: 'Pending run',
    className: 'border-[#e7e5e4] bg-[#f0efed] text-[#777169]',
    Icon: Clock,
  },
};

function formatLatencySeconds(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return 'Pending run';
  }
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Awaiting first run';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Awaiting first run';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function MatrixStatusBadge({ status }: { status: ValidationMatrixStatus }) {
  const config = STATUS_BADGE_MAP[status] ?? STATUS_BADGE_MAP.pending;
  const Icon = config.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap ${config.className}`}
    >
      <Icon size={12} />
      <span>{config.label}</span>
    </span>
  );
}

export function ValidationScorecard({
  refreshTrigger,
  variant = 'embedded',
  className = '',
}: ValidationScorecardProps) {
  const [data, setData] = useState<ValidationMetricsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const loadMetrics = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    try {
      const response = await fetchValidationMetrics();
      hasLoadedRef.current = true;
      setData(response);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to load validation scorecard metrics.';
      setError(message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics(hasLoadedRef.current);
  }, [refreshTrigger, loadMetrics]);

  const metrics = data?.metrics;
  const matrix: ValidationMatrixRow[] = data?.matrix ?? [];
  const recentRuns = data?.recentRuns ?? [];
  const hasRuns = (metrics?.totalRuns ?? 0) > 0;

  const kpiCards = [
    {
      label: 'TOTAL TEST REPORTS RUN',
      value: metrics && metrics.totalRuns > 0 ? String(metrics.totalRuns) : 'Pending run',
      detail:
        metrics && metrics.totalRuns > 0
          ? `${metrics.medicalReportsPassed} medical passed · ${metrics.totalPiiRedacted} PII redacted`
          : '0 verified runs recorded yet',
    },
    {
      label: 'NON-MEDICAL FILES BLOCKED',
      value:
        metrics && metrics.nonMedicalTotal > 0
          ? `${metrics.nonMedicalBlocked} / ${metrics.nonMedicalTotal}`
          : 'Pending run',
      detail:
        metrics && metrics.nonMedicalTotal > 0
          ? `${Math.round((metrics.nonMedicalBlocked / metrics.nonMedicalTotal) * 100)}% rejected via HTTP 422`
          : 'HTTP 422 gatekeeper awaiting test run',
    },
    {
      label: 'AVERAGE PIPELINE LATENCY',
      value: metrics ? formatLatencySeconds(metrics.avgPipelineLatencyMs) : 'Pending run',
      detail:
        metrics && typeof metrics.avgPipelineLatencyMs === 'number' && metrics.avgPipelineLatencyMs > 0
          ? `${Math.round(metrics.avgPipelineLatencyMs)} ms mean across recorded runs`
          : 'Measured from live 7-agent executions',
    },
    {
      label: 'LANGUAGE SWITCH LATENCY',
      value:
        metrics && typeof metrics.avgLanguageSwitchMs === 'number' && metrics.avgLanguageSwitchMs >= 0
          ? formatLatencySeconds(metrics.avgLanguageSwitchMs)
          : 'Pending run',
      detail:
        metrics && typeof metrics.avgLanguageSwitchMs === 'number' && metrics.avgLanguageSwitchMs >= 0
          ? `${Math.round(metrics.avgLanguageSwitchMs)} ms mean · ${metrics.languagesTested.length} language${
              metrics.languagesTested.length === 1 ? '' : 's'
            } tested`
          : 'POST /api/analyze/translate benchmark',
    },
  ];

  const innerContent = (
    <div className={variant === 'embedded' ? `mt-12 ${className}` : className}>
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="caption-uppercase text-muted">EVIDENCE &amp; VALIDATION</span>
          <h3 className="display-lg mt-2 text-ink">
            In-app validation <em className="font-light italic">scorecard.</em>
          </h3>
          <p className="body-sm mt-2 max-w-2xl text-body">
            Live benchmark metrics and functional verification status sourced strictly from
            recorded test runs and runtime audit logs—never synthetic estimates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1.5 font-mono text-[12px] text-[#777169]">
            <ShieldCheck size={14} className="text-[#292524]" />
            <span>
              {metrics?.dbAuditCount
                ? `${metrics.dbAuditCount} DB audit${metrics.dbAuditCount === 1 ? '' : 's'}`
                : 'Live telemetry'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void loadMetrics(true)}
            disabled={isLoading || isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3.5 py-1.5 font-mono text-[12px] text-[#292524] transition-colors hover:border-[#d6d3d1] hover:bg-[#f0efed] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
            <span>{isRefreshing ? 'Refreshing…' : 'Refresh metrics'}</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && !data && (
        <div className="mt-6 rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-[#777169]">
            <RefreshCw size={15} className="animate-spin text-[#292524]" />
            <span className="body-sm">Loading recorded validation metrics…</span>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="h-24 animate-pulse rounded-xl border border-[#f0efed] bg-[#f5f5f5]/70"
              />
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && !data && (
        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#dc2626]/30 bg-[#ffffff] p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-[#dc2626]" />
            <div>
              <p className="title-sm text-ink">Validation metrics unavailable</p>
              <p className="body-sm mt-1 text-body">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadMetrics(false)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#292524] px-4 py-2 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loaded Content */}
      {data && (
        <>
          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#d97706]/30 bg-[#ffffff] px-4 py-2.5 text-[13px] text-[#d97706]">
              <AlertCircle size={15} className="shrink-0" />
              <span>Could not refresh latest metrics: {error}</span>
            </div>
          )}

          {/* 4-Column Measured KPI Strip */}
          <div className="mt-6 grid grid-cols-1 divide-y divide-[#e7e5e4] overflow-hidden rounded-2xl border border-[#e7e5e4] bg-[#ffffff] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            {kpiCards.map((kpi) => (
              <div key={kpi.label} className="p-6">
                <p className="caption-uppercase text-muted">{kpi.label}</p>
                <p
                  className={`display-sm mt-2 ${
                    kpi.value === 'Pending run' ? 'text-[#777169]' : 'text-ink'
                  }`}
                >
                  {kpi.value}
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-[#777169]">{kpi.detail}</p>
              </div>
            ))}
          </div>

          {/* Functional Verification Matrix */}
          <div className="mt-6 overflow-hidden rounded-2xl border border-[#e7e5e4] bg-[#ffffff]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0efed] px-6 py-4">
              <div>
                <p className="caption-uppercase text-muted">FUNCTIONAL VERIFICATION MATRIX</p>
                <h4 className="title-md mt-1 text-ink">
                  Recorded safeguard &amp; multilingual checks
                </h4>
              </div>
              <span className="rounded-full bg-[#f0efed] px-3 py-1 font-mono text-[11px] text-[#292524]">
                Last updated: {formatTimestamp(metrics?.lastUpdated)}
              </span>
            </div>

            {matrix.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="body-sm text-muted">
                  Pending run — no verification matrix checks have been recorded yet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#e7e5e4] bg-[#f5f5f5]/60">
                      <th className="px-6 py-3 caption-uppercase text-muted">Category</th>
                      <th className="px-4 py-3 caption-uppercase text-muted">Test Scenario</th>
                      <th className="px-4 py-3 caption-uppercase text-muted">Expected Behavior</th>
                      <th className="px-4 py-3 caption-uppercase text-muted">Measured Result</th>
                      <th className="px-4 py-3 caption-uppercase text-muted">Latency</th>
                      <th className="px-6 py-3 text-right caption-uppercase text-muted">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0efed]">
                    {matrix.map((row) => (
                      <tr key={row.id} className="transition-colors hover:bg-[#f5f5f5]/40">
                        <td className="px-6 py-4 align-top text-[14px] font-medium text-[#0c0a09]">
                          {row.category}
                        </td>
                        <td className="px-4 py-4 align-top text-[13px] leading-relaxed text-[#4e4e4e]">
                          {row.scenario}
                        </td>
                        <td className="px-4 py-4 align-top text-[13px] leading-relaxed text-[#4e4e4e]">
                          {row.expected}
                        </td>
                        <td className="px-4 py-4 align-top font-mono text-[12px] text-[#292524]">
                          {row.total === 0 ? (
                            <span className="text-[#777169]">Pending run</span>
                          ) : (
                            row.measuredResult || `${row.passed}/${row.total}`
                          )}
                        </td>
                        <td className="px-4 py-4 align-top font-mono text-[12px] text-[#777169]">
                          {typeof row.avgLatencyMs === 'number' && row.avgLatencyMs >= 0
                            ? `${Math.round(row.avgLatencyMs)} ms`
                            : '—'}
                        </td>
                        <td className="px-6 py-4 align-top text-right">
                          <MatrixStatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Empty Banner or Recent Recorded Runs */}
          {!hasRuns ? (
            <div className="mt-4 rounded-xl border border-[#e7e5e4] bg-[#f0efed]/70 px-5 py-3.5 text-[13px] text-[#4e4e4e]">
              No verification runs have been recorded in this session yet. Analyze a report,
              trigger a language switch, or run the verification suite to populate live measured
              counts.
            </div>
          ) : (
            recentRuns.length > 0 && (
              <div className="mt-6 rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0efed] pb-3">
                  <p className="caption-uppercase text-muted">RECENT RECORDED RUNS</p>
                  <span className="font-mono text-[11px] text-[#777169]">
                    Showing latest {Math.min(recentRuns.length, 5)} of {recentRuns.length}
                  </span>
                </div>
                <div className="mt-3 divide-y divide-[#f0efed]">
                  {recentRuns.slice(0, 5).map((run) => (
                    <div
                      key={run.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13px]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                            run.passed ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                          }`}
                        />
                        <span className="font-medium text-[#0c0a09]">{run.category}</span>
                        {run.detail && (
                          <span className="truncate text-[#4e4e4e]">{run.detail}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#777169]">
                        {run.language && (
                          <span className="rounded-full bg-[#f0efed] px-2 py-0.5 text-[#292524]">
                            {run.language}
                          </span>
                        )}
                        {run.piiRedactedCount > 0 && (
                          <span>{run.piiRedactedCount} PII scrubbed</span>
                        )}
                        {typeof run.latencyMs === 'number' && (
                          <span>{Math.round(run.latencyMs)} ms</span>
                        )}
                        <span>{formatTimestamp(run.timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </>
      )}
    </div>
  );

  if (variant === 'section') {
    return (
      <section
        id="validation"
        className="relative z-10 border-t border-hairline bg-canvas/75 py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">{innerContent}</div>
      </section>
    );
  }

  return innerContent;
}
