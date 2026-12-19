'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { HelpCircle, History, Menu, TrendingUp, X } from 'lucide-react';
import { getUiStrings } from '@/lib/uiTranslations';

interface NavbarProps {
  onLoadSample: () => void;
  onAnalyzeClick: () => void;
  onOpenHistory?: () => void;
  savedReportsCount?: number;
  activeView?: 'analyzer' | 'timeline';
  onOpenTimeline?: () => void;
  onNavigateAnalyzer?: () => void;
  onOpenGuide?: () => void;
  language?: string;
}

function normalizeUiLangAttr(language?: string): string {
  const base = (language || 'en').trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'te' || base === 'hi') return base;
  return 'en';
}

export function Navbar({
  onLoadSample,
  onAnalyzeClick,
  onOpenHistory,
  savedReportsCount = 0,
  activeView = 'analyzer',
  onOpenTimeline,
  onNavigateAnalyzer,
  onOpenGuide,
  language = 'en',
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const t = useMemo(() => getUiStrings(language), [language]);
  const langAttr = normalizeUiLangAttr(language);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = useMemo(
    () => [
      { label: t.nav.overview, href: '#pipeline' },
      { label: t.nav.pipeline, href: '#workbench' },
      { label: t.nav.analyzer, href: '#workbench' },
      { label: t.nav.safeguards, href: '#safeguards' },
    ],
    [t]
  );

  return (
    <header
      data-lang={langAttr}
      className={`sticky top-0 z-50 h-16 bg-canvas/98 transition-colors duration-200 ${
        scrolled ? 'border-b border-hairline' : 'border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <a
          href="#"
          onClick={(e) => {
            if (activeView === 'timeline' && onNavigateAnalyzer) {
              e.preventDefault();
              onNavigateAnalyzer();
            }
          }}
          className="flex shrink-0 items-center gap-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-ink"
          >
            <rect
              x="2"
              y="2"
              width="20"
              height="20"
              rx="6"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path
              d="M5.5 12.5H8.5L10.3 8.5L13.2 15.8L15.3 11.2L16.5 12.5H18.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="whitespace-nowrap text-[15px] font-medium tracking-[-0.01em] text-ink sm:text-[16px]">
            {t.nav.brand}
          </span>
        </a>

        {/* Center Nav */}
        <nav
          className="hidden items-center gap-4 lg:flex xl:gap-6"
          aria-label="Primary navigation"
        >
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => {
                if (activeView === 'timeline' && onNavigateAnalyzer) {
                  onNavigateAnalyzer();
                }
              }}
              className="whitespace-nowrap rounded-md px-1 py-1 text-[14px] font-medium leading-[1.4] text-[#4e4e4e] transition-colors hover:text-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Actions (Desktop) */}
        <div className="hidden items-center gap-2 lg:flex">
          {onOpenTimeline && (
            <button
              type="button"
              onClick={onOpenTimeline}
              aria-current={activeView === 'timeline' ? 'page' : undefined}
              aria-label={t.nav.openTimeline}
              className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                activeView === 'timeline'
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
              }`}
            >
              <TrendingUp size={14} strokeWidth={1.8} />
              <span>{t.nav.timeline}</span>
            </button>
          )}
          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={
                savedReportsCount > 0
                  ? `${t.nav.openSavedReports} (${savedReportsCount})`
                  : t.nav.openSavedReports
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3.5 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              <History size={14} strokeWidth={1.8} />
              <span>{t.nav.history}</span>
              {savedReportsCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#292524] px-1.5 font-mono text-[11px] font-medium leading-none text-[#ffffff]">
                  {savedReportsCount > 99 ? '99+' : savedReportsCount}
                </span>
              )}
            </button>
          )}
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              aria-label={t.nav.openGuide}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3.5 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            >
              <HelpCircle size={14} strokeWidth={1.8} />
              <span>{t.nav.guide}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAnalyzeClick}
            className="inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-full bg-[#292524] px-4 text-[13px] font-medium leading-none text-[#ffffff] transition-colors hover:bg-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
          >
            {t.nav.analyzer}
          </button>
        </div>

        {/* Mobile / Tablet Actions (safe down to 360px) */}
        <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
          {onOpenTimeline && (
            <button
              type="button"
              onClick={onOpenTimeline}
              aria-current={activeView === 'timeline' ? 'page' : undefined}
              aria-label={t.nav.openTimeline}
              className={`inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-full border px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer sm:px-3 ${
                activeView === 'timeline'
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
              }`}
            >
              <TrendingUp size={15} strokeWidth={1.8} />
              <span className="hidden sm:inline">{t.nav.timeline}</span>
            </button>
          )}
          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={
                savedReportsCount > 0
                  ? `${t.nav.openSavedReports} (${savedReportsCount})`
                  : t.nav.openSavedReports
              }
              className="relative inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-2.5 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer sm:px-3"
            >
              <History size={15} strokeWidth={1.8} />
              <span className="hidden sm:inline">{t.nav.history}</span>
              {savedReportsCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#292524] px-1 font-mono text-[10px] font-medium leading-none text-[#ffffff] sm:text-[11px]">
                  {savedReportsCount > 99 ? '99+' : savedReportsCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e7e5e4] bg-[#ffffff] text-[#0c0a09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.menuClose : t.nav.menuOpen}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-b border-hairline bg-canvas px-4 py-4 shadow-md lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => {
                  setMobileOpen(false);
                  if (activeView === 'timeline' && onNavigateAnalyzer) {
                    onNavigateAnalyzer();
                  }
                }}
                className="flex min-h-[44px] items-center rounded-xl px-2 text-[15px] font-medium text-[#292524] hover:bg-[#f0efed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-2.5 border-t border-hairline pt-3">
              {onOpenTimeline && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenTimeline();
                  }}
                  aria-current={activeView === 'timeline' ? 'page' : undefined}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer ${
                    activeView === 'timeline'
                      ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                      : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524]'
                  }`}
                >
                  <TrendingUp size={14} strokeWidth={1.8} />
                  <span>{t.nav.timeline}</span>
                </button>
              )}
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenHistory();
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[14px] font-medium text-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  <History size={14} strokeWidth={1.8} />
                  <span>{t.nav.history}</span>
                  {savedReportsCount > 0 && (
                    <span className="rounded-full bg-[#292524] px-1.5 py-0.5 font-mono text-[11px] leading-none text-[#ffffff]">
                      {savedReportsCount > 99 ? '99+' : savedReportsCount}
                    </span>
                  )}
                </button>
              )}
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenGuide();
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-4 text-[14px] font-medium text-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
                >
                  <HelpCircle size={14} strokeWidth={1.8} />
                  <span>{t.nav.guide}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLoadSample();
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#d6d3d1] bg-[#ffffff] px-4 text-[14px] font-medium text-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                {t.hero.ctaSample}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onAnalyzeClick();
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#292524] px-5 text-[14px] font-medium text-[#ffffff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] cursor-pointer"
              >
                {t.hero.ctaUpload}
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
