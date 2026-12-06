'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Info } from 'lucide-react';
import type { AnalysisResponse, ChatMessage } from '@/lib/api/mediscan';
import { parseBiomarkers } from '@/lib/biomarkers';
import { BiomarkerRangeBar } from './BiomarkerRangeBar';
import { StructuredDataViewer } from './StructuredDataViewer';
import { ReportGeminiChat } from './ReportGeminiChat';

interface ResultsDashboardProps {
  result: AnalysisResponse;
  chatMessages: ChatMessage[];
  chatInput: string;
  isChatStreaming: boolean;
  chatError: string | null;
  onChatInputChange: (val: string) => void;
  onSendChatMessage: (text?: string) => void;
  onStopChatStreaming: () => void;
  onClearChat: () => void;
}

type BiomarkerFilter = 'all' | 'flagged' | 'normal';

export function ResultsDashboard({
  result,
  chatMessages,
  chatInput,
  isChatStreaming,
  chatError,
  onChatInputChange,
  onSendChatMessage,
  onStopChatStreaming,
  onClearChat,
}: ResultsDashboardProps) {
  const [filter, setFilter] = useState<BiomarkerFilter>('all');
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const parsedMetrics = useMemo(
    () => parseBiomarkers(result.extracted_metrics),
    [result.extracted_metrics]
  );

  const flaggedCount = useMemo(
    () => parsedMetrics.filter((m) => m.status !== 'normal').length,
    [parsedMetrics]
  );

  const filteredMetrics = useMemo(() => {
    if (filter === 'flagged') return parsedMetrics.filter((m) => m.status !== 'normal');
    if (filter === 'normal') return parsedMetrics.filter((m) => m.status === 'normal');
    return parsedMetrics;
  }, [parsedMetrics, filter]);

  const riskBadgeStyle =
    result.condition_level === 'High'
      ? 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]'
      : result.condition_level === 'Medium'
      ? 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]'
      : 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]';

  const piiCount =
    result.pii_redacted_count ?? result.scrub_report?.totalRedactions ?? 0;

  const questions = result.doctor_questions || [];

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

  return (
    <section id="results" className="relative z-10 border-t border-hairline bg-canvas-soft/75 py-16 sm:py-24">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="caption-uppercase text-muted">GENERATED HEALTH INSIGHTS</span>
            <h2 className="display-lg mt-2 text-ink">
              Clinical findings &amp; <em className="font-light italic">biomarker profile.</em>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-surface-strong px-3.5 py-1.5 font-mono text-[12px] text-ink">
              {result.report_type || 'Medical Report'}
            </span>
            {result.processing_time_ms && (
              <span className="rounded-full border border-hairline bg-surface-card px-3.5 py-1.5 font-mono text-[12px] text-muted">
                {(result.processing_time_ms / 1000).toFixed(2)}s
              </span>
            )}
          </div>
        </div>

        {/* 1. Top 4-Column Metric Strip */}
        <div className="grid grid-cols-1 divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-white/94 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="p-6">
            <p className="caption-uppercase text-muted">DETECTED PRIMARY FOCUS</p>
            <p className="display-sm mt-2 text-ink">{result.detected_condition}</p>
          </div>

          <div className="p-6">
            <p className="caption-uppercase text-muted">OUT-OF-RANGE BIOMARKERS</p>
            <p className="display-sm mt-2 text-ink">
              {flaggedCount} of {parsedMetrics.length}{' '}
              <span className="text-muted">Flagged</span>
            </p>
          </div>

          <div className="p-6">
            <p className="caption-uppercase text-muted">RISK STRATIFICATION</p>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span className="display-sm text-ink">{result.risk_score}/100</span>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[12px] font-medium ${riskBadgeStyle}`}
              >
                {result.condition_level}
              </span>
            </div>
          </div>

          <div className="p-6">
            <p className="caption-uppercase text-muted">PII SCRUBBED</p>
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
              <p className="caption-uppercase text-muted">BIOMARKER RANGE VISUALIZER</p>
              <h3 className="title-md mt-1 text-ink">
                Extracted laboratory values against reference bounds
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${parsedMetrics.length})` },
                  { id: 'flagged', label: `Flagged (${flaggedCount})` },
                  {
                    id: 'normal',
                    label: `In Range (${parsedMetrics.length - flaggedCount})`,
                  },
                ] as { id: BiomarkerFilter; label: string }[]
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    filter === pill.id
                      ? 'bg-primary text-on-primary'
                      : 'border border-hairline text-body hover:text-ink'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {filteredMetrics.length > 0 ? (
            <div className="mt-2 divide-y divide-hairline-soft">
              {filteredMetrics.map((metric) => (
                <BiomarkerRangeBar key={metric.name} metric={metric} />
              ))}
            </div>
          ) : (
            <p className="body-sm py-8 text-center text-muted">
              No biomarkers match this filter.
            </p>
          )}
        </div>

        {/* 3. 2x2 Clinical Insights Grid */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Card 1: Plain-Language Clinical Explanation */}
          <div className="editorial-card p-6 sm:p-8">
            <span className="caption-uppercase text-muted">CLINICAL EXPLANATION</span>
            <h3 className="title-md mt-2 text-ink">What these findings indicate</h3>
            <p className="body-md mt-3 text-body">{result.clinical_explanation}</p>
            {result.detection_reasoning && (
              <div className="mt-4 border-t border-hairline-soft pt-4">
                <p className="caption-uppercase text-muted">DETECTION REASONING</p>
                <p className="body-sm mt-1.5 text-muted">{result.detection_reasoning}</p>
              </div>
            )}
          </div>

          {/* Card 2: Recommended Next Steps & Specialist Routing */}
          <div className="editorial-card p-6 sm:p-8">
            <span className="caption-uppercase text-muted">NEXT STEPS &amp; SPECIALIST</span>
            <h3 className="title-md mt-2 text-ink">Recommended guidance</h3>
            <p className="body-md mt-3 text-body">{result.recommended_guidance}</p>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-hairline-soft pt-4">
              <span className="rounded-full bg-surface-strong px-3 py-1 font-mono text-[12px] text-ink">
                Urgency: {result.condition_level}
              </span>
              <span className="rounded-full bg-surface-strong px-3 py-1 font-mono text-[12px] text-ink">
                Risk Score: {result.risk_score}/100
              </span>
            </div>
          </div>

          {/* Card 3: Questions to Ask Your Doctor */}
          <div className="editorial-card p-6 sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="caption-uppercase text-muted">CONSULTATION PREP</span>
                <h3 className="title-md mt-2 text-ink">Questions to ask your doctor</h3>
              </div>
              {questions.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyQuestions}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-mono text-[12px] text-ink hover:border-hairline-strong cursor-pointer no-print"
                >
                  {copiedQuestions ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedQuestions ? 'Copied' : 'Copy'}</span>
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
                <h3 className="title-md mt-2 text-ink">Estimated follow-up cost</h3>
              </div>
              <span className="rounded-full bg-surface-strong px-2.5 py-1 font-mono text-[11px] text-muted">
                INR (₹)
              </span>
            </div>

            <p className="body-md mt-3 text-body">{result.estimated_cost}</p>

            {result.cost_breakdown && (
              <div className="mt-4 divide-y divide-hairline-soft border-t border-hairline-soft pt-2">
                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-muted">Specialist consultation</span>
                  <span className="font-mono font-medium text-ink">
                    {result.cost_breakdown.consultation}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-muted">Confirmatory lab tests</span>
                  <span className="font-mono font-medium text-ink">
                    {result.cost_breakdown.confirmatory_tests}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-muted">Initial medication / follow-up</span>
                  <span className="font-mono font-medium text-ink">
                    {result.cost_breakdown.follow_up_care}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 4. Interactive Gemini Report Assistant (Inline) */}
        <ReportGeminiChat
          result={result}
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
        <StructuredDataViewer result={result} />

        {/* 6. Mandatory Medical Disclaimer Banner */}
        <div className="mt-10 flex items-start gap-3 rounded-xl border border-hairline bg-surface-strong px-5 py-4">
          <Info size={18} className="mt-0.5 shrink-0 text-body-strong" />
          <p className="body-sm text-body-strong">
            <strong>Decision-Support Aid Only:</strong> MediScan AI translates medical
            report terminology for educational understanding and does not provide a
            medical diagnosis. Always review findings with a qualified physician.
          </p>
        </div>
      </div>
    </section>
  );
}
