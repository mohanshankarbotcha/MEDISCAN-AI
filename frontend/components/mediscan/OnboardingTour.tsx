'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FileCheck2,
  FileUp,
  Globe,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import { getUiStrings, ONBOARDING_STORAGE_KEY } from '@/lib/uiTranslations';

export interface OnboardingTourProps {
  open: boolean;
  language?: string;
  onClose: () => void;
  onComplete?: () => void;
}

function normalizeUiLangAttr(language?: string): string {
  const base = (language || 'en').trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'te' || base === 'hi') return base;
  return 'en';
}

function markOnboardingDone(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Non-blocking: private mode or disabled storage must never break dismissal
  }
}

export function OnboardingTour({
  open,
  language = 'en',
  onClose,
  onComplete,
}: OnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const t = useMemo(() => getUiStrings(language), [language]);
  const langAttr = normalizeUiLangAttr(language);

  const steps = useMemo(
    () => [
      {
        id: 'language',
        icon: Globe,
        title: t.onboarding.step1Title,
        description: t.onboarding.step1Desc,
      },
      {
        id: 'upload',
        icon: FileUp,
        title: t.onboarding.step2Title,
        description: t.onboarding.step2Desc,
      },
      {
        id: 'voice',
        icon: Volume2,
        title: t.onboarding.step3Title,
        description: t.onboarding.step3Desc,
      },
      {
        id: 'timeline',
        icon: TrendingUp,
        title: t.onboarding.step4Title,
        description: t.onboarding.step4Desc,
      },
      {
        id: 'doctor',
        icon: FileCheck2,
        title: t.onboarding.step5Title,
        description: t.onboarding.step5Desc,
      },
    ],
    [t]
  );

  const totalSteps = steps.length;
  const currentStep = steps[stepIndex] ?? steps[0];
  const StepIcon = currentStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        markOnboardingDone();
        onClose();
        return;
      }
      if (event.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
        return;
      }
      if (event.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, totalSteps, onClose]);

  if (!open) {
    return null;
  }

  const handleSkipOrDismiss = () => {
    markOnboardingDone();
    onClose();
  };

  const handleFinish = () => {
    markOnboardingDone();
    onComplete?.();
    onClose();
  };

  const progressPct = ((stepIndex + 1) / totalSteps) * 100;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      data-lang={langAttr}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label={t.onboarding.close}
        onClick={handleSkipOrDismiss}
        className="fixed inset-0 bg-[#0c0a09]/40 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Modal Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.onboarding.dialogLabel}
        className="relative z-10 w-full max-w-[480px] overflow-hidden rounded-2xl border border-[#e7e5e4] bg-[#ffffff] shadow-2xl"
      >
        {/* Top Progress Bar */}
        <div className="h-1 w-full bg-[#f0efed]" aria-hidden="true">
          <div
            className="h-full bg-[#292524] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-6 sm:p-7">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex min-h-[28px] items-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3 font-mono text-[12px] font-medium text-[#292524]">
              {t.onboarding.stepLabel} {stepIndex + 1} {t.onboarding.ofLabel} {totalSteps}
            </span>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={handleSkipOrDismiss}
              aria-label={t.onboarding.close}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f5f5f5] text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Step Icon & Copy */}
          <div className="mt-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e7e5e4] bg-[#f5f5f5] text-[#292524]">
              <StepIcon size={22} strokeWidth={1.7} aria-hidden="true" />
            </div>

            <h2 className="mt-5 font-serif text-[26px] font-light leading-[1.2] text-[#0c0a09] sm:text-[28px]">
              {currentStep.title}
            </h2>

            <p className="mt-2.5 text-[15px] leading-[1.6] text-[#4e4e4e]">
              {currentStep.description}
            </p>
          </div>

          {/* Step Dots */}
          <div
            className="mt-6 flex items-center gap-2"
            role="tablist"
            aria-label={t.onboarding.dialogLabel}
          >
            {steps.map((step, idx) => {
              const isCurrent = idx === stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  aria-label={`${t.onboarding.stepLabel} ${idx + 1} ${t.onboarding.ofLabel} ${totalSteps}: ${step.title}`}
                  onClick={() => setStepIndex(idx)}
                  className="inline-flex min-h-[32px] min-w-[24px] items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      isCurrent ? 'w-6 bg-[#292524]' : 'w-2 bg-[#d6d3d1] hover:bg-[#57534e]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Footer Navigation */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e5e4] pt-5">
            <button
              type="button"
              onClick={handleSkipOrDismiss}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full px-3 text-[13px] font-medium text-[#57534e] transition-colors hover:bg-[#f0efed] hover:text-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              {t.onboarding.skip}
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[14px] font-medium text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>{t.onboarding.back}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isLast) {
                    handleFinish();
                  } else {
                    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
                  }
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                <span>{isLast ? t.onboarding.finish : t.onboarding.next}</span>
                {!isLast && <ArrowRight size={14} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
