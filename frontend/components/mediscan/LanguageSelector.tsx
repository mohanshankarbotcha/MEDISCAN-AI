'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Loader2 } from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  getUiLabels,
  resolveLanguage,
  type SupportedLanguageCode,
} from '@/lib/config/languages';

export interface LanguageSelectorProps {
  value: SupportedLanguageCode;
  onChange: (language: SupportedLanguageCode) => void;
  isTranslating?: boolean;
  compact?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
  className?: string;
  ariaLabel?: string;
}

export function LanguageSelector({
  value,
  onChange,
  isTranslating = false,
  compact = false,
  disabled = false,
  align = 'left',
  className = '',
  ariaLabel,
}: LanguageSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const activeLanguage = resolveLanguage(value);
  const labels = getUiLabels(activeLanguage.code);
  const isDisabled = disabled || isTranslating;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (code: SupportedLanguageCode) => {
    setOpen(false);
    if (code !== activeLanguage.code) {
      onChange(code);
    }
    triggerRef.current?.focus();
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={isDisabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel || `${labels.outputLanguage}: ${activeLanguage.name}`}
        onClick={() => setOpen((prev) => !prev)}
        className={`bg-[#f0efed] hover:bg-[#e7e5e4] border border-[#d6d3d1] text-[#0c0a09] rounded-full h-10 px-4 text-sm font-medium inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#292524]/30 ${
          compact ? 'max-w-full' : ''
        } ${
          isDisabled
            ? 'cursor-not-allowed opacity-70'
            : 'cursor-pointer'
        }`}
      >
        {isTranslating ? (
          <Loader2
            size={15}
            className="shrink-0 animate-spin text-[#777169]"
            aria-hidden="true"
          />
        ) : (
          <Globe
            size={15}
            className="shrink-0 text-[#4e4e4e]"
            aria-hidden="true"
          />
        )}

        <span
          data-lang={activeLanguage.code}
          className="truncate leading-none text-[#0c0a09]"
        >
          {isTranslating ? labels.translating : activeLanguage.nativeLabel}
        </span>

        {!compact && !isTranslating && activeLanguage.code !== 'en' && (
          <span className="hidden text-xs font-normal text-[#777169] sm:inline">
            {activeLanguage.name}
          </span>
        )}

        <ChevronDown
          size={14}
          className={`shrink-0 text-[#777169] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={labels.outputLanguage}
          className={`absolute z-50 mt-2 w-64 bg-[#ffffff] border border-[#e7e5e4] rounded-2xl shadow-lg p-1.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#777169]">
            {labels.outputLanguage}
          </div>
          <div className="max-h-72 overflow-y-auto space-y-0.5">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = lang.code === activeLanguage.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(lang.code)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#f0efed] text-[#0c0a09]'
                      : 'text-[#292524] hover:bg-[#f5f5f5]'
                  }`}
                >
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span
                      data-lang={lang.code}
                      className="text-sm font-medium text-[#0c0a09]"
                    >
                      {lang.nativeLabel}
                    </span>
                    <span className="text-xs text-[#777169]">
                      · {lang.name}
                    </span>
                  </div>
                  {isSelected && (
                    <Check
                      size={14}
                      className="shrink-0 text-[#0c0a09]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
