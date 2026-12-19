import doctorsData from './doctorsDirectory.json' with { type: 'json' };

export interface DoctorRecord {
  id: string;
  name: string;
  specialty: string;
  domainTags: string[];
  qualification?: string;
  role?: string;
  hospitalName: string;
  hospitalCategory?: string;
  city: string;
  address: string;
  phone?: string;
  timings?: string;
  fees?: string;
}

export interface MatchedDoctor extends DoctorRecord {
  matchScore: number;
  matchedDomain: string;
  matchReason: string;
  isFallback: boolean;
}

export interface DoctorMatchBiomarkerInput {
  name: string;
  status: string;
}

export interface DoctorMatchInput {
  primaryFocus?: string;
  clinicalExplanation?: string;
  biomarkers?: DoctorMatchBiomarkerInput[];
}

export interface DoctorMatchResult {
  matchedDomains: string[];
  availableCities: string[];
  doctors: MatchedDoctor[];
  usedFallback: boolean;
}

export interface DomainRule {
  domain: string;
  keywords: string[];
  specialtyPatterns: string[];
  secondarySpecialtyPatterns?: string[];
}

export const DOCTORS_DIRECTORY: DoctorRecord[] = doctorsData as DoctorRecord[];

export const DOMAIN_RULES: DomainRule[] = [
  {
    domain: 'Endocrinology / Diabetology',
    keywords: [
      'hba1c',
      'a1c',
      'fasting glucose',
      'glucose',
      'blood sugar',
      'sugar',
      'fbs',
      'ppbs',
      'rbs',
      'insulin',
      'diabetes',
      'diabetic',
      'glycemic',
      'hyperglycemia',
      'hypoglycemia',
      'thyroid',
      'tsh',
      't3',
      't4',
      'endocrin',
    ],
    specialtyPatterns: ['endocrin', 'diabet', 'thyroid'],
    secondarySpecialtyPatterns: ['internal medicine', 'general medicine', 'general physician'],
  },
  {
    domain: 'Cardiology',
    keywords: [
      'cholesterol',
      'ldl',
      'hdl',
      'vldl',
      'triglyceride',
      'lipid',
      'troponin',
      'blood pressure',
      'hypertension',
      'ecg',
      'ekg',
      'echo',
      'heart',
      'cardiac',
      'homocysteine',
      'angina',
      'coronary',
      'bp',
    ],
    specialtyPatterns: ['cardio', 'heart'],
    secondarySpecialtyPatterns: ['internal medicine', 'general medicine', 'general physician'],
  },
  {
    domain: 'Nephrology',
    keywords: [
      'creatinine',
      'urea',
      'bun',
      'egfr',
      'gfr',
      'uric acid',
      'microalbumin',
      'albumin',
      'proteinuria',
      'urine',
      'protein',
      'kidney',
      'renal',
      'potassium',
      'sodium',
      'electrolyte',
    ],
    specialtyPatterns: ['nephro', 'kidney', 'renal'],
    secondarySpecialtyPatterns: ['urolog', 'general medicine', 'internal medicine'],
  },
  {
    domain: 'Hepatology / Gastroenterology',
    keywords: [
      'alt',
      'ast',
      'sgpt',
      'sgot',
      'bilirubin',
      'alp',
      'ggt',
      'alkaline phosphatase',
      'liver',
      'hepatic',
      'fatty liver',
      'gastro',
      'amylase',
      'lipase',
      'pancrea',
      'jaundice',
      'hepatitis',
    ],
    specialtyPatterns: ['hepato', 'gastro', 'liver'],
    secondarySpecialtyPatterns: ['general medicine', 'internal medicine'],
  },
  {
    domain: 'Hematology',
    keywords: [
      'hemoglobin',
      'haemoglobin',
      'hgb',
      'wbc',
      'rbc',
      'platelet',
      'cbc',
      'hematocrit',
      'pcv',
      'mcv',
      'mch',
      'mchc',
      'ferritin',
      'iron',
      'vitamin b12',
      'b12',
      'folate',
      'anemia',
      'anaemia',
      'leukocyte',
      'esr',
    ],
    specialtyPatterns: ['hemato', 'blood'],
    secondarySpecialtyPatterns: ['general medicine', 'internal medicine', 'general physician'],
  },
  {
    domain: 'Pulmonology',
    keywords: [
      'spo2',
      'oxygen',
      'respiratory',
      'lung',
      'chest',
      'asthma',
      'copd',
      'pft',
      'pulmonary',
      'pneumonia',
      'bronchitis',
      'dyspnea',
    ],
    specialtyPatterns: ['pulmono', 'chest', 'respiratory'],
    secondarySpecialtyPatterns: ['general medicine', 'internal medicine'],
  },
  {
    domain: 'Neurology',
    keywords: [
      'stroke',
      'seizure',
      'epilepsy',
      'migraine',
      'neuro',
      'parkinson',
      'nerve',
      'neuropathy',
      'dementia',
      'vertigo',
      'mri brain',
    ],
    specialtyPatterns: ['neuro'],
    secondarySpecialtyPatterns: ['general medicine'],
  },
  {
    domain: 'Orthopedics',
    keywords: [
      'fracture',
      'arthritis',
      'osteoporosis',
      'orthoped',
      'spine',
      'joint',
      'bone density',
      'vitamin d',
      'calcium',
    ],
    specialtyPatterns: ['ortho'],
  },
  {
    domain: 'Oncology',
    keywords: [
      'tumor',
      'tumour',
      'carcinoma',
      'malignant',
      'biopsy',
      'oncolog',
      'ca-125',
      'ca 125',
      'cea',
      'afp',
      'cancer',
    ],
    specialtyPatterns: ['onco'],
  },
  {
    domain: 'Dermatology',
    keywords: [
      'eczema',
      'psoriasis',
      'dermat',
      'alopecia',
      'fungal',
      'skin rash',
      'urticaria',
      'acne',
    ],
    specialtyPatterns: ['dermat', 'skin'],
  },
  {
    domain: 'Gynecology & Obstetrics',
    keywords: [
      'pregnancy',
      'pregnant',
      'beta-hcg',
      'hcg',
      'pcos',
      'pcod',
      'obstet',
      'gynec',
      'menstru',
      'ovarian',
      'uterine',
    ],
    specialtyPatterns: ['gynec', 'obstet'],
  },
  {
    domain: 'Urology',
    keywords: [
      'prostate',
      'psa',
      'kidney stone',
      'renal calcul',
      'bladder',
      'urethra',
      'urolog',
      'bph',
    ],
    specialtyPatterns: ['urolog'],
  },
  {
    domain: 'Dentistry',
    keywords: [
      'dental',
      'tooth',
      'gingiv',
      'periodont',
      'caries',
      'root canal',
    ],
    specialtyPatterns: ['dent'],
  },
];

const GENERAL_FALLBACK_DOMAIN = 'General Medicine';
const GENERAL_FALLBACK_PATTERNS = [
  'general medicine',
  'general physician',
  'internal medicine',
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textMatchesKeyword(text: string, keyword: string): boolean {
  const lowerText = text.toLowerCase();
  const lowerKw = keyword.toLowerCase();
  // Short abbreviations (<= 3 chars like 'hb', 'bp', 't3', 't4', 'alt', 'ast', 'bun', 'esr', 'ecg')
  // require word boundaries to avoid matching inside unrelated words.
  if (lowerKw.length <= 4 && /^[a-z0-9]+$/.test(lowerKw)) {
    const pattern = new RegExp(`\\b${escapeRegex(lowerKw)}\\b`, 'i');
    return pattern.test(lowerText);
  }
  return lowerText.includes(lowerKw);
}

function isOutOfRangeStatus(status: string | undefined): boolean {
  const s = (status || '').trim().toLowerCase();
  return s === 'high' || s === 'low' || s === 'critical' || s === 'out_of_range' || s === 'borderline';
}

function doctorMatchesPatterns(doctor: DoctorRecord, patterns: string[]): boolean {
  const haystack = `${doctor.specialty} ${doctor.role || ''} ${doctor.domainTags.join(' ')}`.toLowerCase();
  return patterns.some((p) => haystack.includes(p.toLowerCase()));
}

function collectAvailableCities(doctors: DoctorRecord[]): string[] {
  const set = new Set<string>();
  for (const doc of doctors) {
    if (doc.city && doc.city.trim()) {
      set.add(doc.city.trim());
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function matchDoctorsForReport(
  report: DoctorMatchInput,
  cityFilter?: string,
  maxResults = 6
): DoctorMatchResult {
  const biomarkers = Array.isArray(report.biomarkers) ? report.biomarkers : [];
  const primaryFocus = (report.primaryFocus || '').trim();
  const clinicalExplanation = (report.clinicalExplanation || '').trim();
  const narrativeText = `${primaryFocus} ${clinicalExplanation}`;

  const outOfRangeBiomarkers = biomarkers.filter((b) => isOutOfRangeStatus(b.status));
  const hasOutOfRange = outOfRangeBiomarkers.length > 0;

  // Score every clinical domain: strongly prioritize out-of-range biomarkers over normal ones.
  const domainScores = new Map<
    string,
    { rule: DomainRule; score: number; triggerNames: Set<string>; hasAbnormalTrigger: boolean }
  >();

  for (const rule of DOMAIN_RULES) {
    let score = 0;
    const triggerNames = new Set<string>();
    let hasAbnormalTrigger = false;

    for (const bm of outOfRangeBiomarkers) {
      const bmName = (bm.name || '').trim();
      if (!bmName) continue;
      if (rule.keywords.some((kw) => textMatchesKeyword(bmName, kw))) {
        const isCritical = bm.status.trim().toLowerCase() === 'critical';
        score += isCritical ? 18 : 12;
        hasAbnormalTrigger = true;
        triggerNames.add(bmName);
      }
    }

    // Check primary focus & explanation only strongly if not pure healthy baseline text
    for (const kw of rule.keywords) {
      if (primaryFocus && textMatchesKeyword(primaryFocus, kw)) {
        score += hasOutOfRange ? 5 : 4;
      } else if (clinicalExplanation && textMatchesKeyword(clinicalExplanation, kw)) {
        score += hasOutOfRange ? 2 : 1;
      }
    }

    // Avoid letting a normal-only biomarker outrank an out-of-range clinical domain
    if (score > 0 && (hasAbnormalTrigger || !hasOutOfRange)) {
      domainScores.set(rule.domain, {
        rule,
        score,
        triggerNames,
        hasAbnormalTrigger,
      });
    } else if (score > 0 && hasOutOfRange && narrativeText && score >= 5) {
      domainScores.set(rule.domain, {
        rule,
        score,
        triggerNames,
        hasAbnormalTrigger,
      });
    }
  }

  // If every biomarker in the report is explicitly normal, prefer General Medicine fallback
  // unless primaryFocus strongly names a specific non-general disease.
  const allBiomarkersNormal = biomarkers.length > 0 && !hasOutOfRange;
  const rankedDomains = [...domainScores.values()].sort((a, b) => {
    if (a.hasAbnormalTrigger !== b.hasAbnormalTrigger) {
      return Number(b.hasAbnormalTrigger) - Number(a.hasAbnormalTrigger);
    }
    return b.score - a.score;
  });

  // Determine whether to use General Medicine fallback
  const topAbnormalDomains = rankedDomains.filter((d) => d.hasAbnormalTrigger);
  const useFallback =
    allBiomarkersNormal ||
    rankedDomains.length === 0 ||
    (!hasOutOfRange && rankedDomains[0].score < 4);

  const normalizedCityFilter = (cityFilter || '').trim().toLowerCase();
  const matchesCity = (doc: DoctorRecord) =>
    !normalizedCityFilter ||
    normalizedCityFilter === 'all' ||
    doc.city.trim().toLowerCase() === normalizedCityFilter;

  const limit = Math.max(1, maxResults);

  if (useFallback) {
    const generalDocsAll = DOCTORS_DIRECTORY.filter((doc) =>
      doctorMatchesPatterns(doc, GENERAL_FALLBACK_PATTERNS)
    );
    const availableCities = collectAvailableCities(generalDocsAll);
    const filteredGeneral = generalDocsAll.filter(matchesCity).slice(0, limit);

    return {
      matchedDomains: [GENERAL_FALLBACK_DOMAIN],
      availableCities,
      usedFallback: true,
      doctors: filteredGeneral.map((doc) => ({
        ...doc,
        matchScore: 10,
        matchedDomain: GENERAL_FALLBACK_DOMAIN,
        matchReason: allBiomarkersNormal
          ? 'Routine follow-up & preventive check'
          : 'General clinical evaluation',
        isFallback: true,
      })),
    };
  }

  // Pick top active domains (up to 3) so primary specialist domain leads cleanly
  const activeDomains = (
    topAbnormalDomains.length > 0 ? topAbnormalDomains : rankedDomains
  ).slice(0, 3);

  const candidateMap = new Map<string, MatchedDoctor>();

  for (let i = 0; i < activeDomains.length; i += 1) {
    const entry = activeDomains[i];
    const rankBoost = (activeDomains.length - i) * 10;
    const triggerList = [...entry.triggerNames].slice(0, 2);
    const reasonText =
      triggerList.length > 0
        ? `${entry.rule.domain}: ${triggerList.join(', ')}`
        : entry.rule.domain;

    const primaryMatches = DOCTORS_DIRECTORY.filter((doc) =>
      doctorMatchesPatterns(doc, entry.rule.specialtyPatterns)
    );

    for (const doc of primaryMatches) {
      const score = entry.score * 2 + rankBoost + 40;
      const existing = candidateMap.get(doc.id);
      if (!existing || score > existing.matchScore) {
        candidateMap.set(doc.id, {
          ...doc,
          matchScore: score,
          matchedDomain: entry.rule.domain,
          matchReason: reasonText,
          isFallback: false,
        });
      }
    }

    // Only include secondary General Medicine specialists when primary domain has very few doctors
    // (e.g., Hematology or Endocrinology with only 2 specialists in the directory).
    if (
      primaryMatches.length < 3 &&
      entry.rule.secondarySpecialtyPatterns &&
      entry.rule.secondarySpecialtyPatterns.length > 0
    ) {
      const secondaryMatches = DOCTORS_DIRECTORY.filter(
        (doc) =>
          !candidateMap.has(doc.id) &&
          doctorMatchesPatterns(doc, entry.rule.secondarySpecialtyPatterns!)
      );
      for (const doc of secondaryMatches) {
        const score = entry.score + rankBoost + 5;
        candidateMap.set(doc.id, {
          ...doc,
          matchScore: score,
          matchedDomain: entry.rule.domain,
          matchReason: reasonText,
          isFallback: false,
        });
      }
    }
  }

  const allCandidates = [...candidateMap.values()].sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.name.localeCompare(b.name);
  });

  const availableCities = collectAvailableCities(allCandidates);
  const filteredDoctors = allCandidates.filter(matchesCity).slice(0, limit);

  return {
    matchedDomains: activeDomains.map((d) => d.rule.domain),
    availableCities,
    usedFallback: false,
    doctors: filteredDoctors,
  };
}
