import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  FileDiff,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { useAuth } from '@/src/contexts/AuthContext';
import { compareTwoDocuments } from '@/src/services/documindStore';
import type {
  Citation,
  DocuDocument,
  DocumentComparisonResult,
} from '@/src/types/documind';

interface CompareViewProps {
  documents: DocuDocument[];
  onInspectReference: (citation: Citation) => void;
  onNavigateToDocuments: () => void;
}

export function CompareView({
  documents,
  onInspectReference,
  onNavigateToDocuments,
}: CompareViewProps) {
  const { user } = useAuth();
  const readyDocs = documents.filter((d) => d.processingStatus === 'ready');

  const [docAId, setDocAId] = useState<string>(readyDocs[0]?.id ?? '');
  const [docBId, setDocBId] = useState<string>(readyDocs[1]?.id ?? '');
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    docA: DocuDocument;
    docB: DocuDocument;
    data: DocumentComparisonResult;
  } | null>(null);

  const effectiveDocA = readyDocs.find((d) => d.id === docAId) ?? readyDocs[0];
  const effectiveDocB =
    readyDocs.find((d) => d.id === docBId) ??
    readyDocs.find((d) => d.id !== effectiveDocA?.id);

  const handleRunCompare = async () => {
    if (!user || !effectiveDocA || !effectiveDocB) return;
    if (effectiveDocA.id === effectiveDocB.id) {
      toast.error('Select two different documents to compare.');
      return;
    }
    setComparing(true);
    setError(null);
    try {
      const data = await compareTwoDocuments({
        user,
        docA: effectiveDocA,
        docB: effectiveDocB,
      });
      setResult({ docA: effectiveDocA, docB: effectiveDocB, data });
      toast.success('Document comparison complete.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Comparison failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setComparing(false);
    }
  };

  const inspectDocPage = (doc: DocuDocument, pageNumber: number, quote: string) => {
    onInspectReference({
      chunkId: 'compare',
      documentId: doc.id,
      fileName: doc.fileName,
      pageNumber: Math.max(1, pageNumber),
      quote: quote.slice(0, 220),
      score: 1,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Document Comparison
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Compare two documents side-by-side to uncover changed figures, missing clauses, and
          conflicting statements with page citations.
        </p>
      </div>

      {readyDocs.length < 2 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileDiff className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            At least two ready documents are required
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Upload and index at least two documents (e.g., Contract v1 and Contract v2) to run an
            AI diff comparison.
          </p>
          <Button variant="primary" className="mt-5" onClick={onNavigateToDocuments}>
            Upload Documents
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <label htmlFor="compare-doc-a" className="text-xs font-medium text-slate-700">
                Document A (Baseline)
              </label>
              <select
                id="compare-doc-a"
                value={effectiveDocA?.id ?? ''}
                onChange={(e) => setDocAId(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                {readyDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fileName} ({d.pageCount}p)
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex justify-center pb-2 text-slate-400">
              <ArrowLeftRight className="h-4 w-4" />
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label htmlFor="compare-doc-b" className="text-xs font-medium text-slate-700">
                Document B (Revision / Counterpart)
              </label>
              <select
                id="compare-doc-b"
                value={effectiveDocB?.id ?? ''}
                onChange={(e) => setDocBId(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                {readyDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fileName} ({d.pageCount}p)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              variant="primary"
              disabled={comparing || !effectiveDocA || !effectiveDocB}
              onClick={() => void handleRunCompare()}
            >
              {comparing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Comparing Documents...
                </>
              ) : (
                <>
                  <FileDiff className="h-4 w-4" />
                  Run AI Comparison
                </>
              )}
            </Button>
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

      {result && (
        <div className="space-y-6">
          {/* Executive Overview */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
              <CheckCircle2 className="h-4 w-4" />
              Comparison Summary
            </div>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {result.data.executiveOverview}
            </p>
          </div>

          {/* Changed Values */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Changed Values &amp; Terms ({result.data.changedValues.length})
              </h2>
            </div>
            {result.data.changedValues.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No changed values detected.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Topic / Field</th>
                      <th className="py-3 px-4">{result.docA.fileName}</th>
                      <th className="py-3 px-4">{result.docB.fileName}</th>
                      <th className="py-3 px-4">Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.data.changedValues.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-3.5 px-5 font-medium text-slate-900">{row.topic}</td>
                        <td className="py-3.5 px-4 text-slate-700">
                          <p>{row.docAValue}</p>
                          <button
                            type="button"
                            onClick={() =>
                              inspectDocPage(result.docA, row.docAPage, row.docAValue)
                            }
                            className="mt-1 font-mono text-xs text-blue-600 hover:underline cursor-pointer tabular-nums"
                          >
                            Page {row.docAPage}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">
                          <p>{row.docBValue}</p>
                          <button
                            type="button"
                            onClick={() =>
                              inspectDocPage(result.docB, row.docBPage, row.docBValue)
                            }
                            className="mt-1 font-mono text-xs text-blue-600 hover:underline cursor-pointer tabular-nums"
                          >
                            Page {row.docBPage}
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`text-xs font-semibold uppercase ${
                              row.severity === 'high'
                                ? 'text-red-600'
                                : row.severity === 'medium'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {row.severity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Missing Information */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Missing in {result.docA.fileName} ({result.data.missingInA.length})
              </h2>
              {result.data.missingInA.length === 0 ? (
                <p className="text-sm text-slate-500">None identified.</p>
              ) : (
                <div className="space-y-3">
                  {result.data.missingInA.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">{m.item}</span>
                        <button
                          type="button"
                          onClick={() => inspectDocPage(result.docB, m.docBPage, m.excerpt)}
                          className="font-mono text-xs text-blue-600 hover:underline shrink-0 cursor-pointer tabular-nums"
                        >
                          Doc B · p. {m.docBPage}
                        </button>
                      </div>
                      <p className="text-xs text-slate-600">&ldquo;{m.excerpt}&rdquo;</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Missing in {result.docB.fileName} ({result.data.missingInB.length})
              </h2>
              {result.data.missingInB.length === 0 ? (
                <p className="text-sm text-slate-500">None identified.</p>
              ) : (
                <div className="space-y-3">
                  {result.data.missingInB.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">{m.item}</span>
                        <button
                          type="button"
                          onClick={() => inspectDocPage(result.docA, m.docAPage, m.excerpt)}
                          className="font-mono text-xs text-blue-600 hover:underline shrink-0 cursor-pointer tabular-nums"
                        >
                          Doc A · p. {m.docAPage}
                        </button>
                      </div>
                      <p className="text-xs text-slate-600">&ldquo;{m.excerpt}&rdquo;</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Conflicting Statements */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Conflicting Statements ({result.data.conflictingStatements.length})
              </h2>
            </div>
            {result.data.conflictingStatements.length === 0 ? (
              <p className="text-sm text-slate-500">No direct contradictions detected.</p>
            ) : (
              <div className="space-y-3">
                {result.data.conflictingStatements.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-amber-200/80 bg-amber-50/30 p-4 space-y-2.5"
                  >
                    <p className="text-sm font-semibold text-slate-900">{c.topic}</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-md bg-white border border-slate-200 p-3 space-y-1">
                        <div className="flex items-center justify-between font-medium text-slate-700">
                          <span className="truncate">{result.docA.fileName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              inspectDocPage(result.docA, c.docAPage, c.docAStatement)
                            }
                            className="font-mono text-blue-600 hover:underline cursor-pointer shrink-0 tabular-nums"
                          >
                            Page {c.docAPage}
                          </button>
                        </div>
                        <p className="text-slate-600">{c.docAStatement}</p>
                      </div>
                      <div className="rounded-md bg-white border border-slate-200 p-3 space-y-1">
                        <div className="flex items-center justify-between font-medium text-slate-700">
                          <span className="truncate">{result.docB.fileName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              inspectDocPage(result.docB, c.docBPage, c.docBStatement)
                            }
                            className="font-mono text-blue-600 hover:underline cursor-pointer shrink-0 tabular-nums"
                          >
                            Page {c.docBPage}
                          </button>
                        </div>
                        <p className="text-slate-600">{c.docBStatement}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600">{c.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
