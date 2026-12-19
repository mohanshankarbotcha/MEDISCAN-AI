'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { getUiStrings } from '@/lib/uiTranslations';

interface HeroSectionProps {
  onUploadClick: () => void;
  onLoadSample: () => void;
  isLoadingSample?: boolean;
  language?: string;
}

export function HeroSection({
  onUploadClick,
  onLoadSample,
  isLoadingSample = false,
  language = 'en',
}: HeroSectionProps) {
  const t = getUiStrings(language);
  const isLocalized = language !== 'en' && (language.startsWith('te') || language.startsWith('hi'));

  return (
    <section
      id="overview"
      data-lang={language}
      className="relative z-10 overflow-x-clip bg-transparent pt-20 pb-16 sm:pt-24 sm:pb-20"
    >
      {/* Atmospheric Pastel Gradient Orbs — Pure CSS Radial Gradients (Zero Blur Filter Cost) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="animate-orb-slow absolute -top-20 left-[8%] h-[320px] w-[320px] rounded-full will-change-transform sm:h-[520px] sm:w-[520px]"
          style={{
            background:
              'radial-gradient(circle, rgba(167, 229, 211, 0.36) 0%, rgba(167, 229, 211, 0.14) 42%, transparent 72%)',
          }}
        />
        <div
          className="animate-orb-slow absolute top-4 right-[6%] h-[300px] w-[300px] rounded-full will-change-transform sm:h-[520px] sm:w-[520px]"
          style={{
            background:
              'radial-gradient(circle, rgba(168, 200, 232, 0.36) 0%, rgba(168, 200, 232, 0.14) 42%, transparent 72%)',
            animationDelay: '-6s',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1200px] px-4 text-center sm:px-6 lg:px-8">
        <div className="mb-7 inline-flex max-w-full items-center rounded-full border border-hairline bg-surface-strong px-3.5 py-1.5">
          <span className="caption-uppercase break-words text-[#292524]">
            {t.hero.badge}
          </span>
        </div>

        <h1
          className={`display-mega mx-auto max-w-3xl break-words text-ink ${
            isLocalized ? 'font-normal leading-[1.25] tracking-normal' : ''
          }`}
        >
          {t.hero.title}
        </h1>

        <p className="body-md mx-auto mt-6 max-w-xl break-words text-[#4e4e4e]">
          {t.hero.subtitle}
        </p>

        <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-4">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-[15px] font-medium leading-snug text-on-primary transition-colors hover:bg-primary-active cursor-pointer"
          >
            <span>{t.hero.ctaUpload}</span>
            <ArrowRight size={15} aria-hidden="true" className="shrink-0" />
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            disabled={isLoadingSample}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-hairline-strong bg-transparent px-5 py-2.5 text-[15px] font-medium leading-snug text-ink transition-colors hover:border-primary disabled:opacity-50 cursor-pointer"
          >
            {isLoadingSample ? t.upload.analyzing : t.hero.ctaSample}
          </button>
        </div>
      </div>
    </section>
  );
}
