'use client';

import React from 'react';
import type { BiomarkerMetric } from '@/lib/api/mediscan';

interface BiomarkerRangeBarProps {
  metric: BiomarkerMetric;
}

export function BiomarkerRangeBar({ metric }: BiomarkerRangeBarProps) {
  const isOut = metric.status === 'out_of_range';
  const isBorderline = metric.status === 'borderline';

  const markerColor = isOut
    ? 'bg-[#dc2626]'
    : isBorderline
    ? 'bg-[#d97706]'
    : 'bg-[#16a34a]';

  const statusLabel = isOut
    ? metric.direction === 'low'
      ? 'Low'
      : metric.direction === 'high'
      ? 'High'
      : 'Flagged'
    : isBorderline
    ? 'Borderline'
    : 'In Range';

  const badgeStyle = isOut
    ? 'border-[#dc2626]/25 bg-[#dc2626]/8 text-[#dc2626]'
    : isBorderline
    ? 'border-[#d97706]/25 bg-[#d97706]/10 text-[#d97706]'
    : 'border-[#16a34a]/25 bg-[#16a34a]/8 text-[#16a34a]';

  return (
    <div className="grid grid-cols-1 items-center gap-3 py-3.5 sm:grid-cols-12 sm:gap-4">
      {/* Biomarker Name */}
      <div className="sm:col-span-4">
        <p className="text-[14px] font-medium text-ink">{metric.name}</p>
        <p className="mt-0.5 font-mono text-[12px] text-muted">
          Ref: {metric.referenceText}
        </p>
      </div>

      {/* Measured Value */}
      <div className="flex items-center justify-between sm:col-span-3 sm:justify-start sm:gap-2.5">
        <span className="font-mono text-[14px] font-medium text-ink">
          {metric.measuredDisplay}
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeStyle}`}
        >
          {statusLabel}
        </span>
      </div>

      {/* Horizontal Range Track */}
      <div className="sm:col-span-5">
        <div className="relative flex h-6 items-center">
          {/* Full track */}
          <div className="relative h-2 w-full rounded-full bg-hairline-soft">
            {/* Reference Normal Band (25% to 75%) */}
            <div
              className="absolute top-0 bottom-0 rounded-full bg-hairline-strong/65"
              style={{ left: '25%', width: '50%' }}
              title={`Reference range: ${metric.referenceText}`}
            />
            {/* Boundary ticks */}
            <div
              className="absolute -top-0.5 -bottom-0.5 w-px bg-muted-soft"
              style={{ left: '25%' }}
            />
            <div
              className="absolute -top-0.5 -bottom-0.5 w-px bg-muted-soft"
              style={{ left: '75%' }}
            />
          </div>

          {/* Patient Value Marker */}
          <div
            className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface-card ${markerColor}`}
            style={{ left: `${metric.positionPct}%` }}
            title={`${metric.name}: ${metric.measuredDisplay}`}
          />
        </div>
        <div className="mt-0.5 flex justify-between font-mono text-[10px] text-muted-soft">
          <span>Low</span>
          <span>Reference Band</span>
          <span>High</span>
        </div>
      </div>
    </div>
  );
}
