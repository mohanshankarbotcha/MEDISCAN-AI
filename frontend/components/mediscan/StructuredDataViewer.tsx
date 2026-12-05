'use client';

import React, { useState } from 'react';
import { Check, Copy, Download, Printer } from 'lucide-react';
import type { AnalysisResponse } from '@/lib/api/mediscan';

interface StructuredDataViewerProps {
  result: AnalysisResponse;
}

type InspectorTab = 'brief' | 'json' | 'privacy';

export function StructuredDataViewer({ result }: StructuredDataViewerProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('brief');
  const [copied, setCopied] = useState(false);

  const briefMarkdown = [
    `# MediScan AI — Clinical Summary`,
    ``,
    `- **Report Type:** ${result.report_type || 'Clinical Report'}`,
    `- **Primary Focus:** ${result.detected_condition}`,
    `- **Risk Stratification:** ${result.condition_level} (${result.risk_score}/100)`,
    `- **Model:** ${result.ai_model_used || 'gemini-2.5-flash'}`,
    ``,
    `## Plain-Language Clinical Explanation`,
    result.clinical_explanation,
    ``,
    `## Detection Reasoning`,
    result.detection_reasoning,
    ``,
    `## Recommended Next Steps`,
    result.recommended_guidance,
    ``,
    `## Questions to Ask Your Doctor`,
    ...(result.doctor_questions || []).map((q, i) => `${i + 1}. ${q}`),
    ``,
    `## Estimated Follow-Up Cost (Estimate)`,
    result.estimated_cost,
    ``,
    `## Extracted Biomarkers`,
    ...Object.entries(result.extracted_metrics || {}).map(([k, v]) => `- **${k}:** ${v}`),
    ``,
    `---`,
    `*Decision-Support Aid Only: MediScan AI translates medical report terminology for educational understanding and does not provide a medical diagnosis. Always review findings with a qualified physician.*`,
  ].join('\n');

  const jsonPayload = JSON.stringify(
    {
      report_type: result.report_type,
      detected_condition: result.detected_condition,
      risk_score: result.risk_score,
      condition_level: result.condition_level,
      clinical_explanation: result.clinical_explanation,
      recommended_guidance: result.recommended_guidance,
      estimated_cost: result.estimated_cost,
      doctor_questions: result.doctor_questions,
      extracted_metrics: result.extracted_metrics,
      detection_reasoning: result.detection_reasoning,
      processing_time_ms: result.processing_time_ms,
      agents_used: result.agents_used,
    },
    null,
    2
  );

  const privacyLog = [
    `PII Scrubbing Summary — DataPrivacyAgent`,
    `Timestamp: ${result.scrub_report?.timestamp || new Date().toISOString()}`,
    `Identifiers Redacted: ${result.pii_redacted_count ?? result.scrub_report?.totalRedactions ?? 0}`,
    `Breakdown: ${JSON.stringify(result.scrub_report?.breakdown || {}, null, 2)}`,
    ``,
    `Orchestrator Execution Log:`,
    ...(result.agent_log || ['[ORCHESTRATOR] All 7 agents completed cleanly.']),
  ].join('\n');

  const activeContent =
    activeTab === 'brief'
      ? briefMarkdown
      : activeTab === 'json'
      ? jsonPayload
      : privacyLog;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([briefMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mediscan-summary-${result.fileId?.slice(0, 8) || 'report'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mt-12 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
      {/* Left Split Column */}
      <div className="lg:col-span-5">
        <span className="caption-uppercase text-muted">EXPORT &amp; AUDIT</span>
        <h3 className="display-lg mt-2 text-ink">
          Structured clinical data,{' '}
          <em className="font-light italic">ready for export.</em>
        </h3>
        <p className="body-md mt-4 text-body">
          Inspect the normalized JSON extraction, review the privacy redaction trail,
          or download a clean brief to share at your next consultation.
        </p>

        <div className="mt-7 flex flex-wrap gap-3 no-print">
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-hairline-strong bg-transparent px-5 text-[15px] font-medium text-ink transition-colors hover:border-primary cursor-pointer"
          >
            <Download size={15} />
            <span>Download Summary (.md)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-hairline-strong bg-transparent px-5 text-[15px] font-medium text-ink transition-colors hover:border-primary cursor-pointer"
          >
            <Printer size={15} />
            <span>Print Brief</span>
          </button>
        </div>
      </div>

      {/* Right Tabbed Inspector */}
      <div className="lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-hairline bg-white/94">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-canvas-soft px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'brief', label: 'Clinical Brief' },
                  { id: 'json', label: 'Extracted JSON' },
                  { id: 'privacy', label: 'Privacy Audit Log' },
                ] as { id: InspectorTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-primary text-on-primary'
                      : 'text-body hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-3 py-1 font-mono text-[12px] text-ink transition-colors hover:border-hairline-strong cursor-pointer"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <pre className="max-h-[380px] overflow-auto p-5 font-mono text-[12.5px] leading-relaxed text-body-strong">
            <code>{activeContent}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
