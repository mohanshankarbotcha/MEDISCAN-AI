/**
 * voice.routes.js
 * ElevenLabs low-latency streaming TTS endpoint (POST /api/voice/speak).
 * Uses eleven_flash_v2_5 with /stream?optimize_streaming_latency=3&output_format=mp3_22050_32
 * for all languages (including Telugu) and pipes binary audio/mpeg directly to
 * the client, returning structured { fallback: true } JSON on errors.
 */

import { Readable } from 'node:stream';
import express from 'express';
import { resolveLanguage } from '../config/languages.js';
import { generalLimiter } from '../middleware/rateLimiter.middleware.js';

const router = express.Router();

const ELEVENLABS_BASE_URL = 'https://api.elevenlabs.io/v1/text-to-speech';
const DEFAULT_FALLBACK_VOICE_ID = 'Xb7hH8MSUJpSbSDYk0k2';
const MODEL_FLASH = 'eleven_flash_v2_5';
const ELEVENLABS_OPTIMIZE_STREAMING_LATENCY = '3';
const ELEVENLABS_OUTPUT_FORMAT = 'mp3_22050_32';
const MAX_TTS_TEXT_LENGTH = 450;
const TTS_TIMEOUT_MS = 25000;

// Among MediScan AI's 10 supported languages, ElevenLabs eleven_flash_v2_5
// accepts `language_code` only for these 3. Sending unsupported codes like
// `te`, `kn`, `ml`, `bn`, `mr`, `gu`, or `pa` returns HTTP 400 (unsupported_language).
const FLASH_SUPPORTED_LANGUAGE_CODES = new Set(['en', 'hi', 'ta']);

function buildVoiceSettings(languageCode) {
  return {
    stability: 0.40,
    similarity_boost: 0.75,
    speed: languageCode === 'te' ? 0.96 : 1.0
  };
}

function buildStreamEndpoint(voiceId) {
  const params = new URLSearchParams({
    optimize_streaming_latency: ELEVENLABS_OPTIMIZE_STREAMING_LATENCY,
    output_format: ELEVENLABS_OUTPUT_FORMAT
  });
  return `${ELEVENLABS_BASE_URL}/${encodeURIComponent(voiceId)}/stream?${params.toString()}`;
}

const SPOKEN_UNIT_REPLACEMENTS = [
  [/(?<![A-Za-z])mg\/dL\b/gi, 'mg per dL'],
  [/(?<![A-Za-z])g\/dL\b/gi, 'grams per dL'],
  [/(?<![A-Za-z])mcg\/dL\b/gi, 'mcg per dL'],
  [/(?<![A-Za-z])mmol\/L\b/gi, 'mmol per L'],
  [/(?<![A-Za-z])mEq\/L\b/gi, 'mEq per L'],
  [/(?<![A-Za-z])ng\/mL\b/gi, 'ng per mL'],
  [/(?<![A-Za-z])pg\/mL\b/gi, 'pg per mL'],
  [/(?<![A-Za-z])IU\/L\b/gi, 'IU per L'],
  [/(?<![A-Za-z])U\/L\b/gi, 'U per L'],
  [/(?<![A-Za-z])cells\/cumm\b/gi, 'cells per cumm'],
  [/(?<![A-Za-z])mm\/hr\b/gi, 'mm per hr'],
  [/(?<![A-Za-z])mL\/min\b/gi, 'mL per min']
];

function isValidApiKeyValue(key) {
  return Boolean(
    key &&
      typeof key === 'string' &&
      key.trim().length > 0 &&
      key !== 'your_elevenlabs_api_key_here'
  );
}

function sanitizeSecret(text, secret) {
  if (typeof text !== 'string') return '';
  if (!secret) return text;
  return text.replaceAll(secret, '[REDACTED]');
}

/**
 * Strips stray markdown syntax (*, #, _, backticks, bracketed links, headings,
 * bullets, pipes, stray brackets) while preserving medical values, units,
 * punctuation, and all Indic/Unicode scripts.
 */
export function stripMarkdownForSpeech(rawText) {
  if (typeof rawText !== 'string') return '';

  return rawText
    // Convert markdown images ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\((?:[^()]+|\([^()]*\))*\)/g, '$1')
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\((?:[^()]+|\([^()]*\))*\)/g, '$1')
    // Convert reference-style links [label][ref] -> label
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    // Remove fenced code block delimiters (keep inner text)
    .replace(/```[^\r\n]*\r?\n?/g, ' ')
    // Remove inline code backticks and stray backticks
    .replace(/`+/g, '')
    // Remove markdown headings at line start
    .replace(/^\s*#{1,6}\s*/gm, '')
    // Remove blockquote markers at line start
    .replace(/^\s*>+\s?/gm, '')
    // Remove horizontal rules
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, ' ')
    // Remove unordered list bullet markers at line start
    .replace(/^\s*[-*+]\s+/gm, '')
    // Remove table pipes (replace with space for clean reading)
    .replace(/\|/g, ' ')
    // Remove remaining markdown emphasis/heading/link characters
    .replace(/[*#_~[\]]+/g, '')
    // Collapse horizontal whitespace on each line
    .replace(/[ \t]+/g, ' ')
    // Normalize line breaks and drop empty lines
    .replace(/\r?\n+/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

function capTextAtBoundary(text, maxLength = MAX_TTS_TEXT_LENGTH) {
  if (text.length <= maxLength) return text;

  const sliced = text.slice(0, maxLength);
  const minBoundary = Math.floor(maxLength * 0.6);

  // Prefer ending at a clean sentence or newline boundary
  const sentenceMatches = [...sliced.matchAll(/[.!?।\n](?=\s|$)/g)];
  if (sentenceMatches.length > 0) {
    const lastEnd = sentenceMatches[sentenceMatches.length - 1].index + 1;
    if (lastEnd >= minBoundary) {
      return sliced.slice(0, lastEnd).trim();
    }
  }

  // Fallback to last word boundary
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace >= minBoundary) {
    return sliced.slice(0, lastSpace).trim();
  }

  return sliced.trim();
}

/**
 * Prepares natural spoken text for TTS:
 * - Strips markdown syntax and stray brackets
 * - Smooths numeric ranges (e.g. "8-10" -> "8 to 10") and slash lab units
 *   ("mg/dL" -> "mg per dL", "g/dL" -> "grams per dL")
 * - Replaces ellipses and multiple newlines with single clean punctuation so
 *   ElevenLabs avoids awkward long silences
 * - Caps length safely at 450 characters on a sentence/word boundary
 */
export function prepareSpokenText(rawText, language = 'en') {
  void language;
  const stripped = stripMarkdownForSpeech(rawText);
  if (!stripped) return '';

  // Smooth numeric ranges like "8-10" / "0–5" / "70-100mg/dL" -> "8 to 10" etc.,
  // while leaving multi-segment dates like "2026-12-19" untouched.
  let smoothed = stripped.replace(
    /(?<![\d\-–—])(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)(?!\d|\.\d|[-–—]\d)/g,
    '$1 to $2'
  );

  // Expand slash-based clinical units for natural pronunciation
  for (const [pattern, replacement] of SPOKEN_UNIT_REPLACEMENTS) {
    smoothed = smoothed.replace(pattern, replacement);
  }

  // Replace ellipses (ASCII ".."/"..." or Unicode "…") with a single period
  // so ElevenLabs does not add awkward multi-second silences.
  smoothed = smoothed.replace(/(?:…+|\.{2,})/g, '. ');

  // Join lines with clean single pauses without creating double punctuation
  const lines = smoothed
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  let joined = '';
  for (const line of lines) {
    if (!joined) {
      joined = line;
    } else if (/[.!?।,:;]$/.test(joined)) {
      joined = `${joined} ${line}`;
    } else {
      joined = `${joined}. ${line}`;
    }
  }

  const normalized = joined
    .replace(/,{2,}/g, ',')
    .replace(/,\s*([.,!?।;:])/g, '$1')
    .replace(/([.!?।;:])\s*,+/g, '$1')
    .replace(/([.!?।])\s*(?:[.!?।]\s*)+/g, '$1 ')
    .replace(/\s+([,.;:!?।])/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!normalized) return '';
  return capTextAtBoundary(normalized, MAX_TTS_TEXT_LENGTH);
}

async function callElevenLabs({ endpoint, apiKey, text, languageCode, voiceSettings, signal }) {
  const payload = {
    text,
    model_id: MODEL_FLASH,
    voice_settings: voiceSettings
  };

  if (FLASH_SUPPORTED_LANGUAGE_CODES.has(languageCode)) {
    payload.language_code = languageCode;
  }

  return fetch(endpoint, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg'
    },
    body: JSON.stringify(payload),
    signal
  });
}

router.post('/speak', generalLimiter, async (req, res) => {
  const rawText = req.body?.text;
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return res.status(400).json({
      error: 'Please provide non-empty text to synthesize.',
      code: 'INVALID_TEXT',
      fallback: false
    });
  }

  const activeLanguage = resolveLanguage(req.body?.language);
  const cleanTrimmedText = prepareSpokenText(rawText, activeLanguage.code);
  if (!cleanTrimmedText) {
    return res.status(400).json({
      error: 'Text is empty after removing markdown formatting.',
      code: 'EMPTY_TEXT',
      fallback: false
    });
  }

  const apiKey = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!isValidApiKeyValue(apiKey)) {
    return res.status(503).json({
      error: 'ElevenLabs API key not configured.',
      fallback: true
    });
  }

  const voiceId = (process.env.ELEVENLABS_VOICE_ID || '').trim() || DEFAULT_FALLBACK_VOICE_ID;
  const endpoint = buildStreamEndpoint(voiceId);
  const voiceSettings = buildVoiceSettings(activeLanguage.code);

  const upstreamController = new AbortController();
  let clientDisconnected = false;
  let timedOut = false;
  let audioStream = null;
  let cleanedUp = false;

  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    upstreamController.abort(new DOMException('ElevenLabs synthesis timed out', 'TimeoutError'));
  }, TTS_TIMEOUT_MS);

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    clearTimeout(timeoutTimer);
    res.off('close', onClientDisconnect);
  };

  // Use res.on('close') with !res.writableEnded rather than req.on('close'),
  // because Node 18+/26 emits req 'close' as soon as express.json() finishes
  // reading the POST body — before the upstream stream even begins.
  const onClientDisconnect = () => {
    if (res.writableEnded) return;
    clientDisconnected = true;
    cleanup();
    if (!upstreamController.signal.aborted) {
      upstreamController.abort(new DOMException('Client disconnected', 'AbortError'));
    }
    if (audioStream && !audioStream.destroyed) {
      audioStream.destroy();
    }
  };

  res.on('close', onClientDisconnect);

  if (res.destroyed) {
    onClientDisconnect();
    return;
  }

  try {
    const response = await callElevenLabs({
      endpoint,
      apiKey,
      text: cleanTrimmedText,
      languageCode: activeLanguage.code,
      voiceSettings,
      signal: upstreamController.signal
    });

    if (clientDisconnected) {
      if (response.body) {
        response.body.cancel().catch(() => {});
      }
      return;
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      cleanup();
      console.error(
        `[VoiceRoute] ElevenLabs HTTP ${response.status} (${MODEL_FLASH}) for lang=${activeLanguage.code}: ${sanitizeSecret(errBody, apiKey).slice(0, 500)}`
      );
      if (res.headersSent) {
        if (!res.writableEnded) res.destroy();
        return;
      }
      const outStatus = response.status === 429 ? 429 : 502;
      return res.status(outStatus).json({
        error: 'ElevenLabs synthesis error',
        fallback: true
      });
    }

    if (!response.body) {
      cleanup();
      console.error(`[VoiceRoute] ElevenLabs returned empty audio (${MODEL_FLASH}) for lang=${activeLanguage.code}`);
      if (res.headersSent) {
        if (!res.writableEnded) res.destroy();
        return;
      }
      return res.status(502).json({
        error: 'ElevenLabs returned empty audio.',
        fallback: true
      });
    }

    res.status(200);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('X-Voice-Model', MODEL_FLASH);

    audioStream = Readable.fromWeb(response.body);

    audioStream.on('error', (streamErr) => {
      cleanup();
      if (clientDisconnected) return;
      console.error(
        `[VoiceRoute] ElevenLabs stream error (${MODEL_FLASH}) for lang=${activeLanguage.code}:`,
        sanitizeSecret(streamErr?.message || String(streamErr), apiKey)
      );
      if (!res.headersSent) {
        res.status(502).json({
          error: 'ElevenLabs synthesis error',
          fallback: true
        });
      } else if (!res.writableEnded) {
        res.destroy();
      }
    });

    res.on('error', () => {
      cleanup();
      if (audioStream && !audioStream.destroyed) {
        audioStream.destroy();
      }
    });

    res.once('finish', cleanup);

    audioStream.pipe(res);
  } catch (err) {
    cleanup();
    if (clientDisconnected) {
      return;
    }
    const isTimeout = timedOut || err?.name === 'TimeoutError' || err?.name === 'AbortError';
    console.error(
      `[VoiceRoute] ElevenLabs ${isTimeout ? 'timeout' : 'error'} for lang=${activeLanguage.code}:`,
      sanitizeSecret(err?.message || String(err), apiKey)
    );
    if (res.headersSent) {
      if (!res.writableEnded) res.destroy();
      return;
    }
    return res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? 'ElevenLabs synthesis timed out' : 'ElevenLabs synthesis error',
      fallback: true
    });
  }
});

export default router;
