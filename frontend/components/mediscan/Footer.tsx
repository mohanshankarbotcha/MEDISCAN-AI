'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';

interface FooterProps {
  onUploadClick: () => void;
}

export function Footer({ onUploadClick }: FooterProps) {
  return (
    <>
      {/* Pre-Footer CTA Band */}
      <section className="relative z-10 overflow-hidden border-t border-hairline bg-canvas/78 py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className="animate-orb-slow absolute top-1/2 left-[18%] h-[440px] w-[440px] -translate-y-1/2 rounded-full will-change-transform"
            style={{
              background:
                'radial-gradient(circle, rgba(244, 197, 168, 0.36) 0%, rgba(244, 197, 168, 0.14) 42%, transparent 72%)',
            }}
          />
          <div
            className="animate-orb-slow absolute top-1/2 right-[18%] h-[440px] w-[440px] -translate-y-1/2 rounded-full will-change-transform"
            style={{
              background:
                'radial-gradient(circle, rgba(200, 184, 224, 0.36) 0%, rgba(200, 184, 224, 0.14) 42%, transparent 72%)',
              animationDelay: '-8s',
            }}
          />
        </div>

        <div className="relative mx-auto max-w-[1200px] px-4 text-center sm:px-6 lg:px-8">
          <h2 className="display-lg mx-auto max-w-2xl text-ink">
            Understand your lab report{' '}
            <em className="font-light italic">before your next appointment.</em>
          </h2>
          <div className="mt-8">
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active cursor-pointer"
            >
              <span>Upload a Report</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>

      {/* 5-Column Editorial Footer */}
      <footer className="relative z-10 border-t border-hairline bg-canvas/84 py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-5">
            {/* Column 1: Brand Note */}
            <div className="lg:col-span-1">
              <div className="flex items-center gap-2 text-ink">
                <span className="text-[15px] font-medium">MediScan AI</span>
              </div>
              <p className="body-sm mt-3 text-muted">
                Editorial clinical intelligence for parsing lab panels, OCR documents,
                and reference ranges.
              </p>
            </div>

            {/* Column 2: Product */}
            <div>
              <p className="caption-uppercase text-ink">PRODUCT</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <a href="#workbench" className="body-sm text-body hover:text-ink">
                    Upload Workbench
                  </a>
                </li>
                <li>
                  <a href="#pipeline" className="body-sm text-body hover:text-ink">
                    Pipeline Overview
                  </a>
                </li>
                <li>
                  <a href="#results" className="body-sm text-body hover:text-ink">
                    Biomarker Visualizer
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Architecture */}
            <div>
              <p className="caption-uppercase text-ink">ARCHITECTURE</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <span className="body-sm text-body">OrchestratorAgent</span>
                </li>
                <li>
                  <span className="body-sm text-body">ReportProcessingAgent</span>
                </li>
                <li>
                  <span className="body-sm text-body">MedicalAnalysisAgent</span>
                </li>
                <li>
                  <span className="body-sm text-body">RiskAssessmentAgent</span>
                </li>
              </ul>
            </div>

            {/* Column 4: Safeguards */}
            <div>
              <p className="caption-uppercase text-ink">SAFEGUARDS</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <a href="#safeguards" className="body-sm text-body hover:text-ink">
                    PII Redaction
                  </a>
                </li>
                <li>
                  <a href="#safeguards" className="body-sm text-body hover:text-ink">
                    Non-Medical Rejection
                  </a>
                </li>
                <li>
                  <a href="#safeguards" className="body-sm text-body hover:text-ink">
                    Audit Logging
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 5: Project */}
            <div>
              <p className="caption-uppercase text-ink">PROJECT</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <span className="body-sm text-body">Gemini 2.5 Flash</span>
                </li>
                <li>
                  <span className="body-sm text-body">Tesseract.js OCR</span>
                </li>
                <li>
                  <span className="body-sm text-body">Educational Aid Only</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-hairline pt-6 text-[13px] text-muted sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} MediScan AI. Decision-support tool only.</span>
            <span>Built by BMS · Editorial Clinical Edition</span>
          </div>
        </div>
      </footer>
    </>
  );
}
