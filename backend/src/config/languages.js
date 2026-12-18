/**
 * Canonical 10-language configuration for MediScan AI backend.
 * Mirrors frontend/lib/config/languages.ts.
 */

export const DEFAULT_LANGUAGE_CODE = 'en';

export const SUPPORTED_LANGUAGES = Object.freeze([
  Object.freeze({ code: 'en', name: 'English', nativeLabel: 'English', direction: 'ltr' }),
  Object.freeze({ code: 'te', name: 'Telugu', nativeLabel: 'తెలుగు', direction: 'ltr' }),
  Object.freeze({ code: 'hi', name: 'Hindi', nativeLabel: 'हिन्दी', direction: 'ltr' }),
  Object.freeze({ code: 'ta', name: 'Tamil', nativeLabel: 'தமிழ்', direction: 'ltr' }),
  Object.freeze({ code: 'kn', name: 'Kannada', nativeLabel: 'ಕನ್ನಡ', direction: 'ltr' }),
  Object.freeze({ code: 'ml', name: 'Malayalam', nativeLabel: 'മലയാളം', direction: 'ltr' }),
  Object.freeze({ code: 'bn', name: 'Bengali', nativeLabel: 'বাংলা', direction: 'ltr' }),
  Object.freeze({ code: 'mr', name: 'Marathi', nativeLabel: 'मराठी', direction: 'ltr' }),
  Object.freeze({ code: 'gu', name: 'Gujarati', nativeLabel: 'ગુજરાતી', direction: 'ltr' }),
  Object.freeze({ code: 'pa', name: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', direction: 'ltr' })
]);

export const LANGUAGE_MAP = Object.freeze(
  SUPPORTED_LANGUAGES.reduce((acc, lang) => {
    acc[lang.code] = lang;
    return acc;
  }, {})
);

export const SUPPORTED_LANGUAGE_CODES = Object.freeze(
  SUPPORTED_LANGUAGES.map((lang) => lang.code)
);

/**
 * Normalizes an incoming language code (e.g. 'te', 'te-IN', 'hi_IN')
 * into a supported language metadata object, defaulting to English ('en').
 *
 * @param {string | { code?: string } | null | undefined} input
 * @returns {{ code: string, name: string, nativeLabel: string, direction: 'ltr' }}
 */
export function resolveLanguage(input) {
  const raw =
    input && typeof input === 'object' && typeof input.code === 'string'
      ? input.code
      : input;

  if (typeof raw !== 'string') {
    return LANGUAGE_MAP[DEFAULT_LANGUAGE_CODE];
  }

  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return LANGUAGE_MAP[DEFAULT_LANGUAGE_CODE];
  }

  if (LANGUAGE_MAP[trimmed]) {
    return LANGUAGE_MAP[trimmed];
  }

  // Handle locale tags like 'te-IN', 'hi_IN', 'ta-LK'
  const baseCode = trimmed.split(/[-_]/)[0];
  if (baseCode && LANGUAGE_MAP[baseCode]) {
    return LANGUAGE_MAP[baseCode];
  }

  return LANGUAGE_MAP[DEFAULT_LANGUAGE_CODE];
}

/**
 * Checks whether an input normalizes directly to a supported language
 * without relying on the English fallback (except when input is English).
 *
 * @param {string | null | undefined} code
 * @returns {boolean}
 */
export function isSupportedLanguage(code) {
  if (typeof code !== 'string') return false;
  const trimmed = code.trim().toLowerCase();
  if (!trimmed) return false;
  const baseCode = trimmed.split(/[-_]/)[0];
  return Boolean(LANGUAGE_MAP[trimmed] || LANGUAGE_MAP[baseCode]);
}
