import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRiskAlertScript,
  formatCountLabel,
  getUiStrings,
  ONBOARDING_STORAGE_KEY,
  UI_TRANSLATIONS,
  // @ts-expect-error TS5097: Node v24 direct test execution requires explicit .ts extension
} from '../uiTranslations.ts';

function collectLeafPaths(obj: Record<string, unknown>, prefix = ''): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childPath, childVal] of collectLeafPaths(
        value as Record<string, unknown>,
        path
      )) {
        map.set(childPath, childVal);
      }
    } else {
      map.set(path, value);
    }
  }
  return map;
}

describe('uiTranslations', () => {
  it('maintains 100% recursive key parity and non-empty strings across en, te, and hi', () => {
    const enMap = collectLeafPaths(UI_TRANSLATIONS.en as unknown as Record<string, unknown>);
    const teMap = collectLeafPaths(UI_TRANSLATIONS.te as unknown as Record<string, unknown>);
    const hiMap = collectLeafPaths(UI_TRANSLATIONS.hi as unknown as Record<string, unknown>);

    const enKeys = [...enMap.keys()].sort();
    const teKeys = [...teMap.keys()].sort();
    const hiKeys = [...hiMap.keys()].sort();

    assert.ok(enKeys.length >= 150, `Expected comprehensive dictionary, got ${enKeys.length} keys`);
    assert.deepEqual(teKeys, enKeys, 'Telugu keys must exactly match English keys');
    assert.deepEqual(hiKeys, enKeys, 'Hindi keys must exactly match English keys');

    for (const [lang, map] of [
      ['en', enMap],
      ['te', teMap],
      ['hi', hiMap],
    ] as const) {
      for (const [key, value] of map.entries()) {
        assert.equal(typeof value, 'string', `${lang}.${key} must be a string`);
        assert.ok(
          (value as string).trim().length > 0,
          `${lang}.${key} must not be empty`
        );
      }
    }
  });

  it('normalizes locale codes and falls back safely to English', () => {
    assert.equal(getUiStrings('te-IN'), UI_TRANSLATIONS.te);
    assert.equal(getUiStrings('TE'), UI_TRANSLATIONS.te);
    assert.equal(getUiStrings('hi_IN'), UI_TRANSLATIONS.hi);
    assert.equal(getUiStrings(' HI '), UI_TRANSLATIONS.hi);
    assert.equal(getUiStrings('EN'), UI_TRANSLATIONS.en);
    assert.equal(getUiStrings('en-US'), UI_TRANSLATIONS.en);

    // Fallback codes
    assert.equal(getUiStrings('ta'), UI_TRANSLATIONS.en);
    assert.equal(getUiStrings('kn'), UI_TRANSLATIONS.en);
    assert.equal(getUiStrings(''), UI_TRANSLATIONS.en);
    assert.equal(getUiStrings(null), UI_TRANSLATIONS.en);
    assert.equal(getUiStrings(undefined), UI_TRANSLATIONS.en);
  });

  it('builds exact risk alert scripts in en, te, and hi', () => {
    assert.equal(
      buildRiskAlertScript('en', 'High', 74, 3),
      'Attention level is High. Risk score is 74 out of 100. 3 values are outside the normal range.'
    );
    assert.equal(
      buildRiskAlertScript('te-IN', 'High', 74, 3),
      'మీ రిపోర్ట్‌లో 3 విలువలు సాధారణ స్థాయి కంటే భిన్నంగా ఉన్నాయి. రిస్క్ స్కోర్ 74.'
    );
    assert.equal(
      buildRiskAlertScript('hi_IN', 'Medium', 54, 2),
      'आपकी रिपोर्ट में 2 मान सामान्य सीमा से बाहर हैं। रिस्क स्कोर 54 है।'
    );
    // Fallback to English for other languages
    assert.equal(
      buildRiskAlertScript('ta', 'Low', 18, 0),
      'Attention level is Low. Risk score is 18 out of 100. 0 values are outside the normal range.'
    );
  });

  it('exports onboarding key and count formatter helper', () => {
    assert.equal(ONBOARDING_STORAGE_KEY, 'mediscan_onboarding_done');
    assert.equal(formatCountLabel(1, 'Report', 'Reports'), '1 Report');
    assert.equal(formatCountLabel(3, 'Report', 'Reports'), '3 Reports');
  });
});
