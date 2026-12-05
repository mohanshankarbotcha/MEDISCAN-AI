'use client';

import React from 'react';

interface PipelineStripProps {
  activeStage: 'idle' | 'extracting' | 'reasoning' | 'complete';
}

const PIPELINE_STEPS = [
  {
    code: '01',
    title: 'EXTRACT & SCRUB',
    description: 'OCR / PDF parsing + PII redaction',
  },
  {
    code: '02',
    title: 'CLINICAL REASONING',
    description: 'Reference-range & anomaly detection',
  },
  {
    code: '03',
    title: 'STRUCTURED BRIEF',
    description: 'Plain-language summary & doctor prep',
  },
];

export function PipelineStrip({ activeStage }: PipelineStripProps) {
  const activeIndex =
    activeStage === 'extracting'
      ? 0
      : activeStage === 'reasoning'
      ? 1
      : activeStage === 'complete'
      ? 2
      : -1;

  return (
    <section id="pipeline" className="relative z-10 border-t border-b border-hairline bg-transparent">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 divide-y divide-hairline md:grid-cols-3 md:divide-x md:divide-y-0">
          {PIPELINE_STEPS.map((step, index) => {
            const isActive = index === activeIndex;
            const isCompleted = activeStage === 'complete' || (activeIndex > index);

            return (
              <div
                key={step.code}
                className="relative flex flex-col gap-1.5 py-5 md:px-6 first:md:pl-0 last:md:pr-0"
              >
                <div
                  className={`h-[2px] w-full rounded-full transition-colors duration-300 ${
                    isActive
                      ? 'bg-primary'
                      : isCompleted
                      ? 'bg-muted-soft'
                      : 'bg-hairline-soft'
                  }`}
                />
                <div className="mt-2 flex items-center gap-2.5">
                  <span className="font-mono text-[12px] font-medium text-muted">
                    {step.code}
                  </span>
                  <span className="caption-uppercase text-ink">{step.title}</span>
                </div>
                <p className="caption text-muted">{step.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
