import React, { useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import { Input } from '@/src/components/ui/input';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  exportReportToCsv,
  exportReportToDocx,
  exportReportToPdf,
} from '@/src/lib/exporters';
import { formatDate } from '@/src/lib/utils';
import { deleteReport, generateAndSaveReport } from '@/src/services/documindStore';
import type {
  Citation,
  DocuDocument,
  GeneratedReport,
  ReportTemplate,
} from '@/src/types/documind';

const REPORT_TEMPLATES: Array<{ id: ReportTemplate; label: string; description: string }> = [
  {
    id: 'executive_summary',
    label: 'Executive Summary',
    description: 'High-level briefing, strategic takeaways, and leadership action plan.',
  },
  {
    id: 'key_findings',
    label: 'Key Findings Brief',
    description: 'Detailed analytical findings with document and page-level references.',
  },
  {
    id: 'action_items',
    label: 'Action Items & Obligations',
    description: 'Deliverables, owners, deadlines, and compliance commitments.',
  },
  {
    id: 'audit_brief',
    label: 'Risk & Audit Brief',
    description: 'Gaps, discrepancies, liabilities, and recommended mitigations.',
  },
];

interface ReportsViewProps {
  documents: DocuDocument[];
  reports: GeneratedReport[];
  onInspectCitation: (citation: Citation) => void;
  onNavigateToDocuments: () => void;
}

export function ReportsView({
  documents,
  reports,
  onInspectCitation,
  onNavigateToDocuments,
}: ReportsViewProps) {
  const { user } = useAuth();
  const readyDocs = documents.filter((d) => d.processingStatus === 'ready');

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(
    readyDocs[0] ? [readyDocs[0].id] : []
  );
  const [template, setTemplate] = useState<ReportTemplate>('executive_summary');
  const [focusTopic, setFocusTopic] = useState('');
  const [generating, setGenerating] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [activeReportId, setActiveReportId] = useState<string | null>(reports[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);

  const activeReport = reports.find((r) => r.id === activeReportId) ?? reports[0] ?? null;

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (!user) return;
    const chosenDocs = readyDocs.filter((d) => selectedDocIds.includes(d.id));
    if (chosenDocs.length === 0) {
      toast.error('Select at least one indexed document.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const id = await generateAndSaveReport({
        user,
        documents: chosenDocs,
        template,
        focusTopic: focusTopic.trim() || undefined,
      });
      setActiveReportId(id);
      toast.success('AI report generated and saved.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate report.';
      setError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleDocxExport = async (report: GeneratedReport) => {
    setExportingDocx(true);
    try {
      await exportReportToDocx(report);
      toast.success('DOCX report downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export DOCX.');
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteReport(id);
      if (activeReportId === id) {
        setActiveReportId(null);
      }
      toast.success('Report deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete report.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          AI Report Generator
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Synthesize executive summaries, key findings, and action items across one or more
          documents, then export to PDF, DOCX, or CSV.
        </p>
      </div>

      {readyDocs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileSpreadsheet className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No indexed documents available
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Upload and index documents in My Documents first to generate structured AI reports.
          </p>
          <Button variant="primary" className="mt-5" onClick={onNavigateToDocuments}>
            Upload Documents
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Source Documents ({selectedDocIds.length} selected)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDocIds(
                      selectedDocIds.length === readyDocs.length
                        ? []
                        : readyDocs.map((d) => d.id)
                    )
                  }
                  className="text-xs text-blue-600 hover:underline cursor-pointer"
                >
                  {selectedDocIds.length === readyDocs.length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                {readyDocs.map((d) => (
                  <label
                    key={d.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedDocIds.includes(d.id)}
                      onCheckedChange={() => toggleDoc(d.id)}
                    />
                    <span className="truncate flex-1">{d.fileName}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {d.category ?? 'General'}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="report-template" className="text-xs font-medium text-slate-700">
                    Report Template
                  </label>
                  <select
                    id="report-template"
                    value={template}
                    onChange={(e) => setTemplate(e.target.value as ReportTemplate)}
                    className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
                  >
                    {REPORT_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="report-focus" className="text-xs font-medium text-slate-700">
                    Focus Area (Optional)
                  </label>
                  <Input
                    id="report-focus"
                    placeholder="e.g., Q4 financial risks & renewal dates"
                    value={focusTopic}
                    onChange={(e) => setFocusTopic(e.target.value)}
                    maxLength={250}
                  />
                </div>
              </div>

              <p className="text-xs text-slate-500">
                {REPORT_TEMPLATES.find((t) => t.id === template)?.description}
              </p>

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  disabled={generating || selectedDocIds.length === 0}
                  onClick={() => void handleGenerate()}
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Report...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate AI Report
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-center gap-2.5 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {reports.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Saved Reports List */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden self-start">
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Generated Reports ({reports.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {reports.map((rep) => {
                const isSelected = activeReport?.id === rep.id;
                return (
                  <div
                    key={rep.id}
                    className={`p-3.5 flex items-start justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveReportId(rep.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-sm font-medium text-slate-900 truncate">{rep.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {rep.documentNames.length} source{rep.documentNames.length === 1 ? '' : 's'}{' '}
                        · {formatDate(rep.createdAt)}
                      </p>
                    </button>
                    {rep.userId === user?.uid && (
                      <button
                        type="button"
                        aria-label={`Delete report ${rep.title}`}
                        onClick={() => void handleDelete(rep.id)}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Report Preview & Export */}
          {activeReport && (
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">
                    {REPORT_TEMPLATES.find((t) => t.id === activeReport.template)?.label ?? 'Report'}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#0F172A]">
                    {activeReport.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Sources: {activeReport.documentNames.join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      exportReportToPdf(activeReport);
                      toast.success('PDF exported.');
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={exportingDocx}
                    onClick={() => void handleDocxExport(activeReport)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {exportingDocx ? 'Exporting...' : 'DOCX'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      exportReportToCsv(activeReport);
                      toast.success('CSV exported.');
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              {/* Executive Summary */}
              <section className="space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Executive Summary
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {activeReport.executiveSummary}
                </p>
              </section>

              {/* Key Findings */}
              {activeReport.keyFindings.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Key Findings ({activeReport.keyFindings.length})
                  </h3>
                  <div className="space-y-2">
                    {activeReport.keyFindings.map((kf, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 text-sm text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <span>{kf.finding}</span>
                        <span className="font-mono text-xs text-blue-700 shrink-0 tabular-nums">
                          {kf.fileName} · p. {kf.pageNumber}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Action Items */}
              {activeReport.actionItems.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <CheckSquare className="h-4 w-4 text-blue-600" />
                    Action Items ({activeReport.actionItems.length})
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                          <th className="py-2.5 px-3">Action</th>
                          <th className="py-2.5 px-3">Owner</th>
                          <th className="py-2.5 px-3">Deadline</th>
                          <th className="py-2.5 px-3">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {activeReport.actionItems.map((ai, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 px-3 font-medium text-slate-900">{ai.task}</td>
                            <td className="py-2.5 px-3">{ai.owner}</td>
                            <td className="py-2.5 px-3 tabular-nums">{ai.deadline}</td>
                            <td className="py-2.5 px-3 text-slate-500">{ai.source}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Risks & Gaps */}
              {activeReport.risksAndGaps.length > 0 && (
                <section className="space-y-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Risks &amp; Information Gaps
                  </h3>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                    {activeReport.risksAndGaps.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Citations */}
              {activeReport.citations.length > 0 && (
                <section className="space-y-2 pt-3 border-t border-slate-200">
                  <h3 className="text-xs font-medium text-slate-500">
                    Grounded Source Citations ({activeReport.citations.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeReport.citations.map((cit, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          onInspectCitation({
                            chunkId: `rep_cit_${idx}`,
                            documentId: cit.documentId,
                            fileName: cit.fileName,
                            pageNumber: cit.pageNumber,
                            quote: cit.quote,
                            score: 1,
                          })
                        }
                        className="text-left rounded-lg border border-blue-200/80 bg-blue-50/35 hover:bg-blue-50/80 p-3 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#1E3A8A]">
                          <span className="flex items-center gap-1.5 truncate">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{cit.fileName}</span>
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            Page {cit.pageNumber}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                          &ldquo;{cit.quote}&rdquo;
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
