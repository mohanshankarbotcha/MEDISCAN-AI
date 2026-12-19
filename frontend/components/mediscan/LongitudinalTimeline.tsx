'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  FileDown,
  FileText,
  FlaskConical,
  Loader2,
  Minus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { isIndexedDBAvailable, type NormalizedBiomarker, type StoredReport } from '@/lib/db';
import { DEMO_PATIENT_LABEL, seedDemoTimelineReports } from '@/lib/demoTimelineData';
import { downloadDoctorSummaryPdf } from '@/lib/doctorSummaryPdf';
import { getTimelineReports } from '@/lib/reportStore';
import { getUiStrings, type UiStrings } from '@/lib/uiTranslations';
import {
  canonicalBiomarkerKey,
  computeTrendDelta,
  type BiomarkerStatus,
  type TrendDeltaResult,
} from '@/lib/unitNormalizer';

export interface LongitudinalTimelineProps {
  onSelectReport: (report: StoredReport) => void;
  onBackToAnalyzer?: () => void;
  activeReportId?: string | null;
  activeQuestions?: string[];
  language?: string;
}

interface TimelineChartPoint {
  reportId: string;
  fileName: string;
  reportDate: string;
  shortDate: string;
  displayDate: string;
  rawValue: number;
  rawUnit: string;
  normalizedValue: number;
  normalizedUnit: string;
  wasConverted: boolean;
  refMin?: number;
  refMax?: number;
  status: BiomarkerStatus;
  prevStatus?: BiomarkerStatus;
  delta: TrendDeltaResult | null;
  isFlagged: boolean;
  dotColor: string;
}

interface BiomarkerSeries {
  key: string;
  label: string;
  normalizedUnit: string;
  refMin?: number;
  refMax?: number;
  points: TimelineChartPoint[];
  latestDelta: TrendDeltaResult | null;
  hasAnyFlag: boolean;
  hasLatestFlag: boolean;
}

interface TransitionAlert {
  key: string;
  label: string;
  prevDate: string;
  currDate: string;
  prevStatus: BiomarkerStatus;
  currStatus: BiomarkerStatus;
  prevValue: number;
  currValue: number;
  unit: string;
  delta: TrendDeltaResult;
}

type NoticeState = {
  kind: 'success' | 'error';
  message: string;
};

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function normalizeUiLangAttr(language?: string): string {
  const base = (language || 'en').trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'te' || base === 'hi') return base;
  return 'en';
}

function formatShortDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const year = match[1].slice(2);
  const month = MONTH_ABBR[Number(match[2]) - 1];
  return month ? `${month} '${year}` : isoDate;
}

function formatDisplayDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const year = match[1];
  const month = MONTH_ABBR[Number(match[2]) - 1];
  const day = Number(match[3]);
  return month ? `${month} ${day}, ${year}` : isoDate;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(2)));
}

function getStatusLabel(status: BiomarkerStatus, t: UiStrings): string {
  if (status === 'critical') return t.dashboard.statusCritical;
  if (status === 'high') return t.dashboard.statusHigh;
  if (status === 'low') return t.dashboard.statusLow;
  return t.dashboard.statusNormal;
}

function getRiskLabel(level: StoredReport['riskLevel'], t: UiStrings): string {
  if (level === 'High') return t.dashboard.riskHigh;
  if (level === 'Medium') return t.dashboard.riskMedium;
  return t.dashboard.riskLow;
}

function getStatusBadgeClass(status: BiomarkerStatus): string {
  if (status === 'critical' || status === 'high') {
    return 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#b91c1c]';
  }
  if (status === 'low') {
    return 'border-[#d97706]/30 bg-[#d97706]/10 text-[#b45309]';
  }
  return 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#15803d]';
}

function getRiskBadgeClass(level: StoredReport['riskLevel']): string {
  if (level === 'High') {
    return 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#b91c1c]';
  }
  if (level === 'Medium') {
    return 'border-[#d97706]/30 bg-[#d97706]/10 text-[#b45309]';
  }
  return 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#15803d]';
}

function resolveDotColor(
  status: BiomarkerStatus,
  delta: TrendDeltaResult | null
): { isFlagged: boolean; dotColor: string } {
  const isFlagged = Boolean(delta && (delta.significantChange || delta.crossedBound));
  if (!isFlagged || !delta) {
    return { isFlagged: false, dotColor: '#292524' };
  }
  if (
    status === 'critical' ||
    status === 'high' ||
    (delta.significantChange && delta.direction === 'up')
  ) {
    return { isFlagged: true, dotColor: '#dc2626' };
  }
  return { isFlagged: true, dotColor: '#d97706' };
}

function buildBiomarkerSeries(reports: StoredReport[]): BiomarkerSeries[] {
  const grouped = new Map<
    string,
    {
      label: string;
      normalizedUnit: string;
      refMin?: number;
      refMax?: number;
      byReportId: Map<string, { report: StoredReport; bm: NormalizedBiomarker }>;
    }
  >();

  for (const report of reports) {
    for (const bm of report.biomarkers || []) {
      if (!Number.isFinite(bm.normalizedValue)) continue;
      const key = canonicalBiomarkerKey(bm.name);
      if (!key) continue;

      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          label: bm.displayName?.trim() || bm.name.trim(),
          normalizedUnit: bm.normalizedUnit || bm.unit,
          refMin: bm.refMin,
          refMax: bm.refMax,
          byReportId: new Map(),
        };
        grouped.set(key, entry);
      }

      if (bm.normalizedUnit) entry.normalizedUnit = bm.normalizedUnit;
      if (typeof bm.refMin === 'number' && Number.isFinite(bm.refMin)) {
        entry.refMin = bm.refMin;
      }
      if (typeof bm.refMax === 'number' && Number.isFinite(bm.refMax)) {
        entry.refMax = bm.refMax;
      }

      entry.byReportId.set(report.reportId, { report, bm });
    }
  }

  const seriesList: BiomarkerSeries[] = [];

  for (const [key, entry] of grouped.entries()) {
    const orderedItems = Array.from(entry.byReportId.values());
    const points: TimelineChartPoint[] = [];

    for (let i = 0; i < orderedItems.length; i += 1) {
      const { report, bm } = orderedItems[i];
      const prev = i > 0 ? orderedItems[i - 1].bm : null;
      const delta = prev
        ? computeTrendDelta(
            { normalizedValue: prev.normalizedValue, status: prev.status },
            { normalizedValue: bm.normalizedValue, status: bm.status }
          )
        : null;

      const { isFlagged, dotColor } = resolveDotColor(bm.status, delta);
      const rawUnit = bm.unit?.trim() || '';
      const normUnit = bm.normalizedUnit?.trim() || rawUnit;
      const wasConverted =
        rawUnit.toLowerCase() !== normUnit.toLowerCase() &&
        Math.abs(bm.value - bm.normalizedValue) > 1e-6;

      points.push({
        reportId: report.reportId,
        fileName: report.fileName,
        reportDate: report.reportDate,
        shortDate: formatShortDate(report.reportDate),
        displayDate: formatDisplayDate(report.reportDate),
        rawValue: bm.value,
        rawUnit,
        normalizedValue: bm.normalizedValue,
        normalizedUnit: normUnit,
        wasConverted,
        refMin: bm.refMin,
        refMax: bm.refMax,
        status: bm.status,
        prevStatus: prev?.status,
        delta,
        isFlagged,
        dotColor,
      });
    }

    const latestDelta = points.length > 0 ? points[points.length - 1].delta : null;
    const hasAnyFlag = points.some((pt) => pt.isFlagged);
    const hasLatestFlag = Boolean(
      latestDelta && (latestDelta.significantChange || latestDelta.crossedBound)
    );

    seriesList.push({
      key,
      label: entry.label,
      normalizedUnit: entry.normalizedUnit,
      refMin: entry.refMin,
      refMax: entry.refMax,
      points,
      latestDelta,
      hasAnyFlag,
      hasLatestFlag,
    });
  }

  return seriesList.sort((a, b) => {
    if (a.key === 'fasting_glucose') return -1;
    if (b.key === 'fasting_glucose') return 1;
    if (a.hasLatestFlag !== b.hasLatestFlag) return Number(b.hasLatestFlag) - Number(a.hasLatestFlag);
    if (a.hasAnyFlag !== b.hasAnyFlag) return Number(b.hasAnyFlag) - Number(a.hasAnyFlag);
    if (b.points.length !== a.points.length) return b.points.length - a.points.length;
    return a.label.localeCompare(b.label);
  });
}

function buildLatestTransitionAlerts(reports: StoredReport[]): {
  prevReport: StoredReport | null;
  currReport: StoredReport | null;
  alerts: TransitionAlert[];
} {
  if (reports.length < 2) {
    return { prevReport: null, currReport: null, alerts: [] };
  }

  const prevReport = reports[reports.length - 2];
  const currReport = reports[reports.length - 1];

  const prevByKey = new Map<string, NormalizedBiomarker>();
  for (const bm of prevReport.biomarkers || []) {
    const key = canonicalBiomarkerKey(bm.name);
    if (key && Number.isFinite(bm.normalizedValue)) {
      prevByKey.set(key, bm);
    }
  }

  const alerts: TransitionAlert[] = [];
  for (const currBm of currReport.biomarkers || []) {
    const key = canonicalBiomarkerKey(currBm.name);
    if (!key || !Number.isFinite(currBm.normalizedValue)) continue;
    const prevBm = prevByKey.get(key);
    if (!prevBm) continue;

    const delta = computeTrendDelta(
      { normalizedValue: prevBm.normalizedValue, status: prevBm.status },
      { normalizedValue: currBm.normalizedValue, status: currBm.status }
    );

    if (delta.significantChange || delta.crossedBound) {
      alerts.push({
        key,
        label: currBm.displayName?.trim() || currBm.name.trim(),
        prevDate: prevReport.reportDate,
        currDate: currReport.reportDate,
        prevStatus: prevBm.status,
        currStatus: currBm.status,
        prevValue: prevBm.normalizedValue,
        currValue: currBm.normalizedValue,
        unit: currBm.normalizedUnit || currBm.unit,
        delta,
      });
    }
  }

  return { prevReport, currReport, alerts };
}

function computeYAxisDomain(series: BiomarkerSeries): [number, number] {
  const values: number[] = [];
  for (const pt of series.points) {
    if (Number.isFinite(pt.normalizedValue)) values.push(pt.normalizedValue);
  }
  if (
    series.refMin !== undefined &&
    series.refMax !== undefined &&
    Number.isFinite(series.refMin) &&
    Number.isFinite(series.refMax) &&
    series.refMax > series.refMin
  ) {
    values.push(series.refMin, series.refMax);
  }

  if (values.length === 0) return [0, 100];

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;

  if (span <= 1e-6) {
    const pad = Math.max(Math.abs(minVal) * 0.15, 1);
    return [Number(Math.max(0, minVal - pad).toFixed(2)), Number((maxVal + pad).toFixed(2))];
  }

  const pad = span * 0.16;
  const lower = minVal >= 0 ? Math.max(0, minVal - pad) : minVal - pad;
  const upper = maxVal + pad;
  return [Number(lower.toFixed(2)), Number(upper.toFixed(2))];
}

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: TimelineChartPoint;
}

function CustomTimelineDot({ cx, cy, payload }: CustomDotProps) {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) {
    return null;
  }

  if (payload.isFlagged) {
    return (
      <g>
        <circle cx={cx} cy={cy} r={10} fill={payload.dotColor} fillOpacity={0.14} />
        <circle cx={cx} cy={cy} r={5.5} fill={payload.dotColor} stroke="#ffffff" strokeWidth={2} />
      </g>
    );
  }

  return <circle cx={cx} cy={cy} r={4.5} fill="#292524" stroke="#ffffff" strokeWidth={2} />;
}

function CustomActiveTimelineDot({ cx, cy, payload }: CustomDotProps) {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) {
    return null;
  }

  return (
    <g>
      <circle cx={cx} cy={cy} r={12} fill={payload.dotColor} fillOpacity={0.18} />
      <circle cx={cx} cy={cy} r={6.5} fill={payload.dotColor} stroke="#ffffff" strokeWidth={2.5} />
    </g>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TimelineChartPoint }>;
  t: UiStrings;
}

function TimelineTooltip({ active, payload, t }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const deltaSign = point.delta && point.delta.percentChange > 0 ? '+' : '';

  return (
    <div className="max-w-[260px] rounded-xl border border-[#e7e5e4] bg-[#ffffff] p-3.5 shadow-[0_10px_28px_rgba(12,10,9,0.09)]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-medium text-[#57534e]">
          {point.displayDate}
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] ${getStatusBadgeClass(
            point.status
          )}`}
        >
          {getStatusLabel(point.status, t)}
        </span>
      </div>

      <p className="mt-1 truncate text-[12px] text-[#57534e]">{point.fileName}</p>

      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="font-mono text-[20px] font-medium leading-none text-[#0c0a09]">
          {formatNumber(point.normalizedValue)}
        </span>
        <span className="font-mono text-[12px] text-[#57534e]">{point.normalizedUnit}</span>
      </div>

      {point.wasConverted && (
        <div className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-full bg-[#f0efed] px-2.5 py-0.5 font-mono text-[11px] text-[#292524]">
          <span>{t.timeline.rawConverted}</span>
          <span>
            {formatNumber(point.rawValue)} {point.rawUnit}
          </span>
          <span aria-hidden="true">→</span>
          <span>
            {formatNumber(point.normalizedValue)} {point.normalizedUnit}
          </span>
        </div>
      )}

      {point.delta && (
        <div className="mt-2.5 space-y-1 border-t border-[#f0efed] pt-2 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#57534e]">{t.timeline.vsPrevious}</span>
            <span
              className={`font-mono font-medium ${
                point.delta.significantChange
                  ? 'text-[#b91c1c]'
                  : point.delta.direction === 'stable'
                    ? 'text-[#57534e]'
                    : 'text-[#292524]'
              }`}
            >
              {deltaSign}
              {point.delta.percentChange}%
            </span>
          </div>

          {point.delta.significantChange && (
            <p className="inline-flex items-center gap-1 rounded-full border border-[#dc2626]/25 bg-[#dc2626]/10 px-2 py-0.5 text-[11px] font-medium text-[#b91c1c]">
              <AlertTriangle size={11} />
              <span>{t.timeline.gt20Change}</span>
            </p>
          )}

          {point.delta.crossedBound && point.prevStatus && (
            <p className="inline-flex items-center gap-1 rounded-full border border-[#d97706]/30 bg-[#d97706]/10 px-2 py-0.5 text-[11px] font-medium text-[#b45309]">
              <span>
                {t.timeline.boundCrossed}: {getStatusLabel(point.prevStatus, t)} →{' '}
                {getStatusLabel(point.status, t)}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function LongitudinalTimeline({
  onSelectReport,
  onBackToAnalyzer,
  activeReportId = null,
  activeQuestions = [],
  language = 'en',
}: LongitudinalTimelineProps) {
  const noticeTimerRef = useRef<number | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [selectedBiomarkerKey, setSelectedBiomarkerKey] = useState<string | null>(null);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const t = useMemo(() => getUiStrings(language), [language]);
  const langAttr = normalizeUiLangAttr(language);

  const allReports =
    useLiveQuery(
      () => (isIndexedDBAvailable() ? getTimelineReports() : Promise.resolve([])),
      [],
      []
    ) ?? [];

  const patientLabels = useMemo(() => {
    const seen = new Set<string>();
    for (const report of allReports) {
      seen.add(report.patientLabel?.trim() || 'Self');
    }
    return Array.from(seen);
  }, [allReports]);

  const effectivePatient = useMemo(() => {
    if (patientLabels.length <= 1) return '__all__';
    if (selectedPatient === '__all__') return '__all__';
    if (selectedPatient && patientLabels.includes(selectedPatient)) return selectedPatient;
    const latestReport = allReports[allReports.length - 1];
    return latestReport?.patientLabel?.trim() || patientLabels[0];
  }, [allReports, patientLabels, selectedPatient]);

  const filteredReports = useMemo(() => {
    if (effectivePatient === '__all__') return allReports;
    return allReports.filter(
      (report) => (report.patientLabel?.trim() || 'Self') === effectivePatient
    );
  }, [allReports, effectivePatient]);

  const seriesList = useMemo(() => buildBiomarkerSeries(filteredReports), [filteredReports]);

  const activeSeries = useMemo(() => {
    if (seriesList.length === 0) return null;
    if (selectedBiomarkerKey) {
      const found = seriesList.find((item) => item.key === selectedBiomarkerKey);
      if (found) return found;
    }
    return seriesList[0];
  }, [seriesList, selectedBiomarkerKey]);

  const transitionSummary = useMemo(
    () => buildLatestTransitionAlerts(filteredReports),
    [filteredReports]
  );

  const flaggedSeriesTransitions = useMemo(() => {
    if (!activeSeries) return [];
    return activeSeries.points.filter((pt) => pt.isFlagged && pt.delta);
  }, [activeSeries]);

  const yDomain = useMemo(
    () => (activeSeries ? computeYAxisDomain(activeSeries) : ([0, 100] as [number, number])),
    [activeSeries]
  );

  const hasValidReferenceBand = Boolean(
    activeSeries &&
      typeof activeSeries.refMin === 'number' &&
      typeof activeSeries.refMax === 'number' &&
      Number.isFinite(activeSeries.refMin) &&
      Number.isFinite(activeSeries.refMax) &&
      activeSeries.refMax > activeSeries.refMin
  );

  const showNotice = (next: NoticeState) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(next);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3600);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const handleLoadDemoReports = async () => {
    if (isSeedingDemo) return;
    setIsSeedingDemo(true);
    try {
      await seedDemoTimelineReports();
      setSelectedPatient(DEMO_PATIENT_LABEL);
      setSelectedBiomarkerKey('fasting_glucose');
      showNotice({
        kind: 'success',
        message: t.timeline.demoLoaded,
      });
    } catch {
      showNotice({
        kind: 'error',
        message: t.timeline.emptyTitle,
      });
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const handleExportPdf = () => {
    if (isExportingPdf || filteredReports.length === 0) return;
    setIsExportingPdf(true);
    try {
      const fileName = downloadDoctorSummaryPdf(filteredReports, activeQuestions);
      if (fileName) {
        showNotice({
          kind: 'success',
          message: `${t.timeline.pdfDownloaded} (${fileName})`,
        });
      } else {
        showNotice({
          kind: 'error',
          message: t.timeline.doctorSummaryPdf,
        });
      }
    } catch {
      showNotice({
        kind: 'error',
        message: t.timeline.doctorSummaryPdf,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const dateSpanLabel = useMemo(() => {
    if (filteredReports.length === 0) return t.timeline.dateRangeEmpty;
    if (filteredReports.length === 1) return formatShortDate(filteredReports[0].reportDate);
    return `${formatShortDate(filteredReports[0].reportDate)} – ${formatShortDate(
      filteredReports[filteredReports.length - 1].reportDate
    )}`;
  }, [filteredReports, t.timeline.dateRangeEmpty]);

  return (
    <section
      id="timeline"
      data-lang={langAttr}
      className="min-h-[calc(100vh-4rem)] w-full overflow-x-hidden bg-[#f5f5f5] py-8 sm:py-14"
    >
      <div className="mx-auto max-w-[1200px] min-w-0 px-4 sm:px-6 lg:px-8">
        {/* Top Action Bar */}
        <div className="flex flex-col gap-5 border-b border-[#e7e5e4] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            {onBackToAnalyzer && (
              <button
                type="button"
                onClick={onBackToAnalyzer}
                className="mb-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-[#57534e] transition-colors hover:bg-[#f0efed] hover:text-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>{t.timeline.backToAnalyzer}</span>
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="caption-uppercase text-[#57534e]">{t.timeline.eyebrow}</span>
              <span className="rounded-full border border-[#e7e5e4] bg-[#ffffff] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#292524]">
                {filteredReports.length} {t.timeline.reportsCount}
              </span>
              <span className="font-mono text-[11px] text-[#57534e]">{dateSpanLabel}</span>
            </div>
            <h1 className="display-lg mt-2 text-[#0c0a09]">{t.timeline.title}</h1>
            <p className="mt-2 max-w-[680px] text-[15px] leading-[1.55] text-[#4e4e4e]">
              {t.timeline.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleLoadDemoReports()}
              disabled={isSeedingDemo}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[14px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              {isSeedingDemo ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Sparkles size={15} />
              )}
              <span>{t.timeline.loadDemo}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf || filteredReports.length === 0}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:cursor-not-allowed disabled:bg-[#f0efed] disabled:text-[#57534e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              {isExportingPdf ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <FileDown size={15} />
              )}
              <span>{t.timeline.doctorSummaryPdf}</span>
            </button>
          </div>
        </div>

        {/* Transient Notice */}
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`mt-5 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-[13px] ${
              notice.kind === 'error'
                ? 'border-[#dc2626]/30 bg-[#ffffff] text-[#b91c1c]'
                : 'border-[#e7e5e4] bg-[#ffffff] text-[#292524]'
            }`}
          >
            {notice.kind === 'error' ? (
              <AlertTriangle size={15} className="shrink-0" />
            ) : (
              <Check size={15} className="shrink-0 text-[#15803d]" />
            )}
            <span>{notice.message}</span>
          </div>
        )}

        {/* Patient Filter (shown only when >1 distinct patientLabel exists) */}
        {patientLabels.length > 1 && (
          <div className="mt-5 flex w-full items-center gap-2 overflow-x-auto pb-1">
            <span className="mr-1 shrink-0 font-mono text-[11px] uppercase tracking-[0.06em] text-[#57534e]">
              {t.timeline.patientFilterLabel}:
            </span>
            <button
              type="button"
              onClick={() => setSelectedPatient('__all__')}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                effectivePatient === '__all__'
                  ? 'bg-[#292524] text-[#ffffff]'
                  : 'border border-[#e7e5e4] bg-[#ffffff] text-[#292524] hover:border-[#292524]'
              }`}
            >
              {t.timeline.allPatients} ({allReports.length})
            </button>
            {patientLabels.map((label) => {
              const count = allReports.filter(
                (r) => (r.patientLabel?.trim() || 'Self') === label
              ).length;
              const isSelected = effectivePatient === label;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setSelectedPatient(label)}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                    isSelected
                      ? 'bg-[#292524] text-[#ffffff]'
                      : 'border border-[#e7e5e4] bg-[#ffffff] text-[#292524] hover:border-[#292524]'
                  }`}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Empty State */}
        {filteredReports.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#e7e5e4] bg-[#ffffff] px-6 py-14 text-center sm:px-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f0efed] text-[#292524]">
              <TrendingUp size={22} strokeWidth={1.6} />
            </div>
            <h2 className="mt-5 font-serif text-[28px] font-light leading-[1.15] text-[#0c0a09]">
              {t.timeline.emptyTitle}
            </h2>
            <p className="mx-auto mt-2.5 max-w-[460px] text-[15px] leading-[1.55] text-[#57534e]">
              {t.timeline.emptyState}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleLoadDemoReports()}
                disabled={isSeedingDemo}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#292524] px-6 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                {isSeedingDemo ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Sparkles size={16} />
                )}
                <span>{t.timeline.loadDemo}</span>
              </button>
              {onBackToAnalyzer && (
                <button
                  type="button"
                  onClick={onBackToAnalyzer}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-5 text-[14px] font-medium text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  {t.timeline.backToAnalyzer}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Significant Changes Alert Strip (between last 2 consecutive reports) */}
            {transitionSummary.prevReport && transitionSummary.currReport && (
              <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      size={15}
                      className={
                        transitionSummary.alerts.length > 0
                          ? 'text-[#b91c1c]'
                          : 'text-[#15803d]'
                      }
                    />
                    <span className="caption-uppercase text-[#292524]">
                      {t.timeline.significantChanges}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#57534e]">
                    {formatShortDate(transitionSummary.prevReport.reportDate)} →{' '}
                    {formatShortDate(transitionSummary.currReport.reportDate)}
                  </span>
                </div>

                {transitionSummary.alerts.length === 0 ? (
                  <p className="mt-2.5 text-[13px] text-[#4e4e4e]">
                    {t.timeline.noSignificantChanges}
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {transitionSummary.alerts.map((alert) => {
                      const sign = alert.delta.percentChange > 0 ? '+' : '';
                      const isSelected = activeSeries?.key === alert.key;
                      const isSevere =
                        alert.currStatus === 'critical' ||
                        alert.currStatus === 'high' ||
                        (alert.delta.significantChange && alert.delta.direction === 'up');

                      return (
                        <button
                          key={alert.key}
                          type="button"
                          onClick={() => setSelectedBiomarkerKey(alert.key)}
                          className={`inline-flex min-h-[40px] flex-wrap items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                            isSevere
                              ? isSelected
                                ? 'border-[#dc2626] bg-[#dc2626]/15 text-[#991b1b]'
                                : 'border-[#dc2626]/30 bg-[#dc2626]/8 text-[#b91c1c] hover:border-[#dc2626]'
                              : isSelected
                                ? 'border-[#d97706] bg-[#d97706]/15 text-[#92400e]'
                                : 'border-[#d97706]/30 bg-[#d97706]/10 text-[#b45309] hover:border-[#d97706]'
                          }`}
                        >
                          <span className="font-semibold text-[#0c0a09]">{alert.label}</span>
                          {alert.delta.direction === 'up' ? (
                            <ArrowUpRight size={13} />
                          ) : alert.delta.direction === 'down' ? (
                            <ArrowDownRight size={13} />
                          ) : (
                            <Minus size={13} />
                          )}
                          <span className="font-mono">
                            {sign}
                            {alert.delta.percentChange}%
                          </span>
                          {alert.delta.significantChange && (
                            <span className="rounded-full bg-[#ffffff]/80 px-1.5 py-0.5 text-[10px] font-semibold">
                              {t.timeline.gt20Change}
                            </span>
                          )}
                          {alert.delta.crossedBound && (
                            <span className="rounded-full bg-[#ffffff]/80 px-1.5 py-0.5 font-mono text-[10px]">
                              {t.timeline.boundCrossed}: {getStatusLabel(alert.prevStatus, t)} →{' '}
                              {getStatusLabel(alert.currStatus, t)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Biomarker Selector Pills */}
            {seriesList.length > 0 && (
              <div className="min-w-0">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="caption-uppercase text-[#57534e]">
                    {t.timeline.selectBiomarker}
                  </span>
                  <span className="font-mono text-[11px] text-[#57534e]">
                    {seriesList.length} {t.timeline.trackedCount}
                  </span>
                </div>
                <div
                  className="flex w-full gap-2 overflow-x-auto pb-2"
                  role="tablist"
                  aria-label={t.timeline.selectBiomarker}
                >
                  {seriesList.map((series) => {
                    const isSelected = activeSeries?.key === series.key;
                    return (
                      <button
                        key={series.key}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setSelectedBiomarkerKey(series.key)}
                        className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                          isSelected
                            ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                            : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
                        }`}
                      >
                        <span>{series.label}</span>
                        {series.normalizedUnit && (
                          <span
                            className={`font-mono text-[11px] ${
                              isSelected ? 'text-[#e7e5e4]' : 'text-[#57534e]'
                            }`}
                          >
                            {series.normalizedUnit}
                          </span>
                        )}
                        {series.hasAnyFlag && (
                          <span
                            aria-label={t.timeline.gt20Change}
                            className={`h-2 w-2 rounded-full ${
                              series.hasLatestFlag ? 'bg-[#dc2626]' : 'bg-[#d97706]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recharts Trend Line Card */}
            {activeSeries ? (
              <div className="min-w-0 rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-4 sm:p-6">
                <div className="flex flex-col gap-3 border-b border-[#f0efed] pb-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <span className="caption-uppercase text-[#57534e]">{t.timeline.eyebrow}</span>
                    <h2 className="display-md mt-1 truncate text-[#0c0a09]">
                      {activeSeries.label}{' '}
                      {activeSeries.normalizedUnit && (
                        <span className="font-mono text-[16px] font-normal text-[#57534e]">
                          ({activeSeries.normalizedUnit})
                        </span>
                      )}
                    </h2>
                  </div>

                  {activeSeries.points.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {hasValidReferenceBand && (
                        <span className="rounded-full border border-[#10b981]/30 bg-[#10b981]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#047857]">
                          {t.timeline.refLabel}:{' '}
                          {activeSeries.refMin! <= 0
                            ? `< ${activeSeries.refMax}`
                            : `${activeSeries.refMin} – ${activeSeries.refMax}`}{' '}
                          {activeSeries.normalizedUnit}
                        </span>
                      )}
                      {(() => {
                        const latestPt = activeSeries.points[activeSeries.points.length - 1];
                        return (
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 font-mono text-[11px] font-semibold uppercase ${getStatusBadgeClass(
                              latestPt.status
                            )}`}
                          >
                            {t.timeline.latestLabel}: {formatNumber(latestPt.normalizedValue)}{' '}
                            {latestPt.normalizedUnit}
                          </span>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Responsive Chart Container */}
                <div className="mt-5 w-full min-w-0" style={{ height: 320 }}>
                  <ResponsiveContainer width="100%" height={320}>
                    <LineChart
                      data={activeSeries.points}
                      margin={{ top: 18, right: 16, left: -4, bottom: 8 }}
                    >
                      <CartesianGrid stroke="#e7e5e4" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="shortDate"
                        tick={{ fill: '#57534e', fontSize: 12 }}
                        axisLine={{ stroke: '#e7e5e4' }}
                        tickLine={false}
                        padding={{ left: 16, right: 16 }}
                      />
                      <YAxis
                        domain={yDomain}
                        width={52}
                        tick={{ fill: '#57534e', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val: number) => formatNumber(val)}
                      />
                      {hasValidReferenceBand && (
                        <ReferenceArea
                          y1={activeSeries.refMin}
                          y2={activeSeries.refMax}
                          fill="#10b981"
                          fillOpacity={0.08}
                          ifOverflow="extendDomain"
                        />
                      )}
                      <Tooltip
                        content={<TimelineTooltip t={t} />}
                        cursor={{ stroke: '#d6d3d1', strokeWidth: 1, strokeDasharray: '4 4' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="normalizedValue"
                        stroke="#292524"
                        strokeWidth={2.5}
                        isAnimationActive={false}
                        dot={<CustomTimelineDot />}
                        activeDot={<CustomActiveTimelineDot />}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Chart Legend */}
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#f0efed] pt-3 text-[12px] text-[#57534e]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#292524]" />
                    <span>{t.dashboard.statusNormal}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" />
                    <span>{t.timeline.gt20Change}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" />
                    <span>{t.timeline.boundCrossed}</span>
                  </span>
                  {hasValidReferenceBand && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-4 rounded-sm border border-[#10b981]/30 bg-[#10b981]/15" />
                      <span>{t.timeline.refLabel}</span>
                    </span>
                  )}
                </div>

                {/* Historical Flagged Transitions for Active Biomarker */}
                {flaggedSeriesTransitions.length > 0 && (
                  <div className="mt-4 rounded-xl border border-[#e7e5e4] bg-[#fafafa] px-4 py-3">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#57534e]">
                      {t.timeline.historicalShifts} ({activeSeries.label})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {flaggedSeriesTransitions.map((pt) => {
                        const sign = pt.delta && pt.delta.percentChange > 0 ? '+' : '';
                        return (
                          <span
                            key={pt.reportId}
                            className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 text-[12px] text-[#292524]"
                          >
                            <span className="font-mono text-[11px] text-[#57534e]">
                              {pt.shortDate}:
                            </span>
                            <span className="font-mono font-medium">
                              {sign}
                              {pt.delta?.percentChange}%
                            </span>
                            {pt.delta?.significantChange && (
                              <span className="rounded-full bg-[#dc2626]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#b91c1c]">
                                {t.timeline.gt20Change}
                              </span>
                            )}
                            {pt.delta?.crossedBound && pt.prevStatus && (
                              <span className="rounded-full bg-[#d97706]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#b45309]">
                                {getStatusLabel(pt.prevStatus, t)} →{' '}
                                {getStatusLabel(pt.status, t)}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-8 text-center">
                <FlaskConical size={20} className="mx-auto text-[#57534e]" />
                <p className="mt-3 text-[14px] text-[#4e4e4e]">{t.timeline.emptyState}</p>
              </div>
            )}

            {/* Chronological Report Cards */}
            <div className="pt-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="caption-uppercase text-[#57534e]">
                  {t.timeline.reportsCount} ({filteredReports.length})
                </span>
                <span className="text-[12px] text-[#57534e]">{t.timeline.openReport}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredReports.map((report) => {
                  const isActive = Boolean(activeReportId && activeReportId === report.reportId);
                  return (
                    <button
                      key={report.reportId}
                      type="button"
                      onClick={() => onSelectReport(report)}
                      aria-label={`${t.timeline.openReport}: ${report.fileName}`}
                      className={`group flex flex-col justify-between rounded-2xl border bg-[#ffffff] p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                        isActive
                          ? 'border-[#292524] shadow-[0_2px_10px_rgba(0,0,0,0.05)]'
                          : 'border-[#e7e5e4] hover:border-[#292524]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#57534e]">
                            {formatDisplayDate(report.reportDate)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none ${getRiskBadgeClass(
                              report.riskLevel
                            )}`}
                          >
                            {getRiskLabel(report.riskLevel, t)}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-start gap-2">
                          <FileText size={15} className="mt-0.5 shrink-0 text-[#57534e]" />
                          <p className="min-w-0 truncate text-[14px] font-medium text-[#0c0a09]">
                            {report.fileName}
                          </p>
                        </div>

                        {report.primaryFocus && (
                          <p className="mt-1 line-clamp-2 text-[13px] leading-[1.45] text-[#4e4e4e]">
                            {report.primaryFocus}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#f0efed] pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#f0efed] px-2.5 py-0.5 font-mono text-[11px] text-[#292524]">
                            {t.dashboard.riskScore}: {report.riskScore}/100
                          </span>
                          <span className="font-mono text-[11px] text-[#57534e]">
                            {report.biomarkers?.length ?? 0} {t.history.markersCount}
                          </span>
                        </div>
                        <ArrowRight
                          size={14}
                          className="shrink-0 text-[#57534e] transition-transform group-hover:translate-x-0.5 group-hover:text-[#0c0a09]"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
