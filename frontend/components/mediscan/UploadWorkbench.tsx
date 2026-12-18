'use client';

import React, { useRef, useState } from 'react';
import { Upload, FileText, X, AlertCircle, ShieldAlert, Loader2, ArrowRight } from 'lucide-react';
import type { AgentTraceStep, SampleReport } from '@/lib/api/mediscan';
import { getUiLabels, type SupportedLanguageCode } from '@/lib/config/languages';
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
}: UploadWorkbenchProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const labels = getUiLabels(selectedLanguage);

  const validateFile = (file: File | undefined | null) => {
    setLocalError(null);
    onClearError();
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const extValid = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const mimeValid = !file.type || ALLOWED_MIME_TYPES.includes(file.type);

    if (!extValid && !mimeValid) {
      setLocalError('Unsupported format. Upload a PDF, PNG, JPG, WEBP, or TXT medical report.');
      return;
    }

    if (file.size < MIN_FILE_BYTES || file.size > MAX_FILE_BYTES) {
      setLocalError('File size must be between 100 bytes and 40 MB.');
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

  const displayError: WorkbenchErrorBanner | null =
    errorBanner ||
    (localError ? { title: 'Invalid file', message: localError, code: 'CLIENT_VALIDATION' } : null);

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
        onClick={onRunAnalysis}
        disabled={!canRun}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active disabled:opacity-50 cursor-pointer"
      >
        {isProcessing ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            <span data-lang={selectedLanguage}>{labels.analyzing}</span>
          </>
        ) : (
          <>
            <span data-lang={selectedLanguage}>{labels.runAnalysis}</span>
            <ArrowRight size={15} />
          </>
        )}
      </button>
    </div>
  );

  return (
    <section id="workbench" className="py-16 sm:py-24">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {/* Section Intro */}
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="caption-uppercase text-muted">CLINICAL WORKBENCH</span>
            <h2 className="display-lg mt-2 text-ink">
              Submit a report, <em className="font-light italic">inspect every step.</em>
            </h2>
          </div>
          <p className="body-sm max-w-md text-muted">
            Supports lab PDFs, scanned photos via Tesseract OCR, or plain-text reports.
            All seven agents execute sequentially with live timing.
          </p>
        </div>

        {/* Split-Pane Workbench */}
        <div className="rounded-2xl border border-hairline bg-surface-card p-5 sm:p-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Pane: Document Intake */}
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-4">
                  <div>
                    <p className="caption-uppercase text-muted">DOCUMENT INTAKE</p>
                    <h3 className="title-md mt-1 text-ink">Upload or paste report</h3>
                  </div>

                  {/* Mode Switch */}
                  <div className="inline-flex rounded-full border border-hairline bg-canvas-soft p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onInputModeChange('file');
                        setLocalError(null);
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                        inputMode === 'file'
                          ? 'bg-primary text-on-primary'
                          : 'text-body hover:text-ink'
                      }`}
                    >
                      File Upload
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onInputModeChange('text');
                        setLocalError(null);
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                        inputMode === 'text'
                          ? 'bg-primary text-on-primary'
                          : 'text-body hover:text-ink'
                      }`}
                    >
                      Paste Text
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
                          className={`flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
                            isDragging
                              ? 'border-primary bg-surface-strong/60'
                              : 'border-hairline-strong bg-canvas-soft hover:border-muted'
                          }`}
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-strong text-ink">
                            <Upload size={18} strokeWidth={1.6} />
                          </div>
                          <p className="mt-4 text-[15px] font-medium text-ink">
                            Drop a medical report here, or browse
                          </p>
                          <p className="caption mt-1 text-muted">
                            PDF, PNG, JPG, WEBP, or TXT · Up to 40 MB
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <span
                            data-lang={selectedLanguage}
                            className="text-[12px] font-medium text-muted"
                          >
                            {labels.outputLanguage}
                          </span>
                          {renderAnalysisActions()}
                        </div>
                      </>
                    ) : (
                      <div className="rounded-xl border border-hairline bg-canvas-soft p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-strong text-ink">
                              <FileText size={18} strokeWidth={1.6} />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-[15px] font-medium text-ink">
                                {selectedFile.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted font-mono">
                                <span>{formatFileSize(selectedFile.size)}</span>
                                <span>·</span>
                                <span>{getFileTypeLabel(selectedFile)}</span>
                              </div>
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
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-hairline text-muted hover:border-hairline-strong hover:text-ink disabled:opacity-50 cursor-pointer"
                            aria-label="Remove selected file"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline-soft pt-4">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isProcessing}
                            className="text-[14px] font-medium text-muted hover:text-ink disabled:opacity-50 cursor-pointer"
                          >
                            Choose another file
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
                      }}
                      rows={8}
                      placeholder="Paste lab report text here (e.g., Hemoglobin 8.4 g/dL, Reference Range 13.0 - 17.0 g/dL)..."
                      className="w-full rounded-lg border border-hairline-strong bg-surface-card p-3.5 font-mono text-[13px] leading-relaxed text-ink placeholder:text-muted-soft focus:border-2 focus:border-ink focus:outline-none"
                    />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono text-[12px] text-muted">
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
                    className="mt-5 rounded-xl border border-hairline border-l-4 border-l-[#dc2626] bg-surface-card p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="caption-uppercase inline-flex items-center gap-1.5 rounded-full border border-[#dc2626]/30 bg-[#dc2626]/[0.06] px-2.5 py-1 text-[11px] text-[#dc2626]">
                        <ShieldAlert size={13} strokeWidth={1.8} />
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

                    <p className="mt-1.5 font-sans text-[14px] font-normal leading-relaxed text-body">
                      {displayError.rejectionReason || displayError.message}
                    </p>

                    {displayError.rejectionReason &&
                      displayError.message &&
                      displayError.rejectionReason !== displayError.message && (
                        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                          {displayError.message}
                        </p>
                      )}

                    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-hairline-soft pt-3.5">
                      <button
                        type="button"
                        onClick={handleUploadValidReport}
                        disabled={isProcessing}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active disabled:opacity-50 cursor-pointer"
                      >
                        <Upload size={14} strokeWidth={1.8} />
                        <span>Upload Valid Medical Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          onClearError();
                        }}
                        className="text-[13px] font-medium text-muted hover:text-ink cursor-pointer"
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
                        className="mt-0.5 shrink-0 text-[#dc2626]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[14px] font-medium text-[#dc2626]">
                            {displayError.title}
                          </p>
                          {displayError.code && (
                            <span className="rounded-full border border-[#dc2626]/25 px-2 py-0.5 font-mono text-[11px] text-[#dc2626]">
                              {displayError.code}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-body">
                          {displayError.message}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Quick-Load Sample Test Cases */}
              <div className="mt-6 border-t border-hairline-soft pt-5">
                <p className="caption-uppercase text-muted">
                  QUICK-LOAD REPOSITORY TEST CASES
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {samples.map((sample) => {
                    const isActiveSample = activeSampleId === sample.id && isProcessing;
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
        onClick={onRunAnalysis}
        disabled={!canRun}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium leading-none text-on-primary transition-colors hover:bg-primary-active disabled:opacity-50 cursor-pointer"
      >
        {isProcessing ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            <span data-lang={selectedLanguage}>{labels.analyzing}</span>
          </>
        ) : (
          <>
            <span data-lang={selectedLanguage}>{labels.runAnalysis}</span>
            <ArrowRight size={15} />
          </>
        )}
      </button>
    </div>
  );

  return (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => onRunSample(sample)}
                        disabled={isProcessing}
                        title={sample.description}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                          sample.id === 'non-medical-check'
                            ? 'border-hairline-strong bg-canvas-soft text-muted hover:border-[#dc2626]/50 hover:text-ink'
                            : 'border-hairline-strong bg-surface-card text-ink hover:border-primary hover:bg-surface-strong/50'
                        }`}
                      >
                        {isActiveSample && <Loader2 size={12} className="animate-spin" />}
                        <span>{sample.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Pane: Live 7-Agent Trace */}
            <div className="border-t border-hairline pt-6 lg:col-span-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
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
