'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { getUiStrings } from '@/lib/uiTranslations';

interface FooterProps {
  onUploadClick: () => void;
  language?: string;
}

export function Footer({ onUploadClick, language = 'en' }: FooterProps) {
  const t = getUiStrings(language);

  return (
    <div data-lang={language}>
      {/* Pre-Footer CTA Band */}
      <section className="relative z-10 overflow-x-clip border-t border-hairline bg-canvas/78 py-20 sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className="animate-orb-slow absolute top-1/2 left-[18%] h-[300px] w-[300px] -translate-y-1/2 rounded-full will-change-transform sm:h-[440px] sm:w-[440px]"
            style={{
              background:
                'radial-gradient(circle, rgba(244, 197, 168, 0.36) 0%, rgba(244, 197, 168, 0.14) 42%, transparent 72%)',
            }}
          />
          <div
            className="animate-orb-slow absolute top-1/2 right-[18%] h-[300px] w-[300px] -translate-y-1/2 rounded-full will-change-transform sm:h-[440px] sm:w-[440px]"
            style={{
              background:
                'radial-gradient(circle, rgba(200, 184, 224, 0.36) 0%, rgba(200, 184, 224, 0.14) 42%, transparent 72%)',
              animationDelay: '-8s',
            }}
          />
        </div>

        <div className="relative mx-auto max-w-[1200px] px-4 text-center sm:px-6 lg:px-8">
          <h2 className="display-lg mx-auto max-w-2xl break-words text-ink">
            {t.footer.tagline}
          </h2>
          <div className="mt-8">
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-[15px] font-medium leading-snug text-on-primary transition-colors hover:bg-primary-active cursor-pointer"
            >
              <span>{t.hero.ctaUpload}</span>
              <ArrowRight size={15} className="shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 5-Column Editorial Footer */}
      <footer className="relative z-10 overflow-x-clip border-t border-hairline bg-canvas/84 py-14 sm:py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-10">
            {/* Column 1: Brand Note */}
            <div className="lg:col-span-1">
              <div className="flex items-center gap-2 text-ink">
                <span className="text-[15px] font-medium">{t.nav.brand}</span>
              </div>
              <p className="body-sm mt-3 text-[#57534e]">
                {t.footer.tagline}
              </p>
            </div>

            {/* Column 2: Navigation */}
            <div>
              <p className="caption-uppercase text-ink">{t.footer.navHeading}</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <a href="#overview" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    {t.nav.overview}
                  </a>
                </li>
                <li>
                  <a href="#workbench" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    {t.nav.analyzer}
                  </a>
                </li>
                <li>
                  <a href="#pipeline" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    {t.nav.pipeline}
                  </a>
                </li>
                <li>
                  <a href="#safeguards" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    {t.nav.safeguards}
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Architecture */}
            <div>
              <p className="caption-uppercase text-ink">{t.footer.links}</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <a href="#results" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    {t.dashboard.biomarkersTitle}
                  </a>
                </li>
                <li>
                  <span className="body-sm text-[#4e4e4e]">OrchestratorAgent</span>
                </li>
                <li>
                  <span className="body-sm text-[#4e4e4e]">MedicalAnalysisAgent</span>
                </li>
                <li>
                  <span className="body-sm text-[#4e4e4e]">RiskAssessmentAgent</span>
                </li>
              </ul>
            </div>

            {/* Column 4: Safeguards */}
            <div>
              <p className="caption-uppercase text-ink">{t.nav.safeguards}</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <a href="#safeguards" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    PII Redaction
                  </a>
                </li>
                <li>
                  <a href="#safeguards" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    Non-Medical Rejection
                  </a>
                </li>
                <li>
                  <a href="#safeguards" className="body-sm inline-flex min-h-[32px] items-center text-[#4e4e4e] hover:text-ink">
                    Audit Logging
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 5: Project */}
            <div>
              <p className="caption-uppercase text-ink">{t.nav.brand}</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <span className="body-sm text-[#4e4e4e]">Gemini 2.5 Flash</span>
                </li>
                <li>
                  <span className="body-sm text-[#4e4e4e]">Tesseract.js OCR</span>
                </li>
                <li>
                  <span className="body-sm text-[#4e4e4e]">{t.footer.disclaimer}</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-hairline pt-6 text-[13px] text-[#57534e] sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} {t.nav.brand}. {t.footer.disclaimer}</span>
            <span>{t.footer.builtBy}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
