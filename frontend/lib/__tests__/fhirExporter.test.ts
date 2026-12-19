import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { StoredReport } from '../db.ts';
import {
  ANON_PATIENT_IDENTIFIER_SYSTEM,
  buildFhirBundle,
  downloadFhirBundle,
  FHIR_DIAGNOSTIC_CATEGORY_SYSTEM,
  FHIR_EDUCATIONAL_DISCLAIMER,
  FHIR_INTERPRETATION_SYSTEM,
  FHIR_OBSERVATION_CATEGORY_SYSTEM,
  validateFhirBundle,
  // @ts-expect-error TS5097: Node v24 direct test execution requires explicit .ts extension
} from '../fhirExporter.ts';

function createSampleReport(): StoredReport {
  return {
    id: 1,
    reportId: 'rpt-fhir-001',
    userId: 'local-user',
    patientLabel: 'Synthetic Patient A',
    reportDate: '2026-07-18',
    fileName: 'Review_Panel.pdf',
    language: 'en',
    riskScore: 72,
    riskLevel: 'High',
    primaryFocus: 'Elevated Glucose and Critical Potassium',
    clinicalExplanation: 'Fasting glucose is elevated and potassium is critically high.',
    recommendedGuidance: ['Seek prompt clinician follow-up.'],
    doctorQuestions: ['What repeat labs should be ordered?'],
    biomarkers: [
      {
        name: 'Hemoglobin',
        displayName: 'Hemoglobin',
        value: 11.4,
        unit: 'g/dL',
        normalizedValue: 11.4,
        normalizedUnit: 'g/dL',
        refMin: 12.5,
        refMax: 16.5,
        status: 'low',
      },
      {
        name: 'Total Cholesterol',
        displayName: 'Total Cholesterol',
        value: 185,
        unit: 'mg/dL',
        normalizedValue: 185,
        normalizedUnit: 'mg/dL',
        refMin: 125,
        refMax: 200,
        status: 'normal',
      },
      {
        name: 'Fasting Glucose',
        displayName: 'Fasting Glucose',
        value: 8.2,
        unit: 'mmol/L',
        normalizedValue: 147.7,
        normalizedUnit: 'mg/dL',
        refMin: 70,
        refMax: 99,
        status: 'high',
      },
      {
        name: 'Potassium',
        displayName: 'Potassium',
        value: 6.8,
        unit: 'mEq/L',
        normalizedValue: 6.8,
        normalizedUnit: 'mEq/L',
        refMin: 3.5,
        refMax: 5.1,
        status: 'critical',
      },
    ],
    rawAnalysisJson: {},
    createdAt: Date.parse('2026-07-18T10:00:00Z'),
  };
}

describe('fhirExporter', () => {
  it('builds a valid ABDM-ready FHIR R4 Bundle with anonymized Patient', () => {
    const report = createSampleReport();
    const bundle = buildFhirBundle(report);
    const validation = validateFhirBundle(bundle);

    assert.equal(validation.valid, true, validation.errors.join('; '));
    assert.deepEqual(validation.errors, []);
    assert.equal(validation.resourceCount, 6); // 1 Patient + 4 Observations + 1 DiagnosticReport
    assert.equal(bundle.resourceType, 'Bundle');
    assert.equal(bundle.type, 'collection');

    const patient = bundle.entry.find((e) => e.resource.resourceType === 'Patient')?.resource;
    assert.ok(patient && patient.resourceType === 'Patient');
    assert.equal(patient.identifier[0].use, 'temp');
    assert.equal(patient.identifier[0].system, ANON_PATIENT_IDENTIFIER_SYSTEM);
    // Ensure zero PII fields exist on Patient resource
    assert.equal('name' in patient, false);
    assert.equal('telecom' in patient, false);
    assert.equal('address' in patient, false);
    assert.equal(patient.id.includes('Synthetic'), false);
  });

  it('maps HL7 v3 interpretation codes accurately (L, N, H, HH)', () => {
    const bundle = buildFhirBundle(createSampleReport());
    const obsEntries = bundle.entry
      .map((e) => e.resource)
      .filter((r) => r.resourceType === 'Observation');

    assert.equal(obsEntries.length, 4);

    const byName = new Map(obsEntries.map((o) => [o.code.text, o]));
    assert.equal(byName.get('Hemoglobin')?.interpretation[0].coding?.[0].code, 'L');
    assert.equal(byName.get('Total Cholesterol')?.interpretation[0].coding?.[0].code, 'N');
    assert.equal(byName.get('Fasting Glucose')?.interpretation[0].coding?.[0].code, 'H');
    assert.equal(byName.get('Potassium')?.interpretation[0].coding?.[0].code, 'HH');

    for (const obs of obsEntries) {
      assert.equal(obs.status, 'final');
      assert.equal(obs.category[0].coding?.[0].system, FHIR_OBSERVATION_CATEGORY_SYSTEM);
      assert.equal(obs.interpretation[0].coding?.[0].system, FHIR_INTERPRETATION_SYSTEM);
      assert.equal(obs.effectiveDateTime, '2026-07-18');
    }

    const glucose = byName.get('Fasting Glucose');
    assert.equal(glucose?.valueQuantity.value, 147.7);
    assert.equal(glucose?.valueQuantity.unit, 'mg/dL');
    assert.equal(glucose?.referenceRange?.[0].low?.value, 70);
    assert.equal(glucose?.referenceRange?.[0].high?.value, 99);
  });

  it('links DiagnosticReport result[] references to all Observations and appends disclaimer', () => {
    const bundle = buildFhirBundle(createSampleReport());
    const diag = bundle.entry
      .map((e) => e.resource)
      .find((r) => r.resourceType === 'DiagnosticReport');

    assert.ok(diag && diag.resourceType === 'DiagnosticReport');
    assert.equal(diag.status, 'final');
    assert.equal(diag.category[0].coding?.[0].system, FHIR_DIAGNOSTIC_CATEGORY_SYSTEM);
    assert.equal(diag.category[0].coding?.[0].code, 'LAB');
    assert.equal(diag.code.text, 'MediScan AI Parsed Lab Report');
    assert.equal(diag.result.length, 4);
    assert.ok(diag.conclusion.includes('Fasting glucose is elevated'));
    assert.ok(diag.conclusion.includes(FHIR_EDUCATIONAL_DISCLAIMER));
  });

  it('detects invalid FHIR bundles with clear errors', () => {
    assert.equal(validateFhirBundle(null).valid, false);
    assert.equal(validateFhirBundle({ resourceType: 'Patient' }).valid, false);

    const broken = buildFhirBundle(createSampleReport()) as unknown as {
      resourceType: string;
      type: string;
      entry: Array<{ resource: Record<string, unknown> }>;
    };

    // Corrupt Observation valueQuantity and break DiagnosticReport result reference
    broken.entry[1].resource.valueQuantity = { value: Number.NaN, unit: '' };
    broken.entry[broken.entry.length - 1].resource.result = [
      { reference: 'Observation/does-not-exist' },
    ];
    // Remove Patient entry
    broken.entry.shift();

    const result = validateFhirBundle(broken);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('Patient')));
    assert.ok(result.errors.some((e) => e.includes('valueQuantity.value')));
    assert.ok(result.errors.some((e) => e.includes('valueQuantity.unit')));
    assert.ok(result.errors.some((e) => e.includes('does-not-exist')));
  });

  it('is SSR-safe when calling downloadFhirBundle outside the browser', () => {
    const res = downloadFhirBundle(createSampleReport());
    assert.equal(res.fileName, 'mediscan-fhir-r4-2026-07-18.json');
    assert.equal(res.validation.valid, true);
    assert.equal(res.bundle.resourceType, 'Bundle');
  });
});
