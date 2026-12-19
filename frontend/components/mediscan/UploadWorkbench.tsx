'use client';

import React, { useRef, useState } from 'react';
import { Upload, FileText, X, AlertCircle, ShieldAlert, Loader2, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { AgentTraceStep, SampleReport } from '@/lib/api/mediscan';
import { getUiLabels, type SupportedLanguageCode } from '@/lib/config/languages';
import { getUiStrings } from '@/lib/uiTranslations';
import { AgentTraceWaterfall } from './AgentTraceWaterfall';
import { LanguageSelector } from './LanguageSelector';

export interface WorkbenchErrorBanner {
  title: string;
  message: string;
  code?: string;
  isRejection?: boolean;
  detectedDocumentCategory?: string;
  rejectionReason?: string;
}

interface UploadWorkbenchProps {
  selectedFile: File | null;
  pastedText: string;
  inputMode: 'file' | 'text';
  onInputModeChange: (mode: 'file' | 'text') => void;
  onFileSelect: (file: File | null) => void;
  onPastedTextChange: (text: string) => void;
  onRunAnalysis: () => void;
  onRunSample: (sample: SampleReport) => void;
  samples: SampleReport[];
  activeSampleId: string | null;
  isProcessing: boolean;
  errorBanner: WorkbenchErrorBanner | null;
  onClearError: () => void;
  traces: AgentTraceStep[];
  totalDurationMs?: number;
  selectedLanguage: SupportedLanguageCode;
  onLanguageChange: (language: SupportedLanguageCode) => void;
  language?: string;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt'];
const ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
  'text/plain',
];
const MIN_FILE_BYTES = 100;
const MAX_FILE_BYTES = 40 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileTypeLabel(file: File): string {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return 'PDF Document';
  }
  if (file.type.startsWith('image/')) {
    return 'Scanned Image (OCR)';
  }
  return 'Plain Text Report';
}

function getLocalizedSampleLabel(sample: SampleReport, t: ReturnType<typeof getUiStrings>): string {
  const id = (sample.id || '').toLowerCase();
  const label = (sample.label || '').toLowerCase();
  if (id.includes('non-medical') || label.includes('non-medical')) {
    return t.upload.sampleNonMedical;
  }
  if (id.includes('cbc') || id.includes('anemia') || label.includes('cbc')) {
    return t.upload.sampleCbc;
  }
  if (id.includes('diabet') || id.includes('glucose') || id.includes('hba1c') || label.includes('diabet')) {
    return t.upload.sampleDiabetes;
  }
  return sample.label;
}

export function UploadWorkbench({
  selectedFile,
  pastedText,
  inputMode,
  onInputModeChange,
  onFileSelect,
  onPastedTextChange,
  onRunAnalysis,
  onRunSample,
  samples,
  activeSampleId,
  isProcessing,
  errorBanner,
  onClearError,
  traces,
  totalDurationMs,
  selectedLanguage,
  onLanguageChange,
  language,
}: UploadWorkbenchProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveLanguage = language ?? selectedLanguage ?? 'en';
  const t = getUiStrings(effectiveLanguage);
  const labels = getUiLabels(selectedLanguage);

  const validateFile = (file: File | undefined | null) => {
    setLocalError(null);
    onClearError();
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const extValid = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const mimeValid = !file.type || ALLOWED_MIME_TYPES.includes(file.type);

    if (!extValid && !mimeValid) {
      setLocalError(`${t.upload.dropHint} (${t.upload.supportedFormats})`);
      return;
    }

    if (file.size < MIN_FILE_BYTES || file.size > MAX_FILE_BYTES) {
      setLocalError(t.upload.fileLimitNote);
      return;
    }

    onFileSelect(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    validateFile(e.dataTransfer.files?.[0]);
  };

  const canRun =
    !isProcessing &&
    ((inputMode === 'file' && selectedFile !== null) ||
      (inputMode === 'text' && pastedText.trim().length >= 20));

  const handleRunClick = () => {
    if (!canRun && !isProcessing) {
      setLocalError(t.upload.errorEmpty);
      return;
    }
    setLocalError(null);
    onRunAnalysis();
  };

  const displayError: WorkbenchErrorBanner | null =
    errorBanner ||
    (localError ? { title: t.upload.supportedFormats, message: localError, code: 'CLIENT_VALIDATION' } : null);

  const isRejectionError = Boolean(
    displayError &&
      (displayError.isRejection || displayError.code === 'INVALID_MEDICAL_CONTENT')
  );

  const handleUploadValidReport = () => {
    setLocalError(null);
    onClearError();
    onFileSelect(null);
    onPastedTextChange('');
    onInputModeChange('file');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const renderAnalysisActions = () => (
    <div className="flex flex-wrap items-center gap-2.5">
      <LanguageSelector
        value={selectedLanguage}
        onChange={onLanguageChange}
        disabled={isProcessing}
        align="right"
      />
      <button
        type="button"
        onClick={handleRunClick}
        disabled={!canRun}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2 text-[15px] font-medium leading-snug text-on-primary transition-colors hover:bg-primary-active disabled:opacity-50 cursor-pointer"
      >
        {isProcessing ? (
          <>
            <Loader2 size={15} className="shrink-0 animate-spin" aria-hidden="true" />
            <span data-lang={effectiveLanguage}>{t.upload.analyzing}</span>
          </>
        ) : (
          <>
            <span data-lang={effectiveLanguage}>{t.upload.runAnalysis}</span>
            <ArrowRight size={15} className="shrink-0" aria-hidden="true" />
          </>
        )}
      </button>
    </div>
  );

  return (
    <section
      id="workbench"
      data-lang={effectiveLanguage}
      className="overflow-x-clip py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {/* Section Intro */}
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="min-w-0">
            <span className="caption-uppercase text-[#57534e]">{t.upload.eyebrow}</span>
            <h2 className="display-lg mt-2 break-words text-ink">
              {t.upload.title}
            </h2>
          </div>
          <p className="body-sm max-w-md text-[#57534e]">
            {t.upload.subtitle}
          </p>
        </div>

        {/* Split-Pane Workbench */}
        <div className="rounded-2xl border border-hairline bg-surface-card p-4 sm:p-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Pane: Document Intake */}
            <div className="flex min-w-0 flex-col justify-between lg:col-span-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-4">
                  <div className="min-w-0">
                    <p className="caption-uppercase text-[#57534e]">{t.upload.supportedFormats}</p>
                    <h3 className="title-md mt-1 text-ink">{t.upload.fileLimitNote}</h3>
                  </div>

                  {/* Mode Switch */}
                  <div
                    role="tablist"
                    aria-label={t.upload.eyebrow}
                    className="inline-flex rounded-full border border-hairline bg-canvas-soft p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'file'}
                      onClick={() => {
                        onInputModeChange('file');
                        setLocalError(null);
                      }}
                      className={`min-h-[40px] rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                        inputMode === 'file'
                          ? 'bg-primary text-on-primary'
                          : 'text-[#4e4e4e] hover:text-ink'
                      }`}
                    >
                      {t.upload.tabFile}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'text'}
                      onClick={() => {
                        onInputModeChange('text');
                        setLocalError(null);
                      }}
                      className={`min-h-[40px] rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                        inputMode === 'text'
                          ? 'bg-primary text-on-primary'
                          : 'text-[#4e4e4e] hover:text-ink'
                      }`}
                    >
                      {t.upload.tabText}
                    </button>
                  </div>
                </div>

                {/* Persistent hidden file input so Upload Valid Medical Report works from any mode */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  className="hidden"
                  onChange={(e) => validateFile(e.target.files?.[0])}
                />

                {/* Intake Area */}
                {inputMode === 'file' ? (
                  <div className="mt-5">
                    {!selectedFile ? (
                      <>
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label={t.upload.dropTitle}
                          onClick={() => fileInputRef.current?.click()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              fileInputRef.current?.click();
                            }
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDragging(true);
                          }}
                          onDragLeave={() => setIsDragging(false)}
                          onDrop={handleDrop}
                          className={`flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition-colors sm:px-6 ${
                            isDragging
                              ? 'border-primary bg-surface-strong/60'
                              : 'border-hairline-strong bg-canvas-soft hover:border-[#57534e]'
                          }`}
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-strong text-ink">
                            <Upload size={18} strokeWidth={1.6} aria-hidden="true" />
                          </div>
                          <p className="mt-4 text-[15px] font-medium text-ink">
                            {t.upload.dropTitle}
                          </p>
                          <p className="caption mt-1 text-[#57534e]">
                            {t.upload.dropHint} · {t.upload.fileLimitNote}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <span
                            data-lang={effectiveLanguage}
                            className="text-[12px] font-medium text-[#57534e]"
                          >
                            {labels.outputLanguage}
                          </span>
                          {renderAnalysisActions()}
                        </div>
                      </>
                    ) : (
                      <div className="rounded-xl border border-hairline bg-canvas-soft p-4 sm:p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-strong text-ink">
                              <FileText size={18} strokeWidth={1.6} aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[12px] font-medium text-[#57534e]">
                                {t.upload.selectedFileLabel}
                              </p>
                              <p className="truncate text-[15px] font-medium text-ink">
                                {selectedFile.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[12px] text-[#57534e]">
                                <span>{formatFileSize(selectedFile.size)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{getFileTypeLabel(selectedFile)}</span>
                              </div>
                              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#16a34a]/10 px-2.5 py-0.5 text-[12px] font-medium text-[#15803d]">
                                <CheckCircle2 size={12} aria-hidden="true" />
                                {t.upload.readyBadge}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onFileSelect(null);
                              onClearError();
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            disabled={isProcessing}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline text-[#57534e] hover:border-hairline-strong hover:text-ink disabled:opacity-50 cursor-pointer"
                            aria-label={t.upload.removeFile}
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline-soft pt-4">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isProcessing}
                            className="inline-flex min-h-[40px] items-center text-[14px] font-medium text-[#57534e] hover:text-ink disabled:opacity-50 cursor-pointer"
                          >
                            {t.upload.changeFile}
                          </button>
                          {renderAnalysisActions()}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-5">
                    <textarea
                      value={pastedText}
                      onChange={(e) => {
                        onPastedTextChange(e.target.value);
                        onClearError();
                        setLocalError(null);
                      }}
                      rows={8}
                      aria-label={t.upload.tabText}
                      placeholder={t.upload.pastePlaceholder}
                      className="w-full rounded-lg border border-hairline-strong bg-surface-card p-3.5 font-mono text-[13px] leading-relaxed text-ink placeholder:text-[#777169] focus:border-ink"
                    />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono text-[12px] text-[#57534e]">
                        {pastedText.trim().length} characters
                      </span>
                      {renderAnalysisActions()}
                    </div>
                  </div>
                )}

                {/* Validation / Non-Medical Rejection Notice */}
                {displayError && isRejectionError ? (
                  <div
                    role="alert"
                    data-testid="non-medical-rejection-notice"
                    className="mt-5 rounded-xl border border-hairline border-l-4 border-l-[#dc2626] bg-surface-card p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="caption-uppercase inline-flex items-center gap-1.5 rounded-full border border-[#dc2626]/30 bg-[#dc2626]/[0.06] px-2.5 py-1 text-[11px] text-[#b91c1c]">
                        <ShieldAlert size={13} strokeWidth={1.8} aria-hidden="true" />
                        NON-MEDICAL DOCUMENT REJECTED
                      </span>
                      {displayError.detectedDocumentCategory && (
                        <span className="rounded-full border border-hairline bg-canvas-soft px-2.5 py-1 font-mono text-[11px] text-ink">
                          Detected: {displayError.detectedDocumentCategory}
                        </span>
                      )}
                    </div>

                    <h4 className="mt-3 text-[15px] font-medium text-ink">
                      {displayError.title || 'This file is not an authentic medical report.'}
                    </h4>

                    <p className="mt-1.5 font-sans text-[14px] font-normal leading-relaxed text-[#4e4e4e]">
                      {displayError.rejectionReason || displayError.message}
                    </p>

                    {displayError.rejectionReason &&
                      displayError.message &&
                      displayError.rejectionReason !== displayError.message && (
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#57534e]">
                          {displayError.message}
                        </p>
                      )}

                    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-hairline-soft pt-3.5">
                      <button
                        type="button"
                        onClick={handleUploadValidReport}
                        disabled={isProcessing}
                        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2 text-[15px] font-medium leading-snug text-on-primary transition-colors hover:bg-primary-active disabled:opacity-50 cursor-pointer"
                      >
                        <Upload size={14} strokeWidth={1.8} aria-hidden="true" />
                        <span>{t.hero.ctaUpload}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          onClearError();
                        }}
                        className="inline-flex min-h-[40px] items-center px-2 text-[13px] font-medium text-[#57534e] hover:text-ink cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : displayError ? (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-[#dc2626]/40 bg-[#dc2626]/[0.04] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <AlertCircle
                        size={17}
                        className="mt-0.5 shrink-0 text-[#b91c1c]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[14px] font-medium text-[#b91c1c]">
                            {displayError.title}
                          </p>
                          {displayError.code && (
                            <span className="rounded-full border border-[#dc2626]/25 px-2 py-0.5 font-mono text-[11px] text-[#b91c1c]">
                              {displayError.code}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-[#4e4e4e]">
                          {displayError.message}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Quick-Load Sample Test Cases */}
              <div className="mt-6 border-t border-hairline-soft pt-5">
                <p className="caption-uppercase text-[#57534e]">
                  {t.hero.ctaSample}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {samples.map((sample) => {
                    const isActiveSample = activeSampleId === sample.id && isProcessing;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => onRunSample(sample)}
                        disabled={isProcessing}
                        title={sample.description}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                          sample.id === 'non-medical-check'
                            ? 'border-hairline-strong bg-canvas-soft text-[#57534e] hover:border-[#dc2626]/50 hover:text-ink'
                            : 'border-hairline-strong bg-surface-card text-ink hover:border-primary hover:bg-surface-strong/50'
                        }`}
                      >
                        {isActiveSample && (
                          <Loader2 size={12} className="shrink-0 animate-spin" aria-hidden="true" />
                        )}
                        <span>{getLocalizedSampleLabel(sample, t)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Pane: Live 7-Agent Trace */}
            <div className="min-w-0 border-t border-hairline pt-6 lg:col-span-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
              <AgentTraceWaterfall
                traces={traces}
                totalDurationMs={totalDurationMs}
                isProcessing={isProcessing}
                hasError={Boolean(errorBanner)}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
