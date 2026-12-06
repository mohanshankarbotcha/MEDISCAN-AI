'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Square,
  RotateCcw,
  Sparkles,
  X,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AnalysisResponse, ChatMessage } from '@/lib/api/mediscan';
import { parseBiomarkers } from '@/lib/biomarkers';

export interface ReportGeminiChatProps {
  result: AnalysisResponse;
  messages: ChatMessage[];
  input: string;
  isStreaming: boolean;
  error: string | null;
  onInputChange: (val: string) => void;
  onSendMessage: (text?: string) => void;
  onStopStreaming?: () => void;
  onClearChat?: () => void;
  mode: 'inline' | 'drawer';
  onCloseDrawer?: () => void;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0c0a09]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#f0efed] px-1.5 py-0.5 font-mono text-[12px] text-[#0c0a09]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantText({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-[15px] leading-[1.6] text-[#292524]">
      {blocks.map((block, bIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trimEnd())
          .filter((l) => l.trim().length > 0);
        if (lines.length === 0) return null;

        const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l.trim()));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="list-disc space-y-1.5 pl-4 marker:text-[#777169]">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineFormatting(line.trim().replace(/^[-*•]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="whitespace-pre-wrap">
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderInlineFormatting(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function ReportGeminiChat({
  result,
  messages,
  input,
  isStreaming,
  error,
  onInputChange,
  onSendMessage,
  onStopStreaming,
  onClearChat,
  mode,
  onCloseDrawer,
}: ReportGeminiChatProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const isUserNearBottomRef = useRef(true);
  const prevMessageCountRef = useRef(messages.length);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const parsedMetrics = useMemo(
    () => parseBiomarkers(result.extracted_metrics),
    [result.extracted_metrics]
  );

  const flaggedMetrics = useMemo(
    () => parsedMetrics.filter((m) => m.status !== 'normal'),
    [parsedMetrics]
  );

  const suggestedChips = useMemo(() => {
    const chips: string[] = [];
    const primaryFocus = (result.detected_condition || 'these findings').trim();

    if (flaggedMetrics.length > 0) {
      const first = flaggedMetrics[0];
      chips.push(
        `Why is my ${first.name} (${first.measuredDisplay}) flagged outside ${first.referenceText}?`
      );
    } else if (parsedMetrics.length > 0) {
      const first = parsedMetrics[0];
      chips.push(`Explain my ${first.name} (${first.measuredDisplay}) result in plain terms.`);
    }

    if (flaggedMetrics.length > 1) {
      const second = flaggedMetrics[1];
      chips.push(
        `How do ${flaggedMetrics[0].name} and ${second.name} connect to ${primaryFocus}?`
      );
    } else {
      chips.push(`What does "${primaryFocus}" mean for my day-to-day health?`);
    }

    const firstDoctorQuestion = result.doctor_questions?.find(
      (q) => typeof q === 'string' && q.trim().length > 0
    );
    if (firstDoctorQuestion && firstDoctorQuestion.trim().length <= 92) {
      chips.push(firstDoctorQuestion.trim());
    } else {
      chips.push('What follow-up tests or questions should I discuss with my doctor?');
    }

    chips.push(
      `What lifestyle or dietary steps are safe while addressing a ${result.risk_score}/100 risk score?`
    );

    const unique: string[] = [];
    for (const c of chips) {
      if (!unique.includes(c)) unique.push(c);
      if (unique.length >= 4) break;
    }
    return unique;
  }, [
    flaggedMetrics,
    parsedMetrics,
    result.detected_condition,
    result.doctor_questions,
    result.risk_score,
  ]);

  // Auto-collapse starter suggestions whenever chat transitions to active messages
  useEffect(() => {
    if (messages.length > 0) {
      setShowSuggestions(false);
    }
  }, [messages.length]);

  // Track whether user scrolled up manually so streaming doesn't trap upward scroll
  const handleTranscriptScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    isUserNearBottomRef.current = distanceFromBottom < 80;
  };

  // Smart auto-scroll on new messages and streaming token updates
  useEffect(() => {
    const countChanged = messages.length !== prevMessageCountRef.current;
    prevMessageCountRef.current = messages.length;

    if (countChanged) {
      isUserNearBottomRef.current = true;
    }

    if (messages.length > 0 && isUserNearBottomRef.current) {
      bottomAnchorRef.current?.scrollIntoView({
        behavior: isStreaming ? 'auto' : 'smooth',
        block: 'end',
      });
    }
  }, [messages, isStreaming]);

  const sendAndCollapse = (text?: string) => {
    setShowSuggestions(false);
    isUserNearBottomRef.current = true;
    onSendMessage(text);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming || !input.trim()) return;
    sendAndCollapse();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && input.trim()) {
        sendAndCollapse();
      }
    }
  };

  const statusTone =
    result.condition_level === 'High'
      ? 'border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626]'
      : result.condition_level === 'Medium'
      ? 'border-[#d97706]/30 bg-[#d97706]/10 text-[#d97706]'
      : 'border-[#16a34a]/30 bg-[#16a34a]/10 text-[#16a34a]';

  const isDrawer = mode === 'drawer';
  const hasMessages = messages.length > 0;

  return (
    <div
      data-testid={isDrawer ? 'report-chat-drawer' : 'report-chat-inline'}
      className={
        isDrawer
          ? 'no-print flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#e7e5e4] bg-[#ffffff] shadow-[0_12px_36px_rgba(12,10,9,0.10)]'
          : 'mt-8 flex flex-col overflow-hidden rounded-2xl border border-[#e7e5e4] bg-[#ffffff]'
      }
    >
      {/* Zone 1 — Compact Sticky Header */}
      <div
        className={`shrink-0 border-b border-[#e7e5e4] bg-[#ffffff] px-5 ${
          hasMessages ? 'py-2.5' : 'py-3.5'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="caption-uppercase text-[#777169]">
            GEMINI REPORT ASSISTANT · STREAMING
          </span>

          <div className="flex shrink-0 items-center gap-2 no-print">
            {hasMessages && onClearChat && (
              <button
                type="button"
                onClick={() => {
                  setShowSuggestions(false);
                  onClearChat();
                }}
                disabled={isStreaming}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 py-1 font-mono text-[11px] text-[#777169] transition-colors hover:border-[#d6d3d1] hover:text-[#0c0a09] disabled:opacity-50 cursor-pointer"
                title="Clear conversation"
              >
                <RotateCcw size={12} />
                <span>Clear</span>
              </button>
            )}
            {isDrawer && onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Close Gemini Assistant drawer"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#ffffff] text-[#777169] transition-colors hover:border-[#d6d3d1] hover:text-[#0c0a09] cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Second row: Title + concise inline risk/flagged pill */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-[22px] font-light leading-[1.2] tracking-tight text-[#0c0a09]">
            Ask about your <em className="font-light italic">clinical report.</em>
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${statusTone}`}
            >
              {result.risk_score}/100 · {result.condition_level}
            </span>
            {flaggedMetrics.length > 0 && (
              <span className="rounded-full border border-[#e7e5e4] bg-[#fafafa] px-2.5 py-0.5 font-mono text-[11px] text-[#777169]">
                {flaggedMetrics.length} Flagged
              </span>
            )}
          </div>
        </div>

        {/* Condition pill shown only in empty state; removed when chat is active to save ~64px */}
        {!hasMessages && (
          <div className="mt-2">
            <span className="inline-block max-w-full truncate rounded-full bg-[#f0efed] px-2.5 py-0.5 font-mono text-[11px] text-[#292524]">
              {result.detected_condition}
            </span>
          </div>
        )}
      </div>

      {/* Zone 2 — Primary Scrollable Message Feed (65-75% viewport budget) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleTranscriptScroll}
        className={
          isDrawer
            ? 'flex-1 min-h-0 space-y-4 overflow-y-auto bg-[#fafafa]/60 px-5 py-4'
            : 'min-h-[380px] max-h-[540px] flex-1 space-y-4 overflow-y-auto bg-[#fafafa]/60 px-5 py-4'
        }
      >
        {!hasMessages ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-[#e7e5e4] bg-[#ffffff]/80 px-5 py-5 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#f0efed] text-[#0c0a09]">
                <Sparkles size={16} strokeWidth={1.6} />
              </div>
              <p className="mt-3 text-[15px] font-medium text-[#0c0a09]">
                Grounded in your scrubbed report
              </p>
              <p className="mx-auto mt-1 max-w-md text-[14px] leading-relaxed text-[#777169]">
                Ask about any measured biomarker, reference range, risk driver, or follow-up step.
                Select a starter prompt below or type your own question.
              </p>
              {parsedMetrics.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {parsedMetrics.slice(0, 4).map((m) => (
                    <span
                      key={m.name}
                      className="rounded-full border border-[#e7e5e4] bg-[#ffffff] px-2.5 py-0.5 font-mono text-[11px] text-[#4e4e4e]"
                    >
                      {m.name}: {m.measuredDisplay}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 4 Suggested Questions stacked cleanly inside scrollable feed when empty */}
            <div className="no-print">
              <p className="caption-uppercase mb-2.5 text-[10px] text-[#777169]">
                SUGGESTED REPORT QUESTIONS
              </p>
              <div className="flex flex-col gap-2">
                {suggestedChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => sendAndCollapse(chip)}
                    className="w-full rounded-xl border border-[#e7e5e4] bg-[#ffffff] px-4 py-2.5 text-left text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] hover:bg-[#f0efed]/50 disabled:opacity-50 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === messages.length - 1;
              const showStreamingCursor = isLastAssistant && isStreaming;

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={
                      isUser
                        ? 'ml-8 rounded-2xl rounded-br-sm bg-[#292524] px-4 py-2.5 text-[15px] leading-relaxed text-[#ffffff]'
                        : 'mr-4 rounded-2xl rounded-bl-sm border border-[#e7e5e4] bg-[#ffffff] px-4 py-3.5 text-[15px] leading-[1.6] text-[#292524]'
                    }
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : msg.content ? (
                      <div>
                        <FormattedAssistantText content={msg.content} />
                        {showStreamingCursor && (
                          <span className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] text-[#777169]">
                            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#292524]" />
                            Streaming…
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2 font-mono text-[12px] text-[#777169]">
                        <Loader2 size={13} className="animate-spin" />
                        <span>Reading report context…</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomAnchorRef} className="h-px w-full" />
          </>
        )}
      </div>

      {/* Collapsible Suggested Questions Bar (Active Chat State) */}
      {hasMessages && (
        <div className="shrink-0 border-t border-[#f0efed] bg-[#ffffff] px-4 py-1.5 no-print">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowSuggestions((prev) => !prev)}
              aria-expanded={showSuggestions}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f0efed] px-3 py-1 text-xs font-medium text-[#292524] transition-colors hover:bg-[#e7e5e4] cursor-pointer"
            >
              <span>Suggested questions</span>
              {showSuggestions ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>

          {showSuggestions && (
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {suggestedChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => sendAndCollapse(chip)}
                  className="shrink-0 whitespace-nowrap rounded-full border border-[#d6d3d1] bg-[#fafafa] px-3 py-1 text-[12px] font-medium text-[#292524] transition-colors hover:border-[#292524] hover:bg-[#f0efed] disabled:opacity-50 cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Error Notice */}
      {error && (
        <div
          role="alert"
          className="mx-4 mt-2 shrink-0 flex items-start gap-2 rounded-lg border border-[#dc2626]/30 bg-[#dc2626]/[0.05] px-3 py-2 text-[13px] text-[#dc2626]"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Zone 3 — Fixed Footer Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-[#e7e5e4] bg-[#ffffff] px-4 py-3 no-print"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            maxLength={2000}
            placeholder="Ask a follow-up question about your lab values..."
            aria-label="Ask a follow-up question about your lab report"
            className="h-10 flex-1 rounded-full border border-[#d6d3d1] bg-[#ffffff] px-4 text-[15px] text-[#0c0a09] placeholder:text-[#a8a29e] focus:border-[#292524] focus:outline-none disabled:bg-[#fafafa]"
          />

          {isStreaming && onStopStreaming ? (
            <button
              type="button"
              onClick={onStopStreaming}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#d6d3d1] bg-[#f0efed] px-5 text-[14px] font-medium text-[#0c0a09] transition-colors hover:bg-[#e7e5e4] cursor-pointer"
            >
              <Square size={12} className="fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={isStreaming || !input.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#292524] px-5 text-[14px] font-medium leading-none text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:opacity-50 cursor-pointer"
            >
              <span>Ask</span>
              <Send size={13} />
            </button>
          )}
        </div>
        <p className="mt-1.5 font-mono text-[11px] text-[#777169]">
          Grounded in PII-scrubbed report data · Educational guidance only, not a diagnosis.
        </p>
      </form>
    </div>
  );
}
