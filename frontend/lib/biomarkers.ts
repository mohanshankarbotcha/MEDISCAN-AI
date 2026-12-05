import type { BiomarkerMetric } from '@/lib/api/mediscan';

function parseLocalizedNumber(str: string): number | null {
  const cleaned = str.replace(/,/g, '').trim();
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parses backend extracted_metrics strings like:
 * "⚠ 8.4 g/dL [Normal: 13.0 - 17.0 g/dL]"
 * "2,24,000 cells/µL [Normal: 1,50,000 - 4,00,000 cells/µL]"
 * "⚠ 9.2 % [Normal: Below 5.7 %]"
 */
export function parseBiomarkers(
  extractedMetrics: Record<string, string> | undefined | null
): BiomarkerMetric[] {
  if (!extractedMetrics || typeof extractedMetrics !== 'object') return [];

  return Object.entries(extractedMetrics).map(([name, rawVal]) => {
    const rawValue = String(rawVal ?? '').trim();
    const hasWarningSymbol = rawValue.includes('⚠') || rawValue.toLowerCase().includes('high') || rawValue.toLowerCase().includes('low');

    const bracketMatch = rawValue.match(/\[(.*?)\]/);
    const referenceRaw = bracketMatch ? bracketMatch[1] : '';
    const referenceText = referenceRaw.replace(/^normal\s*:\s*/i, '').trim() || 'Lab reference';

    const measuredPart = rawValue
      .replace(/\[.*?\]/, '')
      .replace(/⚠/g, '')
      .trim();

    const numMatch = measuredPart.match(/-?\d[\d,]*(?:\.\d+)?/);
    const numericValue = numMatch ? parseLocalizedNumber(numMatch[0]) : null;
    const unit = numMatch
      ? measuredPart.slice((numMatch.index || 0) + numMatch[0].length).trim()
      : '';

    let min: number | null = null;
    let max: number | null = null;

    const rangeMatch = referenceText.match(/(-?\d[\d,]*(?:\.\d+)?)\s*[-–to]+\s*(-?\d[\d,]*(?:\.\d+)?)/i);
    if (rangeMatch) {
      min = parseLocalizedNumber(rangeMatch[1]);
      max = parseLocalizedNumber(rangeMatch[2]);
    } else {
      const belowMatch = referenceText.match(/(?:below|under|<|<=)\s*(-?\d[\d,]*(?:\.\d+)?)/i);
      const aboveMatch = referenceText.match(/(?:above|over|>|>=)\s*(-?\d[\d,]*(?:\.\d+)?)/i);
      if (belowMatch) {
        min = 0;
        max = parseLocalizedNumber(belowMatch[1]);
      } else if (aboveMatch) {
        min = parseLocalizedNumber(aboveMatch[1]);
        max = min !== null ? min * 2 : null;
      }
    }

    let direction: 'low' | 'high' | 'normal' = 'normal';
    let status: 'normal' | 'borderline' | 'out_of_range' = hasWarningSymbol ? 'out_of_range' : 'normal';
    let positionPct = 50;

    if (numericValue !== null && min !== null && max !== null && max > min) {
      const span = max - min;
      // Normal band spans 25%..75% of the visual track
      if (numericValue < min) {
        direction = 'low';
        status = 'out_of_range';
        const deficitRatio = Math.min(1, (min - numericValue) / Math.max(span, min * 0.5, 1));
        positionPct = Math.max(6, Math.round(23 - deficitRatio * 17));
      } else if (numericValue > max) {
        direction = 'high';
        status = 'out_of_range';
        const excessRatio = Math.min(1, (numericValue - max) / Math.max(span, max * 0.5, 1));
        positionPct = Math.min(94, Math.round(77 + excessRatio * 17));
      } else {
        const ratio = (numericValue - min) / span;
        positionPct = Math.round(25 + ratio * 50);
        if (hasWarningSymbol) {
          status = 'borderline';
        } else if (ratio <= 0.08 || ratio >= 0.92) {
          status = 'normal';
        } else {
          status = 'normal';
        }
      }
    } else if (hasWarningSymbol) {
      direction = rawValue.toLowerCase().includes('low') ? 'low' : 'high';
      positionPct = direction === 'low' ? 16 : 84;
    }

    return {
      name,
      rawValue,
      measuredDisplay: measuredPart || rawValue,
      numericValue,
      unit,
      referenceText,
      min,
      max,
      status,
      direction,
      positionPct,
    };
  });
}
