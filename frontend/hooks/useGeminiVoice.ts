'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { synthesizeVoice } from '@/lib/api/mediscan';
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
// Entries are only revoked on eviction (never on unmount/stopSpeaking).
const MAX_AUDIO_CACHE_ENTRIES = 50;
const audioCache = new Map<string, string>();

function hashText(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function buildAudioCacheKey(languageCode: string, text: string): string {
  const normalizedLang = resolveLanguageCode(languageCode);
  return `v2:${normalizedLang}:${text.slice(0, 120)}:${text.length}:${hashText(text)}`;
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
    URL.revokeObjectURL(existing);
  }

  while (audioCache.size >= MAX_AUDIO_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = audioCache.get(oldestKey);
    audioCache.delete(oldestKey);
    if (oldestUrl) {
      URL.revokeObjectURL(oldestUrl);
    }
  }

  audioCache.set(key, url);
}

function evictCachedAudioUrl(key: string): void {
  const existing = audioCache.get(key);
  if (!existing) return;
  audioCache.delete(key);
  URL.revokeObjectURL(existing);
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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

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
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    setIsSupported(Boolean(getSpeechRecognitionConstructor()));

    return () => {
      isMountedRef.current = false;
      recognitionSessionRef.current += 1;
      speakSessionRef.current += 1;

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

  const playCachedOrFetchedUrl = useCallback(
    async (
      url: string,
      cacheKey: string,
      text: string,
      languageCode: string,
      sessionId: number
    ) => {
      const audio = new Audio(url);
      audioRef.current = audio;

      const handleStart = () => {
        if (!isMountedRef.current || speakSessionRef.current !== sessionId) return;
        setIsSynthesizing(false);
        setIsSpeaking(true);
      };

      audio.onplay = handleStart;
      audio.onplaying = handleStart;

      audio.onended = () => {
        if (speakSessionRef.current !== sessionId) return;
        cleanupAudioElement();
        if (isMountedRef.current) {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
        }
      };

      audio.onerror = () => {
        if (speakSessionRef.current !== sessionId) return;
        cleanupAudioElement();
        evictCachedAudioUrl(cacheKey);
        speakWithBrowserFallback(text, languageCode, sessionId);
      };

      try {
        await audio.play();
        if (
          isMountedRef.current &&
          speakSessionRef.current === sessionId &&
          !audio.paused
        ) {
          setIsSynthesizing(false);
          setIsSpeaking(true);
        }
      } catch (err: unknown) {
        if (!isMountedRef.current || speakSessionRef.current !== sessionId) {
          return;
        }

        cleanupAudioElement();

        if (err instanceof Error && err.name === 'NotAllowedError') {
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
          setVoiceError(
            'Audio playback was blocked by your browser. Click Play to listen.'
          );
          return;
        }

        evictCachedAudioUrl(cacheKey);
        speakWithBrowserFallback(text, languageCode, sessionId);
      }
    },
    [cleanupAudioElement, speakWithBrowserFallback]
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

      stopSpeaking();

      const sessionId = ++speakSessionRef.current;
      const cacheKey = buildAudioCacheKey(languageCode, cleanedText);

      if (isMountedRef.current) {
        setVoiceError(null);
        setActiveKey(options?.key ?? null);
      }

      // Tier 1: Client-side audio cache hit (0 ms network, 0 credits burned)
      const cachedUrl = getCachedAudioUrl(cacheKey);
      if (cachedUrl) {
        await playCachedOrFetchedUrl(
          cachedUrl,
          cacheKey,
          cleanedText,
          languageCode,
          sessionId
        );
        return;
      }

      // Tier 2: POST /api/voice/speak -> ElevenLabs binary audio/mpeg
      const controller = new AbortController();
      speakAbortRef.current = controller;

      if (isMountedRef.current) {
        setIsSynthesizing(true);
        setIsSpeaking(false);
      }

      try {
        const { blob } = await synthesizeVoice({
          text: cleanedText,
          language: languageCode,
          signal: controller.signal,
        });

        if (
          !isMountedRef.current ||
          controller.signal.aborted ||
          speakSessionRef.current !== sessionId
        ) {
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        setCachedAudioUrl(cacheKey, objectUrl);

        await playCachedOrFetchedUrl(
          objectUrl,
          cacheKey,
          cleanedText,
          languageCode,
          sessionId
        );
      } catch (err: unknown) {
        if (
          !isMountedRef.current ||
          controller.signal.aborted ||
          speakSessionRef.current !== sessionId ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }

        // Tier 3: Silent automatic browser window.speechSynthesis fallback
        // (No red quota/API error banner on 429/502/503/network failures)
        speakWithBrowserFallback(cleanedText, languageCode, sessionId);
      } finally {
        if (speakAbortRef.current === controller) {
          speakAbortRef.current = null;
        }
      }
    },
    [playCachedOrFetchedUrl, speakWithBrowserFallback, stopSpeaking]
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
