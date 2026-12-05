'use client';

import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onLoadSample: () => void;
  onAnalyzeClick: () => void;
}

export function Navbar({ onLoadSample, onAnalyzeClick }: NavbarProps) {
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
        <a href="#" className="flex items-center gap-2.5 text-ink focus:outline-none">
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
        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="text-[15px] font-medium leading-[1.4] text-body transition-colors hover:text-ink"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-4 md:flex">
          <button
            type="button"
            onClick={onLoadSample}
            className="text-[15px] font-medium text-ink transition-opacity hover:opacity-70 cursor-pointer"
          >
            Sample Report
          </button>
          <button
            type="button"
            onClick={onAnalyzeClick}
            className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-[15px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active cursor-pointer"
          >
            Analyze Report
          </button>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-hairline text-ink md:hidden cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-b border-hairline bg-canvas px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="py-1.5 text-[15px] font-medium text-body hover:text-ink"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-hairline pt-3">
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
