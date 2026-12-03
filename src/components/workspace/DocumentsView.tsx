import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  FolderKanban,
  Loader2,
  MessageSquare,
  Pencil,
  ScanText,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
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
  updateDocumentOrganization,
  uploadAndIndexDocument,
} from '@/src/services/documindStore';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  DOCUMENT_CATEGORIES,
  type DocuDocument,
  type DocumentCategory,
  type PlanDefinition,
  type Workspace,
} from '@/src/types/documind';

interface DocumentsViewProps {
  documents: DocuDocument[];
  workspaces: Workspace[];
  activePlan?: PlanDefinition | null;
  onViewDocument: (doc: DocuDocument) => void;
  onAskAboutDocuments: (docs: DocuDocument[]) => void;
}

interface UploadItemState {
  name: string;
  stage: 'uploading' | 'extracting' | 'ocr' | 'indexing' | 'error';
  error?: string;
}

export function DocumentsView({
  documents,
  workspaces,
  activePlan,
  onViewDocument,
  onAskAboutDocuments,
}: DocumentsViewProps) {
  const { user, profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'processing' | 'error'>('all');
  const [workspaceFilter, setWorkspaceFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [uploadWorkspaceId, setUploadWorkspaceId] = useState<string>('personal');
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('General');
  const [forceOcr, setForceOcr] = useState(false);

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadItemState[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [editingDoc, setEditingDoc] = useState<DocuDocument | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<DocumentCategory>('General');
  const [editWorkspaceId, setEditWorkspaceId] = useState<string>('personal');
  const [editSaving, setEditSaving] = useState(false);

  const [deletingDoc, setDeletingDoc] = useState<DocuDocument | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const writableWorkspaces = workspaces.filter((ws) => {
    if (!user) return false;
    const role = ws.memberRoles?.[user.uid];
    return ws.ownerId === user.uid || role === 'owner' || role === 'editor';
  });

  const workspaceMap = new Map(workspaces.map((w) => [w.id, w]));

  const ownDocuments = documents.filter((d) => d.userId === user?.uid);
  const totalBytesUsed = ownDocuments.reduce((acc, d) => acc + (d.fileSize || 0), 0);
  const documentLimit = activePlan?.maxDocuments ?? profile?.documentLimit ?? 25;
  const storageLimitBytes =
    activePlan?.maxStorageBytes ?? profile?.storageLimitBytes ?? 25 * 1024 * 1024;

  const canModifyDocument = (doc: DocuDocument): boolean => {
    if (!user) return false;
    if (doc.userId === user.uid) return true;
    const ws = doc.workspaceId ? workspaceMap.get(doc.workspaceId) : undefined;
    if (!ws) return false;
    const role = ws.memberRoles?.[user.uid];
    return ws.ownerId === user.uid || role === 'owner' || role === 'editor';
  };

  const getAuthorizedUidsForWorkspace = (wsId: string): string[] => {
    if (!user) return [];
    if (wsId === 'personal') return [user.uid];
    const ws = workspaceMap.get(wsId);
    if (!ws) return [user.uid];
    return Array.from(new Set([user.uid, ws.ownerId, ...ws.memberIds]));
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !user) return;
    setUploadError(null);

    const files = Array.from(fileList);
    let runningDocCount = ownDocuments.length;
    let runningBytes = totalBytesUsed;
    const authorizedUids = getAuthorizedUidsForWorkspace(uploadWorkspaceId);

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
          workspaceId: uploadWorkspaceId,
          category: uploadCategory,
          authorizedUids,
          forceOcr,
          onStageChange: (stage) => {
            setUploadQueue((prev) =>
              prev.map((item) => (item.name === file.name ? { ...item, stage } : item))
            );
          },
        });
        runningDocCount += 1;
        runningBytes += file.size;
        setUploadQueue((prev) => prev.filter((item) => item.name !== file.name));
        toast.success(`"${file.name}" indexed and ready.`);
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
    const matchesWorkspace =
      workspaceFilter === 'all' || (doc.workspaceId ?? 'personal') === workspaceFilter;
    const matchesCategory =
      categoryFilter === 'all' || (doc.category ?? 'General') === categoryFilter;
    return matchesSearch && matchesStatus && matchesWorkspace && matchesCategory;
  });

  const readySelectedDocs = documents.filter(
    (d) => selectedDocIds.includes(d.id) && d.processingStatus === 'ready'
  );

  const toggleDocSelect = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || !editName.trim() || !user) return;
    setEditSaving(true);
    try {
      const authorizedUids = getAuthorizedUidsForWorkspace(editWorkspaceId);
      await updateDocumentOrganization({
        document: editingDoc,
        uid: user.uid,
        fileName: editName,
        category: editCategory,
        workspaceId: editWorkspaceId,
        authorizedUids,
      });
      toast.success('Document details updated.');
      setEditingDoc(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update document.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc || !user) return;
    setDeleteLoading(true);
    try {
      await deleteDocumentAndChunks(deletingDoc.id, user.uid);
      setSelectedDocIds((prev) => prev.filter((id) => id !== deletingDoc.id));
      toast.success(`Deleted "${deletingDoc.fileName}".`);
      setDeletingDoc(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const getWorkspaceLabel = (wsId?: string) => {
    if (!wsId || wsId === 'personal') return 'Personal';
    return workspaceMap.get(wsId)?.name ?? 'Shared Workspace';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            My Documents
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {ownDocuments.length} of {documentLimit} owned documents · {formatBytes(totalBytesUsed)}{' '}
            of {formatBytes(storageLimitBytes)}
            {documents.length > ownDocuments.length &&
              ` · ${documents.length - ownDocuments.length} shared with you`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {readySelectedDocs.length > 0 && (
            <Button
              variant="outline"
              onClick={() => onAskAboutDocuments(readySelectedDocs)}
            >
              <MessageSquare className="h-4 w-4 text-blue-600" />
              Chat with Selected ({readySelectedDocs.length})
            </Button>
          )}
          <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            Upload Document
          </Button>
        </div>
      </div>

      {/* Upload Configuration & Drag Zone */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="upload-workspace" className="text-xs font-medium text-slate-700">
              Target Workspace
            </label>
            <select
              id="upload-workspace"
              value={uploadWorkspaceId}
              onChange={(e) => setUploadWorkspaceId(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="personal">Personal Library (Private)</option>
              {writableWorkspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.category})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="upload-category" className="text-xs font-medium text-slate-700">
              Document Category
            </label>
            <select
              id="upload-category"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
              className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end pb-1.5">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <Checkbox
                checked={forceOcr}
                onCheckedChange={(v) => setForceOcr(Boolean(v))}
              />
              <span className="flex items-center gap-1.5">
                <ScanText className="h-3.5 w-3.5 text-blue-600" />
                Force OCR on PDFs (for scanned pages)
              </span>
            </label>
          </div>
        </div>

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
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragging
              ? 'border-blue-500 bg-blue-50/50'
              : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-900">
            Drag and drop PDF, TXT, or scanned image files here, or{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-blue-600 hover:underline cursor-pointer"
            >
              browse your device
            </button>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Supported: .pdf (with automatic scanned-PDF OCR), .txt, .png, .jpg, .webp · Max{' '}
            {formatBytes(MAX_SINGLE_FILE_BYTES)} per file
          </p>
        </div>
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
                  : item.stage === 'ocr'
                  ? 'Running Vision OCR & embedding...'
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

      {/* Search, Workspace, Category & Status Filters */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              type="search"
              placeholder="Filter by file name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <select
            aria-label="Filter by workspace"
            value={workspaceFilter}
            onChange={(e) => setWorkspaceFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="all">All Workspaces</option>
            <option value="personal">Personal</option>
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="all">All Categories</option>
            {DOCUMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start lg:self-auto">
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
              ? 'Upload a PDF, TXT, or scanned image above to build your searchable knowledge base.'
              : 'Try adjusting your search term or filters.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-2 w-10">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="py-3 px-4">Document Name</th>
                  <th className="py-3 px-4">Workspace / Category</th>
                  <th className="py-3 px-3">Method</th>
                  <th className="py-3 px-3 text-right">Size</th>
                  <th className="py-3 px-3 text-right">Pages</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDocs.map((doc) => {
                  const editable = canModifyDocument(doc);
                  const isSelected = selectedDocIds.includes(doc.id);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pl-5 pr-2">
                        <Checkbox
                          aria-label={`Select ${doc.fileName}`}
                          disabled={doc.processingStatus !== 'ready'}
                          checked={isSelected}
                          onCheckedChange={() => toggleDocSelect(doc.id)}
                        />
                      </td>
                      <td className="py-3.5 px-4 max-w-[240px]">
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
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-xs text-slate-700">
                          <FolderKanban className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[140px]">
                            {getWorkspaceLabel(doc.workspaceId)}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {doc.category ?? 'General'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600">
                        <div>{doc.fileType.toUpperCase()}</div>
                        <div className="text-[11px] text-slate-400">
                          {doc.ocrApplied || doc.processingMethod === 'ocr' ? 'OCR' : 'Text'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                        {formatBytes(doc.fileSize)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-600 tabular-nums">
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
                            {doc.ocrApplied ? 'OCR' : 'Processing'}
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
                              onClick={() => onAskAboutDocuments([doc])}
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Ask
                            </Button>
                          )}
                          {editable && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Edit ${doc.fileName}`}
                                onClick={() => {
                                  setEditingDoc(doc);
                                  setEditName(doc.fileName);
                                  setEditCategory(doc.category ?? 'General');
                                  setEditWorkspaceId(doc.workspaceId ?? 'personal');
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
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <div className="md:hidden divide-y divide-slate-200">
            {filteredDocs.map((doc) => {
              const editable = canModifyDocument(doc);
              const isSelected = selectedDocIds.includes(doc.id);
              return (
                <div key={doc.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Checkbox
                        aria-label={`Select ${doc.fileName}`}
                        disabled={doc.processingStatus !== 'ready'}
                        checked={isSelected}
                        onCheckedChange={() => toggleDocSelect(doc.id)}
                        className="mt-1"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onViewDocument(doc)}
                          className="text-sm font-semibold text-slate-900 truncate block text-left"
                        >
                          {doc.fileName}
                        </button>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          {getWorkspaceLabel(doc.workspaceId)} · {doc.category ?? 'General'} ·{' '}
                          {doc.fileType.toUpperCase()}
                          {doc.ocrApplied ? ' (OCR)' : ''} · {formatBytes(doc.fileSize)}
                        </p>
                      </div>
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
                      <Button size="sm" variant="outline" onClick={() => onAskAboutDocuments([doc])}>
                        <MessageSquare className="h-3.5 w-3.5" />
                        Ask AI
                      </Button>
                    )}
                    {editable && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingDoc(doc);
                            setEditName(doc.fileName);
                            setEditCategory(doc.category ?? 'General');
                            setEditWorkspaceId(doc.workspaceId ?? 'personal');
                          }}
                        >
                          Organize
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                          onClick={() => setDeletingDoc(doc)}
                        >
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit / Organize Document Dialog */}
      <Dialog open={Boolean(editingDoc)} onOpenChange={(o) => !o && setEditingDoc(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Document Details</DialogTitle>
            <DialogDescription>
              Rename this document or move it to another workspace and knowledge category.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmEdit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Document Name</label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={200}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Category</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as DocumentCategory)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Workspace</label>
              <select
                value={editWorkspaceId}
                onChange={(e) => setEditWorkspaceId(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                <option value="personal">Personal Library (Private)</option>
                {writableWorkspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.category})
                  </option>
                ))}
              </select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingDoc(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={editSaving}>
                {editSaving ? 'Saving...' : 'Save Changes'}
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
