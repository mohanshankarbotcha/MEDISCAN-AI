'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  IndianRupee,
  Info,
  MapPin,
  Phone,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  matchDoctorsForReport,
  type DoctorMatchInput,
  type MatchedDoctor,
} from '@/lib/doctorMatcher';
import { getUiStrings } from '@/lib/uiTranslations';

export interface DoctorRecommendationsProps {
  report: DoctorMatchInput;
  selectedLanguage?: string;
}

function normalizeUiLangAttr(language?: string): string {
  const base = (language || 'en').trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'te' || base === 'hi') return base;
  return 'en';
}

function sanitizeTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : `tel:${phone.trim()}`;
}

export function DoctorRecommendations({
  report,
  selectedLanguage = 'en',
}: DoctorRecommendationsProps) {
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedDoctor, setSelectedDoctor] = useState<MatchedDoctor | null>(null);
  const [copiedAddress, setCopiedAddress] = useState(false);

  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const t = useMemo(() => getUiStrings(selectedLanguage), [selectedLanguage]);
  const langAttr = normalizeUiLangAttr(selectedLanguage);

  // Keep unfiltered available cities visible even after narrowing to a single city.
  const unfilteredMatch = useMemo(
    () => matchDoctorsForReport(report, undefined, 55),
    [report]
  );

  const matchResult = useMemo(
    () =>
      matchDoctorsForReport(
        report,
        selectedCity === 'all' ? undefined : selectedCity,
        6
      ),
    [report, selectedCity]
  );

  const availableCities = unfilteredMatch.availableCities;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCopiedAddress(false);
    if (!selectedDoctor) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedDoctor(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedDoctor]);

  const handleCopyAddress = async (doctor: MatchedDoctor) => {
    const fullText = [doctor.hospitalName, doctor.address, doctor.city]
      .filter((part) => Boolean(part && part.trim()))
      .join(', ');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullText);
      } else if (typeof document !== 'undefined') {
        const temp = document.createElement('textarea');
        temp.value = fullText;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedAddress(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedAddress(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      // Non-blocking: ignore clipboard permission errors
    }
  };

  const mapsHref = selectedDoctor
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${selectedDoctor.hospitalName} ${selectedDoctor.address} ${selectedDoctor.city}`
      )}`
    : '';

  return (
    <section
      data-lang={langAttr}
      aria-labelledby="doctor-recommendations-title"
      className="no-print mt-8 overflow-x-clip rounded-2xl border border-[#e7e5e4] bg-[#ffffff]/94 p-5 sm:p-8"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 border-b border-[#f0efed] pb-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[#57534e]">
            <Stethoscope size={15} strokeWidth={1.8} aria-hidden="true" />
            <span className="caption-uppercase">{t.doctors.eyebrow}</span>
          </div>
          <h3
            id="doctor-recommendations-title"
            className="display-sm mt-1.5 text-[#0c0a09] sm:text-[28px]"
          >
            {t.doctors.title}
          </h3>
          <p className="mt-1.5 max-w-[680px] text-[14px] leading-[1.55] text-[#57534e]">
            {t.doctors.subtitle}
          </p>
        </div>
      </div>

      {/* Matched Domain Strip */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#57534e]">
          {matchResult.usedFallback ? t.doctors.generalFallback : t.doctors.matchedFor}:
        </span>
        {matchResult.matchedDomains.map((domain) => (
          <span
            key={domain}
            className="inline-flex items-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3 py-1 text-[12px] font-medium text-[#292524]"
          >
            {domain}
          </span>
        ))}
      </div>

      {/* City Filter Pills */}
      {availableCities.length > 0 && (
        <div className="mt-4">
          <p className="sr-only">{t.doctors.filterCity}</p>
          <div
            className="flex w-full gap-2 overflow-x-auto pb-1.5"
            role="tablist"
            aria-label={t.doctors.filterCity}
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCity === 'all'}
              onClick={() => setSelectedCity('all')}
              className={`inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                selectedCity === 'all'
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
              }`}
            >
              {t.doctors.allCities}
            </button>
            {availableCities.map((city) => {
              const isSelected = selectedCity === city;
              return (
                <button
                  key={city}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCity(city)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                    isSelected
                      ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                      : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
                  }`}
                >
                  {city}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Doctor Cards Grid or Empty Fallback */}
      {matchResult.doctors.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-[#e7e5e4] bg-[#fafafa] px-5 py-8 text-center">
          <p className="text-[14px] text-[#4e4e4e]">{t.doctors.noDoctorsInCity}</p>
          <button
            type="button"
            onClick={() => setSelectedCity('all')}
            className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#292524] px-5 text-[13px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
          >
            {t.doctors.showAllCities}
          </button>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {matchResult.doctors.map((doctor) => (
            <button
              key={doctor.id}
              type="button"
              onClick={() => setSelectedDoctor(doctor)}
              className="group flex min-h-[44px] flex-col justify-between rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-4 text-left transition-colors hover:border-[#292524] hover:bg-[#fafafa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              <div className="min-w-0">
                <span className="inline-flex max-w-full items-center truncate rounded-full bg-[#f0efed] px-2.5 py-0.5 text-[11px] font-medium text-[#292524]">
                  {doctor.specialty}
                </span>

                <p className="mt-2.5 text-[16px] font-semibold leading-[1.35] text-[#292524]">
                  {doctor.name}
                </p>

                <div className="mt-2 flex items-start gap-2 text-[13px] text-[#4e4e4e]">
                  <Building2
                    size={14}
                    className="mt-0.5 shrink-0 text-[#57534e]"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 line-clamp-2 leading-[1.4]">
                    {doctor.hospitalName}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[#57534e]">
                  <MapPin size={13} className="shrink-0" aria-hidden="true" />
                  <span className="truncate font-medium">{doctor.city}</span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#f0efed] pt-3 text-[12px] font-medium text-[#292524]">
                <span>{t.doctors.tapForAddress}</span>
                <ArrowRight
                  size={14}
                  className="shrink-0 text-[#57534e] transition-transform group-hover:translate-x-0.5 group-hover:text-[#0c0a09]"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Disclaimer */}
      <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#e7e5e4] bg-[#f5f5f5] px-4 py-3">
        <Info size={15} className="mt-0.5 shrink-0 text-[#57534e]" aria-hidden="true" />
        <p className="text-[12px] leading-[1.5] text-[#57534e]">{t.doctors.disclaimer}</p>
      </div>

      {/* Doctor & Hospital Details Modal */}
      {selectedDoctor && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
          data-lang={langAttr}
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label={t.doctors.close}
            onClick={() => setSelectedDoctor(null)}
            className="fixed inset-0 bg-[#0c0a09]/40 backdrop-blur-[2px] cursor-pointer"
          />

          {/* Dialog */}
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedDoctor.name}
            className="relative z-10 max-h-[90vh] w-full max-w-[500px] overflow-y-auto rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-[#e7e5e4] bg-[#f0efed] px-2.5 py-0.5 text-[11px] font-medium text-[#292524]">
                    {selectedDoctor.specialty}
                  </span>
                  {selectedDoctor.hospitalCategory && (
                    <span className="inline-flex items-center rounded-full border border-[#e7e5e4] bg-[#ffffff] px-2.5 py-0.5 text-[11px] text-[#57534e]">
                      {selectedDoctor.hospitalCategory}
                    </span>
                  )}
                </div>

                <h4 className="mt-3 font-serif text-[26px] font-light leading-[1.2] text-[#0c0a09]">
                  {selectedDoctor.name}
                </h4>

                {(selectedDoctor.qualification || selectedDoctor.role) && (
                  <p className="mt-1 text-[13px] leading-[1.45] text-[#57534e]">
                    {[selectedDoctor.qualification, selectedDoctor.role]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setSelectedDoctor(null)}
                aria-label={t.doctors.close}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#f5f5f5] text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Hospital & Full Address Card */}
            <div className="mt-5 rounded-xl border border-[#e7e5e4] bg-[#f5f5f5] p-4">
              <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#57534e]">
                <Building2 size={14} aria-hidden="true" />
                <span>{t.doctors.hospitalAddress}</span>
              </div>
              <p className="mt-2 text-[15px] font-semibold text-[#0c0a09]">
                {selectedDoctor.hospitalName}
              </p>
              <p className="mt-1 text-[14px] leading-[1.55] text-[#4e4e4e]">
                {selectedDoctor.address}
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[#292524]">
                <MapPin size={13} aria-hidden="true" />
                <span>
                  {t.doctors.cityLabel}: {selectedDoctor.city}
                </span>
              </div>
            </div>

            {/* Optional Metadata Rows */}
            <div className="mt-4 space-y-2.5 text-[14px]">
              {selectedDoctor.phone && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0efed] bg-[#fafafa] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-[#57534e]">
                    <Phone size={14} aria-hidden="true" />
                    <span>{t.doctors.phoneLabel}</span>
                  </span>
                  <a
                    href={sanitizeTelHref(selectedDoctor.phone)}
                    aria-label={`${t.doctors.callHospital}: ${selectedDoctor.phone}`}
                    className="font-mono text-[13px] font-medium text-[#292524] underline decoration-[#d6d3d1] underline-offset-4 hover:decoration-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
                  >
                    {selectedDoctor.phone}
                  </a>
                </div>
              )}

              {selectedDoctor.timings && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0efed] bg-[#fafafa] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-[#57534e]">
                    <Clock size={14} aria-hidden="true" />
                    <span>{t.doctors.timingsLabel}</span>
                  </span>
                  <span className="text-[13px] font-medium text-[#292524]">
                    {selectedDoctor.timings}
                  </span>
                </div>
              )}

              {selectedDoctor.fees && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0efed] bg-[#fafafa] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-[#57534e]">
                    <IndianRupee size={14} aria-hidden="true" />
                    <span>{t.doctors.feesLabel}</span>
                  </span>
                  <span className="text-[13px] font-medium text-[#292524]">
                    {selectedDoctor.fees}
                  </span>
                </div>
              )}

              {selectedDoctor.matchReason && (
                <p className="px-1 pt-1 text-[12px] leading-[1.5] text-[#57534e]">
                  <strong className="font-medium text-[#292524]">
                    {t.doctors.matchReason}:
                  </strong>{' '}
                  {selectedDoctor.matchReason}
                </p>
              )}
            </div>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => void handleCopyAddress(selectedDoctor)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[14px] font-medium text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                {copiedAddress ? (
                  <>
                    <Check size={15} className="text-[#15803d]" aria-hidden="true" />
                    <span>{t.doctors.copied} ✓</span>
                  </>
                ) : (
                  <>
                    <Copy size={15} aria-hidden="true" />
                    <span>{t.doctors.copyAddress}</span>
                  </>
                )}
              </button>

              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#292524] px-4 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
              >
                <span>{t.doctors.openMaps}</span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
