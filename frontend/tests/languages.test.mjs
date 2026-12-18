import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LANGUAGE_MAP,
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  UI_LABELS,
  formatUiPrompt,
  getUiLabels,
  isSupportedLanguageCode,
  resolveLanguage,
  resolveLanguageCode,
} from '../lib/config/languages.ts';

const EXPECTED_CODES = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa'];

test('SUPPORTED_LANGUAGES contains exactly the 10 canonical languages', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 10);
  assert.deepEqual([...SUPPORTED_LANGUAGE_CODES], EXPECTED_CODES);

  for (const lang of SUPPORTED_LANGUAGES) {
    assert.ok(lang.code, 'code must be non-empty');
    assert.ok(lang.name.trim().length > 0, `${lang.code} name must be non-empty`);
    assert.ok(
      lang.nativeLabel.trim().length > 0,
      `${lang.code} nativeLabel must be non-empty`
    );
    assert.equal(lang.direction, 'ltr', `${lang.code} direction must be ltr`);
    assert.ok(lang.fontStack.trim().length > 0, `${lang.code} fontStack must be set`);
    assert.equal(LANGUAGE_MAP[lang.code], lang);
  }
});

test('isSupportedLanguageCode validates only canonical 10 codes', () => {
  for (const code of EXPECTED_CODES) {
    assert.equal(isSupportedLanguageCode(code), true);
  }
  assert.equal(isSupportedLanguageCode('fr'), false);
  assert.equal(isSupportedLanguageCode('te-IN'), false);
  assert.equal(isSupportedLanguageCode(''), false);
});

test('resolveLanguageCode and resolveLanguage normalize locale strings and fallback to en', () => {
  assert.equal(resolveLanguageCode('te'), 'te');
  assert.equal(resolveLanguageCode('te-IN'), 'te');
  assert.equal(resolveLanguageCode('HI_in'), 'hi');
  assert.equal(resolveLanguageCode('  ta-LK  '), 'ta');
  assert.equal(resolveLanguageCode('Kannada'), 'kn');
  assert.equal(resolveLanguageCode('తెలుగు'), 'te');
  assert.equal(resolveLanguageCode('fr-FR'), 'en');
  assert.equal(resolveLanguageCode(''), 'en');
  assert.equal(resolveLanguageCode(null), 'en');
  assert.equal(resolveLanguageCode(undefined), 'en');

  assert.equal(resolveLanguage('ml-IN').code, 'ml');
  assert.equal(resolveLanguage('ml-IN').nativeLabel, 'മലയാളം');
  assert.equal(resolveLanguage('unknown').code, 'en');
});

test('UI_LABELS provides non-empty translations for every label key across all 10 languages', () => {
  const englishKeys = Object.keys(UI_LABELS.en);
  assert.ok(englishKeys.length >= 20);

  for (const code of EXPECTED_CODES) {
    const dict = UI_LABELS[code];
    assert.ok(dict, `Missing UI_LABELS entry for ${code}`);
    assert.deepEqual(
      Object.keys(dict).sort(),
      [...englishKeys].sort(),
      `UI_LABELS keys mismatch for ${code}`
    );

    for (const key of englishKeys) {
      const value = dict[key];
      assert.equal(typeof value, 'string', `${code}.${key} must be a string`);
      assert.ok(value.trim().length > 0, `${code}.${key} must be non-empty`);
    }
  }
});

test('getUiLabels and formatUiPrompt work across languages', () => {
  const teLabels = getUiLabels('te-IN');
  assert.equal(teLabels.runAnalysis, UI_LABELS.te.runAnalysis);

  const fallbackLabels = getUiLabels('es');
  assert.equal(fallbackLabels.runAnalysis, UI_LABELS.en.runAnalysis);

  const prompt = formatUiPrompt(UI_LABELS.en.promptFlaggedBiomarker, {
    name: 'HbA1c',
    value: '9.2 %',
    ref: 'Below 5.7 %',
  });
  assert.equal(prompt, 'Why is my HbA1c (9.2 %) flagged outside Below 5.7 %?');
});
