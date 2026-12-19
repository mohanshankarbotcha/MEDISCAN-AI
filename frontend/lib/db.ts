import Dexie, { type EntityTable } from 'dexie';

export interface NormalizedBiomarker {
  name: string;
  displayName?: string;
  value: number;
  unit: string;
  normalizedValue: number; // e.g., glucose normalized to mg/dL for R1 comparison
  normalizedUnit: string;
  refMin?: number;
  refMax?: number;
  status: 'low' | 'normal' | 'high' | 'critical';
  plainNote?: string;
}

export interface StoredReport {
  id?: number;
  reportId: string;
  userId: string; // 'local-user' now; swap with Supabase user.id later
  patientLabel: string; // e.g., 'Self' or 'Synthetic Patient A'
  reportDate: string; // ISO YYYY-MM-DD for chronological R1 trend lines
  fileName: string;
  language: string;
  riskScore: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  primaryFocus: string;
  clinicalExplanation: string;
  recommendedGuidance: string[];
  doctorQuestions: string[];
  biomarkers: NormalizedBiomarker[];
  rawAnalysisJson: Record<string, unknown>;
  createdAt: number;
}

export interface StoredChatMessage {
  id?: number;
  reportId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  language: string;
  createdAt: number;
}

export interface StoredAudioClip {
  key: string; // e.g., v3:te:<hash>
  userId: string;
  blob: Blob;
  mimeType: string;
  createdAt: number;
}

export const DEFAULT_USER_ID = 'local-user';
export const MEDISCAN_DB_NAME = 'MediScanLocalDB';
export const MEDISCAN_DB_VERSION = 1;

export class MediScanLocalDB extends Dexie {
  reports!: EntityTable<StoredReport, 'id'>;
  chatMessages!: EntityTable<StoredChatMessage, 'id'>;
  audioCache!: EntityTable<StoredAudioClip, 'key'>;

  constructor() {
    super(MEDISCAN_DB_NAME);
    this.version(MEDISCAN_DB_VERSION).stores({
      reports: '++id, &reportId, userId, patientLabel, reportDate, riskLevel, createdAt',
      chatMessages: '++id, reportId, userId, createdAt',
      audioCache: '&key, userId, createdAt',
    });
  }
}

export function isIndexedDBAvailable(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return typeof window.indexedDB !== 'undefined' && window.indexedDB !== null;
  } catch {
    return false;
  }
}

// Dexie v4 defers opening IndexedDB until a query executes, so instantiating
// at module scope is SSR-safe and guarantees a single shared DB instance.
export const db = new MediScanLocalDB();

export function getLocalDb(): MediScanLocalDB | null {
  return isIndexedDBAvailable() ? db : null;
}
