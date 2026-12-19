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

export interface SavedReportsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeReportId?: string | null;
  onSelectReport: (report: StoredReport) => void;
  onDeleteReport?: (reportId: string, wasActive: boolean) => void;
  onClearAllData?: () => void;
}

type DrawerNotice = {
  kind: 'success' | 'error';
  message: string;
};

function getRiskBadgeClass(level: StoredReport['riskLevel']): string {
  if (level === 'High') {
    return 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]';
  }
  if (level === 'Medium') {
    return 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]';
  }
  return 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]';
}

export function SavedReportsDrawer({
  isOpen,
  onClose,
  activeReportId = null,
  onSelectReport,
  onDeleteReport,
  onClearAllData,
}: SavedReportsDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<DrawerNotice | null>(null);

  const timelineReports = useLiveQuery(
    () => (isIndexedDBAvailable() ? getTimelineReports() : Promise.resolve([])),
    [],
    []
  );

  // `getTimelineReports()` returns chronological ascending order for R1 trend charts.
  // Reverse a shallow copy so the history drawer presents the newest reports first.
  const reports = useMemo(() => {
    if (!Array.isArray(timelineReports) || timelineReports.length === 0) {
      return [];
    }
    return [...timelineReports].reverse();
  }, [timelineReports]);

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
        showNotice({ kind: 'success', message: `Exported ${fileName}` });
      } else {
        showNotice({ kind: 'error', message: 'Export is unavailable in this browser.' });
      }
    } catch {
      showNotice({ kind: 'error', message: 'Could not export local data backup.' });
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
      showNotice({ kind: 'success', message: 'Report removed from this device.' });
    } catch {
      showNotice({ kind: 'error', message: 'Could not delete this report.' });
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
      showNotice({ kind: 'success', message: 'All local reports, chats, and audio cleared.' });
    } catch {
      showNotice({ kind: 'error', message: 'Could not clear local storage.' });
    } finally {
      setIsClearingAll(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close saved reports drawer"
        onClick={() => {
          if (isClearingAll) return;
          onClose();
        }}
        className="fixed inset-0 bg-[#0c0a09]/30 backdrop-blur-[2px] transition-opacity cursor-pointer"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-reports-drawer-title"
        className="relative z-10 flex h-full w-full max-w-[440px] flex-col border-l border-[#e7e5e4] bg-[#f5f5f5] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#e7e5e4] bg-[#ffffff] px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-[#777169]">
              <History size={14} strokeWidth={1.8} />
              <span className="caption-uppercase">On-Device History</span>
            </div>
            <h2
              id="saved-reports-drawer-title"
              className="display-sm mt-1 text-[#0c0a09]"
            >
              Saved reports{' '}
              <span className="font-mono text-[15px] font-normal text-[#777169]">
                ({reports.length})
              </span>
            </h2>
            <p className="mt-1 text-[13px] leading-[1.45] text-[#777169]">
              Newest first · Stored privately in your browser (IndexedDB)
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close saved reports"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f5f5f5] text-[#292524] transition-colors hover:border-[#292524] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Transient Status Banner */}
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`mx-5 mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] ${
              notice.kind === 'error'
                ? 'border-[#dc2626]/30 bg-[#ffffff] text-[#dc2626]'
                : 'border-[#e7e5e4] bg-[#ffffff] text-[#292524]'
            }`}
          >
            {notice.kind === 'error' ? (
              <AlertTriangle size={14} className="shrink-0" />
            ) : (
              <Check size={14} className="shrink-0 text-[#16a34a]" />
            )}
            <span className="truncate">{notice.message}</span>
          </div>
        )}

        {/* Reports List */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-[#e7e5e4] bg-[#ffffff] px-6 py-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#f0efed] text-[#292524]">
                <FileText size={18} strokeWidth={1.6} />
              </div>
              <h3 className="mt-4 font-serif text-[22px] font-light text-[#0c0a09]">
                No saved reports yet
              </h3>
              <p className="mx-auto mt-2 max-w-[280px] text-[14px] leading-[1.55] text-[#777169]">
                Every medical report you analyze is saved locally on this device so you can reopen
                findings instantly with zero cloud retention.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] cursor-pointer"
              >
                Analyze a Report
              </button>
            </div>
          ) : (
            <ul className="space-y-3" aria-label="Saved medical reports">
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
                        className="min-w-0 flex-1 text-left focus:outline-none cursor-pointer"
                        aria-current={isActive ? 'true' : undefined}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-[#777169]">
                            {report.reportDate}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none ${getRiskBadgeClass(
                              report.riskLevel
                            )}`}
                          >
                            {report.riskLevel}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center rounded-full bg-[#292524] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#ffffff]">
                              Active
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

                        <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-[#777169]">
                          <span className="rounded-full bg-[#f0efed] px-2.5 py-0.5 font-mono text-[#292524]">
                            Risk {report.riskScore}/100
                          </span>
                          {report.biomarkers?.length > 0 && (
                            <span className="font-mono text-[11px]">
                              {report.biomarkers.length} biomarker
                              {report.biomarkers.length === 1 ? '' : 's'}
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
                        aria-label={`Delete saved report ${report.fileName}`}
                        title="Delete report"
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                          isConfirming
                            ? 'border-[#dc2626]/40 bg-[#dc2626]/10 text-[#dc2626]'
                            : 'border-transparent text-[#777169] hover:border-[#e7e5e4] hover:bg-[#f0efed] hover:text-[#292524]'
                        }`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {isConfirming && (
                      <div className="flex items-center justify-between gap-3 border-t border-[#e7e5e4] bg-[#fafafa] px-4 py-2.5 rounded-b-2xl">
                        <span className="text-[12px] text-[#4e4e4e]">
                          Delete report &amp; its chat?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 text-[12px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:opacity-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleConfirmDeleteSingle(report)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#292524] px-3 py-1 text-[12px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:opacity-50 cursor-pointer"
                          >
                            {isDeleting && <Loader2 size={11} className="animate-spin" />}
                            <span>Delete</span>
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
        <div className="border-t border-[#e7e5e4] bg-[#ffffff] px-5 py-4">
          <div className="flex items-center gap-2 text-[12px] text-[#777169]">
            <ShieldCheck size={14} className="shrink-0 text-[#292524]" />
            <span>Zero cloud retention. Data stays strictly inside this browser.</span>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              disabled={isExporting || reports.length === 0}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setIsClearConfirmOpen(true)}
              disabled={isClearingAll || reports.length === 0}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#292524] bg-[#292524] px-4 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:cursor-not-allowed disabled:border-[#e7e5e4] disabled:bg-[#f0efed] disabled:text-[#a8a29e] cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Clear Local Data</span>
            </button>
          </div>
        </div>

        {/* In-Drawer Editorial Confirmation Dialog for Clear All */}
        {isClearConfirmOpen && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-local-data-title"
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0a09]/35 p-5 backdrop-blur-[1px]"
          >
            <div className="w-full max-w-[360px] rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 shadow-xl">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0efed] text-[#dc2626]">
                <AlertTriangle size={18} />
              </div>
              <h3
                id="clear-local-data-title"
                className="mt-4 font-serif text-[22px] font-light text-[#0c0a09]"
              >
                Clear all local data?
              </h3>
              <p className="mt-2 text-[14px] leading-[1.55] text-[#4e4e4e]">
                This permanently deletes{' '}
                <strong className="font-medium text-[#0c0a09]">
                  {reports.length} saved report{reports.length === 1 ? '' : 's'}
                </strong>
                , all report chat histories, and cached voice audio clips stored in this browser.
                This cannot be undone.
              </p>

              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={() => setIsClearConfirmOpen(false)}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={() => void handleConfirmClearAll()}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#292524] px-4 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#dc2626] disabled:opacity-50 cursor-pointer"
                >
                  {isClearingAll && <Loader2 size={13} className="animate-spin" />}
                  <span>Delete All Data</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
