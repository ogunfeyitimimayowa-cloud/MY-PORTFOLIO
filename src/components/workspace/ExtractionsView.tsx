import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useAuth } from '@/src/contexts/AuthContext';
import { exportCsv } from '@/src/lib/exporters';
import { formatDate } from '@/src/lib/utils';
import {
  deleteExtraction,
  runDocumentExtraction,
  saveExtractionEdits,
} from '@/src/services/documindStore';
import type {
  DocuDocument,
  DocumentExtraction,
  ExtractedEntityRow,
} from '@/src/types/documind';

const ENTITY_CATEGORIES: ExtractedEntityRow['category'][] = [
  'Name',
  'Date',
  'Invoice Number',
  'Monetary Amount',
  'Address',
  'Deadline',
  'Obligation',
  'Identifier',
];

interface ExtractionsViewProps {
  documents: DocuDocument[];
  extractions: DocumentExtraction[];
  onNavigateToDocuments: () => void;
}

export function ExtractionsView({
  documents,
  extractions,
  onNavigateToDocuments,
}: ExtractionsViewProps) {
  const { user } = useAuth();
  const readyDocs = documents.filter((d) => d.processingStatus === 'ready');

  const [selectedDocId, setSelectedDocId] = useState<string>(readyDocs[0]?.id ?? '');
  const [activeExtractionId, setActiveExtractionId] = useState<string | null>(
    extractions[0]?.id ?? null
  );
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeExtraction =
    extractions.find((e) => e.id === activeExtractionId) ?? extractions[0] ?? null;

  const [draftSummary, setDraftSummary] = useState('');
  const [draftRows, setDraftRows] = useState<ExtractedEntityRow[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (activeExtraction) {
      setDraftSummary(activeExtraction.summary);
      setDraftRows(activeExtraction.fields);
      setDirty(false);
    } else {
      setDraftSummary('');
      setDraftRows([]);
      setDirty(false);
    }
  }, [activeExtraction?.id, activeExtraction?.updatedAt]);

  const effectiveDoc = readyDocs.find((d) => d.id === selectedDocId) ?? readyDocs[0];

  const handleRunExtraction = async () => {
    if (!user || !effectiveDoc) return;
    setExtracting(true);
    setError(null);
    try {
      const id = await runDocumentExtraction({ user, document: effectiveDoc });
      setActiveExtractionId(id);
      toast.success(`Structured fields extracted from "${effectiveDoc.fileName}".`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Structured extraction failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setExtracting(false);
    }
  };

  const updateRow = (idx: number, patch: Partial<ExtractedEntityRow>) => {
    setDraftRows((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
    setDirty(true);
  };

  const addEmptyRow = () => {
    setDraftRows((prev) => [
      ...prev,
      {
        id: `row_${Date.now()}`,
        category: 'Identifier',
        label: 'Custom Field',
        value: '',
        pageNumber: 1,
        confidence: 'High',
        contextExcerpt: '',
      },
    ]);
    setDirty(true);
  };

  const removeRow = (idx: number) => {
    setDraftRows((prev) => prev.filter((_, i) => i !== idx));
    setDirty(true);
  };

  const handleSaveEdits = async () => {
    if (!activeExtraction) return;
    setSaving(true);
    try {
      await saveExtractionEdits(activeExtraction.id, draftRows, draftSummary);
      setDirty(false);
      toast.success('Extraction table saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save edits.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (!activeExtraction) return;
    const headers = ['Category', 'Field Label', 'Extracted Value', 'Page', 'Confidence', 'Source Excerpt'];
    const rows = draftRows.map((r) => [
      r.category,
      r.label,
      r.value,
      r.pageNumber,
      r.confidence,
      r.contextExcerpt,
    ]);
    const safeName = activeExtraction.documentName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50);
    exportCsv(`${safeName}_extracted_fields.csv`, headers, rows);
    toast.success('CSV exported.');
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteExtraction(id);
      if (activeExtractionId === id) {
        setActiveExtractionId(null);
      }
      toast.success('Extraction deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete extraction.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Structured Data Extraction
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Extract names, dates, invoice numbers, amounts, addresses, deadlines, and obligations into
          editable tables with CSV export.
        </p>
      </div>

      {/* Run Extraction Bar */}
      {readyDocs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Table2 className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No ready documents available
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Upload an invoice, contract, or policy document first to extract structured records.
          </p>
          <Button variant="primary" className="mt-5" onClick={onNavigateToDocuments}>
            Go to My Documents
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="extract-doc" className="text-xs font-medium text-slate-700">
              Select Document to Extract
            </label>
            <select
              id="extract-doc"
              value={effectiveDoc?.id ?? ''}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
            >
              {readyDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fileName} ({d.category ?? 'General'})
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="primary"
            disabled={extracting || !effectiveDoc}
            onClick={() => void handleRunExtraction()}
            className="h-10"
          >
            {extracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Extracting Fields...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Extract Structured Data
              </>
            )}
          </Button>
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

      {extractions.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Saved Extractions Sidebar */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden self-start">
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Saved Extractions ({extractions.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {extractions.map((item) => {
                const isSelected = activeExtraction?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 flex items-start justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveExtractionId(item.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {item.documentName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {item.fields.length} fields · {formatDate(item.updatedAt ?? item.createdAt)}
                      </p>
                    </button>
                    {item.userId === user?.uid && (
                      <button
                        type="button"
                        aria-label={`Delete extraction for ${item.documentName}`}
                        onClick={() => void handleDelete(item.id)}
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

          {/* Editable Entity Table */}
          {activeExtraction && (
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                    {activeExtraction.documentName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Edit any extracted field directly below, save updates, or export as CSV.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={addEmptyRow}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Row
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleExportCsv}>
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!dirty || saving}
                    onClick={() => void handleSaveEdits()}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : dirty ? 'Save Changes' : 'Saved'}
                  </Button>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50/60 border-b border-slate-200">
                <label className="text-xs font-medium text-slate-500">Document Context</label>
                <Input
                  value={draftSummary}
                  onChange={(e) => {
                    setDraftSummary(e.target.value);
                    setDirty(true);
                  }}
                  className="mt-1 bg-white text-xs"
                />
              </div>

              {draftRows.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No structured fields in this table yet. Click &ldquo;Add Row&rdquo; to insert an
                  entry manually.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-2.5 px-4 w-40">Category</th>
                        <th className="py-2.5 px-3">Label</th>
                        <th className="py-2.5 px-3">Value</th>
                        <th className="py-2.5 px-3 w-20">Page</th>
                        <th className="py-2.5 px-3 w-12">
                          <span className="sr-only">Remove</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {draftRows.map((row, idx) => (
                        <tr key={row.id || idx} className="align-top">
                          <td className="py-2.5 px-4">
                            <select
                              value={row.category}
                              onChange={(e) =>
                                updateRow(idx, {
                                  category: e.target.value as ExtractedEntityRow['category'],
                                })
                              }
                              className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                            >
                              {ENTITY_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <Input
                              value={row.label}
                              onChange={(e) => updateRow(idx, { label: e.target.value })}
                              className="h-9 text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <Input
                              value={row.value}
                              onChange={(e) => updateRow(idx, { value: e.target.value })}
                              className="h-9 text-xs font-medium"
                            />
                            {row.contextExcerpt && (
                              <p
                                className="mt-1 text-[11px] text-slate-400 truncate max-w-[260px]"
                                title={row.contextExcerpt}
                              >
                                {row.contextExcerpt}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <Input
                              type="number"
                              min={1}
                              value={row.pageNumber}
                              onChange={(e) =>
                                updateRow(idx, {
                                  pageNumber: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="h-9 text-xs font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              aria-label="Remove row"
                              onClick={() => removeRow(idx)}
                              className="p-2 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
