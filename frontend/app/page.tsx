'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { MessageSquare } from 'lucide-react';
import {
  analyzeFile,
  analyzeRawText,
  buildReportChatContext,
  fetchSampleReports,
  MediscanApiError,
  streamReportChat,
  type AgentTraceStep,
  type AnalysisResponse,
  type ChatMessage,
  type SampleReport,
} from '@/lib/api/mediscan';
import {
  getUiLabels,
  resolveLanguageCode,
  type SupportedLanguageCode,
} from '@/lib/config/languages';
import { isIndexedDBAvailable, type StoredReport } from '@/lib/db';
import {
  analysisToStoredReport,
  getTimelineReports,
  requestPersistentStorage,
  saveAnalyzedReport,
  storedReportToAnalysis,
} from '@/lib/reportStore';
import { ONBOARDING_STORAGE_KEY } from '@/lib/uiTranslations';
import { Navbar } from '@/components/mediscan/Navbar';
import { HeroSection } from '@/components/mediscan/HeroSection';
import { PipelineStrip } from '@/components/mediscan/PipelineStrip';
import {
  UploadWorkbench,
  type WorkbenchErrorBanner,
} from '@/components/mediscan/UploadWorkbench';
import { ResultsDashboard } from '@/components/mediscan/ResultsDashboard';
import { ReportGeminiChat } from '@/components/mediscan/ReportGeminiChat';
import { SavedReportsDrawer } from '@/components/mediscan/SavedReportsDrawer';
import { LongitudinalTimeline } from '@/components/mediscan/LongitudinalTimeline';
import { OnboardingTour } from '@/components/mediscan/OnboardingTour';
import { ValidationScorecard } from '@/components/mediscan/ValidationScorecard';
import { SafeguardsGrid } from '@/components/mediscan/SafeguardsGrid';
import { Footer } from '@/components/mediscan/Footer';
import { DnaHelixBackground } from '@/components/mediscan/visuals/DnaHelixBackground';
import { AnatomicalHeartTelemetry } from '@/components/mediscan/visuals/AnatomicalHeartTelemetry';

const BASE_TRACE_TEMPLATE: Omit<AgentTraceStep, 'status' | 'startOffsetMs' | 'durationMs'>[] = [
  { id: 'orchestrator', name: 'OrchestratorAgent', role: 'Workflow routing', detail: '' },
  {
    id: 'report_processing',
    name: 'ReportProcessingAgent',
    role: 'PDF/Tesseract OCR extraction',
    detail: '',
  },
  {
    id: 'data_privacy',
    name: 'DataPrivacyAgent',
    role: 'PII scrubbing: name, phone, ID redaction',
    detail: '',
  },
  {
    id: 'medical_analysis',
    name: 'MedicalAnalysisAgent',
    role: 'Biomarker & unit parsing',
    detail: '',
  },
  {
    id: 'risk_assessment',
    name: 'RiskAssessmentAgent',
    role: 'Reference range deviation scoring',
    detail: '',
  },
  {
    id: 'recommendation',
    name: 'RecommendationAgent',
    role: 'Next-step & specialist guidance',
    detail: '',
  },
  {
    id: 'audit',
    name: 'AuditAgent',
    role: 'Traceability & disclaimer verification',
    detail: '',
  },
];

function buildProgressTraces(activeIndex: number, failedIndex?: number): AgentTraceStep[] {
  return BASE_TRACE_TEMPLATE.map((agent, idx) => {
    if (failedIndex !== undefined) {
      if (idx < failedIndex) {
        return {
          ...agent,
          status: 'completed',
          startOffsetMs: idx * 20,
          durationMs: 18,
          detail: 'Completed',
        };
      }
      if (idx === failedIndex) {
        return {
          ...agent,
          status: 'failed',
          startOffsetMs: idx * 20,
          durationMs: 25,
          detail: 'Document validation failed',
        };
      }
      return { ...agent, status: 'queued', startOffsetMs: 0, durationMs: 0 };
    }

    if (idx < activeIndex) {
      return {
        ...agent,
        status: 'completed',
        startOffsetMs: idx * 35,
        durationMs: 28,
        detail: 'Completed',
      };
    }
    if (idx === activeIndex) {
      return {
        ...agent,
        status: 'running',
        startOffsetMs: idx * 35,
        durationMs: 0,
      };
    }
    return { ...agent, status: 'queued', startOffsetMs: 0, durationMs: 0 };
  });
}

export default function HomePage() {
  const [inputMode, setInputMode] = useState<'file' | 'text'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [samples, setSamples] = useState<SampleReport[]>([]);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<
    'idle' | 'extracting' | 'reasoning' | 'complete'
  >('idle');
  const [traces, setTraces] = useState<AgentTraceStep[]>([]);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [errorBanner, setErrorBanner] = useState<WorkbenchErrorBanner | null>(null);
  const [activeLanguage, setActiveLanguage] = useState<SupportedLanguageCode>('en');
  const [validationRefreshTick, setValidationRefreshTick] = useState(0);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [activeView, setActiveView] = useState<'analyzer' | 'timeline'>('analyzer');

  // Synchronized Gemini Report Assistant state (shared between inline card & floating drawer)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);

  const progressTimersRef = useRef<number[]>([]);
  const chatAbortRef = useRef<AbortController | null>(null);

  const savedReportsCount =
    useLiveQuery(
      () =>
        isIndexedDBAvailable()
          ? getTimelineReports().then((items) => items.length)
          : Promise.resolve(0),
      [],
      0
    ) ?? 0;

  useEffect(() => {
    void requestPersistentStorage().catch(() => {
      // Non-blocking: storage persistence request is best-effort
    });

    if (typeof window !== 'undefined') {
      try {
        if (window.localStorage.getItem(ONBOARDING_STORAGE_KEY) !== '1') {
          setIsOnboardingOpen(true);
        }
      } catch {
        // Non-blocking: private mode or disabled localStorage
      }
    }

    fetchSampleReports()
      .then((loaded) => setSamples(loaded))
      .catch(() => {
        // Non-blocking: workbench remains usable for uploads even if samples fail to fetch
      });

    return () => {
      progressTimersRef.current.forEach((id) => window.clearTimeout(id));
      chatAbortRef.current?.abort();
    };
  }, []);

  const resetChatState = () => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setIsChatStreaming(false);
    setChatMessages([]);
    setChatInput('');
    setChatError(null);
    setChatDrawerOpen(false);
  };

  const clearTimers = () => {
    progressTimersRef.current.forEach((id) => window.clearTimeout(id));
    progressTimersRef.current = [];
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openTimelineView = () => {
    setChatDrawerOpen(false);
    setActiveView('timeline');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAnalyzerSection = (sectionId?: string) => {
    setActiveView('analyzer');
    if (sectionId) {
      window.setTimeout(() => scrollToSection(sectionId), 90);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const startLiveTraceAnimation = () => {
    clearTimers();
    setPipelineStage('extracting');
    setTraces(buildProgressTraces(1));

    const t1 = window.setTimeout(() => {
      setTraces(buildProgressTraces(2));
    }, 350);

    const t2 = window.setTimeout(() => {
      setPipelineStage('reasoning');
      setTraces(buildProgressTraces(3));
    }, 750);

    progressTimersRef.current = [t1, t2];
  };

  const executePipeline = async (
    runner: () => Promise<AnalysisResponse>,
    sourceFileName?: string
  ) => {
    setErrorBanner(null);
    setResult(null);
    resetChatState();
    setIsProcessing(true);
    startLiveTraceAnimation();

    try {
      const analysis = await runner();
      clearTimers();
      const resolvedLang = resolveLanguageCode(analysis.language || activeLanguage);
      const isValidReport =
        analysis.isMedicalReport !== false && analysis.isValidMedicalReport !== false;

      let normalizedAnalysis: AnalysisResponse = {
        ...analysis,
        language: resolvedLang,
      };

      if (isValidReport) {
        try {
          const reportInput = analysisToStoredReport(normalizedAnalysis, {
            fileName: sourceFileName,
            language: resolvedLang,
          });
          if (!normalizedAnalysis.fileId?.trim()) {
            normalizedAnalysis = {
              ...normalizedAnalysis,
              fileId: reportInput.reportId,
            };
          }
          void saveAnalyzedReport({
            ...reportInput,
            rawAnalysisJson: {
              ...reportInput.rawAnalysisJson,
              fileId: normalizedAnalysis.fileId,
            },
          }).catch(() => {
            // Non-blocking: IndexedDB persistence failures must never break analysis display
          });
        } catch {
          // Non-blocking: keep analysis usable even if local serialization fails
        }
      }

      setTraces(normalizedAnalysis.agent_traces || buildProgressTraces(7));
      setPipelineStage('complete');
      if (analysis.language) {
        setActiveLanguage(resolvedLang);
      }
      setResult(normalizedAnalysis);
      setValidationRefreshTick((n) => n + 1);

      window.setTimeout(() => {
        scrollToSection('results');
      }, 120);
    } catch (err: unknown) {
      clearTimers();
      setResult(null);
      resetChatState();
      setPipelineStage('idle');
      setValidationRefreshTick((n) => n + 1);

      if (err instanceof MediscanApiError) {
        const isMedicalRejection =
          err.code === 'INVALID_MEDICAL_CONTENT' ||
          err.status === 422 ||
          err.isValidMedicalReport === false ||
          err.isMedicalReport === false;

        if (isMedicalRejection) {
          setTraces(
            err.agentTraces && err.agentTraces.length > 0
              ? err.agentTraces
              : buildProgressTraces(1, 1)
          );
          setErrorBanner({
            title: 'Non-medical document rejected',
            message: err.message,
            code: err.code,
            isRejection: true,
            detectedDocumentCategory: err.detectedDocumentCategory,
            rejectionReason: err.rejectionReason,
          });
        } else {
          setTraces(
            err.agentTraces && err.agentTraces.length > 0
              ? err.agentTraces
              : buildProgressTraces(3, 3)
          );
          setErrorBanner({
            title: 'Analysis could not be completed',
            message: err.message,
            code: err.code,
          });
        }
      } else {
        setTraces(buildProgressTraces(1, 1));
        setErrorBanner({
          title: 'Unexpected error',
          message: err instanceof Error ? err.message : 'Unable to analyze this document.',
        });
      }
    } finally {
      setIsProcessing(false);
      setActiveSampleId(null);
    }
  };

  const handleStopChatStreaming = () => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setIsChatStreaming(false);
  };

  const handleClearChat = () => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setIsChatStreaming(false);
    setChatMessages([]);
    setChatError(null);
  };

  const handleSendChatMessage = async (
    overrideText?: string,
    options?: { voiceMode?: boolean }
  ) => {
    if (!result || isChatStreaming) return;
    const trimmed = (overrideText ?? chatInput).trim();
    if (!trimmed) return;

    const history = chatMessages
      .filter((m) => m.content.trim().length > 0)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const assistantMsgId = `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
    };

    if (!overrideText) {
      setChatInput('');
    }
    setChatError(null);
    setChatMessages((prev) => [...prev, userMessage, assistantPlaceholder]);

    const controller = new AbortController();
    chatAbortRef.current = controller;
    setIsChatStreaming(true);

    let receivedAnyToken = false;

    try {
      await streamReportChat({
        message: trimmed,
        history,
        reportContext: buildReportChatContext(result),
        language: activeLanguage,
        ...(typeof options?.voiceMode === 'boolean'
          ? { voiceMode: options.voiceMode }
          : {}),
        signal: controller.signal,
        onDelta: (delta) => {
          if (chatAbortRef.current !== controller) return;
          if (delta) receivedAnyToken = true;
          setChatMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: m.content + delta } : m
            )
          );
        },
        onDone: () => {
          if (receivedAnyToken) {
            setValidationRefreshTick((n) => n + 1);
          }
        },
        onError: (errMsg) => {
          if (chatAbortRef.current !== controller) return;
          setChatError(errMsg);
          if (!receivedAnyToken) {
            setChatMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
          }
        },
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      if (chatAbortRef.current !== controller) return;
      const errMessage =
        err instanceof Error
          ? err.message
          : 'Unable to stream a response from Gemini right now.';
      setChatError(errMessage);
      if (!receivedAnyToken) {
        setChatMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
      }
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
        setIsChatStreaming(false);
      }
    }
  };

  const handleSelectSavedReport = (saved: StoredReport) => {
    const reconstructed = storedReportToAnalysis(saved);
    const resolvedLang = resolveLanguageCode(reconstructed.language || saved.language);
    const normalized: AnalysisResponse = {
      ...reconstructed,
      fileId: saved.reportId,
      language: resolvedLang,
    };

    clearTimers();
    setErrorBanner(null);
    resetChatState();
    setIsProcessing(false);
    setActiveSampleId(null);
    setTraces(
      normalized.agent_traces && normalized.agent_traces.length > 0
        ? normalized.agent_traces
        : buildProgressTraces(7)
    );
    setPipelineStage('complete');
    setActiveLanguage(resolvedLang);
    setResult(normalized);
    setIsHistoryOpen(false);
    setActiveView('analyzer');

    window.setTimeout(() => {
      scrollToSection('results');
    }, 120);
  };

  const handleDeletedSavedReport = (reportId: string, wasActive: boolean) => {
    if (wasActive || (result?.fileId && result.fileId === reportId)) {
      clearTimers();
      resetChatState();
      setResult(null);
      setTraces([]);
      setPipelineStage('idle');
    }
  };

  const handleClearAllLocalData = () => {
    clearTimers();
    resetChatState();
    setResult(null);
    setTraces([]);
    setPipelineStage('idle');
    setErrorBanner(null);
  };

  const handleRunAnalysis = async () => {
    if (inputMode === 'file' && selectedFile) {
      await executePipeline(() => analyzeFile(selectedFile, activeLanguage), selectedFile.name);
    } else if (inputMode === 'text' && pastedText.trim().length >= 20) {
      await executePipeline(
        () => analyzeRawText(pastedText, 'pasted-clinical-report.txt', activeLanguage),
        'pasted-clinical-report.txt'
      );
    }
  };

  const handleRunSample = async (sample: SampleReport) => {
    const file = new File([sample.content], sample.filename, { type: 'text/plain' });
    setActiveView('analyzer');
    setInputMode('file');
    setSelectedFile(file);
    setActiveSampleId(sample.id);
    window.setTimeout(() => scrollToSection('workbench'), 80);

    await executePipeline(() => analyzeFile(file, activeLanguage), sample.filename);
  };

  const handleHeroSample = async () => {
    setActiveView('analyzer');
    let available = samples;
    if (available.length === 0) {
      try {
        available = await fetchSampleReports();
        setSamples(available);
      } catch {
        openAnalyzerSection('workbench');
        return;
      }
    }
    const primarySample = available[0];
    if (primarySample) {
      await handleRunSample(primarySample);
    } else {
      openAnalyzerSection('workbench');
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-canvas text-body">
      <Navbar
        onLoadSample={handleHeroSample}
        onAnalyzeClick={() => openAnalyzerSection('workbench')}
        onOpenHistory={() => setIsHistoryOpen(true)}
        savedReportsCount={savedReportsCount}
        activeView={activeView}
        onOpenTimeline={openTimelineView}
        onNavigateAnalyzer={() => openAnalyzerSection()}
        onOpenGuide={() => setIsOnboardingOpen(true)}
        language={activeLanguage}
      />

      <main>
        {activeView === 'timeline' ? (
          <>
            <LongitudinalTimeline
              onSelectReport={handleSelectSavedReport}
              onBackToAnalyzer={() => openAnalyzerSection(result ? 'results' : 'workbench')}
              activeReportId={result?.fileId?.trim() || null}
              activeQuestions={result?.doctor_questions || []}
              language={activeLanguage}
            />
            <Footer
              onUploadClick={() => openAnalyzerSection('workbench')}
              language={activeLanguage}
            />
          </>
        ) : (
          <>
            {/* Hero + 3-Step Pipeline with Diagonal 3D DNA Double-Helix */}
            <div className="relative overflow-hidden bg-canvas">
              <DnaHelixBackground />
              <HeroSection
                onUploadClick={() => scrollToSection('workbench')}
                onLoadSample={handleHeroSample}
                isLoadingSample={isProcessing && activeSampleId !== null}
                language={activeLanguage}
              />
              <PipelineStrip activeStage={pipelineStage} />
            </div>

            <UploadWorkbench
              selectedFile={selectedFile}
              pastedText={pastedText}
              inputMode={inputMode}
              onInputModeChange={setInputMode}
              onFileSelect={setSelectedFile}
              onPastedTextChange={setPastedText}
              onRunAnalysis={handleRunAnalysis}
              onRunSample={handleRunSample}
              samples={samples}
              activeSampleId={activeSampleId}
              isProcessing={isProcessing}
              errorBanner={errorBanner}
              onClearError={() => setErrorBanner(null)}
              traces={traces}
              totalDurationMs={result?.processing_time_ms}
              selectedLanguage={activeLanguage}
              onLanguageChange={setActiveLanguage}
              language={activeLanguage}
            />

            {/* Post-Analysis Telemetry Scope: Results -> Safeguards -> Footer */}
            <div className="relative">
              <AnatomicalHeartTelemetry
                riskScore={result?.risk_score ?? 0}
                riskLevel={result?.condition_level}
                isVisible={Boolean(result)}
              />

              {result && (
                <ResultsDashboard
                  result={result}
                  activeLanguage={activeLanguage}
                  onLanguageChange={setActiveLanguage}
                  onViewTrends={openTimelineView}
                  onResultTranslated={(translated) => {
                    const preservedFileId = translated.fileId?.trim() || result?.fileId?.trim();
                    setResult(
                      preservedFileId ? { ...translated, fileId: preservedFileId } : translated
                    );
                    setActiveLanguage(resolveLanguageCode(translated.language));
                    setValidationRefreshTick((n) => n + 1);
                  }}
                  chatMessages={chatMessages}
                  chatInput={chatInput}
                  isChatStreaming={isChatStreaming}
                  chatError={chatError}
                  onChatInputChange={setChatInput}
                  onSendChatMessage={handleSendChatMessage}
                  onStopChatStreaming={handleStopChatStreaming}
                  onClearChat={handleClearChat}
                />
              )}

              <ValidationScorecard
                variant="section"
                refreshTrigger={validationRefreshTick}
              />

              <SafeguardsGrid />

              <Footer
                onUploadClick={() => scrollToSection('workbench')}
                language={activeLanguage}
              />
            </div>
          </>
        )}
      </main>

      {/* Floating Gemini Assistant Pill & Synchronized Drawer (visible only when a valid report is active) */}
      {activeView === 'analyzer' && result && !chatDrawerOpen && (
        <button
          type="button"
          onClick={() => setChatDrawerOpen(true)}
          data-testid="floating-gemini-pill"
          className="no-print fixed bottom-6 right-6 z-40 inline-flex h-12 items-center gap-2.5 rounded-full bg-primary px-5 text-[14px] font-medium text-on-primary shadow-lg transition-all hover:bg-primary-active cursor-pointer"
        >
          <MessageSquare size={16} strokeWidth={1.8} />
          <span data-lang={activeLanguage}>
            {getUiLabels(activeLanguage).reportAssistant}
          </span>
          {chatMessages.length > 0 && (
            <span className="rounded-full bg-surface-card/15 px-2 py-0.5 font-mono text-[11px] text-on-primary">
              {chatMessages.length}
            </span>
          )}
        </button>
      )}

      {activeView === 'analyzer' && result && chatDrawerOpen && (
        <div
          role="dialog"
          aria-label="Ask Gemini Assistant"
          className="no-print fixed bottom-5 right-5 z-50 h-[min(82vh,calc(100vh-5.5rem))] max-h-[760px] w-[calc(100vw-2.5rem)] sm:w-[460px]"
        >
          <ReportGeminiChat
            result={result}
            activeLanguage={activeLanguage}
            messages={chatMessages}
            input={chatInput}
            isStreaming={isChatStreaming}
            error={chatError}
            onInputChange={setChatInput}
            onSendMessage={handleSendChatMessage}
            onStopStreaming={handleStopChatStreaming}
            onClearChat={handleClearChat}
            mode="drawer"
            onCloseDrawer={() => setChatDrawerOpen(false)}
          />
        </div>
      )}
      <SavedReportsDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        activeReportId={result?.fileId?.trim() || null}
        onSelectReport={handleSelectSavedReport}
        onDeleteReport={handleDeletedSavedReport}
        onClearAllData={handleClearAllLocalData}
        language={activeLanguage}
      />

      <OnboardingTour
        open={isOnboardingOpen}
        language={activeLanguage}
        onClose={() => setIsOnboardingOpen(false)}
        onComplete={() => setIsOnboardingOpen(false)}
      />
    </div>
  );
}
