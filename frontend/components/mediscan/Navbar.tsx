'use client';

import React, { useEffect, useState } from 'react';
import { History, Menu, TrendingUp, X } from 'lucide-react';

interface NavbarProps {
  onLoadSample: () => void;
  onAnalyzeClick: () => void;
  onOpenHistory?: () => void;
  savedReportsCount?: number;
  activeView?: 'analyzer' | 'timeline';
  onOpenTimeline?: () => void;
  onNavigateAnalyzer?: () => void;
}

export function Navbar({
  onLoadSample,
  onAnalyzeClick,
  onOpenHistory,
  savedReportsCount = 0,
  activeView = 'analyzer',
  onOpenTimeline,
  onNavigateAnalyzer,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = [
    { label: 'How it works', href: '#pipeline' },
    { label: 'Pipeline', href: '#workbench' },
    { label: 'Upload Report', href: '#workbench' },
    { label: 'Clinical Safeguards', href: '#safeguards' },
  ];

  return (
    <header
      className={`sticky top-0 z-50 h-16 bg-canvas/98 transition-colors duration-200 ${
        scrolled ? 'border-b border-hairline' : 'border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <a
          href="#"
          onClick={(e) => {
            if (activeView === 'timeline' && onNavigateAnalyzer) {
              e.preventDefault();
              onNavigateAnalyzer();
            }
          }}
          className="flex shrink-0 items-center gap-2.5 text-ink focus:outline-none"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-ink"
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
          <span className="text-[16px] font-medium tracking-[-0.01em] text-ink">
            MediScan AI
          </span>
        </a>

        {/* Center Nav */}
        <nav className="hidden items-center gap-5 lg:flex xl:gap-6" aria-label="Primary navigation">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => {
                if (activeView === 'timeline' && onNavigateAnalyzer) {
                  onNavigateAnalyzer();
                }
              }}
              className="whitespace-nowrap text-[14px] font-medium leading-[1.4] text-body transition-colors hover:text-ink xl:text-[15px]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {onOpenTimeline && (
            <button
              type="button"
              onClick={onOpenTimeline}
              aria-current={activeView === 'timeline' ? 'page' : undefined}
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[14px] font-medium transition-colors cursor-pointer ${
                activeView === 'timeline'
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
              }`}
            >
              <TrendingUp size={14} strokeWidth={1.8} />
              <span>Timeline</span>
            </button>
          )}
          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={
                savedReportsCount > 0
                  ? `Open saved reports history (${savedReportsCount})`
                  : 'Open saved reports history'
              }
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3.5 text-[14px] font-medium text-[#292524] transition-colors hover:border-[#292524] cursor-pointer"
            >
              <History size={14} strokeWidth={1.8} />
              <span>History</span>
              {savedReportsCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#292524] px-1.5 font-mono text-[11px] font-medium leading-none text-[#ffffff]">
                  {savedReportsCount > 99 ? '99+' : savedReportsCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onLoadSample}
            className="whitespace-nowrap px-1 text-[14px] font-medium text-ink transition-opacity hover:opacity-70 cursor-pointer xl:text-[15px]"
          >
            Sample Report
          </button>
          <button
            type="button"
            onClick={onAnalyzeClick}
            className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-full bg-primary px-4 text-[14px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active cursor-pointer xl:px-5 xl:text-[15px]"
          >
            Analyze Report
          </button>
        </div>

        {/* Mobile / Tablet Actions */}
        <div className="flex items-center gap-2 lg:hidden">
          {onOpenTimeline && (
            <button
              type="button"
              onClick={onOpenTimeline}
              aria-current={activeView === 'timeline' ? 'page' : undefined}
              aria-label="Open longitudinal timeline"
              className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                activeView === 'timeline'
                  ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                  : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524] hover:border-[#292524]'
              }`}
            >
              <TrendingUp size={15} strokeWidth={1.8} />
              <span className="hidden sm:inline">Timeline</span>
            </button>
          )}
          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={
                savedReportsCount > 0
                  ? `Open saved reports history (${savedReportsCount})`
                  : 'Open saved reports history'
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-3 text-[13px] font-medium text-[#292524] transition-colors hover:border-[#292524] cursor-pointer"
            >
              <History size={15} strokeWidth={1.8} />
              <span className="hidden sm:inline">History</span>
              {savedReportsCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#292524] px-1.5 font-mono text-[11px] font-medium leading-none text-[#ffffff]">
                  {savedReportsCount > 99 ? '99+' : savedReportsCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-hairline text-ink cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-b border-hairline bg-canvas px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-3">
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
                className="py-1.5 text-[15px] font-medium text-body hover:text-ink"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-hairline pt-3">
              {onOpenTimeline && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenTimeline();
                  }}
                  aria-current={activeView === 'timeline' ? 'page' : undefined}
                  className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium ${
                    activeView === 'timeline'
                      ? 'border-[#292524] bg-[#292524] text-[#ffffff]'
                      : 'border-[#e7e5e4] bg-[#f0efed] text-[#292524]'
                  }`}
                >
                  <TrendingUp size={14} strokeWidth={1.8} />
                  <span>Timeline</span>
                </button>
              )}
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenHistory();
                  }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#e7e5e4] bg-[#f0efed] px-4 text-[14px] font-medium text-[#292524]"
                >
                  <History size={14} strokeWidth={1.8} />
                  <span>Saved Reports</span>
                  {savedReportsCount > 0 && (
                    <span className="rounded-full bg-[#292524] px-1.5 py-0.5 font-mono text-[11px] leading-none text-[#ffffff]">
                      {savedReportsCount > 99 ? '99+' : savedReportsCount}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLoadSample();
                }}
                className="inline-flex h-10 items-center justify-center rounded-full border border-hairline-strong px-4 text-[15px] font-medium text-ink"
              >
                Sample Report
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onAnalyzeClick();
                }}
                className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-[15px] font-medium text-on-primary"
              >
                Analyze Report
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
