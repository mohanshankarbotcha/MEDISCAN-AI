'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';

interface HeroSectionProps {
  onUploadClick: () => void;
  onLoadSample: () => void;
  isLoadingSample?: boolean;
}

export function HeroSection({
  onUploadClick,
  onLoadSample,
  isLoadingSample = false,
}: HeroSectionProps) {
  return (
    <section className="relative z-10 overflow-hidden bg-transparent pt-20 pb-16 sm:pt-24 sm:pb-20">
      {/* Atmospheric Pastel Gradient Orbs — Pure CSS Radial Gradients (Zero Blur Filter Cost) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="animate-orb-slow absolute -top-20 left-[8%] h-[460px] w-[460px] rounded-full will-change-transform sm:h-[560px] sm:w-[560px]"
          style={{
            background:
              'radial-gradient(circle, rgba(167, 229, 211, 0.36) 0%, rgba(167, 229, 211, 0.14) 42%, transparent 72%)',
          }}
        />
        <div
          className="animate-orb-slow absolute top-4 right-[6%] h-[440px] w-[440px] rounded-full will-change-transform sm:h-[560px] sm:w-[560px]"
          style={{
            background:
              'radial-gradient(circle, rgba(168, 200, 232, 0.36) 0%, rgba(168, 200, 232, 0.14) 42%, transparent 72%)',
            animationDelay: '-6s',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1200px] px-4 text-center sm:px-6 lg:px-8">
        <div className="mb-7 inline-flex items-center rounded-full bg-surface-strong px-3.5 py-1.5">
          <span className="caption-uppercase text-body-strong">
            7-AGENT CLINICAL PARSING ENGINE
          </span>
        </div>

        <h1 className="display-mega mx-auto max-w-3xl text-ink">
          Medical reports, <em className="font-light italic">understood.</em>
        </h1>

        <p className="body-md mx-auto mt-6 max-w-xl text-body">
          Upload lab results, blood panels, or diagnostic PDFs. MediScan AI scrubs
          personal identifiers, extracts every biomarker against laboratory reference
          ranges, and generates plain-language clinical context.
        </p>

        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active cursor-pointer"
          >
            <span>Upload Medical Report</span>
            <ArrowRight size={15} />
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            disabled={isLoadingSample}
            className="inline-flex h-10 items-center justify-center rounded-full border border-hairline-strong bg-transparent px-5 text-[15px] font-medium leading-none text-ink transition-colors hover:border-primary disabled:opacity-50 cursor-pointer"
          >
            {isLoadingSample ? 'Running Sample Report…' : 'Load Sample Lab Report'}
          </button>
        </div>
      </div>
    </section>
  );
}
