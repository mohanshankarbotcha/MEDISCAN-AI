import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalBiomarkerKey,
  computeTrendDelta,
  convertUnit,
  normalizeBiomarkerValue,
  // @ts-expect-error TS5097: Node v24 direct test execution requires explicit .ts extension
} from '../unitNormalizer.ts';

describe('unitNormalizer', () => {
  it('converts Fasting Glucose mmol/L <-> mg/dL', () => {
    const forward = normalizeBiomarkerValue('Fasting Glucose', 6.1, 'mmol/L');
    assert.equal(forward.normalizedValue, 109.9);
    assert.equal(forward.normalizedUnit, 'mg/dL');
    assert.equal(forward.wasConverted, true);

    const reverse = convertUnit(109.9, 'mg/dL', 'mmol/L', 'Fasting Glucose');
    assert.equal(reverse, 6.1);
  });

  it('converts Total Cholesterol / LDL / HDL mmol/L <-> mg/dL', () => {
    const total = normalizeBiomarkerValue('Total Cholesterol', 5.2, 'mmol/L');
    assert.equal(total.normalizedValue, 201.1);
    assert.equal(total.normalizedUnit, 'mg/dL');
    assert.equal(total.wasConverted, true);

    assert.equal(convertUnit(201.1, 'mg/dL', 'mmol/L', 'Total Cholesterol'), 5.2);
    assert.equal(convertUnit(3.0, 'mmol/L', 'mg/dL', 'LDL Cholesterol'), 116);
    assert.equal(convertUnit(1.5, 'mmol/L', 'mg/dL', 'HDL Cholesterol'), 58);
  });

  it('converts Triglycerides mmol/L <-> mg/dL', () => {
    const forward = normalizeBiomarkerValue('Triglycerides', 1.7, 'mmol/L');
    assert.equal(forward.normalizedValue, 150.6);
    assert.equal(forward.normalizedUnit, 'mg/dL');
    assert.equal(forward.wasConverted, true);

    const reverse = convertUnit(150.6, 'mg/dL', 'mmol/L', 'Triglycerides');
    assert.equal(reverse, 1.7);
  });

  it('converts HbA1c mmol/mol <-> %', () => {
    const forward = normalizeBiomarkerValue('HbA1c', 48, 'mmol/mol');
    assert.equal(forward.normalizedValue, 6.54);
    assert.equal(forward.normalizedUnit, '%');
    assert.equal(forward.wasConverted, true);

    const reverse = convertUnit(6.54, '%', 'mmol/mol', 'HbA1c');
    assert.ok(Math.abs(reverse - 48) <= 0.1, `Expected ~48 mmol/mol, got ${reverse}`);
  });

  it('converts Hemoglobin g/L <-> g/dL', () => {
    const forward = normalizeBiomarkerValue('Hemoglobin', 125, 'g/L');
    assert.equal(forward.normalizedValue, 12.5);
    assert.equal(forward.normalizedUnit, 'g/dL');
    assert.equal(forward.wasConverted, true);

    const reverse = convertUnit(12.5, 'g/dL', 'g/L', 'Hemoglobin');
    assert.equal(reverse, 125);
  });

  it('converts Creatinine µmol/L (and ASCII umol/L) <-> mg/dL', () => {
    const forwardUnicode = normalizeBiomarkerValue('Creatinine', 88.4, 'µmol/L');
    assert.equal(forwardUnicode.normalizedValue, 1);
    assert.equal(forwardUnicode.normalizedUnit, 'mg/dL');
    assert.equal(forwardUnicode.wasConverted, true);

    const forwardAscii = normalizeBiomarkerValue('Creatinine', 88.4, 'umol/L');
    assert.equal(forwardAscii.normalizedValue, 1);
    assert.equal(forwardAscii.normalizedUnit, 'mg/dL');

    const reverse = convertUnit(1.0, 'mg/dL', 'µmol/L', 'Creatinine');
    assert.equal(reverse, 88.4);
  });

  it('preserves already-normalized units with wasConverted = false', () => {
    const res = normalizeBiomarkerValue('Fasting Glucose', 95, 'mg/dl');
    assert.equal(res.normalizedValue, 95);
    assert.equal(res.normalizedUnit, 'mg/dL');
    assert.equal(res.wasConverted, false);
  });
});

describe('computeTrendDelta', () => {
  it('flags >20% jump as significantChange = true', () => {
    const delta = computeTrendDelta(
      { normalizedValue: 100, status: 'normal' },
      { normalizedValue: 125, status: 'high' }
    );
    assert.equal(delta.percentChange, 25);
    assert.equal(delta.significantChange, true);
    assert.equal(delta.crossedBound, true);
    assert.equal(delta.direction, 'up');
  });

  it('does not flag <=20% change (15% and exact 20%)', () => {
    const d15 = computeTrendDelta(
      { normalizedValue: 100, status: 'normal' },
      { normalizedValue: 115, status: 'normal' }
    );
    assert.equal(d15.percentChange, 15);
    assert.equal(d15.significantChange, false);
    assert.equal(d15.crossedBound, false);
    assert.equal(d15.direction, 'up');

    const d20 = computeTrendDelta(
      { normalizedValue: 100, status: 'normal' },
      { normalizedValue: 120, status: 'normal' }
    );
    assert.equal(d20.percentChange, 20);
    assert.equal(d20.significantChange, false);
  });

  it('flags reference-bound crossing in both directions', () => {
    const upCross = computeTrendDelta(
      { normalizedValue: 97, status: 'normal' },
      { normalizedValue: 102, status: 'high' }
    );
    assert.equal(upCross.crossedBound, true);
    assert.equal(upCross.significantChange, false);

    const downCross = computeTrendDelta(
      { normalizedValue: 12.1, status: 'low' },
      { normalizedValue: 12.8, status: 'normal' }
    );
    assert.equal(downCross.crossedBound, true);
    assert.equal(downCross.direction, 'up');
  });

  it('handles zero baseline without NaN or Infinity', () => {
    const delta = computeTrendDelta(
      { normalizedValue: 0, status: 'normal' },
      { normalizedValue: 10, status: 'high' }
    );
    assert.equal(Number.isFinite(delta.percentChange), true);
    assert.equal(delta.percentChange, 0);
    assert.equal(delta.significantChange, false);
    assert.equal(delta.crossedBound, true);
    assert.equal(delta.direction, 'up');
  });

  it('reports stable direction when values match', () => {
    const delta = computeTrendDelta(
      { normalizedValue: 5.6, status: 'normal' },
      { normalizedValue: 5.6, status: 'normal' }
    );
    assert.equal(delta.percentChange, 0);
    assert.equal(delta.direction, 'stable');
    assert.equal(delta.significantChange, false);
    assert.equal(delta.crossedBound, false);
  });
});

describe('canonicalBiomarkerKey', () => {
  it('unifies Fasting Glucose aliases', () => {
    assert.equal(canonicalBiomarkerKey('Fasting Glucose'), 'fasting_glucose');
    assert.equal(canonicalBiomarkerKey('Fasting Blood Glucose'), 'fasting_glucose');
    assert.equal(canonicalBiomarkerKey('Glucose (Fasting)'), 'fasting_glucose');
    assert.equal(canonicalBiomarkerKey('FBS'), 'fasting_glucose');
  });

  it('keeps distinct biomarkers separate (HDL vs LDL vs Total, HbA1c vs Hemoglobin)', () => {
    assert.notEqual(
      canonicalBiomarkerKey('HDL Cholesterol'),
      canonicalBiomarkerKey('LDL Cholesterol')
    );
    assert.notEqual(
      canonicalBiomarkerKey('HDL Cholesterol'),
      canonicalBiomarkerKey('Total Cholesterol')
    );
    assert.equal(canonicalBiomarkerKey('HbA1c'), 'hba1c');
    assert.equal(canonicalBiomarkerKey('Hemoglobin'), 'hemoglobin');
    assert.notEqual(
      canonicalBiomarkerKey('HbA1c'),
      canonicalBiomarkerKey('Hemoglobin')
    );
  });
});
