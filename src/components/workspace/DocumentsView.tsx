import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  MessageSquare,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { formatBytes, formatDate } from '@/src/lib/utils';
import {
  deleteDocumentAndChunks,
  MAX_SINGLE_FILE_BYTES,
  renameDocument,
  uploadAndIndexDocument,
} from '@/src/services/documindStore';
import { useAuth } from '@/src/contexts/AuthContext';
import type { DocuDocument } from '@/src/types/documind';

interface DocumentsViewProps {
  documents: DocuDocument[];
  onViewDocument: (doc: DocuDocument) => void;
  onAskAboutDocument: (doc: DocuDocument) => void;
}

interface UploadItemState {
  name: string;
  stage: 'uploading' | 'extracting' | 'indexing' | 'error';
  error?: string;
}

export function DocumentsView({
  documents,
  onViewDocument,
  onAskAboutDocument,
}: DocumentsViewProps) {
  const { user, profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'processing' | 'error'>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadItemState[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [renamingDoc, setRenamingDoc] = useState<DocuDocument | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);

  const [deletingDoc, setDeletingDoc] = useState<DocuDocument | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const totalBytesUsed = documents.reduce((acc, d) => acc + (d.fileSize || 0), 0);
  const documentLimit = profile?.documentLimit ?? 25;
  const storageLimitBytes = profile?.storageLimitBytes ?? 25 * 1024 * 1024;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !user) return;
    setUploadError(null);

    const files = Array.from(fileList);
    let runningDocCount = documents.length;
    let runningBytes = totalBytesUsed;

    for (const file of files) {
      setUploadQueue((prev) => [...prev, { name: file.name, stage: 'uploading' }]);
      try {
        await uploadAndIndexDocument({
          user,
          file,
          currentDocCount: runningDocCount,
          currentBytesUsed: runningBytes,
          documentLimit,
          storageLimitBytes,
          onStageChange: (stage) => {
            setUploadQueue((prev) =>
              prev.map((item) => (item.name === file.name ? { ...item, stage } : item))
            );
          },
        });
        runningDocCount += 1;
        runningBytes += file.size;
        setUploadQueue((prev) => prev.filter((item) => item.name !== file.name));
        toast.success(`"${file.name}" indexed and ready for questions.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        setUploadQueue((prev) => prev.filter((item) => item.name !== file.name));
        setUploadError(`${file.name}: ${msg}`);
        toast.error(msg);
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const filteredDocs = documents.filter((doc) => {
    const matchesSearch = doc.fileName.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'processing'
        ? doc.processingStatus === 'processing' || doc.processingStatus === 'pending'
        : doc.processingStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingDoc || !renameValue.trim()) return;
    setRenameSaving(true);
    try {
      await renameDocument(renamingDoc.id, renameValue);
      toast.success('Document renamed.');
      setRenamingDoc(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename document.');
    } finally {
      setRenameSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc || !user) return;
    setDeleteLoading(true);
    try {
      await deleteDocumentAndChunks(deletingDoc.id, user.uid);
      toast.success(`Deleted "${deletingDoc.fileName}".`);
      setDeletingDoc(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            My Documents
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {documents.length} of {documentLimit} documents used · {formatBytes(totalBytesUsed)} of{' '}
            {formatBytes(storageLimitBytes)}
          </p>
        </div>

        <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
          <Upload className="h-4 w-4" />
          Upload Document
        </Button>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50/50'
            : 'border-slate-200 bg-white hover:border-slate-300'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
          <Upload className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-slate-900">
          Drag and drop PDF or TXT files here, or{' '}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-blue-600 hover:underline cursor-pointer"
          >
            browse your device
          </button>
        </p>
        <p className="mt-1 text-xs text-slate-500 tabular-nums">
          Supported formats: .pdf, .txt · Max {formatBytes(MAX_SINGLE_FILE_BYTES)} per file
        </p>
      </div>

      {/* Active Upload Progress */}
      {uploadQueue.length > 0 && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-2.5">
          {uploadQueue.map((item) => (
            <div key={item.name} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600 shrink-0" />
                <span className="font-medium text-slate-900 truncate">{item.name}</span>
              </div>
              <span className="text-xs font-medium text-blue-700 shrink-0 ml-3">
                {item.stage === 'uploading'
                  ? 'Uploading file...'
                  : item.stage === 'extracting'
                  ? 'Extracting text & embedding...'
                  : 'Saving vector index...'}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Upload Error Alert */}
      {uploadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start justify-between gap-3 text-sm text-red-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-xs font-medium underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search and Status Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="search"
            placeholder="Search documents by file name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
          {(['all', 'ready', 'processing', 'error'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status === 'all'
                ? 'All'
                : status === 'ready'
                ? 'Ready'
                : status === 'processing'
                ? 'Processing'
                : 'Error'}
            </button>
          ))}
        </div>
      </div>

      {/* Document Library Table / Cards */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {documents.length === 0 ? 'Your document library is empty' : 'No matching documents'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {documents.length === 0
              ? 'Upload your first PDF or TXT document above to build your searchable knowledge base.'
              : 'Try adjusting your search term or status filter.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Document Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 text-right">Pages</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => onViewDocument(doc)}
                        className="font-medium text-slate-900 hover:text-blue-600 truncate block text-left w-full cursor-pointer"
                        title={doc.fileName}
                      >
                        {doc.fileName}
                      </button>
                      {doc.processingStatus === 'error' && doc.errorMessage && (
                        <p className="text-xs text-red-600 truncate mt-0.5" title={doc.errorMessage}>
                          {doc.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                      {doc.fileType.toUpperCase()}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-600 tabular-nums">
                      {formatBytes(doc.fileSize)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-600 tabular-nums">
                      {doc.pageCount || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      {doc.processingStatus === 'ready' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ready
                        </span>
                      ) : doc.processingStatus === 'error' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Error
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Processing
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(doc.createdAt)}
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="View extracted pages"
                          onClick={() => onViewDocument(doc)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                        {doc.processingStatus === 'ready' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Ask AI about this document"
                            onClick={() => onAskAboutDocument(doc)}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Ask
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Rename ${doc.fileName}`}
                          onClick={() => {
                            setRenamingDoc(doc);
                            setRenameValue(doc.fileName);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${doc.fileName}`}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          onClick={() => setDeletingDoc(doc)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <div className="md:hidden divide-y divide-slate-200">
            {filteredDocs.map((doc) => (
              <div key={doc.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onViewDocument(doc)}
                      className="text-sm font-semibold text-slate-900 truncate block text-left"
                    >
                      {doc.fileName}
                    </button>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {doc.fileType.toUpperCase()} · {formatBytes(doc.fileSize)} ·{' '}
                      {doc.pageCount || 0} pages · {formatDate(doc.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      doc.processingStatus === 'ready'
                        ? 'text-emerald-700'
                        : doc.processingStatus === 'error'
                        ? 'text-red-600'
                        : 'text-amber-700'
                    }`}
                  >
                    {doc.processingStatus === 'ready'
                      ? 'Ready'
                      : doc.processingStatus === 'error'
                      ? 'Error'
                      : 'Processing'}
                  </span>
                </div>

                {doc.processingStatus === 'error' && doc.errorMessage && (
                  <p className="text-xs text-red-600">{doc.errorMessage}</p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => onViewDocument(doc)}>
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </Button>
                  {doc.processingStatus === 'ready' && (
                    <Button size="sm" variant="outline" onClick={() => onAskAboutDocument(doc)}>
                      <MessageSquare className="h-3.5 w-3.5" />
                      Ask AI
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRenamingDoc(doc);
                      setRenameValue(doc.fileName);
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => setDeletingDoc(doc)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rename Dialog */}
      <Dialog open={Boolean(renamingDoc)} onOpenChange={(o) => !o && setRenamingDoc(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Document</DialogTitle>
            <DialogDescription>
              Update the display name for this file in your document library.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmRename} className="space-y-4">
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              maxLength={200}
              required
              autoFocus
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenamingDoc(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={renameSaving}>
                {renameSaving ? 'Saving...' : 'Save Name'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deletingDoc)} onOpenChange={(o) => !o && setDeletingDoc(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Document</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete{' '}
              <span className="font-medium text-slate-900">{deletingDoc?.fileName}</span> and all
              of its indexed vector chunks? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeletingDoc(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteLoading}
              onClick={handleConfirmDelete}
            >
              {deleteLoading ? 'Deleting...' : 'Delete Permanently'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
