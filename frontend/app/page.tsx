'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  analyzeRawText,
  analyzeReport,
  fetchSampleReports,
  MediscanApiError,
  uploadReport,
  type AgentTraceStep,
  type AnalysisResponse,
  type SampleReport,
} from '@/lib/api/mediscan';
import { Navbar } from '@/components/mediscan/Navbar';
import { HeroSection } from '@/components/mediscan/HeroSection';
import { PipelineStrip } from '@/components/mediscan/PipelineStrip';
import { UploadWorkbench } from '@/components/mediscan/UploadWorkbench';
import { ResultsDashboard } from '@/components/mediscan/ResultsDashboard';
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
  const [errorBanner, setErrorBanner] = useState<{
    title: string;
    message: string;
    code?: string;
  } | null>(null);

  const progressTimersRef = useRef<number[]>([]);

  useEffect(() => {
    fetchSampleReports()
      .then((loaded) => setSamples(loaded))
      .catch(() => {
        // Non-blocking: workbench remains usable for uploads even if samples fail to fetch
      });

    return () => {
      progressTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const clearTimers = () => {
    progressTimersRef.current.forEach((id) => window.clearTimeout(id));
    progressTimersRef.current = [];
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const executePipeline = async (runner: () => Promise<AnalysisResponse>) => {
    setErrorBanner(null);
    setResult(null);
    setIsProcessing(true);
    startLiveTraceAnimation();

    try {
      const analysis = await runner();
      clearTimers();
      setTraces(analysis.agent_traces || buildProgressTraces(7));
      setPipelineStage('complete');
      setResult(analysis);

      window.setTimeout(() => {
        scrollToSection('results');
      }, 120);
    } catch (err: unknown) {
      clearTimers();
      setPipelineStage('idle');

      if (err instanceof MediscanApiError) {
        if (err.code === 'INVALID_MEDICAL_CONTENT' || err.status === 422) {
          setTraces(buildProgressTraces(1, 1));
          setErrorBanner({
            title: 'Non-medical document rejected',
            message: err.message,
            code: err.code,
          });
        } else {
          setTraces(buildProgressTraces(3, 3));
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

  const handleRunAnalysis = async () => {
    if (inputMode === 'file' && selectedFile) {
      await executePipeline(async () => {
        const uploaded = await uploadReport(selectedFile);
        return analyzeReport(uploaded.fileId);
      });
    } else if (inputMode === 'text' && pastedText.trim().length >= 20) {
      await executePipeline(() => analyzeRawText(pastedText, 'pasted-clinical-report.txt'));
    }
  };

  const handleRunSample = async (sample: SampleReport) => {
    const file = new File([sample.content], sample.filename, { type: 'text/plain' });
    setInputMode('file');
    setSelectedFile(file);
    setActiveSampleId(sample.id);
    scrollToSection('workbench');

    await executePipeline(async () => {
      const uploaded = await uploadReport(file);
      return analyzeReport(uploaded.fileId);
    });
  };

  const handleHeroSample = async () => {
    let available = samples;
    if (available.length === 0) {
      try {
        available = await fetchSampleReports();
        setSamples(available);
      } catch {
        scrollToSection('workbench');
        return;
      }
    }
    const primarySample = available[0];
    if (primarySample) {
      await handleRunSample(primarySample);
    } else {
      scrollToSection('workbench');
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar
        onLoadSample={handleHeroSample}
        onAnalyzeClick={() => scrollToSection('workbench')}
      />

      <main>
        {/* Hero + 3-Step Pipeline with Diagonal 3D DNA Double-Helix */}
        <div className="relative overflow-hidden bg-canvas">
          <DnaHelixBackground />
          <HeroSection
            onUploadClick={() => scrollToSection('workbench')}
            onLoadSample={handleHeroSample}
            isLoadingSample={isProcessing && activeSampleId !== null}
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
        />

        {/* Post-Analysis Telemetry Scope: Results -> Safeguards -> Footer */}
        <div className="relative">
          <AnatomicalHeartTelemetry
            riskScore={result?.risk_score ?? 0}
            riskLevel={result?.condition_level}
            isVisible={Boolean(result)}
          />

          {result && <ResultsDashboard result={result} />}

          <SafeguardsGrid />

          <Footer onUploadClick={() => scrollToSection('workbench')} />
        </div>
      </main>
    </div>
  );
}
