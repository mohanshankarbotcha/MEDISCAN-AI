'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  fetchFeedback,
  submitFeedback,
  type FeedbackEntry,
  type FeedbackListResponse,
  type FeedbackSummary,
} from '@/lib/api/mediscan';
import {
  resolveLanguage,
  resolveLanguageCode,
  type SupportedLanguageCode,
} from '@/lib/config/languages';

export interface FeedbackWidgetProps {
  /** Currently active language code for the analyzed report. */
  activeLanguage?: SupportedLanguageCode;
  /** Report type label (e.g. "Complete Blood Count") to attach to submitted feedback. */
  reportType?: string;
  /** Optional fileId of the currently inspected report. */
  fileId?: string;
  className?: string;
}

type RatingField = 'clarity' | 'translationAccuracy' | 'trust';

const RATING_CRITERIA: ReadonlyArray<{
  key: RatingField;
  label: string;
  lowHint: string;
  highHint: string;
}> = [
  {
    key: 'clarity',
    label: 'Clinical Clarity',
    lowHint: '1 = Hard to follow',
    highHint: '5 = Crystal clear',
  },
  {
    key: 'translationAccuracy',
    label: 'Translation Accuracy',
    lowHint: '1 = Unnatural / inaccurate',
    highHint: '5 = Accurate & natural',
  },
  {
    key: 'trust',
    label: 'Safety & Trust',
    lowHint: '1 = Low confidence',
    highHint: '5 = High confidence',
  },
];

function formatAverage(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1)} / 5`;
}

function formatEntryDate(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FeedbackWidget({
  activeLanguage = 'en',
  reportType,
  fileId,
  className = '',
}: FeedbackWidgetProps) {
  const normalizedLang = resolveLanguageCode(activeLanguage);
  const languageInfo = resolveLanguage(normalizedLang);

  const [ratings, setRatings] = useState<Record<RatingField, number>>({
    clarity: 0,
    translationAccuracy: 0,
    trust: 0,
  });
  const [comment, setComment] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedEntry, setSubmittedEntry] = useState<FeedbackEntry | null>(null);

  const [summaryData, setSummaryData] = useState<FeedbackListResponse | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    setIsLoadingSummary(true);
    setLoadError(null);
    try {
      const response = await fetchFeedback();
      setSummaryData(response);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to load community feedback summary.';
      setLoadError(message);
    } finally {
      setIsLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  // Reset confirmation banner when the user switches report or language so they can rate the new view
  useEffect(() => {
    setSubmittedEntry(null);
    setSubmitError(null);
  }, [normalizedLang, fileId]);

  const allRated =
    ratings.clarity >= 1 &&
    ratings.translationAccuracy >= 1 &&
    ratings.trust >= 1;

  const handleRatingSelect = (field: RatingField, value: number) => {
    setRatings((prev) => ({ ...prev, [field]: value }));
    if (submitError) setSubmitError(null);
  };

  const handleResetForm = () => {
    setRatings({ clarity: 0, translationAccuracy: 0, trust: 0 });
    setComment('');
    setSubmittedEntry(null);
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allRated || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await submitFeedback({
        clarity: ratings.clarity,
        translationAccuracy: ratings.translationAccuracy,
        trust: ratings.trust,
        language: normalizedLang,
        comment: comment.trim() ? comment.trim() : undefined,
        reportType: reportType || undefined,
        fileId: fileId || undefined,
      });

      setSubmittedEntry(res.entry);
      setRatings({ clarity: 0, translationAccuracy: 0, trust: 0 });
      setComment('');

      setSummaryData((prev) => ({
        success: true,
        summary: res.summary,
        entries: [
          res.entry,
          ...(prev?.entries ?? []).filter((item) => item.id !== res.entry.id),
        ],
      }));
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to submit feedback. Please try again.';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const summary: FeedbackSummary | undefined = summaryData?.summary;
  const entries: FeedbackEntry[] = summaryData?.entries ?? [];
  const languageBreakdown = Object.entries(summary?.byLanguage ?? {});

  return (
    <div className={`mt-12 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 ${className}`}>
      {/* Left Column: Post-Analysis Feedback Form */}
      <div className="editorial-card p-6 sm:p-8 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f0efed] pb-4">
          <div>
            <span className="caption-uppercase text-muted">POST-ANALYSIS FEEDBACK LOOP</span>
            <h3 className="title-md mt-1.5 text-ink">
              Rate report clarity, translation &amp; trust
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#f0efed] px-3 py-1 font-mono text-[11px] text-[#292524]">
              {languageInfo.nativeLabel} · {languageInfo.code.toUpperCase()}
            </span>
            {reportType && (
              <span className="rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 font-mono text-[11px] text-[#777169]">
                {reportType}
              </span>
            )}
          </div>
        </div>

        {submittedEntry ? (
          <div className="mt-6 rounded-xl border border-[#16a34a]/30 bg-[#16a34a]/5 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#16a34a]" />
              <div className="min-w-0 flex-1">
                <p className="title-sm text-[#0c0a09]">Thank you — feedback recorded</p>
                <p className="body-sm mt-1 text-[#4e4e4e]">
                  Saved for <strong className="font-medium text-[#0c0a09]">{languageInfo.nativeLabel}</strong>:{' '}
                  Clarity {submittedEntry.clarity}/5 · Translation {submittedEntry.translationAccuracy}/5 · Trust{' '}
                  {submittedEntry.trust}/5.
                </p>
                {submittedEntry.comment && (
                  <p className="mt-2 rounded-lg border border-[#e7e5e4] bg-[#ffffff] px-3 py-2 text-[13px] text-[#292524]">
                    “{submittedEntry.comment}”
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-4 py-1.5 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#d6d3d1] hover:bg-[#f0efed] cursor-pointer"
                >
                  <MessageSquarePlus size={14} />
                  <span>Submit another rating</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {RATING_CRITERIA.map((criterion) => {
              const selected = ratings[criterion.key];
              return (
                <div
                  key={criterion.key}
                  className="rounded-xl border border-[#e7e5e4] bg-[#f5f5f5]/45 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-medium text-[#0c0a09]">
                      {criterion.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#777169]">
                      {selected > 0 ? `${selected} / 5 selected` : 'Select 1–5'}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {[1, 2, 3, 4, 5].map((score) => {
                      const isActive = selected === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          aria-label={`${criterion.label} ${score} out of 5`}
                          aria-pressed={isActive}
                          onClick={() => handleRatingSelect(criterion.key, score)}
                          className={`flex h-9 w-11 items-center justify-center rounded-full border font-mono text-[13px] font-medium transition-colors cursor-pointer ${
                            isActive
                              ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                              : 'border-[#e7e5e4] bg-[#ffffff] text-[#292524] hover:border-[#d6d3d1] hover:bg-[#f0efed]'
                          }`}
                        >
                          {score}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#777169]">
                    <span>{criterion.lowHint}</span>
                    <span>{criterion.highHint}</span>
                  </div>
                </div>
              );
            })}

            <div>
              <label
                htmlFor="mediscan-feedback-comment"
                className="block text-[13px] font-medium text-[#292524]"
              >
                Optional notes for evaluators{' '}
                <span className="font-normal text-[#777169]">(medical terms, phrasing, UX)</span>
              </label>
              <textarea
                id="mediscan-feedback-comment"
                rows={3}
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={`Share any observations about the ${languageInfo.name} explanation or terminology…`}
                className="mt-2 w-full rounded-xl border border-[#e7e5e4] bg-[#ffffff] px-3.5 py-2.5 text-[14px] text-[#0c0a09] placeholder:text-[#a8a29e] focus:border-[#292524] focus:outline-none"
              />
            </div>

            {submitError && (
              <div className="flex items-start gap-2 rounded-xl border border-[#dc2626]/30 bg-[#dc2626]/5 px-3.5 py-2.5 text-[13px] text-[#dc2626]">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[12px] text-[#777169]">
                Ratings are stored without patient PII for quality auditing.
              </p>
              <button
                type="submit"
                disabled={!allRated || isSubmitting}
                className="inline-flex items-center gap-2 rounded-full bg-[#292524] px-5 py-2.5 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Submitting…</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Submit feedback</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Right Column: Aggregate & Recent Feedback Summary */}
      <div className="editorial-card p-6 sm:p-8 lg:col-span-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#f0efed] pb-4">
          <div>
            <span className="caption-uppercase text-muted">MEASURED USER FEEDBACK</span>
            <h4 className="title-md mt-1 text-ink">Aggregate &amp; recent ratings</h4>
          </div>
          <button
            type="button"
            onClick={() => void loadFeedback()}
            disabled={isLoadingSummary}
            aria-label="Refresh feedback summary"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#ffffff] text-[#292524] transition-colors hover:bg-[#f0efed] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={13} className={isLoadingSummary ? 'animate-spin' : ''} />
          </button>
        </div>

        {isLoadingSummary && !summaryData && (
          <div className="py-10 text-center">
            <Loader2 size={18} className="mx-auto animate-spin text-[#777169]" />
            <p className="body-sm mt-2 text-muted">Loading feedback summary…</p>
          </div>
        )}

        {!isLoadingSummary && loadError && !summaryData && (
          <div className="mt-5 rounded-xl border border-[#dc2626]/30 bg-[#dc2626]/5 p-4">
            <p className="text-[13px] font-medium text-[#dc2626]">
              Could not load feedback summary
            </p>
            <p className="mt-1 text-[12px] text-[#4e4e4e]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadFeedback()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 text-[12px] font-medium text-[#292524] hover:bg-[#f0efed] cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {summaryData && (
          <div className="mt-5 space-y-5">
            {/* Average Metrics Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#e7e5e4] bg-[#f5f5f5]/50 p-3.5">
                <p className="caption-uppercase text-muted">RESPONSES</p>
                <p className="display-sm mt-1 text-ink">{summary?.totalCount ?? 0}</p>
              </div>
              <div className="rounded-xl border border-[#e7e5e4] bg-[#f5f5f5]/50 p-3.5">
                <p className="caption-uppercase text-muted">AVG CLARITY</p>
                <p className="display-sm mt-1 text-ink">
                  {formatAverage(summary?.avgClarity)}
                </p>
              </div>
              <div className="rounded-xl border border-[#e7e5e4] bg-[#f5f5f5]/50 p-3.5">
                <p className="caption-uppercase text-muted">TRANSLATION</p>
                <p className="display-sm mt-1 text-ink">
                  {formatAverage(summary?.avgTranslationAccuracy)}
                </p>
              </div>
              <div className="rounded-xl border border-[#e7e5e4] bg-[#f5f5f5]/50 p-3.5">
                <p className="caption-uppercase text-muted">AVG TRUST</p>
                <p className="display-sm mt-1 text-ink">
                  {formatAverage(summary?.avgTrust)}
                </p>
              </div>
            </div>

            {/* Per-Language Breakdown */}
            {languageBreakdown.length > 0 && (
              <div>
                <p className="caption-uppercase text-muted">BY LANGUAGE</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {languageBreakdown.map(([langCode, stats]) => {
                    const langMeta = resolveLanguage(langCode);
                    return (
                      <span
                        key={langCode}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-2.5 py-1 font-mono text-[11px] text-[#292524]"
                      >
                        <span>{langMeta.nativeLabel}</span>
                        <span className="text-[#777169]">
                          ({stats.count}) · {stats.avgClarity.toFixed(1)}★
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recent Entries */}
            {entries.length === 0 ? (
              <div className="rounded-xl border border-[#e7e5e4] bg-[#f0efed]/60 px-4 py-6 text-center">
                <p className="body-sm text-muted">
                  No beta-tester feedback recorded yet. Submit the first rating on the left.
                </p>
              </div>
            ) : (
              <div>
                <p className="caption-uppercase text-muted">RECENT SUBMISSIONS</p>
                <ul className="mt-2.5 divide-y divide-[#f0efed]">
                  {entries.slice(0, 4).map((entry) => {
                    const entryLang = resolveLanguage(entry.language);
                    return (
                      <li key={entry.id} className="py-3 first:pt-1 last:pb-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full bg-[#f0efed] px-2 py-0.5 font-mono text-[11px] text-[#292524]">
                              {entryLang.nativeLabel}
                            </span>
                            {entry.reportType && (
                              <span className="font-mono text-[11px] text-[#777169]">
                                {entry.reportType}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[#777169]">
                            {formatEntryDate(entry.createdAt || entry.timestamp)}
                          </span>
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] text-[#292524]">
                          Clarity {entry.clarity}/5 · Translation {entry.translationAccuracy}/5 · Trust{' '}
                          {entry.trust}/5
                        </p>
                        {entry.comment && (
                          <p className="mt-1 text-[13px] leading-snug text-[#4e4e4e]">
                            “{entry.comment}”
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
