'use client';

import React from 'react';
import type { AgentTraceStep } from '@/lib/api/mediscan';

interface AgentTraceWaterfallProps {
  traces: AgentTraceStep[];
  totalDurationMs?: number;
  isProcessing: boolean;
  hasError?: boolean;
}

const DEFAULT_AGENTS: AgentTraceStep[] = [
  {
    id: 'orchestrator',
    name: 'OrchestratorAgent',
    role: 'Workflow routing',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Awaiting document intake',
  },
  {
    id: 'report_processing',
    name: 'ReportProcessingAgent',
    role: 'PDF/Tesseract OCR extraction',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Ready for text extraction',
  },
  {
    id: 'data_privacy',
    name: 'DataPrivacyAgent',
    role: 'PII scrubbing: name, phone, ID redaction',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Redacts personal identifiers before AI call',
  },
  {
    id: 'medical_analysis',
    name: 'MedicalAnalysisAgent',
    role: 'Biomarker & unit parsing',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Gemini 2.5 Flash structured extraction',
  },
  {
    id: 'risk_assessment',
    name: 'RiskAssessmentAgent',
    role: 'Reference range deviation scoring',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Validates severity & condition level',
  },
  {
    id: 'recommendation',
    name: 'RecommendationAgent',
    role: 'Next-step & specialist guidance',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Builds doctor questions & INR estimates',
  },
  {
    id: 'audit',
    name: 'AuditAgent',
    role: 'Traceability & disclaimer verification',
    status: 'queued',
    startOffsetMs: 0,
    durationMs: 0,
    detail: 'Persists audit trail to database',
  },
];

export function AgentTraceWaterfall({
  traces,
  totalDurationMs,
  isProcessing,
  hasError = false,
}: AgentTraceWaterfallProps) {
  const rows = traces.length > 0 ? traces : DEFAULT_AGENTS;
  const maxSpan = Math.max(
    totalDurationMs || 0,
    ...rows.map((r) => (r.startOffsetMs || 0) + (r.durationMs || 0)),
    100
  );

  const completedCount = rows.filter((r) => r.status === 'completed').length;

  return (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline-soft pb-4">
          <div>
            <p className="caption-uppercase text-muted">LIVE 7-AGENT EXECUTION TRACE</p>
            <h3 className="title-md mt-1 text-ink">Pipeline waterfall</h3>
          </div>
          <span className="rounded-full bg-surface-strong px-3 py-1 font-mono text-[12px] text-body-strong">
            {isProcessing
              ? 'Running agents…'
              : hasError
              ? 'Halted on validation'
              : totalDurationMs
              ? `${(totalDurationMs / 1000).toFixed(2)}s · ${completedCount}/7 complete`
              : '7 agents standing by'}
          </span>
        </div>

        <div className="mt-4 divide-y divide-hairline-soft">
          {rows.map((step) => {
            const leftPct = Math.min(92, Math.max(0, (step.startOffsetMs / maxSpan) * 100));
            const rawWidthPct = (step.durationMs / maxSpan) * 100;
            const widthPct =
              step.status === 'completed'
                ? Math.max(4, Math.min(100 - leftPct, rawWidthPct))
                : step.status === 'running'
                ? 28
                : step.status === 'failed'
                ? 18
                : 0;

            return (
              <div key={step.id} className="py-3 first:pt-1 last:pb-1">
                <div className="grid grid-cols-12 items-center gap-3">
                  {/* Agent Name & Role */}
                  <div className="col-span-5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                          step.status === 'completed'
                            ? 'bg-primary'
                            : step.status === 'running'
                            ? 'animate-pulse bg-[#d97706]'
                            : step.status === 'failed'
                            ? 'bg-[#dc2626]'
                            : step.status === 'skipped'
                            ? 'border border-hairline-strong bg-transparent'
                            : 'bg-hairline-strong'
                        }`}
                      />
                      <span
                        className={`truncate font-mono text-[12px] font-medium ${
                          step.status === 'skipped' ? 'text-muted' : 'text-ink'
                        }`}
                      >
                        {step.name}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate pl-3.5 text-[12px] text-muted">
                      {(step.status === 'completed' ||
                        step.status === 'failed' ||
                        step.status === 'skipped') &&
                      step.detail
                        ? step.detail
                        : step.role}
                    </p>
                  </div>

                  {/* Horizontal Gantt Bar */}
                  <div className="col-span-4">
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-hairline-soft">
                      {step.status !== 'queued' && step.status !== 'skipped' && (
                        <div
                          className={`absolute top-0 h-full rounded-full transition-all duration-500 ${
                            step.status === 'completed'
                              ? 'bg-primary'
                              : step.status === 'running'
                              ? 'animate-pulse bg-muted'
                              : 'bg-[#dc2626]'
                          }`}
                          style={{
                            left: step.status === 'running' ? '15%' : `${leftPct}%`,
                            width: `${widthPct}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Status / Latency */}
                  <div className="col-span-3 text-right font-mono text-[12px] tabular-nums">
                    {step.status === 'completed' ? (
                      <span className="text-body-strong">{step.durationMs} ms</span>
                    ) : step.status === 'running' ? (
                      <span className="text-muted">running</span>
                    ) : step.status === 'failed' ? (
                      <span className="text-[#dc2626]">halted</span>
                    ) : step.status === 'skipped' ? (
                      <span className="inline-flex items-center rounded-full border border-hairline bg-canvas-soft px-2 py-0.5 text-[11px] text-muted whitespace-nowrap">
                        Skipped · 0ms
                      </span>
                    ) : (
                      <span className="text-muted-soft">queued</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-hairline-soft pt-3.5 text-[12px] text-muted">
        <span>Sequential handoff via OrchestratorAgent</span>
        <span className="font-mono">PII scrubbed pre-inference</span>
      </div>
    </div>
  );
}
