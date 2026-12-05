'use client';

import React from 'react';
import { ShieldCheck, SlidersHorizontal, FileWarning, ClipboardList } from 'lucide-react';

const SAFEGUARD_CARDS = [
  {
    icon: ShieldCheck,
    tag: 'DATA PRIVACY AGENT',
    title: 'Zero-Retention PII Scrubbing',
    description:
      'DataPrivacyAgent strips patient names, dates of birth, phone numbers, Aadhaar/PAN IDs, emails, and addresses locally before any report text reaches LLM inference.',
  },
  {
    icon: SlidersHorizontal,
    tag: 'REFERENCE FIDELITY',
    title: 'Lab-Specific Reference Ranges',
    description:
      'Extracted biomarkers preserve the exact reference intervals printed on your uploaded lab sheet rather than substituting generic defaults across instruments.',
  },
  {
    icon: FileWarning,
    tag: 'INPUT GUARDRAILS',
    title: 'Non-Medical Document Rejection',
    description:
      'ReportProcessingAgent validates clinical terminology prior to reasoning, halting non-medical uploads such as invoices, receipts, or inventory lists cleanly.',
  },
  {
    icon: ClipboardList,
    tag: 'TRACEABILITY',
    title: 'Transparent Multi-Agent Audit Trail',
    description:
      'Every extraction, PII redaction count, risk score calculation, and recommendation step is timed, logged, and inspectable in the live pipeline trace.',
  },
];

export function SafeguardsGrid() {
  return (
    <section id="safeguards" className="relative z-10 border-t border-hairline bg-canvas/75 py-24">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="caption-uppercase text-muted">ARCHITECTURE &amp; SAFEGUARDS</span>
          <h2 className="display-lg mt-2 text-ink">
            Built for privacy, clarity,{' '}
            <em className="font-light italic">and clinical caution.</em>
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {SAFEGUARD_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article key={card.title} className="editorial-card p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="caption-uppercase text-muted">{card.tag}</span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-strong text-ink">
                    <Icon size={17} strokeWidth={1.6} />
                  </div>
                </div>
                <h3 className="title-md mt-5 text-ink">{card.title}</h3>
                <p className="body-md mt-2.5 text-body">{card.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
