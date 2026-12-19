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
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AnalysisResponse, ChatMessage } from '@/lib/api/mediscan';
import { getChatMessages, saveChatMessage } from '@/lib/reportStore';
import { useGeminiVoice } from '@/hooks/useGeminiVoice';
import { parseBiomarkers } from '@/lib/biomarkers';
import {
  formatUiPrompt,
  getUiLabels,
  resolveLanguage,
  resolveLanguageCode,
  type SupportedLanguageCode,
} from '@/lib/config/languages';
import { getUiStrings } from '@/lib/uiTranslations';

// Module-level deduplication set shared across inline + floating drawer instances
// so simultaneous mounts never persist the same chat message twice to IndexedDB.
const persistedMessageKeys = new Set<string>();

export interface ReportGeminiChatProps {
  result: AnalysisResponse;
  activeLanguage?: SupportedLanguageCode;
  messages: ChatMessage[];
  input: string;
  isStreaming: boolean;
  error: string | null;
  onInputChange: (val: string) => void;
  onSendMessage: (text?: string, options?: { voiceMode?: boolean }) => void;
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
  activeLanguage,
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
  const [voiceMode, setVoiceMode] = useState(false);
  const [hydratedMessages, setHydratedMessages] = useState<ChatMessage[]>([]);

  const voiceModeRef = useRef(voiceMode);
  const isStreamingRef = useRef(isStreaming);
  const wasStreamingRef = useRef(isStreaming);
  const pendingAutoSpeakRef = useRef(false);
  const lastSpokenMessageIdRef = useRef<string | null>(null);
  const sendWithVoiceRef = useRef<(finalText: string) => void>(() => {});
  const hydrationSeqRef = useRef(0);
  const hydratedReportIdRef = useRef<string | null>(null);
  const activeReportIdRef = useRef<string>('');

  voiceModeRef.current = voiceMode;
  isStreamingRef.current = isStreaming;

  const {
    isSupported,
    isListening,
    isSynthesizing,
    isSpeaking,
    activeKey,
    transcript,
    voiceError,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearError: clearVoiceError,
  } = useGeminiVoice();

  const resolvedLang = resolveLanguageCode(activeLanguage ?? result.language);
  const langConfig = resolveLanguage(resolvedLang);
  const labels = getUiLabels(resolvedLang);
  const t = getUiStrings(resolvedLang);
  const reportId = typeof result.fileId === 'string' ? result.fileId.trim() : '';
  activeReportIdRef.current = reportId;

  // Hydrate persisted chat history from Dexie when the active reportId changes
  useEffect(() => {
    const seq = ++hydrationSeqRef.current;

    if (!reportId) {
      hydratedReportIdRef.current = null;
      setHydratedMessages([]);
      return;
    }

    if (hydratedReportIdRef.current !== reportId) {
      hydratedReportIdRef.current = reportId;
      setHydratedMessages([]);
    }

    let cancelled = false;

    void (async () => {
      try {
        const stored = await getChatMessages(reportId);
        if (
          cancelled ||
          hydrationSeqRef.current !== seq ||
          activeReportIdRef.current !== reportId
        ) {
          return;
        }
        const mapped: ChatMessage[] = stored.map((msg, idx) => ({
          id: `stored-${msg.id ?? `${msg.createdAt}-${idx}`}`,
          role: msg.role,
          content: msg.content,
        }));
        setHydratedMessages(mapped);
      } catch {
        // Non-blocking: IndexedDB read failures must never break chat UI
        if (
          !cancelled &&
          hydrationSeqRef.current === seq &&
          activeReportIdRef.current === reportId
        ) {
          setHydratedMessages([]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reportId]);

  // Combine hydrated Dexie history with live parent messages via suffix-prefix overlap merge
  // so neither inline+drawer mounts nor mid-session drawer opens duplicate messages.
  const displayMessages = useMemo(() => {
    if (hydratedMessages.length === 0) return messages;
    if (messages.length === 0) return hydratedMessages;

    // If the parent already passed hydrated messages with stored-* IDs, use parent directly
    if (messages.some((m) => m.id.startsWith('stored-'))) {
      return messages;
    }

    const maxOverlap = Math.min(hydratedMessages.length, messages.length);
    let overlap = 0;
    for (let k = maxOverlap; k >= 1; k -= 1) {
      let matches = true;
      for (let i = 0; i < k; i += 1) {
        const h = hydratedMessages[hydratedMessages.length - k + i];
        const m = messages[i];
        if (!h || !m || h.role !== m.role || h.content.trim() !== m.content.trim()) {
          matches = false;
          break;
        }
      }
      if (matches) {
        overlap = k;
        break;
      }
    }

    return overlap > 0
      ? [...hydratedMessages, ...messages.slice(overlap)]
      : [...hydratedMessages, ...messages];
  }, [hydratedMessages, messages]);

  // Persist new user sends and completed assistant SSE streams to Dexie (deduped across inline + drawer)
  useEffect(() => {
    if (!reportId || messages.length === 0) return;

    const currentReportId = reportId;
    const currentLang = resolvedLang;

    for (let idx = 0; idx < messages.length; idx += 1) {
      const msg = messages[idx];
      if (!msg || !msg.id || msg.id.startsWith('stored-')) continue;

      const trimmedContent = msg.content.trim();
      if (!trimmedContent) continue;

      const isLast = idx === messages.length - 1;
      if (msg.role === 'assistant') {
        // Wait until SSE stream completes with non-empty content and no error on this turn
        if (isLast && (isStreaming || Boolean(error))) continue;
      }

      const persistKey = `${currentReportId}::${msg.id}`;
      if (persistedMessageKeys.has(persistKey)) continue;

      persistedMessageKeys.add(persistKey);
      void saveChatMessage({
        reportId: currentReportId,
        role: msg.role,
        content: msg.content,
        language: currentLang,
      }).catch(() => {
        // Allow retry on transient write failure without disrupting chat UX
        persistedMessageKeys.delete(persistKey);
      });
    }
  }, [messages, isStreaming, error, reportId, resolvedLang]);

  const prevVoiceContextRef = useRef({ lang: resolvedLang, fileId: result.fileId });
  useEffect(() => {
    if (
      prevVoiceContextRef.current.lang !== resolvedLang ||
      prevVoiceContextRef.current.fileId !== result.fileId
    ) {
      prevVoiceContextRef.current = { lang: resolvedLang, fileId: result.fileId };
      pendingAutoSpeakRef.current = false;
      stopListening();
      stopSpeaking();
    }
  }, [resolvedLang, result.fileId, stopListening, stopSpeaking]);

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
        formatUiPrompt(labels.promptFlaggedBiomarker, {
          name: first.name,
          value: first.measuredDisplay,
          ref: first.referenceText,
        })
      );
    } else if (parsedMetrics.length > 0) {
      const first = parsedMetrics[0];
      chips.push(
        formatUiPrompt(labels.promptExplainBiomarker, {
          name: first.name,
          value: first.measuredDisplay,
        })
      );
    }

    if (flaggedMetrics.length > 1) {
      const second = flaggedMetrics[1];
      chips.push(
        formatUiPrompt(labels.promptConnectBiomarkers, {
          first: flaggedMetrics[0].name,
          second: second.name,
          focus: primaryFocus,
        })
      );
    } else {
      chips.push(
        formatUiPrompt(labels.promptPrimaryFocusMeaning, {
          focus: primaryFocus,
        })
      );
    }

    const firstDoctorQuestion = result.doctor_questions?.find(
      (q) => typeof q === 'string' && q.trim().length > 0
    );
    if (firstDoctorQuestion && firstDoctorQuestion.trim().length <= 92) {
      chips.push(firstDoctorQuestion.trim());
    } else {
      chips.push(labels.promptDoctorFollowUp);
    }

    chips.push(
      formatUiPrompt(labels.promptLifestyleSteps, {
        score: result.risk_score,
      })
    );

    const unique: string[] = [];
    for (const c of chips) {
      if (!unique.includes(c)) unique.push(c);
      if (unique.length >= 4) break;
    }
    return unique;
  }, [
    flaggedMetrics,
    labels,
    parsedMetrics,
    result.detected_condition,
    result.doctor_questions,
    result.risk_score,
  ]);

  // Auto-collapse starter suggestions whenever chat transitions to active messages
  useEffect(() => {
    if (displayMessages.length > 0) {
      setShowSuggestions(false);
    }
  }, [displayMessages.length]);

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
    const countChanged = displayMessages.length !== prevMessageCountRef.current;
    prevMessageCountRef.current = displayMessages.length;

    if (countChanged) {
      isUserNearBottomRef.current = true;
    }

    if (displayMessages.length > 0 && isUserNearBottomRef.current) {
      bottomAnchorRef.current?.scrollIntoView({
        behavior: isStreaming ? 'auto' : 'smooth',
        block: 'end',
      });
    }
  }, [displayMessages, isStreaming]);

  const sendAndCollapse = (text?: string, voiceOverride?: boolean) => {
    if (isListening) {
      stopListening();
    }
    const useVoice = voiceOverride ?? voiceModeRef.current;
    pendingAutoSpeakRef.current = useVoice;
    setShowSuggestions(false);
    isUserNearBottomRef.current = true;
    onSendMessage(text, useVoice ? { voiceMode: true } : undefined);
  };

  sendWithVoiceRef.current = (finalText: string) => {
    const trimmed = finalText.trim();
    if (!trimmed || isStreamingRef.current) return;
    pendingAutoSpeakRef.current = true;
    setShowSuggestions(false);
    isUserNearBottomRef.current = true;
    onInputChange('');
    onSendMessage(trimmed, { voiceMode: true });
  };

  // Auto-speak assistant reply once streaming completes if this turn used Voice Mode
  useEffect(() => {
    const wasStreaming = wasStreamingRef.current;
    wasStreamingRef.current = isStreaming;

    if (wasStreaming && !isStreaming) {
      const shouldSpeak = pendingAutoSpeakRef.current;
      pendingAutoSpeakRef.current = false;

      if (shouldSpeak && !error) {
        const lastMsg = messages[messages.length - 1];
        if (
          lastMsg &&
          lastMsg.role === 'assistant' &&
          lastMsg.content.trim().length > 0 &&
          lastSpokenMessageIdRef.current !== lastMsg.id
        ) {
          lastSpokenMessageIdRef.current = lastMsg.id;
          void speak(lastMsg.content, resolvedLang, { key: lastMsg.id });
        }
      }
    }
  }, [isStreaming, messages, error, resolvedLang, speak]);

  const handleToggleVoiceMode = () => {
    setVoiceMode((prev) => {
      const next = !prev;
      if (next) {
        clearVoiceError();
        if (isStreamingRef.current) {
          pendingAutoSpeakRef.current = true;
        }
      } else {
        pendingAutoSpeakRef.current = false;
        stopSpeaking();
      }
      return next;
    });
  };

  const handleMicToggle = () => {
    if (!isSupported) return;
    if (isListening) {
      stopListening();
      return;
    }
    if (isStreaming) return;
    clearVoiceError();
    startListening(resolvedLang, (finalText) => {
      sendWithVoiceRef.current(finalText);
    });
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
  const hasMessages = displayMessages.length > 0;

  return (
    <div
      data-testid={isDrawer ? 'report-chat-drawer' : 'report-chat-inline'}
      data-lang={resolvedLang}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="caption-uppercase text-[#57534e]">
            {t.chat.subtitle}
          </span>

          <div className="flex shrink-0 items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleToggleVoiceMode}
              aria-pressed={voiceMode}
              aria-label={voiceMode ? t.chat.voiceModeOn : t.chat.voiceModeOff}
              title={voiceMode ? t.chat.voiceModeOn : t.chat.voiceModeOff}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors cursor-pointer ${
                voiceMode
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#d6d3d1]'
              }`}
            >
              {voiceMode ? <Volume2 size={13} /> : <VolumeX size={13} />}
              <span>{t.chat.voiceMode}</span>
            </button>
            {hasMessages && onClearChat && (
              <button
                type="button"
                onClick={() => {
                  pendingAutoSpeakRef.current = false;
                  lastSpokenMessageIdRef.current = null;
                  stopListening();
                  stopSpeaking();
                  setShowSuggestions(false);
                  setHydratedMessages([]);
                  onClearChat();
                }}
                disabled={isStreaming}
                aria-label={t.chat.clearChat}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3 font-mono text-[11px] text-[#57534e] transition-colors hover:border-[#d6d3d1] hover:text-[#0c0a09] disabled:opacity-50 cursor-pointer"
                title={t.chat.clearChat}
              >
                <RotateCcw size={13} />
                <span>{t.chat.clearChat}</span>
              </button>
            )}
            {isDrawer && onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label={t.chat.closeChat}
                title={t.chat.closeChat}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-[#e7e5e4] bg-[#ffffff] text-[#57534e] transition-colors hover:border-[#d6d3d1] hover:text-[#0c0a09] cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Second row: Title + concise inline risk/flagged pill */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-[22px] font-light leading-[1.2] tracking-tight text-[#0c0a09]">
            {t.chat.title}
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              data-lang={resolvedLang}
              className="rounded-full border border-[#e7e5e4] bg-[#f0efed] px-2.5 py-0.5 text-[11px] font-medium text-[#292524]"
            >
              {langConfig.nativeLabel}
            </span>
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
                {t.chat.subtitle}
              </p>
              <p className="mx-auto mt-1 max-w-md text-[14px] leading-relaxed text-[#57534e]">
                {t.chat.emptyPrompt}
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
                {labels.suggestedQuestions}
              </p>
              <div className="flex flex-col gap-2">
                {suggestedChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => sendAndCollapse(chip)}
                    data-lang={resolvedLang}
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
            {displayMessages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === displayMessages.length - 1;
              const showStreamingCursor = isLastAssistant && isStreaming;
              const canPlayAudio = !isUser && msg.content.trim().length > 0 && !showStreamingCursor;
              const isThisSynthesizing = activeKey === msg.id && isSynthesizing;
              const isThisSpeaking = activeKey === msg.id && isSpeaking;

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
                        {canPlayAudio && (
                          <div className="mt-2.5 flex items-center justify-end border-t border-[#f0efed] pt-2 no-print">
                            <button
                              type="button"
                              onClick={() => {
                                if (isThisSynthesizing || isThisSpeaking) {
                                  stopSpeaking();
                                } else {
                                  clearVoiceError();
                                  void speak(msg.content, resolvedLang, { key: msg.id });
                                }
                              }}
                              aria-label={
                                isThisSynthesizing
                                  ? t.dashboard.synthesizing
                                  : isThisSpeaking
                                  ? t.dashboard.stopAudio
                                  : t.chat.speakReply
                              }
                              title={
                                isThisSynthesizing
                                  ? t.dashboard.synthesizing
                                  : isThisSpeaking
                                  ? t.dashboard.stopAudio
                                  : t.chat.speakReply
                              }
                              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors cursor-pointer ${
                                isThisSpeaking || isThisSynthesizing
                                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
                              }`}
                            >
                              {isThisSynthesizing ? (
                                <>
                                  <Loader2 size={12} className="animate-spin" />
                                  <span>{t.dashboard.synthesizing}</span>
                                </>
                              ) : isThisSpeaking ? (
                                <>
                                  <Square size={11} className="fill-current" />
                                  <span>{t.chat.stop}</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 size={13} />
                                  <span>{t.chat.speakReply}</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2 font-mono text-[12px] text-[#57534e]">
                        <Loader2 size={13} className="animate-spin" />
                        <span>{t.chat.thinking}</span>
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
              data-lang={resolvedLang}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f0efed] px-3 py-1 text-xs font-medium text-[#292524] transition-colors hover:bg-[#e7e5e4] cursor-pointer"
            >
              <span>{labels.suggestedQuestions}</span>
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
                  data-lang={resolvedLang}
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

      {/* Voice Error Notice */}
      {voiceError && (
        <div
          role="alert"
          className="mx-4 mt-2 shrink-0 flex items-start justify-between gap-2 rounded-lg border border-[#dc2626]/30 bg-[#dc2626]/[0.05] px-3 py-2 text-[13px] text-[#dc2626] no-print"
        >
          <div className="flex items-start gap-2">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{voiceError}</span>
          </div>
          <button
            type="button"
            onClick={clearVoiceError}
            aria-label="Dismiss voice error"
            className="shrink-0 text-[12px] font-medium text-[#292524] hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Zone 3 — Fixed Footer Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-[#e7e5e4] bg-[#ffffff] px-4 py-3 no-print"
      >
        {(isListening || isSynthesizing || isSpeaking) && (
          <div
            aria-live="polite"
            className="mb-2 flex items-center justify-between gap-2 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3 py-1.5 text-[12px] text-[#292524]"
          >
            <div className="flex min-w-0 items-center gap-2">
              {isListening ? (
                <>
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#dc2626]" />
                  <span className="shrink-0 font-medium">Listening…</span>
                  {transcript && (
                    <span className="truncate italic text-[#777169]">
                      &ldquo;{transcript}&rdquo;
                    </span>
                  )}
                </>
              ) : isSynthesizing ? (
                <>
                  <Loader2 size={12} className="shrink-0 animate-spin text-[#292524]" />
                  <span className="font-medium">Preparing voice…</span>
                </>
              ) : (
                <>
                  <span className="flex shrink-0 items-end gap-0.5" aria-hidden="true">
                    <span className="h-2.5 w-0.5 animate-pulse rounded-full bg-[#292524]" />
                    <span className="h-3.5 w-0.5 animate-pulse rounded-full bg-[#292524] [animation-delay:120ms]" />
                    <span className="h-2 w-0.5 animate-pulse rounded-full bg-[#292524] [animation-delay:240ms]" />
                  </span>
                  <span className="font-medium">Speaking…</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (isListening) {
                  stopListening();
                } else {
                  stopSpeaking();
                }
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#292524] px-2.5 py-0.5 text-[11px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] cursor-pointer"
            >
              <Square size={9} className="fill-current" />
              <span>Stop</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={isListening && transcript ? transcript : input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            readOnly={isListening}
            disabled={isStreaming}
            maxLength={2000}
            placeholder={
              isListening ? t.chat.micStop : t.chat.placeholder
            }
            aria-label={t.chat.placeholder}
            data-lang={resolvedLang}
            className="min-h-[42px] flex-1 rounded-full border border-[#d6d3d1] bg-[#ffffff] px-4 text-[15px] text-[#0c0a09] placeholder:text-[#78716c] focus:border-[#292524] focus:outline-none disabled:bg-[#fafafa]"
          />

          <button
            type="button"
            onClick={handleMicToggle}
            disabled={!isSupported || (!isListening && isStreaming)}
            aria-pressed={isListening}
            aria-label={
              !isSupported
                ? t.chat.micStart
                : isListening
                ? t.chat.micStop
                : t.chat.micStart
            }
            title={
              !isSupported
                ? 'Voice input works best in Chrome/Edge'
                : isListening
                ? t.chat.micStop
                : t.chat.micStart
            }
            className={`inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full border transition-colors ${
              !isSupported
                ? 'cursor-not-allowed border-[#e7e5e4] bg-[#fafafa] text-[#78716c]'
                : isListening
                ? 'animate-pulse cursor-pointer border-[#292524] bg-[#292524] text-[#ffffff] ring-2 ring-[#292524]/20'
                : 'cursor-pointer border-[#d6d3d1] bg-[#f0efed] text-[#292524] hover:border-[#292524] hover:bg-[#e7e5e4] disabled:opacity-50'
            }`}
          >
            {!isSupported || isListening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>

          {isStreaming && onStopStreaming ? (
            <button
              type="button"
              onClick={() => {
                pendingAutoSpeakRef.current = false;
                onStopStreaming();
              }}
              aria-label={t.chat.stop}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#d6d3d1] bg-[#f0efed] px-5 text-[14px] font-medium text-[#0c0a09] transition-colors hover:bg-[#e7e5e4] cursor-pointer"
            >
              <Square size={12} className="fill-current" />
              <span>{t.chat.stop}</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={isStreaming || isListening || !input.trim()}
              aria-label={t.chat.send}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#292524] px-5 text-[14px] font-medium leading-none text-[#ffffff] transition-colors hover:bg-[#0c0a09] disabled:opacity-50 cursor-pointer"
            >
              <span>{t.chat.send}</span>
              <Send size={13} />
            </button>
          )}
        </div>
        <p data-lang={resolvedLang} className="mt-1.5 font-mono text-[11px] text-[#57534e]">
          {t.chat.disclaimer}
        </p>
      </form>
    </div>
  );
}
