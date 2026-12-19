'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { synthesizeVoice } from '@/lib/api/mediscan';
import { getCachedAudioBlob, saveCachedAudioBlob } from '@/lib/reportStore';
import {
  getSpeechLocale,
  resolveLanguageCode,
  SPEECH_LOCALE_MAP,
} from '@/lib/config/languages';

export { SPEECH_LOCALE_MAP };

export interface UseGeminiVoiceResult {
  isSupported: boolean;
  isListening: boolean;
  isSynthesizing: boolean;
  isSpeaking: boolean;
  activeKey: string | null;
  transcript: string;
  voiceError: string | null;
  startListening: (
    languageCode: string,
    onFinalTranscript: (text: string) => void
  ) => void;
  stopListening: () => void;
  speak: (
    text: string,
    languageCode: string,
    options?: { key?: string; voiceName?: string }
  ) => Promise<void>;
  stopSpeaking: () => void;
  clearError: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

type WindowWithSpeechRecognition = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

// Module-level audio ObjectURL cache shared across Chat and ResultsDashboard.
// Entries are only revoked on eviction when not actively playing (never on unmount/stopSpeaking).
const MAX_AUDIO_CACHE_ENTRIES = 80;
const audioCache = new Map<string, string>();
const activeAudioUrls = new Set<string>();
const pendingRevokeUrls = new Set<string>();

function safeRevokeObjectUrl(url: string): void {
  if (activeAudioUrls.has(url)) {
    pendingRevokeUrls.add(url);
    return;
  }
  pendingRevokeUrls.delete(url);
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Ignore revoke errors
  }
}

function releaseActiveAudioUrl(url: string): void {
  activeAudioUrls.delete(url);
  if (pendingRevokeUrls.has(url)) {
    pendingRevokeUrls.delete(url);
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors
    }
  }
}

const SHORT_ABBREVIATIONS = new Set([
  'dr',
  'mr',
  'mrs',
  'ms',
  'prof',
  'sr',
  'jr',
  'st',
  'vs',
  'no',
  'approx',
  'e.g',
  'i.e',
  'etc',
  'fig',
  'vol',
]);

function buildAudioCacheKey(languageCode: string, chunkText: string): string {
  const normalizedLang = resolveLanguageCode(languageCode);
  return `v3:${normalizedLang}:${chunkText}`;
}

function getCachedAudioUrl(key: string): string | null {
  const existing = audioCache.get(key);
  if (!existing) return null;
  // Promote to most recently used
  audioCache.delete(key);
  audioCache.set(key, existing);
  return existing;
}

function setCachedAudioUrl(key: string, url: string): void {
  const existing = audioCache.get(key);
  if (existing && existing !== url) {
    audioCache.delete(key);
    safeRevokeObjectUrl(existing);
  }

  while (audioCache.size >= MAX_AUDIO_CACHE_ENTRIES) {
    let evicted = false;
    for (const [candidateKey, candidateUrl] of audioCache.entries()) {
      if (activeAudioUrls.has(candidateUrl)) {
        continue;
      }
      audioCache.delete(candidateKey);
      safeRevokeObjectUrl(candidateUrl);
      evicted = true;
      break;
    }
    if (!evicted) {
      break;
    }
  }

  audioCache.set(key, url);
}

function evictCachedAudioUrl(key: string): void {
  const existing = audioCache.get(key);
  if (!existing) return;
  audioCache.delete(key);
  safeRevokeObjectUrl(existing);
}

function splitLongSegment(segment: string, maxLen: number): string[] {
  const trimmed = segment.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  const results: string[] = [];
  let remaining = trimmed;

  while (remaining.length > maxLen) {
    const window = remaining.slice(0, maxLen + 1);

    // Prefer splitting at natural clause boundaries (comma, colon, em/en dash)
    let splitIdx = -1;
    for (let i = window.length - 1; i >= Math.floor(maxLen * 0.35); i -= 1) {
      const ch = window[i];
      if (ch === ',' || ch === '،' || ch === ':' || ch === '—' || ch === '–') {
        splitIdx = i + 1;
        break;
      }
    }

    // Fall back to natural whitespace boundary
    if (splitIdx === -1) {
      splitIdx = window.lastIndexOf(' ');
      if (splitIdx <= 0) {
        // Hard-slice only if a single unbroken token exceeds maxLen
        splitIdx = maxLen;
      }
    }

    const head = remaining.slice(0, splitIdx).trim();
    if (head) {
      results.push(head);
    }
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) {
    results.push(remaining);
  }

  return results;
}

function isSentenceBreakPeriod(text: string, index: number): boolean {
  const prevChar = index > 0 ? text[index - 1] : '';
  const nextChar = index + 1 < text.length ? text[index + 1] : '';

  // Do not break decimals such as 5.7 or 12.34
  if (/\d/.test(prevChar) && /\d/.test(nextChar)) {
    return false;
  }

  // Require end-of-string or whitespace/closing quote/bracket after sentence dot
  if (nextChar && !/[\s"')\]}]/.test(nextChar)) {
    return false;
  }

  // Avoid breaking common abbreviations (Dr., Mr., e.g., i.e., vs., etc.)
  const prefix = text.slice(0, index);
  const wordMatch = prefix.match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/);
  if (wordMatch) {
    const token = wordMatch[1].toLowerCase();
    if (SHORT_ABBREVIATIONS.has(token)) {
      return false;
    }
    // Avoid breaking single uppercase/lowercase initials like "A. B."
    if (token.length === 1 && nextChar === ' ') {
      return false;
    }
  }

  return true;
}

export function splitIntoChunks(text: string, maxLen = 220): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const safeMaxLen = Math.max(40, maxLen);
  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const isTerminator =
      ch === '।' || ch === '?' || ch === '!' || ch === ';' || ch === '.';

    if (!isTerminator) continue;

    if (ch === '.' && !isSentenceBreakPeriod(normalized, i)) {
      continue;
    }

    // Consume consecutive terminators (e.g., "...", "?!") and trailing closing quotes
    let end = i;
    while (
      end + 1 < normalized.length &&
      /[.!?।;"')\]}]/.test(normalized[end + 1])
    ) {
      end += 1;
    }

    const segment = normalized.slice(start, end + 1).trim();
    if (segment && !/^[\s.!?;।,"'()[\]{}]+$/.test(segment)) {
      sentences.push(segment);
    }

    start = end + 1;
    i = end;
  }

  const tail = normalized.slice(start).trim();
  if (tail && !/^[\s.!?;।,"'()[\]{}]+$/.test(tail)) {
    sentences.push(tail);
  }

  if (sentences.length === 0) {
    return [];
  }

  const expanded: string[] = [];
  for (const sentence of sentences) {
    const parts = splitLongSegment(sentence, safeMaxLen);
    for (const part of parts) {
      if (part && !/^[\s.!?;।,"'()[\]{}]+$/.test(part)) {
        expanded.push(part);
      }
    }
  }

  // Merge tiny standalone fragments (e.g. "Okay.") with adjacent chunk when safe
  const merged: string[] = [];
  for (const chunk of expanded) {
    const last = merged[merged.length - 1];
    if (last && last.length < 20 && last.length + 1 + chunk.length <= safeMaxLen) {
      merged[merged.length - 1] = `${last} ${chunk}`;
    } else {
      merged.push(chunk);
    }
  }

  if (merged.length > 1 && merged[merged.length - 1].length < 20) {
    const tailChunk = merged.pop()!;
    const prev = merged[merged.length - 1];
    if (prev.length + 1 + tailChunk.length <= safeMaxLen) {
      merged[merged.length - 1] = `${prev} ${tailChunk}`;
    } else {
      merged.push(tailChunk);
    }
  }

  return merged;
}

export function hasNativeTeluguVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {
  if (!voices || voices.length === 0) return undefined;
  return (
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('te') &&
        /google|shruti|mohan|natural|neural/i.test(v.name)
    ) || voices.find((v) => v.lang.toLowerCase().startsWith('te'))
  );
}

function waitForSpeechVoices(
  synth: SpeechSynthesis,
  signal: AbortSignal,
  timeoutMs = 350
): Promise<SpeechSynthesisVoice[]> {
  try {
    const current = synth.getVoices();
    if (current && current.length > 0) {
      return Promise.resolve(current);
    }
  } catch {
    return Promise.resolve([]);
  }

  if (signal.aborted) {
    return Promise.resolve([]);
  }

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      signal.removeEventListener('abort', onAbort);
      try {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
      } catch {
        // Ignore older browsers without removeEventListener on speechSynthesis
      }
    };

    const finish = (voices: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(voices);
    };

    const readVoices = () => {
      try {
        return synth.getVoices() || [];
      } catch {
        return [];
      }
    };

    const onVoicesChanged = () => {
      const updated = readVoices();
      if (updated.length > 0) {
        finish(updated);
      }
    };

    const onAbort = () => {
      finish([]);
    };

    try {
      synth.addEventListener('voiceschanged', onVoicesChanged);
    } catch {
      finish(readVoices());
      return;
    }

    signal.addEventListener('abort', onAbort, { once: true });

    timer = setTimeout(() => {
      finish(readVoices());
    }, timeoutMs);
  });
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeechRecognition;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  return window.speechSynthesis;
}

function findBestSpeechVoice(
  synth: SpeechSynthesis,
  locale: string
): SpeechSynthesisVoice | null {
  const voices = synth.getVoices();
  if (!voices || voices.length === 0) return null;

  const normalizedTarget = locale.replace('_', '-').toLowerCase();
  const baseLang = normalizedTarget.split('-')[0];
  const naturalVoicePattern = /google|natural|neural/i;

  const normalizeLang = (lang: string) => lang.replace('_', '-').toLowerCase();

  return (
    voices.find(
      (v) =>
        normalizeLang(v.lang) === normalizedTarget &&
        naturalVoicePattern.test(v.name)
    ) ||
    voices.find((v) => normalizeLang(v.lang) === normalizedTarget) ||
    voices.find(
      (v) =>
        normalizeLang(v.lang).startsWith(baseLang) &&
        naturalVoicePattern.test(v.name)
    ) ||
    voices.find((v) => normalizeLang(v.lang).startsWith(baseLang)) ||
    null
  );
}

function getFriendlySpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Please allow microphone permission and try again.';
    case 'no-speech':
      return 'No speech was detected. Please tap the microphone and try speaking again.';
    case 'audio-capture':
      return 'No working microphone was found. Please check your audio input device.';
    case 'network':
      return 'A network error interrupted speech recognition. Please try again.';
    case 'language-not-supported':
      return 'Voice input for this language is not supported in your browser.';
    default:
      return 'Voice input encountered an error. Please try again or type your question.';
  }
}

export function useGeminiVoice(): UseGeminiVoiceResult {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recognitionSessionRef = useRef(0);
  const speakAbortRef = useRef<AbortController | null>(null);
  const speakSessionRef = useRef(0);
  const isCancelledRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechKeepAliveRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearSpeechKeepAlive = useCallback(() => {
    if (speechKeepAliveRef.current !== null) {
      clearInterval(speechKeepAliveRef.current);
      speechKeepAliveRef.current = null;
    }
  }, []);

  const cleanupAudioElement = useCallback(() => {
    if (audioRef.current) {
      const activeAudio = audioRef.current;
      audioRef.current = null;
      activeAudio.onplay = null;
      activeAudio.onplaying = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
        activeAudio.src = '';
      } catch {
        // Ignore browser media reset errors
      }
    }
  }, []);

  const cleanupBrowserSpeech = useCallback(() => {
    clearSpeechKeepAlive();

    if (utteranceRef.current) {
      const activeUtterance = utteranceRef.current;
      utteranceRef.current = null;
      activeUtterance.onstart = null;
      activeUtterance.onend = null;
      activeUtterance.onerror = null;
    }

    const synth = getSpeechSynthesis();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Ignore browser speechSynthesis cancel errors
      }
    }
  }, [clearSpeechKeepAlive]);

  useEffect(() => {
    isMountedRef.current = true;
    setIsSupported(Boolean(getSpeechRecognitionConstructor()));

    // Warm up SpeechSynthesis voices list so native Telugu detection is 0 ms on click
    const synth = getSpeechSynthesis();
    const handleVoicesChanged = () => {
      try {
        synth?.getVoices();
      } catch {
        // Ignore browser voice warm-up errors
      }
    };
    if (synth) {
      handleVoicesChanged();
      try {
        synth.addEventListener('voiceschanged', handleVoicesChanged);
      } catch {
        // Ignore browsers without addEventListener on speechSynthesis
      }
    }

    return () => {
      isMountedRef.current = false;
      isCancelledRef.current = true;
      recognitionSessionRef.current += 1;
      speakSessionRef.current += 1;

      if (synth) {
        try {
          synth.removeEventListener('voiceschanged', handleVoicesChanged);
        } catch {
          // Ignore teardown errors
        }
      }

      if (recognitionRef.current) {
        const activeRecognition = recognitionRef.current;
        recognitionRef.current = null;
        activeRecognition.onstart = null;
        activeRecognition.onresult = null;
        activeRecognition.onerror = null;
        activeRecognition.onend = null;
        try {
          activeRecognition.abort();
        } catch {
          // Ignore teardown errors on unmount
        }
      }

      if (speakAbortRef.current) {
        speakAbortRef.current.abort();
        speakAbortRef.current = null;
      }

      cleanupAudioElement();
      cleanupBrowserSpeech();
    };
  }, [cleanupAudioElement, cleanupBrowserSpeech]);

  const stopSpeaking = useCallback(() => {
    isCancelledRef.current = true;
    speakSessionRef.current += 1;

    if (speakAbortRef.current) {
      speakAbortRef.current.abort();
      speakAbortRef.current = null;
    }

    cleanupAudioElement();
    cleanupBrowserSpeech();

    if (isMountedRef.current) {
      setIsSynthesizing(false);
      setIsSpeaking(false);
      setActiveKey(null);
    }
  }, [cleanupAudioElement, cleanupBrowserSpeech]);

  const stopListening = useCallback(() => {
    recognitionSessionRef.current += 1;

    if (recognitionRef.current) {
      const activeRecognition = recognitionRef.current;
      recognitionRef.current = null;
      activeRecognition.onstart = null;
      activeRecognition.onresult = null;
      activeRecognition.onerror = null;
      activeRecognition.onend = null;
      try {
        activeRecognition.abort();
      } catch {
        try {
          activeRecognition.stop();
        } catch {
          // Ignore if already stopped
        }
      }
    }

    if (isMountedRef.current) {
      setIsListening(false);
    }
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, languageCode: string, sessionId: number) => {
      if (!isMountedRef.current || speakSessionRef.current !== sessionId) {
        return;
      }

      cleanupAudioElement();
      cleanupBrowserSpeech();

      const synth = getSpeechSynthesis();
      if (!synth) {
        if (isMountedRef.current && speakSessionRef.current === sessionId) {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
        }
        return;
      }

      const locale = getSpeechLocale(languageCode);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = locale;
      utterance.rate = 0.92;
      utterance.pitch = 1.02;

      const matchedVoice = findBestSpeechVoice(synth, locale);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utteranceRef.current = utterance;

      utterance.onstart = () => {
        if (!isMountedRef.current || speakSessionRef.current !== sessionId) return;
        setIsSynthesizing(false);
        setIsSpeaking(true);
      };

      utterance.onend = () => {
        if (speakSessionRef.current !== sessionId) return;
        utteranceRef.current = null;
        if (isMountedRef.current) {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
        }
      };

      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        if (speakSessionRef.current !== sessionId) return;
        utteranceRef.current = null;
        // Ignore intentional cancel/interrupt; do not show red error banner on fallback
        if (event.error === 'canceled' || event.error === 'interrupted') {
          return;
        }
        if (isMountedRef.current) {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
        }
      };

      try {
        synth.speak(utterance);
      } catch {
        utteranceRef.current = null;
        if (isMountedRef.current && speakSessionRef.current === sessionId) {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
        }
      }
    },
    [cleanupAudioElement, cleanupBrowserSpeech]
  );

  const playAudioUrlOnce = useCallback(
    async (
      url: string,
      cacheKey: string,
      sessionId: number,
      signal: AbortSignal
    ): Promise<'ended' | 'cancelled' | 'blocked' | 'error'> => {
      if (
        !isMountedRef.current ||
        isCancelledRef.current ||
        signal.aborted ||
        speakSessionRef.current !== sessionId
      ) {
        return 'cancelled';
      }

      activeAudioUrls.add(url);
      const audio = new Audio(url);
      audioRef.current = audio;

      return new Promise<'ended' | 'cancelled' | 'blocked' | 'error'>((resolve) => {
        let settled = false;

        const finish = (outcome: 'ended' | 'cancelled' | 'blocked' | 'error') => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          if (audioRef.current === audio) {
            cleanupAudioElement();
          }
          releaseActiveAudioUrl(url);
          resolve(outcome);
        };

        const onAbort = () => {
          finish('cancelled');
        };

        const handleStart = () => {
          if (
            !isMountedRef.current ||
            isCancelledRef.current ||
            signal.aborted ||
            speakSessionRef.current !== sessionId
          ) {
            finish('cancelled');
            return;
          }
          setIsSynthesizing(false);
          setIsSpeaking(true);
        };

        audio.onplay = handleStart;
        audio.onplaying = handleStart;

        audio.onended = () => {
          if (
            isCancelledRef.current ||
            signal.aborted ||
            speakSessionRef.current !== sessionId
          ) {
            finish('cancelled');
            return;
          }
          finish('ended');
        };

        audio.onerror = () => {
          if (
            isCancelledRef.current ||
            signal.aborted ||
            speakSessionRef.current !== sessionId
          ) {
            finish('cancelled');
            return;
          }
          evictCachedAudioUrl(cacheKey);
          finish('error');
        };

        signal.addEventListener('abort', onAbort, { once: true });

        void audio
          .play()
          .then(() => {
            if (
              !isMountedRef.current ||
              isCancelledRef.current ||
              signal.aborted ||
              speakSessionRef.current !== sessionId
            ) {
              finish('cancelled');
              return;
            }
            if (!audio.paused) {
              setIsSynthesizing(false);
              setIsSpeaking(true);
            }
          })
          .catch((err: unknown) => {
            if (
              !isMountedRef.current ||
              isCancelledRef.current ||
              signal.aborted ||
              speakSessionRef.current !== sessionId
            ) {
              finish('cancelled');
              return;
            }

            if (err instanceof Error && err.name === 'NotAllowedError') {
              finish('blocked');
              return;
            }

            evictCachedAudioUrl(cacheKey);
            finish('error');
          });
      });
    },
    [cleanupAudioElement]
  );

  const speakNativeTeluguChunks = useCallback(
    async (
      chunks: string[],
      nativeVoice: SpeechSynthesisVoice,
      sessionId: number,
      signal: AbortSignal
    ): Promise<'completed' | 'cancelled' | 'fallback'> => {
      const synth = getSpeechSynthesis();
      if (!synth) return 'fallback';

      const isAborted = () =>
        !isMountedRef.current ||
        isCancelledRef.current ||
        signal.aborted ||
        speakSessionRef.current !== sessionId;

      if (isAborted()) return 'cancelled';

      cleanupAudioElement();

      // Guard against Chrome SpeechSynthesis pausing long playback
      clearSpeechKeepAlive();
      speechKeepAliveRef.current = setInterval(() => {
        if (isAborted()) {
          clearSpeechKeepAlive();
          return;
        }
        try {
          if (synth.speaking && synth.paused) {
            synth.resume();
          }
        } catch {
          // Ignore browser resume errors
        }
      }, 10000);

      let startedAnyChunk = false;

      try {
        for (let i = 0; i < chunks.length; i += 1) {
          if (isAborted()) return 'cancelled';

          const chunkText = chunks[i];
          const outcome = await new Promise<'ended' | 'cancelled' | 'error'>(
            (resolve) => {
              let settled = false;
              const utterance = new SpeechSynthesisUtterance(chunkText);
              utterance.voice = nativeVoice;
              utterance.rate = 0.94;
              utterance.pitch = 1.0;
              utterance.lang = 'te-IN';

              const finish = (result: 'ended' | 'cancelled' | 'error') => {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', onAbort);
                utterance.onstart = null;
                utterance.onend = null;
                utterance.onerror = null;
                if (utteranceRef.current === utterance) {
                  utteranceRef.current = null;
                }
                resolve(result);
              };

              const onAbort = () => {
                finish('cancelled');
              };

              utterance.onstart = () => {
                if (isAborted()) {
                  finish('cancelled');
                  return;
                }
                startedAnyChunk = true;
                setIsSynthesizing(false);
                setIsSpeaking(true);
              };

              utterance.onend = () => {
                finish(isAborted() ? 'cancelled' : 'ended');
              };

              utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
                if (
                  isAborted() ||
                  event.error === 'canceled' ||
                  event.error === 'interrupted'
                ) {
                  finish('cancelled');
                  return;
                }
                finish('error');
              };

              utteranceRef.current = utterance;
              signal.addEventListener('abort', onAbort, { once: true });

              try {
                synth.speak(utterance);
                if (!isAborted()) {
                  setIsSynthesizing(false);
                  setIsSpeaking(true);
                }
              } catch {
                finish('error');
              }
            }
          );

          if (outcome === 'cancelled' || isAborted()) {
            return 'cancelled';
          }

          if (outcome === 'error') {
            if (i === 0 && !startedAnyChunk) {
              return 'fallback';
            }
            // Do not display a red error banner on native speech glitch
            return 'completed';
          }
        }

        return 'completed';
      } finally {
        clearSpeechKeepAlive();
      }
    },
    [cleanupAudioElement, clearSpeechKeepAlive]
  );

  const startListening = useCallback(
    (languageCode: string, onFinalTranscript: (text: string) => void) => {
      const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
      if (!SpeechRecognitionCtor) {
        if (isMountedRef.current) {
          setVoiceError('Voice input works best in Chrome or Edge.');
        }
        return;
      }

      // Stop any ongoing synthesis/playback or previous recognition session
      stopSpeaking();
      stopListening();

      const sessionId = ++recognitionSessionRef.current;
      let finalAccumulated = '';
      let submitted = false;
      let hadError = false;

      const submitOnce = (rawText: string) => {
        const cleaned = rawText.trim();
        if (submitted || !cleaned || recognitionSessionRef.current !== sessionId) {
          return;
        }
        submitted = true;
        onFinalTranscript(cleaned);
      };

      const recognition = new SpeechRecognitionCtor();
      recognition.lang = getSpeechLocale(languageCode);
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (!isMountedRef.current || recognitionSessionRef.current !== sessionId) return;
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (!isMountedRef.current || recognitionSessionRef.current !== sessionId) return;

        let finalized = '';
        let interim = '';

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (!text) continue;
          if (result.isFinal) {
            finalized += `${text} `;
          } else {
            interim += text;
          }
        }

        if (finalized.trim()) {
          finalAccumulated = finalized.trim();
        }

        const displayTranscript = [finalAccumulated, interim.trim()]
          .filter(Boolean)
          .join(' ')
          .trim();
        setTranscript(displayTranscript);

        if (finalAccumulated) {
          submitOnce(finalAccumulated);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (!isMountedRef.current || recognitionSessionRef.current !== sessionId) return;
        hadError = true;
        if (event.error !== 'aborted') {
          setVoiceError(getFriendlySpeechError(event.error));
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (!isMountedRef.current || recognitionSessionRef.current !== sessionId) return;
        setIsListening(false);
        if (!hadError && !submitted && finalAccumulated) {
          submitOnce(finalAccumulated);
        }
      };

      if (isMountedRef.current) {
        setVoiceError(null);
        setTranscript('');
      }

      recognitionRef.current = recognition;

      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        if (isMountedRef.current) {
          setIsListening(false);
          setVoiceError('Unable to start microphone capture. Please try again.');
        }
      }
    },
    [stopListening, stopSpeaking]
  );

  const speak = useCallback(
    async (
      text: string,
      languageCode: string,
      options?: { key?: string; voiceName?: string }
    ): Promise<void> => {
      const cleanedText = text.trim();
      if (!cleanedText) return;

      const chunks = splitIntoChunks(cleanedText, 220);
      if (chunks.length === 0) return;

      stopSpeaking();

      const sessionId = ++speakSessionRef.current;
      isCancelledRef.current = false;
      const normalizedLang = resolveLanguageCode(languageCode);
      const controller = new AbortController();
      speakAbortRef.current = controller;

      const isStale = () =>
        !isMountedRef.current ||
        isCancelledRef.current ||
        controller.signal.aborted ||
        speakSessionRef.current !== sessionId;

      if (isMountedRef.current) {
        setVoiceError(null);
        setActiveKey(options?.key ?? null);
      }

      try {
        // Tier 0 (Telugu fluency router): Prefer zero-lag native te-IN voice when available
        if (normalizedLang === 'te') {
          const synth = getSpeechSynthesis();
          if (synth) {
            const voices = await waitForSpeechVoices(synth, controller.signal, 350);
            if (isStale()) return;

            const nativeTeluguVoice = hasNativeTeluguVoice(voices);
            if (nativeTeluguVoice) {
              const nativeOutcome = await speakNativeTeluguChunks(
                chunks,
                nativeTeluguVoice,
                sessionId,
                controller.signal
              );
              if (isStale() || nativeOutcome === 'cancelled') {
                return;
              }
              if (nativeOutcome === 'completed') {
                if (isMountedRef.current && speakSessionRef.current === sessionId) {
                  setIsSynthesizing(false);
                  setIsSpeaking(false);
                  setActiveKey(null);
                }
                return;
              }
              // 'fallback': chunk 0 failed before playing -> fall through to ElevenLabs stream
            }
          }
        }

        // Tier 1 + 2: Chunked ElevenLabs /api/voice/speak with v3 cache and background prefetch
        type PrefetchResult =
          | { ok: true; url: string; cacheKey: string }
          | { ok: false; error: unknown };

        const prefetchPromises = new Map<number, Promise<PrefetchResult>>();

        const startPrefetch = (index: number): Promise<PrefetchResult> | null => {
          if (index < 0 || index >= chunks.length) return null;
          const existing = prefetchPromises.get(index);
          if (existing) return existing;

          const chunkText = chunks[index];
          const cacheKey = buildAudioCacheKey(normalizedLang, chunkText);

          // Tier 1: In-memory ObjectURL cache (0 ms, 0 credits)
          const cachedUrl = getCachedAudioUrl(cacheKey);
          if (cachedUrl) {
            const hit = Promise.resolve<PrefetchResult>({
              ok: true,
              url: cachedUrl,
              cacheKey,
            });
            prefetchPromises.set(index, hit);
            return hit;
          }

          // Tier 1.5: On-device Dexie IndexedDB Blob cache -> Tier 2: /api/voice/speak
          const promise = (async (): Promise<PrefetchResult> => {
            try {
              const storedClip = await getCachedAudioBlob(cacheKey);
              if (isStale()) {
                return { ok: false, error: new DOMException('Aborted', 'AbortError') };
              }
              if (storedClip?.blob && storedClip.blob.size > 0) {
                const existingUrl = getCachedAudioUrl(cacheKey);
                if (existingUrl) {
                  return { ok: true, url: existingUrl, cacheKey };
                }
                const hydratedUrl = URL.createObjectURL(storedClip.blob);
                setCachedAudioUrl(cacheKey, hydratedUrl);
                return { ok: true, url: hydratedUrl, cacheKey };
              }
            } catch {
              // Non-blocking: fall through to network synthesis if IndexedDB is unavailable
            }

            if (isStale()) {
              return { ok: false, error: new DOMException('Aborted', 'AbortError') };
            }

            if (index === 0 && isMountedRef.current) {
              setIsSynthesizing(true);
              setIsSpeaking(false);
            }

            try {
              const { blob, mimeType } = await synthesizeVoice({
                text: chunkText,
                language: normalizedLang,
                signal: controller.signal,
              });

              if (blob && blob.size > 0) {
                void saveCachedAudioBlob(cacheKey, blob, mimeType).catch(() => {
                  // Non-blocking: IndexedDB write failures must not interrupt audio playback
                });
              }

              if (isStale()) {
                return { ok: false, error: new DOMException('Aborted', 'AbortError') };
              }

              const objectUrl = URL.createObjectURL(blob);
              setCachedAudioUrl(cacheKey, objectUrl);
              return { ok: true, url: objectUrl, cacheKey };
            } catch (error: unknown) {
              return { ok: false, error };
            }
          })();

          prefetchPromises.set(index, promise);
          return promise;
        };

        // Kick off Chunk 0 immediately (in-memory -> Dexie -> streamed network)
        startPrefetch(0);

        for (let i = 0; i < chunks.length; i += 1) {
          if (isStale()) return;

          const currentPromise = startPrefetch(i);
          if (!currentPromise) break;

          const fetched = await currentPromise;
          if (isStale()) return;

          if (!fetched.ok) {
            const err = fetched.error;
            if (err instanceof Error && err.name === 'AbortError') {
              return;
            }
            // Tier 3: Silent automatic browser speechSynthesis fallback for remaining chunks
            speakWithBrowserFallback(
              chunks.slice(i).join(' '),
              normalizedLang,
              sessionId
            );
            return;
          }

          // Prefetch next chunk in background while current chunk plays
          if (i + 1 < chunks.length) {
            startPrefetch(i + 1);
          }

          const playOutcome = await playAudioUrlOnce(
            fetched.url,
            fetched.cacheKey,
            sessionId,
            controller.signal
          );

          if (playOutcome === 'cancelled' || isStale()) {
            return;
          }

          if (playOutcome === 'blocked') {
            if (isMountedRef.current && speakSessionRef.current === sessionId) {
              setIsSynthesizing(false);
              setIsSpeaking(false);
              setActiveKey(null);
              setVoiceError(
                'Audio playback was blocked by your browser. Click Play to listen.'
              );
            }
            return;
          }

          if (playOutcome === 'error') {
            speakWithBrowserFallback(
              chunks.slice(i).join(' '),
              normalizedLang,
              sessionId
            );
            return;
          }
        }

        if (isMountedRef.current && speakSessionRef.current === sessionId && !isStale()) {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
        }
      } finally {
        if (speakAbortRef.current === controller) {
          speakAbortRef.current = null;
        }
      }
    },
    [
      playAudioUrlOnce,
      speakNativeTeluguChunks,
      speakWithBrowserFallback,
      stopSpeaking,
    ]
  );

  const clearError = useCallback(() => {
    setVoiceError(null);
  }, []);

  return {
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
    clearError,
  };
}
