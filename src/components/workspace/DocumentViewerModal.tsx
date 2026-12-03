import React, { useEffect, useState } from 'react';
import { AlertCircle, FileText, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { formatBytes, formatDate } from '@/src/lib/utils';
import { fetchDocumentChunks } from '@/src/services/documindStore';
import type { DocuDocument, DocumentChunk } from '@/src/types/documind';

interface DocumentViewerModalProps {
  document: DocuDocument | null;
  uid: string;
  highlightPage?: number | null;
  highlightQuote?: string | null;
  onClose: () => void;
}

export function DocumentViewerModal({
  document,
  uid,
  highlightPage = null,
  highlightQuote = null,
  onClose,
}: DocumentViewerModalProps) {
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!document) {
      setChunks([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchDocumentChunks(document.id, uid)
      .then((items) => {
        if (!cancelled) {
          setChunks(items);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load document content.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [document, uid]);

  // Group chunks by page number
  const pagesMap = new Map<number, DocumentChunk[]>();
  for (const chunk of chunks) {
    const existing = pagesMap.get(chunk.pageNumber) ?? [];
    existing.push(chunk);
    pagesMap.set(chunk.pageNumber, existing);
  }
  const pageNumbers = Array.from(pagesMap.keys()).sort((a, b) => a - b);

  return (
    <Dialog open={Boolean(document)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 py-5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-start gap-3 pr-8">
            <div className="h-9 w-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0">
              <FileText className="h-4 w-4 text-blue-600" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base truncate">{document?.fileName}</DialogTitle>
              <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                <span>{document?.fileType.toUpperCase()}</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(document?.fileSize ?? 0)}</span>
                <span aria-hidden="true">·</span>
                <span>{document?.pageCount ?? 0} pages</span>
                <span aria-hidden="true">·</span>
                <span>Uploaded {formatDate(document?.createdAt)}</span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {highlightQuote && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 text-xs text-slate-700">
              <span className="font-semibold text-[#1E3A8A]">
                Referenced passage (Page {highlightPage ?? 1}):
              </span>{' '}
              &ldquo;{highlightQuote}&rdquo;
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-sm text-slate-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              <span>Loading extracted document pages...</span>
            </div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : pageNumbers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {document?.processingStatus === 'error'
                ? document.errorMessage || 'Document processing failed.'
                : document?.rawTextPreview || 'No indexed text chunks available for this file.'}
            </div>
          ) : (
            pageNumbers.map((pageNum) => {
              const isHighlighted = highlightPage === pageNum;
              const pageChunks = pagesMap.get(pageNum) ?? [];
              return (
                <section
                  key={pageNum}
                  className={`rounded-lg border p-5 ${
                    isHighlighted
                      ? 'border-blue-300 bg-blue-50/25'
                      : 'border-slate-200 bg-slate-50/30'
                  }`}
                >
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200/80">
                    <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                      Page {pageNum}
                    </span>
                    {isHighlighted && (
                      <span className="text-xs font-medium text-blue-700">
                        Cited in conversation
                      </span>
                    )}
                  </div>
                  <div className="space-y-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {pageChunks.map((chunk) => (
                      <p key={chunk.id}>{chunk.chunkText}</p>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
