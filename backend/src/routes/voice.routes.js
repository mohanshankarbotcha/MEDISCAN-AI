/**
 * voice.routes.js
 * ElevenLabs TTS voice synthesis endpoint (POST /api/voice/speak).
 * Uses expressive eleven_multilingual_v2 prosody for Telugu/Indic languages
 * (with automatic fallback to eleven_flash_v2_5) and eleven_flash_v2_5 for
 * English, returning binary audio/mpeg or structured { fallback: true } JSON.
 */

import express from 'express';
import { resolveLanguage } from '../config/languages.js';
import { generalLimiter } from '../middleware/rateLimiter.middleware.js';

const router = express.Router();

const ELEVENLABS_BASE_URL = 'https://api.elevenlabs.io/v1/text-to-speech';
const DEFAULT_FALLBACK_VOICE_ID = 'Xb7hH8MSUJpSbSDYk0k2';
const MODEL_FLASH = 'eleven_flash_v2_5';
const MODEL_MULTILINGUAL = 'eleven_multilingual_v2';
const ELEVENLABS_OUTPUT_FORMAT = 'mp3_44100_128';
const MAX_TTS_TEXT_LENGTH = 800;
const TTS_TIMEOUT_MS = 25000;

const INDIC_VOICE_SETTINGS = Object.freeze({
  stability: 0.35,
  similarity_boost: 0.78,
  style: 0.45,
  use_speaker_boost: true
});

const ENGLISH_VOICE_SETTINGS = Object.freeze({
  stability: 0.45,
  similarity_boost: 0.75,
  style: 0.25,
  use_speaker_boost: true
});

const FLASH_FALLBACK_VOICE_SETTINGS = Object.freeze({
  stability: 0.45,
  similarity_boost: 0.75
});

const SPOKEN_UNIT_REPLACEMENTS = [
  [/\bmg\/dL\b/gi, 'mg per dL'],
  [/\bg\/dL\b/gi, 'g per dL'],
  [/\bmcg\/dL\b/gi, 'mcg per dL'],
  [/\bmmol\/L\b/gi, 'mmol per L'],
  [/\bmEq\/L\b/gi, 'mEq per L'],
  [/\bng\/mL\b/gi, 'ng per mL'],
  [/\bpg\/mL\b/gi, 'pg per mL'],
  [/\bIU\/L\b/gi, 'IU per L'],
  [/\bU\/L\b/gi, 'U per L'],
  [/\bcells\/cumm\b/gi, 'cells per cumm'],
  [/\bmm\/hr\b/gi, 'mm per hr'],
  [/\bmL\/min\b/gi, 'mL per min']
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
 * - Smooths numeric ranges (e.g. "8-10" -> "8 to 10") and slash lab units ("mg/dL" -> "mg per dL")
 * - Normalizes line breaks and whitespace into clean breathing pauses
 * - Caps length safely at 800 characters on a sentence/word boundary
 */
export function prepareSpokenText(rawText, language = 'en') {
  void language;
  const stripped = stripMarkdownForSpeech(rawText);
  if (!stripped) return '';

  // Smooth numeric ranges like "8-10" / "0–5" -> "8 to 10" / "0 to 5"
  let smoothed = stripped.replace(/\b(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\b/g, '$1 to $2');

  // Expand slash-based clinical units for natural pronunciation
  for (const [pattern, replacement] of SPOKEN_UNIT_REPLACEMENTS) {
    smoothed = smoothed.replace(pattern, replacement);
  }

  // Join lines with clean sentence pauses without creating double punctuation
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
    .replace(/,\s*([.,!?।;:])/g, '$1')
    .replace(/\.{2}(?!\.)/g, '.')
    .replace(/\s+([,.;:!?।])/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!normalized) return '';
  return capTextAtBoundary(normalized, MAX_TTS_TEXT_LENGTH);
}

async function callElevenLabs({ endpoint, apiKey, text, modelId, voiceSettings }) {
  // Note: Omit `language_code` because ElevenLabs eleven_multilingual_v2 rejects
  // `language_code: "te"` with HTTP 400 (unsupported_language), while synthesizing
  // Telugu cleanly from Unicode script without the parameter.
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg'
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
      output_format: ELEVENLABS_OUTPUT_FORMAT,
      voice_settings: voiceSettings
    }),
    signal: AbortSignal.timeout(TTS_TIMEOUT_MS)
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
  const endpoint = `${ELEVENLABS_BASE_URL}/${encodeURIComponent(voiceId)}`;
  const isIndic = activeLanguage.code !== 'en';
  const primaryModel = isIndic ? MODEL_MULTILINGUAL : MODEL_FLASH;
  const primarySettings = isIndic ? INDIC_VOICE_SETTINGS : ENGLISH_VOICE_SETTINGS;

  try {
    let modelUsed = primaryModel;
    let response = await callElevenLabs({
      endpoint,
      apiKey,
      text: cleanTrimmedText,
      modelId: primaryModel,
      voiceSettings: primarySettings
    });

    // Automatic safety fallback: if eleven_multilingual_v2 fails (non-auth/non-429),
    // retry once with eleven_flash_v2_5 before degrading to browser speechSynthesis.
    if (
      !response.ok &&
      primaryModel === MODEL_MULTILINGUAL &&
      response.status !== 401 &&
      response.status !== 403 &&
      response.status !== 429
    ) {
      const primaryErr = await response.text().catch(() => '');
      console.warn(
        `[VoiceRoute] ${MODEL_MULTILINGUAL} HTTP ${response.status} for lang=${activeLanguage.code}, retrying with ${MODEL_FLASH}: ${sanitizeSecret(primaryErr, apiKey).slice(0, 300)}`
      );
      modelUsed = MODEL_FLASH;
      response = await callElevenLabs({
        endpoint,
        apiKey,
        text: cleanTrimmedText,
        modelId: MODEL_FLASH,
        voiceSettings: FLASH_FALLBACK_VOICE_SETTINGS
      });
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.error(
        `[VoiceRoute] ElevenLabs HTTP ${response.status} (${modelUsed}) for lang=${activeLanguage.code}: ${sanitizeSecret(errBody, apiKey).slice(0, 500)}`
      );
      const outStatus = response.status === 429 ? 429 : 502;
      return res.status(outStatus).json({
        error: 'ElevenLabs synthesis error',
        fallback: true
      });
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    if (audioBuffer.length === 0) {
      console.error(`[VoiceRoute] ElevenLabs returned empty audio (${modelUsed}) for lang=${activeLanguage.code}`);
      return res.status(502).json({
        error: 'ElevenLabs returned empty audio.',
        fallback: true
      });
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(audioBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Voice-Model', modelUsed);
    return res.status(200).send(audioBuffer);
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    console.error(
      `[VoiceRoute] ElevenLabs ${isTimeout ? 'timeout' : 'error'} for lang=${activeLanguage.code}:`,
      sanitizeSecret(err?.message || String(err), apiKey)
    );
    return res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? 'ElevenLabs synthesis timed out' : 'ElevenLabs synthesis error',
      fallback: true
    });
  }
});

export default router;
