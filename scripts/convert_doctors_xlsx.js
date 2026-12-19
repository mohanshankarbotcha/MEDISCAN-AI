const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(REPO_ROOT, 'frontend', 'lib', 'doctorsDirectory.json');
const XLSX_MODULE_PATH = path.join(REPO_ROOT, 'frontend', 'node_modules', 'xlsx');

if (!fs.existsSync(XLSX_MODULE_PATH)) {
  console.error(
    `Missing xlsx package at ${XLSX_MODULE_PATH}. Run "npm install -D xlsx" inside frontend/.`
  );
  process.exit(1);
}

const XLSX = require(XLSX_MODULE_PATH);

const DEFAULT_INPUT = path.join(
  REPO_ROOT,
  'MediScan_AI_AP_Doctors_Hospitals_Directory.xlsx'
);
const inputPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : DEFAULT_INPUT;

if (!fs.existsSync(inputPath)) {
  console.error(`Excel file not found: ${inputPath}`);
  console.error(
    'Usage: node scripts/convert_doctors_xlsx.js <path-to-doctors-directory.xlsx>'
  );
  process.exit(1);
}

function cleanCell(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeHeader(header) {
  return cleanCell(header)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickField(rowObj, normalizedHeadersMap, candidates) {
  for (const candidate of candidates) {
    const key = normalizedHeadersMap.get(candidate);
    if (key !== undefined) {
      const val = cleanCell(rowObj[key]);
      if (val) return val;
    }
  }
  for (const [normKey, rawKey] of normalizedHeadersMap.entries()) {
    for (const candidate of candidates) {
      if (normKey.includes(candidate)) {
        const val = cleanCell(rowObj[rawKey]);
        if (val) return val;
      }
    }
  }
  return '';
}

function buildDomainTags(specialty, role) {
  const tags = new Set();
  const sources = [specialty, role].filter(Boolean);

  for (const src of sources) {
    const lower = src.toLowerCase();
    // Add the whole normalized branch name if it's the specialty
    if (src === specialty) {
      tags.add(lower.replace(/\s*&\s*/g, ' & ').trim());
    }
    const tokens = lower
      .split(/[^a-z0-9]+/g)
      .map((t) => t.trim())
      .filter(
        (t) =>
          t.length >= 3 &&
          ![
            'and',
            'the',
            'for',
            'hod',
            'consultant',
            'senior',
            'chief',
            'associate',
            'super',
            'multi',
            'centre',
            'hospital',
            'care',
            'speciality',
            'specialty',
            'specialist',
            'dept',
            'department',
          ].includes(t)
      );
    for (const token of tokens) {
      tags.add(token);
    }
  }

  // Helpful clinical synonym tags derived strictly from the doctor's real specialty
  const specLower = specialty.toLowerCase();
  if (specLower.includes('diabet') || specLower.includes('endocrin')) {
    tags.add('diabetes');
    tags.add('endocrinology');
    tags.add('thyroid');
  }
  if (specLower.includes('cardio')) {
    tags.add('cardiology');
    tags.add('heart');
  }
  if (specLower.includes('nephro')) {
    tags.add('nephrology');
    tags.add('kidney');
    tags.add('renal');
  }
  if (specLower.includes('gastro')) {
    tags.add('gastroenterology');
    tags.add('hepatology');
    tags.add('liver');
  }
  if (specLower.includes('pulmono')) {
    tags.add('pulmonology');
    tags.add('respiratory');
    tags.add('chest');
  }
  if (specLower.includes('general medicine')) {
    tags.add('general physician');
    tags.add('internal medicine');
    tags.add('hematology');
  }

  return [...tags].sort();
}

const workbook = XLSX.readFile(inputPath);
console.log(`Loaded: ${inputPath}`);
console.log(`Sheets (${workbook.SheetNames.length}): ${workbook.SheetNames.join(', ')}`);

const hospitalLookup = new Map();
const doctors = [];

// Pass 1: Inspect all sheets and build hospital metadata lookup
for (const sheetName of workbook.SheetNames) {
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const headerRow = matrix[0] || [];
  const rowCount = Math.max(0, matrix.length - 1);
  console.log(
    `  - Sheet "${sheetName}": ${rowCount} data rows | Headers: ${JSON.stringify(headerRow)}`
  );

  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (rows.length === 0) continue;

  const firstKeys = Object.keys(rows[0]);
  const normMap = new Map(firstKeys.map((k) => [normalizeHeader(k), k]));

  const isHospitalSheet =
    /hospital/i.test(sheetName) &&
    !normMap.has('doctor name') &&
    !normMap.has('doctor');

  if (isHospitalSheet) {
    for (const row of rows) {
      const hName = pickField(row, normMap, ['hospital name', 'hospital', 'clinic']);
      if (!hName) continue;
      const address = pickField(row, normMap, ['address', 'hospital address', 'location']);
      const city = pickField(row, normMap, ['city', 'district', 'town']);
      const category = pickField(row, normMap, ['category', 'type', 'speciality']);
      hospitalLookup.set(hName.toLowerCase(), { address, city, category });
    }
  }
}

console.log(`Indexed ${hospitalLookup.size} hospitals for enrichment.`);

// Pass 2: Extract doctor rows from every doctor-containing sheet
const seenFingerprints = new Set();

for (const sheetName of workbook.SheetNames) {
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (rows.length === 0) continue;

  const rawHeaders = Object.keys(rows[0]);
  const normMap = new Map(rawHeaders.map((k) => [normalizeHeader(k), k]));

  const hasDoctorCol =
    normMap.has('doctor name') ||
    normMap.has('doctor') ||
    [...normMap.keys()].some((k) => k.includes('doctor name'));
  const hasHospitalCol =
    normMap.has('hospital name') ||
    normMap.has('hospital') ||
    normMap.has('clinic') ||
    [...normMap.keys()].some((k) => k.includes('hospital'));

  if (!hasDoctorCol || !hasHospitalCol) {
    continue;
  }

  for (const row of rows) {
    const name = pickField(row, normMap, ['doctor name', 'name', 'doctor']);
    const specialty = pickField(row, normMap, [
      'branch specialty',
      'specialty',
      'department',
      'domain',
      'specialization',
    ]);
    const hospitalName = pickField(row, normMap, [
      'hospital name',
      'hospital',
      'clinic',
    ]);
    const rawAddress = pickField(row, normMap, [
      'hospital address',
      'address',
      'location',
    ]);
    const rawCity = pickField(row, normMap, ['city', 'district', 'town']);
    const phone = pickField(row, normMap, [
      'hospital phone',
      'phone',
      'contact',
      'mobile',
    ]);
    const timings = pickField(row, normMap, ['timings', 'availability']);
    const fees = pickField(row, normMap, ['consultation fee', 'fee', 'fees']);
    const qualification = pickField(row, normMap, ['qualification', 'degree']);
    const role = pickField(row, normMap, ['role designation', 'role', 'designation']);

    // Skip empty, header-repeat, or summary/note rows
    if (!name || !hospitalName) continue;
    if (/^(doctor\s*name|name|total|s\.?no)$/i.test(name)) continue;

    const hospitalMeta = hospitalLookup.get(hospitalName.toLowerCase());
    const address = rawAddress || hospitalMeta?.address || '';
    const city = rawCity || hospitalMeta?.city || '';
    const hospitalCategory = hospitalMeta?.category || '';

    const fingerprint = `${name.toLowerCase()}|${specialty.toLowerCase()}|${hospitalName.toLowerCase()}`;
    if (seenFingerprints.has(fingerprint)) continue;
    seenFingerprints.add(fingerprint);

    const id = `doc-${String(doctors.length + 1).padStart(3, '0')}`;
    const record = {
      id,
      name,
      specialty: specialty || 'General Medicine',
      domainTags: buildDomainTags(specialty || 'General Medicine', role),
      ...(qualification ? { qualification } : {}),
      ...(role ? { role } : {}),
      hospitalName,
      ...(hospitalCategory ? { hospitalCategory } : {}),
      city,
      address,
      ...(phone ? { phone } : {}),
      ...(timings ? { timings } : {}),
      ...(fees ? { fees } : {}),
    };

    doctors.push(record);
  }
}

if (doctors.length === 0) {
  console.error('No doctor records found in the workbook.');
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(doctors, null, 2) + '\n', 'utf8');

const cityCounts = {};
const specialtyCounts = {};
for (const doc of doctors) {
  cityCounts[doc.city || '(missing)'] = (cityCounts[doc.city || '(missing)'] || 0) + 1;
  specialtyCounts[doc.specialty] = (specialtyCounts[doc.specialty] || 0) + 1;
}

console.log(`\nWrote ${doctors.length} verified doctors -> ${OUTPUT_PATH}`);
console.log('Cities:', cityCounts);
console.log('Specialties:', specialtyCounts);
