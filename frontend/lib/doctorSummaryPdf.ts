import type { jsPDF as JsPDFInstance } from 'jspdf';
// Import UMD bundle to avoid Turbopack SSR pulling jspdf.node.min.js -> fflate/lib/node.cjs (Worker eval error).
// @ts-expect-error -- jspdf exports ./dist/* without per-file .d.ts declarations
import { jsPDF as JsPDFConstructor } from 'jspdf/dist/jspdf.umd.min.js';
import autoTable from 'jspdf-autotable';
import type { NormalizedBiomarker, StoredReport } from '@/lib/db';
import {
  canonicalBiomarkerKey,
  computeTrendDelta,
} from '@/lib/unitNormalizer';

const JsPDFCtor = JsPDFConstructor as typeof JsPDFInstance;

export const DOCTOR_SUMMARY_DISCLAIMER =
  'Educational clinical decision support only — not a medical diagnosis or prescription. Generated locally on-device (Zero Cloud Retention).';

const MAX_OUT_OF_RANGE_ROWS = 10;
const MAX_TREND_ROWS = 10;
const MAX_QUESTIONS = 8;

export interface OutOfRangeSummaryRow {
  name: string;
  valueDisplay: string;
  referenceDisplay: string;
  status: NormalizedBiomarker['status'];
}

export interface LongitudinalTrendSummaryRow {
  name: string;
  prevToLatest: string;
  percentChangeLabel: string;
  flag: string;
  isFlagged: boolean;
}

export interface DoctorSummaryModel {
  title: string;
  patientLabel: string;
  reportCount: number;
  dateSpanLabel: string;
  latestReportDate: string;
  latestFileName: string;
  latestRiskLabel: string;
  outOfRangeRows: OutOfRangeSummaryRow[];
  trendRows: LongitudinalTrendSummaryRow[];
  questions: string[];
  disclaimer: string;
}

function formatMonthYear(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const month = monthNames[monthIdx];
  return month ? `${month} ${year}` : isoDate;
}

function formatValueWithUnit(value: number, unit: string): string {
  const rounded = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  return unit ? `${rounded} ${unit}` : rounded;
}

function formatReferenceRange(bm: NormalizedBiomarker): string {
  const unitSuffix = bm.normalizedUnit ? ` ${bm.normalizedUnit}` : '';
  if (bm.refMin !== undefined && bm.refMax !== undefined) {
    if (bm.refMin <= 0) {
      return `Below ${bm.refMax}${unitSuffix}`;
    }
    return `${bm.refMin} – ${bm.refMax}${unitSuffix}`;
  }
  if (bm.refMax !== undefined) {
    return `Below ${bm.refMax}${unitSuffix}`;
  }
  if (bm.refMin !== undefined) {
    return `Above ${bm.refMin}${unitSuffix}`;
  }
  return 'Lab reference';
}

function sortReportsChronologically(reports: StoredReport[]): StoredReport[] {
  return [...reports].sort((a, b) => {
    const dateDiff = a.reportDate.localeCompare(b.reportDate);
    if (dateDiff !== 0) return dateDiff;
    return a.createdAt - b.createdAt;
  });
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2212/g, '-')
    .replace(/\u03bc/g, '\u00b5')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"');
}

function getLastJsPdfAutoTableY(doc: JsPDFInstance, fallbackY: number): number {
  const maybeTable = (doc as unknown as { lastAutoTable?: { finalY?: number } })
    .lastAutoTable;
  return typeof maybeTable?.finalY === 'number' ? maybeTable.finalY : fallbackY;
}

function formatLocalDateStamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildDoctorSummaryModel(
  reports: StoredReport[],
  activeQuestions: string[] = []
): DoctorSummaryModel {
  const sorted = sortReportsChronologically(reports);
  const latest = sorted[sorted.length - 1];
  const earliest = sorted[0];

  const dateSpanLabel =
    sorted.length === 0
      ? 'No reports'
      : sorted.length === 1
        ? formatMonthYear(latest.reportDate)
        : `${formatMonthYear(earliest.reportDate)} – ${formatMonthYear(latest.reportDate)}`;

  const outOfRangeRows: OutOfRangeSummaryRow[] = latest
    ? (latest.biomarkers || [])
        .filter((bm) => bm.status !== 'normal')
        .map((bm) => {
          const normalizedDisplay = formatValueWithUnit(
            bm.normalizedValue,
            bm.normalizedUnit
          );
          const unitChanged =
            bm.unit.trim().toLowerCase() !== bm.normalizedUnit.trim().toLowerCase() &&
            bm.value !== bm.normalizedValue;
          const valueDisplay = unitChanged
            ? `${normalizedDisplay} (raw: ${formatValueWithUnit(bm.value, bm.unit)})`
            : normalizedDisplay;

          return {
            name: bm.displayName || bm.name,
            valueDisplay,
            referenceDisplay: formatReferenceRange(bm),
            status: bm.status,
          };
        })
        .slice(0, MAX_OUT_OF_RANGE_ROWS)
    : [];

  // Build per-biomarker chronological series across all reports
  const seriesByKey = new Map<
    string,
    { label: string; points: Array<{ reportDate: string; bm: NormalizedBiomarker }> }
  >();

  for (const report of sorted) {
    for (const bm of report.biomarkers || []) {
      const key = canonicalBiomarkerKey(bm.name);
      if (!key) continue;
      let entry = seriesByKey.get(key);
      if (!entry) {
        entry = { label: bm.displayName || bm.name, points: [] };
        seriesByKey.set(key, entry);
      }
      entry.points.push({ reportDate: report.reportDate, bm });
    }
  }

  const trendRows: LongitudinalTrendSummaryRow[] = [];
  for (const { label, points } of seriesByKey.values()) {
    if (points.length === 0) continue;
    const latestPoint = points[points.length - 1];

    if (points.length === 1) {
      trendRows.push({
        name: label,
        prevToLatest: `${formatValueWithUnit(
          latestPoint.bm.normalizedValue,
          latestPoint.bm.normalizedUnit
        )} (single point)`,
        percentChangeLabel: '—',
        flag: latestPoint.bm.status === 'normal' ? 'Baseline' : latestPoint.bm.status.toUpperCase(),
        isFlagged: latestPoint.bm.status !== 'normal',
      });
      continue;
    }

    const prevPoint = points[points.length - 2];
    const delta = computeTrendDelta(prevPoint.bm, latestPoint.bm);
    const prevDisplay = formatValueWithUnit(
      prevPoint.bm.normalizedValue,
      prevPoint.bm.normalizedUnit
    );
    const latestDisplay = formatValueWithUnit(
      latestPoint.bm.normalizedValue,
      latestPoint.bm.normalizedUnit
    );
    const sign = delta.percentChange > 0 ? '+' : '';
    const percentChangeLabel = `${sign}${delta.percentChange}%`;

    let flag = 'Stable';
    if (delta.significantChange && delta.crossedBound) {
      flag = '>20% & Bound Crossed';
    } else if (delta.significantChange) {
      flag = '>20% Change';
    } else if (delta.crossedBound) {
      flag = `Bound Crossed (${prevPoint.bm.status} → ${latestPoint.bm.status})`;
    }

    trendRows.push({
      name: label,
      prevToLatest: `${prevDisplay} → ${latestDisplay}`,
      percentChangeLabel,
      flag,
      isFlagged: delta.significantChange || delta.crossedBound,
    });
  }

  // Sort flagged trends first so the most clinically relevant deltas stay visible on 1 page
  trendRows.sort((a, b) => Number(b.isFlagged) - Number(a.isFlagged));

  // Deduplicate doctor questions (latest report first, then active custom questions)
  const seen = new Set<string>();
  const questions: string[] = [];
  const combinedQuestions = [
    ...(latest?.doctorQuestions || []),
    ...activeQuestions,
  ];
  for (const rawQ of combinedQuestions) {
    const clean = typeof rawQ === 'string' ? rawQ.trim() : '';
    if (!clean) continue;
    const dedupeKey = clean.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    questions.push(clean);
    if (questions.length >= MAX_QUESTIONS) break;
  }

  return {
    title: 'MediScan AI — One-Page Doctor Summary',
    patientLabel: latest?.patientLabel || 'Self',
    reportCount: sorted.length,
    dateSpanLabel,
    latestReportDate: latest?.reportDate || 'N/A',
    latestFileName: latest?.fileName || 'N/A',
    latestRiskLabel: latest
      ? `${latest.riskLevel} Risk (${latest.riskScore}/100)`
      : 'N/A',
    outOfRangeRows,
    trendRows: trendRows.slice(0, MAX_TREND_ROWS),
    questions,
    disclaimer: DOCTOR_SUMMARY_DISCLAIMER,
  };
}

export function downloadDoctorSummaryPdf(
  reports: StoredReport[],
  activeQuestions: string[] = []
): string | null {
  if (typeof window === 'undefined' || reports.length === 0) {
    return null;
  }

  const model = buildDoctorSummaryModel(reports, activeQuestions);
  const doc = new JsPDFCtor({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const footerReservedY = pageHeight - 16;

  // Editorial palette matching MediScan AI (#292524 ink, #f5f5f5 canvas, #e7e5e4 hairlines)
  const inkDark: [number, number, number] = [41, 37, 36];
  const inkMuted: [number, number, number] = [107, 102, 97];
  const surfaceMuted: [number, number, number] = [245, 245, 245];
  const hairline: [number, number, number] = [231, 229, 228];
  const alertCrimson: [number, number, number] = [185, 28, 28];
  const alertAmber: [number, number, number] = [180, 83, 9];

  // Top Header Band
  doc.setFillColor(...surfaceMuted);
  doc.roundedRect(marginX, 12, contentWidth, 24, 2, 2, 'F');
  doc.setDrawColor(...hairline);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, 12, contentWidth, 24, 2, 2, 'S');

  doc.setTextColor(...inkDark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(model.title, marginX + 5, 20.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...inkMuted);
  const metaLine = `Patient: ${model.patientLabel}   |   Reports: ${model.reportCount}   |   Date Span: ${model.dateSpanLabel}`;
  doc.text(metaLine, marginX + 5, 26.5);

  const subMetaLine = `Latest Report: ${model.latestReportDate} (${model.latestFileName})   |   ${model.latestRiskLabel}`;
  doc.text(doc.splitTextToSize(subMetaLine, contentWidth - 10)[0], marginX + 5, 31.8);

  let cursorY = 43;

  // Section 1: Out-of-Range Values (Latest Report)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...inkDark);
  doc.text('1. Out-of-Range Values (Latest Report)', marginX, cursorY);
  cursorY += 2.5;

  const oorBody =
    model.outOfRangeRows.length > 0
      ? model.outOfRangeRows.map((row) => [
          sanitizePdfText(row.name),
          sanitizePdfText(row.valueDisplay),
          sanitizePdfText(row.referenceDisplay),
          row.status.toUpperCase(),
        ])
      : [['No out-of-range numeric biomarkers detected in the latest report.', '-', '-', 'NORMAL']];

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Biomarker', 'Value (Normalized)', 'Reference Range', 'Status']],
    body: oorBody,
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: inkDark,
      lineColor: hairline,
      lineWidth: 0.25,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: inkDark,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.1,
    },
    alternateRowStyles: {
      fillColor: [252, 252, 251],
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold' },
      1: { cellWidth: 56 },
      2: { cellWidth: 50 },
      3: { cellWidth: 30, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const text = String(data.cell.raw ?? '').toUpperCase();
        if (text === 'CRITICAL' || text === 'HIGH') {
          data.cell.styles.textColor = alertCrimson;
        } else if (text === 'LOW') {
          data.cell.styles.textColor = alertAmber;
        }
      }
    },
  });

  cursorY = getLastJsPdfAutoTableY(doc, cursorY + 24) + 7.5;

  // Section 2: Longitudinal Trends (Across Reports)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...inkDark);
  doc.text('2. Longitudinal Trends (Across Reports)', marginX, cursorY);
  cursorY += 2.5;

  const trendBody =
    model.trendRows.length > 0
      ? model.trendRows.map((row) => [
          sanitizePdfText(row.name),
          sanitizePdfText(row.prevToLatest),
          sanitizePdfText(row.percentChangeLabel),
          sanitizePdfText(row.flag),
        ])
      : [['No longitudinal biomarker series available yet.', '-', '-', '-']];

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Biomarker', 'Previous -> Latest', '% Change', 'Flag']],
    body: trendBody,
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: inkDark,
      lineColor: hairline,
      lineWidth: 0.25,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: inkDark,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.1,
    },
    alternateRowStyles: {
      fillColor: [252, 252, 251],
    },
    columnStyles: {
      0: { cellWidth: 44, fontStyle: 'bold' },
      1: { cellWidth: 56 },
      2: { cellWidth: 24, halign: 'center' },
      3: { cellWidth: 58, fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const text = String(data.cell.raw ?? '');
        if (text.includes('>20%')) {
          data.cell.styles.textColor = alertCrimson;
        } else if (text.includes('Bound Crossed')) {
          data.cell.styles.textColor = alertAmber;
        }
      }
    },
  });

  cursorY = getLastJsPdfAutoTableY(doc, cursorY + 24) + 8;

  // Section 3: Patient's Questions for the Doctor (fitted strictly above footer)
  if (cursorY < footerReservedY - 14) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...inkDark);
    doc.text("3. Patient's Questions for the Doctor", marginX, cursorY);
    cursorY += 5.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.7);
    doc.setTextColor(...inkDark);

    const questionsToRender =
      model.questions.length > 0
        ? model.questions
        : ['What follow-up testing schedule do you recommend based on these trends?'];

    for (let i = 0; i < questionsToRender.length; i += 1) {
      const numbered = sanitizePdfText(`${i + 1}. ${questionsToRender[i]}`);
      const wrapped = doc.splitTextToSize(numbered, contentWidth - 4) as string[];
      const blockHeight = wrapped.length * 4.2 + 1.5;
      if (cursorY + blockHeight > footerReservedY - 3) {
        break;
      }
      doc.text(wrapped, marginX + 2, cursorY);
      cursorY += blockHeight;
    }
  }

  // Footer Disclaimer (anchored at bottom of page 1)
  doc.setDrawColor(...hairline);
  doc.setLineWidth(0.3);
  doc.line(marginX, footerReservedY, pageWidth - marginX, footerReservedY);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...inkMuted);
  const disclaimerLines = doc.splitTextToSize(model.disclaimer, contentWidth) as string[];
  doc.text(disclaimerLines, marginX, footerReservedY + 4.5);

  const fileName = `mediscan-doctor-summary-${formatLocalDateStamp(new Date())}.pdf`;
  doc.save(fileName);
  return fileName;
}
