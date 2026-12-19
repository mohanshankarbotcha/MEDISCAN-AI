import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCTORS_DIRECTORY,
  matchDoctorsForReport,
  // @ts-expect-error TS5097: Node v24 direct test execution requires explicit .ts extension
} from '../doctorMatcher.ts';

describe('doctorsDirectory.json integrity', () => {
  it('contains verified AP doctors with unique IDs and required fields', () => {
    assert.ok(DOCTORS_DIRECTORY.length >= 50, `Expected >= 50 doctors, got ${DOCTORS_DIRECTORY.length}`);

    const ids = new Set<string>();
    for (const doc of DOCTORS_DIRECTORY) {
      assert.ok(doc.id && doc.id.startsWith('doc-'), `Invalid id: ${doc.id}`);
      assert.equal(ids.has(doc.id), false, `Duplicate id: ${doc.id}`);
      ids.add(doc.id);

      assert.ok(doc.name.trim().length > 0, `Blank name on ${doc.id}`);
      assert.ok(doc.specialty.trim().length > 0, `Blank specialty on ${doc.id}`);
      assert.ok(doc.hospitalName.trim().length > 0, `Blank hospital on ${doc.id}`);
      assert.ok(doc.city.trim().length > 0, `Blank city on ${doc.id}`);
      assert.ok(doc.address.trim().length > 0, `Blank address on ${doc.id}`);
      assert.ok(Array.isArray(doc.domainTags) && doc.domainTags.length > 0);
    }
  });
});

describe('matchDoctorsForReport', () => {
  it('ranks Endocrinology / Diabetology first for high HbA1c even with normal Hemoglobin', () => {
    const result = matchDoctorsForReport({
      primaryFocus: 'Elevated HbA1c and Fasting Glucose',
      clinicalExplanation: 'Blood sugar markers are above target while hemoglobin is normal.',
      biomarkers: [
        { name: 'Hemoglobin', status: 'normal' },
        { name: 'HbA1c', status: 'high' },
        { name: 'Fasting Glucose', status: 'high' },
      ],
    });

    assert.equal(result.usedFallback, false);
    assert.equal(result.matchedDomains[0], 'Endocrinology / Diabetology');
    assert.ok(result.doctors.length > 0);
    assert.equal(result.doctors[0].specialty, 'Endocrinology & Diabetes');
    assert.ok(result.availableCities.length >= 2);
  });

  it('ranks Cardiology first for elevated Lipid / Cholesterol panel', () => {
    const result = matchDoctorsForReport({
      primaryFocus: 'Dyslipidemia',
      clinicalExplanation: 'Total cholesterol and LDL cholesterol are elevated.',
      biomarkers: [
        { name: 'Total Cholesterol', status: 'high' },
        { name: 'LDL Cholesterol', status: 'high' },
        { name: 'HDL Cholesterol', status: 'low' },
      ],
    });

    assert.equal(result.usedFallback, false);
    assert.equal(result.matchedDomains[0], 'Cardiology');
    assert.ok(result.doctors.length >= 3);
    assert.equal(result.doctors[0].specialty, 'Cardiology');
  });

  it('matches Nephrology for elevated Creatinine / Urea', () => {
    const result = matchDoctorsForReport({
      primaryFocus: 'Reduced Renal Filtration',
      clinicalExplanation: 'Serum creatinine is elevated.',
      biomarkers: [
        { name: 'Creatinine', status: 'high' },
        { name: 'Potassium', status: 'critical' },
      ],
    });

    assert.equal(result.usedFallback, false);
    assert.equal(result.matchedDomains[0], 'Nephrology');
    assert.equal(result.doctors[0].specialty, 'Nephrology');
  });

  it('falls back cleanly to General Medicine when all biomarkers are normal', () => {
    const result = matchDoctorsForReport({
      primaryFocus: 'Healthy Baseline Metabolic Profile',
      clinicalExplanation: 'All lab values are within normal adult reference ranges.',
      biomarkers: [
        { name: 'Fasting Glucose', status: 'normal' },
        { name: 'HbA1c', status: 'normal' },
        { name: 'Hemoglobin', status: 'normal' },
      ],
    });

    assert.equal(result.usedFallback, true);
    assert.deepEqual(result.matchedDomains, ['General Medicine']);
    assert.ok(result.doctors.length > 0);
    assert.ok(result.doctors.every((d) => d.specialty === 'General Medicine'));
    assert.ok(result.doctors.every((d) => d.isFallback === true));
  });

  it('filters matched doctors by city cleanly', () => {
    const allResult = matchDoctorsForReport({
      primaryFocus: 'High Cholesterol',
      clinicalExplanation: 'Elevated LDL cholesterol.',
      biomarkers: [{ name: 'LDL Cholesterol', status: 'high' }],
    }, undefined, 10);

    assert.ok(allResult.availableCities.includes('Rajahmundry'));

    const rajResult = matchDoctorsForReport(
      {
        primaryFocus: 'High Cholesterol',
        clinicalExplanation: 'Elevated LDL cholesterol.',
        biomarkers: [{ name: 'LDL Cholesterol', status: 'high' }],
      },
      'Rajahmundry',
      10
    );

    assert.ok(rajResult.doctors.length > 0);
    assert.ok(rajResult.doctors.every((d) => d.city === 'Rajahmundry'));
  });
});
