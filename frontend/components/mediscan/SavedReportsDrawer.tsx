'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Check,
  Download,
  FileText,
  History,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { isIndexedDBAvailable, type StoredReport } from '@/lib/db';
import {
  deleteAllLocalUserData,
  deleteReportById,
  downloadLocalDataBackup,
  getTimelineReports,
} from '@/lib/reportStore';
import { getUiStrings } from '@/lib/uiTranslations';

export interface SavedReportsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeReportId?: string | null;
  onSelectReport: (report: StoredReport) => void;
  onDeleteReport?: (reportId: string, wasActive: boolean) => void;
  onClearAllData?: () => void;
  language?: string;
}

type DrawerNotice = {
  kind: 'success' | 'error';
  message: string;
};

function normalizeUiLangAttr(language?: string): string {
  const base = (language || 'en').trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'te' || base === 'hi') return base;
  return 'en';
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

export function SavedReportsDrawer({
  isOpen,
  onClose,
  activeReportId = null,
  onSelectReport,
  onDeleteReport,
  onClearAllData,
  language = 'en',
}: SavedReportsDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<DrawerNotice | null>(null);

  const t = useMemo(() => getUiStrings(language), [language]);
  const langAttr = normalizeUiLangAttr(language);

  const timelineReports = useLiveQuery(
    () => (isIndexedDBAvailable() ? getTimelineReports() : Promise.resolve([])),
    [],
    []
  );

  const reports = useMemo(() => {
    if (!Array.isArray(timelineReports) || timelineReports.length === 0) {
      return [];
    }
    return [...timelineReports].reverse();
  }, [timelineReports]);

  const getRiskLabel = (level: StoredReport['riskLevel']): string => {
    if (level === 'High') return t.dashboard.riskHigh;
    if (level === 'Medium') return t.dashboard.riskMedium;
    return t.dashboard.riskLow;
  };

  const showNotice = (next: DrawerNotice) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(next);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      setIsClearConfirmOpen(false);
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (isClearConfirmOpen) {
        if (!isClearingAll) setIsClearConfirmOpen(false);
        return;
      }
      if (confirmDeleteId) {
        setConfirmDeleteId(null);
        return;
      }
      onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, isClearConfirmOpen, isClearingAll, confirmDeleteId, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleExportJson = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const fileName = await downloadLocalDataBackup();
      if (fileName) {
        showNotice({ kind: 'success', message: t.history.exportedNotice });
      } else {
        showNotice({ kind: 'error', message: t.history.emptyTitle });
      }
    } catch {
      showNotice({ kind: 'error', message: t.history.emptyTitle });
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmDeleteSingle = async (report: StoredReport) => {
    if (deletingId) return;
    setDeletingId(report.reportId);
    const wasActive = Boolean(activeReportId && activeReportId === report.reportId);
    try {
      await deleteReportById(report.reportId);
      setConfirmDeleteId(null);
      onDeleteReport?.(report.reportId, wasActive);
      showNotice({ kind: 'success', message: t.history.deletedNotice });
    } catch {
      showNotice({ kind: 'error', message: t.history.deleteReport });
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmClearAll = async () => {
    if (isClearingAll) return;
    setIsClearingAll(true);
    try {
      await deleteAllLocalUserData();
      setIsClearConfirmOpen(false);
      setConfirmDeleteId(null);
      onClearAllData?.();
      showNotice({ kind: 'success', message: t.history.clearedNotice });
    } catch {
      showNotice({ kind: 'error', message: t.history.clearAll });
    } finally {
      setIsClearingAll(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end" data-lang={langAttr}>
      {/* Backdrop */}
      <button
        type="button"
        aria-label={t.history.close}
        onClick={() => {
          if (isClearingAll) return;
          onClose();
        }}
        className="fixed inset-0 bg-[#0c0a09]/35 backdrop-blur-[2px] transition-opacity cursor-pointer"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-reports-drawer-title"
        className="relative z-10 flex h-full w-full max-w-[440px] flex-col border-l border-[#e7e5e4] bg-[#f5f5f5] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#e7e5e4] bg-[#ffffff] px-5 py-5 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#57534e]">
              <History size={14} strokeWidth={1.8} />
              <span className="caption-uppercase">{t.history.newestFirst}</span>
            </div>
            <h2
              id="saved-reports-drawer-title"
              className="display-sm mt-1 text-[#0c0a09]"
            >
              {t.history.title}{' '}
              <span className="font-mono text-[15px] font-normal text-[#57534e]">
                ({reports.length})
              </span>
            </h2>
            <p className="mt-1 text-[13px] leading-[1.45] text-[#57534e]">
              {t.history.subtitle}
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t.history.close}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f5f5f5] text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Transient Status Banner */}
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`mx-4 mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] sm:mx-5 ${
              notice.kind === 'error'
                ? 'border-[#dc2626]/30 bg-[#ffffff] text-[#b91c1c]'
                : 'border-[#e7e5e4] bg-[#ffffff] text-[#292524]'
            }`}
          >
            {notice.kind === 'error' ? (
              <AlertTriangle size={14} className="shrink-0" />
            ) : (
              <Check size={14} className="shrink-0 text-[#15803d]" />
            )}
            <span className="min-w-0 truncate">{notice.message}</span>
          </div>
        )}

        {/* Reports List */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] px-6 py-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#f0efed] text-[#292524]">
                <FileText size={18} strokeWidth={1.6} />
              </div>
              <h3 className="mt-4 font-serif text-[22px] font-light text-[#0c0a09]">
                {t.history.emptyTitle}
              </h3>
              <p className="mx-auto mt-2 max-w-[280px] text-[14px] leading-[1.55] text-[#57534e]">
                {t.history.emptyState}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                {t.nav.analyzer}
              </button>
            </div>
          ) : (
            <ul className="space-y-3" aria-label={t.history.title}>
              {reports.map((report) => {
                const isActive = Boolean(activeReportId && activeReportId === report.reportId);
                const isConfirming = confirmDeleteId === report.reportId;
                const isDeleting = deletingId === report.reportId;

                return (
                  <li
                    key={report.reportId}
                    className={`rounded-2xl border bg-[#ffffff] transition-colors ${
                      isActive
                        ? 'border-[#292524] shadow-[0_2px_10px_rgba(0,0,0,0.05)]'
                        : 'border-[#e7e5e4] hover:border-[#d6d3d1]'
                    }`}
                  >
                    <div className="flex items-start gap-2 p-4">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectReport(report);
                          onClose();
                        }}
                        aria-label={`${t.history.openReport}: ${report.fileName}`}
                        className="min-w-0 flex-1 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                        aria-current={isActive ? 'true' : undefined}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-[#57534e]">
                            {report.reportDate}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none ${getRiskBadgeClass(
                              report.riskLevel
                            )}`}
                          >
                            {getRiskLabel(report.riskLevel)}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center rounded-full bg-[#292524] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.05em] text-[#ffffff]">
                              {t.history.activeBadge}
                            </span>
                          )}
                        </div>

                        <p className="mt-2 truncate text-[15px] font-medium leading-[1.35] text-[#0c0a09]">
                          {report.fileName}
                        </p>

                        {report.primaryFocus &&
                          report.primaryFocus.toLowerCase() !== report.fileName.toLowerCase() && (
                            <p className="mt-0.5 truncate text-[13px] text-[#4e4e4e]">
                              {report.primaryFocus}
                            </p>
                          )}

                        <div className="mt-3 flex flex-wrap items-center gap-2.5 text-[12px] text-[#57534e]">
                          <span className="rounded-full bg-[#f0efed] px-2.5 py-0.5 font-mono text-[#292524]">
                            {t.dashboard.riskScore}: {report.riskScore}/100
                          </span>
                          {report.biomarkers?.length > 0 && (
                            <span className="font-mono text-[11px]">
                              {report.biomarkers.length} {t.history.markersCount}
                            </span>
                          )}
                          <span className="font-mono text-[11px] uppercase">
                            {report.language}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId((prev) =>
                            prev === report.reportId ? null : report.reportId
                          )
                        }
                        aria-label={`${t.history.deleteReport}: ${report.fileName}`}
                        title={t.history.deleteReport}
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                          isConfirming
                            ? 'border-[#dc2626]/40 bg-[#dc2626]/10 text-[#b91c1c]'
                            : 'border-transparent text-[#57534e] hover:border-[#e7e5e4] hover:bg-[#f0efed] hover:text-[#292524]'
                        }`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    {isConfirming && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-b-2xl border-t border-[#e7e5e4] bg-[#fafafa] px-4 py-3">
                        <span className="text-[12px] text-[#4e4e4e]">
                          {t.history.deleteReport}?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3.5 text-[12px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                          >
                            {t.history.cancel}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleConfirmDeleteSingle(report)}
                            className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full bg-[#292524] px-3.5 text-[12px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                          >
                            {isDeleting && <Loader2 size={12} className="animate-spin" />}
                            <span>{t.history.confirmDelete}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#e7e5e4] bg-[#ffffff] px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2 text-[12px] text-[#57534e]">
            <ShieldCheck size={14} className="shrink-0 text-[#292524]" />
            <span>{t.history.subtitle}</span>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              disabled={isExporting || reports.length === 0}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              {isExporting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>{t.history.exportJson}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsClearConfirmOpen(true)}
              disabled={isClearingAll || reports.length === 0}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#292524] bg-[#292524] px-4 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:cursor-not-allowed disabled:border-[#e7e5e4] disabled:bg-[#f0efed] disabled:text-[#57534e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              <Trash2 size={14} />
              <span>{t.history.clearAll}</span>
            </button>
          </div>
        </div>

        {/* In-Drawer Editorial Confirmation Dialog for Clear All */}
        {isClearConfirmOpen && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-local-data-title"
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0a09]/40 p-5 backdrop-blur-[1px]"
          >
            <div className="w-full max-w-[360px] rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 shadow-xl">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0efed] text-[#b91c1c]">
                <AlertTriangle size={18} />
              </div>
              <h3
                id="clear-local-data-title"
                className="mt-4 font-serif text-[22px] font-light text-[#0c0a09]"
              >
                {t.history.clearConfirmTitle}
              </h3>
              <p className="mt-2 text-[14px] leading-[1.55] text-[#4e4e4e]">
                {t.history.clearConfirmDesc}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={() => setIsClearConfirmOpen(false)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  {t.history.cancel}
                </button>
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={() => void handleConfirmClearAll()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#292524] px-4 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#b91c1c] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  {isClearingAll && <Loader2 size={13} className="animate-spin" />}
                  <span>{t.history.confirmClear}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
