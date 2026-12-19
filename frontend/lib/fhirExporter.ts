import type { NormalizedBiomarker, StoredReport } from './db';

export const FHIR_EDUCATIONAL_DISCLAIMER =
  'Educational decision support only — not a medical diagnosis or prescription.';

export const FHIR_OBSERVATION_CATEGORY_SYSTEM =
  'http://terminology.hl7.org/CodeSystem/observation-category';
export const FHIR_DIAGNOSTIC_CATEGORY_SYSTEM =
  'http://terminology.hl7.org/CodeSystem/v2-0074';
export const FHIR_INTERPRETATION_SYSTEM =
  'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation';
export const ANON_PATIENT_IDENTIFIER_SYSTEM = 'urn:mediscan-ai:anon-patient';

export type FhirInterpretationCode = 'L' | 'N' | 'H' | 'HH';

export interface FhirCoding {
  system: string;
  code: string;
  display?: string;
}

export interface FhirCodeableConcept {
  coding?: FhirCoding[];
  text?: string;
}

export interface FhirReference {
  reference: string;
}

export interface FhirIdentifier {
  use: 'temp';
  system: string;
  value: string;
}

export interface FhirQuantity {
  value: number;
  unit: string;
}

export interface FhirReferenceRange {
  low?: FhirQuantity;
  high?: FhirQuantity;
}

export interface FhirPatientResource {
  resourceType: 'Patient';
  id: string;
  identifier: FhirIdentifier[];
}

export interface FhirObservationResource {
  resourceType: 'Observation';
  id: string;
  status: 'final';
  category: FhirCodeableConcept[];
  code: { text: string };
  subject: FhirReference;
  effectiveDateTime: string;
  valueQuantity: FhirQuantity;
  referenceRange?: FhirReferenceRange[];
  interpretation: FhirCodeableConcept[];
}

export interface FhirDiagnosticReportResource {
  resourceType: 'DiagnosticReport';
  id: string;
  status: 'final';
  category: FhirCodeableConcept[];
  code: { text: string };
  subject: FhirReference;
  effectiveDateTime: string;
  result: FhirReference[];
  conclusion: string;
}

export type FhirResource =
  | FhirPatientResource
  | FhirObservationResource
  | FhirDiagnosticReportResource;

export interface FhirBundleEntry {
  fullUrl: string;
  resource: FhirResource;
}

export interface FhirBundle {
  resourceType: 'Bundle';
  id: string;
  type: 'collection';
  timestamp: string;
  entry: FhirBundleEntry[];
}

export interface FhirValidationResult {
  valid: boolean;
  errors: string[];
  resourceCount: number;
}

export interface DownloadFhirBundleResult {
  fileName: string;
  validation: FhirValidationResult;
  bundle: FhirBundle;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function sanitizeFhirId(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9\-.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function mapInterpretation(
  status: NormalizedBiomarker['status']
): { code: FhirInterpretationCode; display: string } {
  switch (status) {
    case 'low':
      return { code: 'L', display: 'Low' };
    case 'high':
      return { code: 'H', display: 'High' };
    case 'critical':
      return { code: 'HH', display: 'Critical high' };
    case 'normal':
    default:
      return { code: 'N', display: 'Normal' };
  }
}

function buildReferenceRange(
  biomarker: NormalizedBiomarker
): FhirReferenceRange[] | undefined {
  const hasLow =
    typeof biomarker.refMin === 'number' && Number.isFinite(biomarker.refMin);
  const hasHigh =
    typeof biomarker.refMax === 'number' && Number.isFinite(biomarker.refMax);

  if (!hasLow && !hasHigh) {
    return undefined;
  }

  const unit = biomarker.normalizedUnit || biomarker.unit || '';
  const range: FhirReferenceRange = {};
  if (hasLow) {
    range.low = { value: biomarker.refMin as number, unit };
  }
  if (hasHigh) {
    range.high = { value: biomarker.refMax as number, unit };
  }
  return [range];
}

function formatSafeReportDate(reportDate: string | undefined): string {
  if (reportDate) {
    const isoPrefix = reportDate.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoPrefix?.[1]) {
      return isoPrefix[1];
    }
  }
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildFhirBundle(report: StoredReport): FhirBundle {
  const safeReportId = sanitizeFhirId(report.reportId || 'report', 'report');
  const patientSeed = `${report.userId || 'local-user'}:${report.patientLabel || 'anon'}`;
  const patientId = sanitizeFhirId(`anon-${fnv1aHex(patientSeed)}`, 'anon-patient');
  const bundleTimestamp =
    typeof report.createdAt === 'number' && Number.isFinite(report.createdAt)
      ? new Date(report.createdAt).toISOString()
      : new Date().toISOString();
  const effectiveDateTime = formatSafeReportDate(report.reportDate);

  const patientResource: FhirPatientResource = {
    resourceType: 'Patient',
    id: patientId,
    identifier: [
      {
        use: 'temp',
        system: ANON_PATIENT_IDENTIFIER_SYSTEM,
        value: patientId,
      },
    ],
  };

  const observationEntries: FhirBundleEntry[] = [];
  const resultRefs: FhirReference[] = [];

  for (let i = 0; i < (report.biomarkers || []).length; i += 1) {
    const bm = report.biomarkers[i];
    const nameSlug = sanitizeFhirId(
      (bm.displayName || bm.name || `marker-${i + 1}`).toLowerCase(),
      `marker-${i + 1}`
    ).slice(0, 32);
    const obsId = sanitizeFhirId(`obs-${i + 1}-${nameSlug}`, `obs-${i + 1}`);
    const interp = mapInterpretation(bm.status);
    const referenceRange = buildReferenceRange(bm);
    const unit = bm.normalizedUnit || bm.unit || '';

    const observation: FhirObservationResource = {
      resourceType: 'Observation',
      id: obsId,
      status: 'final',
      category: [
        {
          coding: [
            {
              system: FHIR_OBSERVATION_CATEGORY_SYSTEM,
              code: 'laboratory',
              display: 'Laboratory',
            },
          ],
        },
      ],
      code: {
        text: bm.displayName || bm.name,
      },
      subject: {
        reference: `Patient/${patientId}`,
      },
      effectiveDateTime,
      valueQuantity: {
        value: bm.normalizedValue,
        unit,
      },
      ...(referenceRange ? { referenceRange } : {}),
      interpretation: [
        {
          coding: [
            {
              system: FHIR_INTERPRETATION_SYSTEM,
              code: interp.code,
              display: interp.display,
            },
          ],
        },
      ],
    };

    observationEntries.push({
      fullUrl: `urn:uuid:${obsId}`,
      resource: observation,
    });
    resultRefs.push({
      reference: `Observation/${obsId}`,
    });
  }

  const trimmedExplanation = report.clinicalExplanation?.trim() || '';
  const conclusion = trimmedExplanation
    ? `${trimmedExplanation}\n\n${FHIR_EDUCATIONAL_DISCLAIMER}`
    : FHIR_EDUCATIONAL_DISCLAIMER;

  const diagnosticReportId = sanitizeFhirId(
    `dr-${safeReportId.slice(0, 56)}`,
    'dr-report'
  );
  const diagnosticReport: FhirDiagnosticReportResource = {
    resourceType: 'DiagnosticReport',
    id: diagnosticReportId,
    status: 'final',
    category: [
      {
        coding: [
          {
            system: FHIR_DIAGNOSTIC_CATEGORY_SYSTEM,
            code: 'LAB',
            display: 'Laboratory',
          },
        ],
      },
    ],
    code: {
      text: 'MediScan AI Parsed Lab Report',
    },
    subject: {
      reference: `Patient/${patientId}`,
    },
    effectiveDateTime,
    result: resultRefs,
    conclusion,
  };

  const entry: FhirBundleEntry[] = [
    {
      fullUrl: `urn:uuid:${patientId}`,
      resource: patientResource,
    },
    ...observationEntries,
    {
      fullUrl: `urn:uuid:${diagnosticReportId}`,
      resource: diagnosticReport,
    },
  ];

  return {
    resourceType: 'Bundle',
    id: sanitizeFhirId(`bundle-${safeReportId.slice(0, 56)}`, 'bundle-mediscan'),
    type: 'collection',
    timestamp: bundleTimestamp,
    entry,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateFhirBundle(bundle: unknown): FhirValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(bundle)) {
    return {
      valid: false,
      errors: ['Bundle must be a non-null JSON object.'],
      resourceCount: 0,
    };
  }

  if (bundle.resourceType !== 'Bundle') {
    errors.push('Bundle.resourceType must be "Bundle".');
  }

  if (bundle.type !== 'collection') {
    errors.push('Bundle.type must be "collection".');
  }

  if (!Array.isArray(bundle.entry) || bundle.entry.length === 0) {
    errors.push('Bundle.entry must be a non-empty array.');
    return {
      valid: false,
      errors,
      resourceCount: 0,
    };
  }

  const patientIds = new Set<string>();
  const observationIds = new Set<string>();
  const observations: Array<{ idx: number; resource: Record<string, unknown> }> = [];
  const diagnosticReports: Array<{ idx: number; resource: Record<string, unknown> }> = [];

  for (let i = 0; i < bundle.entry.length; i += 1) {
    const entry = bundle.entry[i];
    if (!isPlainObject(entry) || !isPlainObject(entry.resource)) {
      errors.push(`Bundle.entry[${i}].resource must be an object.`);
      continue;
    }

    const res = entry.resource;
    const rt = res.resourceType;
    const id = typeof res.id === 'string' ? res.id.trim() : '';

    if (rt === 'Patient') {
      if (!id) {
        errors.push(`Patient at entry[${i}] is missing a non-empty id.`);
      } else {
        patientIds.add(`Patient/${id}`);
      }
    } else if (rt === 'Observation') {
      if (!id) {
        errors.push(`Observation at entry[${i}] is missing a non-empty id.`);
      } else {
        observationIds.add(`Observation/${id}`);
      }
      observations.push({ idx: i, resource: res });
    } else if (rt === 'DiagnosticReport') {
      diagnosticReports.push({ idx: i, resource: res });
    }
  }

  if (patientIds.size === 0) {
    errors.push('Bundle must contain at least one Patient resource.');
  }

  for (const { idx, resource } of observations) {
    const status = typeof resource.status === 'string' ? resource.status.trim() : '';
    if (!status) {
      errors.push(`Observation[${idx}] is missing status.`);
    }

    const code = resource.code;
    const codeText =
      isPlainObject(code) && typeof code.text === 'string' ? code.text.trim() : '';
    if (!codeText) {
      errors.push(`Observation[${idx}] is missing code.text.`);
    }

    const vq = resource.valueQuantity;
    if (!isPlainObject(vq)) {
      errors.push(`Observation[${idx}] is missing valueQuantity.`);
    } else {
      if (typeof vq.value !== 'number' || !Number.isFinite(vq.value)) {
        errors.push(`Observation[${idx}].valueQuantity.value must be a finite number.`);
      }
      if (typeof vq.unit !== 'string' || !vq.unit.trim()) {
        errors.push(`Observation[${idx}].valueQuantity.unit must be a non-empty string.`);
      }
    }

    const subjectRef =
      isPlainObject(resource.subject) && typeof resource.subject.reference === 'string'
        ? resource.subject.reference.trim()
        : '';
    if (!subjectRef || !patientIds.has(subjectRef)) {
      errors.push(
        `Observation[${idx}].subject.reference ("${subjectRef}") does not resolve to a Patient in the Bundle.`
      );
    }
  }

  if (diagnosticReports.length === 0) {
    errors.push('Bundle must contain at least one DiagnosticReport resource.');
  }

  for (const { idx, resource } of diagnosticReports) {
    const id = typeof resource.id === 'string' ? resource.id.trim() : '';
    if (!id) {
      errors.push(`DiagnosticReport[${idx}] is missing a non-empty id.`);
    }

    const status = typeof resource.status === 'string' ? resource.status.trim() : '';
    if (!status) {
      errors.push(`DiagnosticReport[${idx}] is missing status.`);
    }

    const subjectRef =
      isPlainObject(resource.subject) && typeof resource.subject.reference === 'string'
        ? resource.subject.reference.trim()
        : '';
    if (!subjectRef || !patientIds.has(subjectRef)) {
      errors.push(
        `DiagnosticReport[${idx}].subject.reference ("${subjectRef}") does not resolve to a Patient in the Bundle.`
      );
    }

    if (!Array.isArray(resource.result)) {
      errors.push(`DiagnosticReport[${idx}].result must be an array of references.`);
    } else {
      for (let r = 0; r < resource.result.length; r += 1) {
        const refObj = resource.result[r];
        const ref =
          isPlainObject(refObj) && typeof refObj.reference === 'string'
            ? refObj.reference.trim()
            : '';
        if (!ref || !observationIds.has(ref)) {
          errors.push(
            `DiagnosticReport[${idx}].result[${r}].reference ("${ref}") does not resolve to an Observation in the Bundle.`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    resourceCount: bundle.entry.length,
  };
}

export function downloadFhirBundle(report: StoredReport): DownloadFhirBundleResult {
  const bundle = buildFhirBundle(report);
  const validation = validateFhirBundle(bundle);
  const safeDate = formatSafeReportDate(report.reportDate);
  const fileName = `mediscan-fhir-r4-${safeDate}.json`;

  if (
    validation.valid &&
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], {
      type: 'application/fhir+json;charset=utf-8',
    });
    const objectUrl = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }

  return { fileName, validation, bundle };
}
