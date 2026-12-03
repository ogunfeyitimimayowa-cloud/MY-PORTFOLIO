import React from 'react';
import {
  ArrowUpRight,
  FileDiff,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  MessageSquare,
  Plus,
  Table2,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { formatBytes, formatDate, formatRelativeTime } from '@/src/lib/utils';
import type {
  BillingStatusResponse,
  Conversation,
  DocuDocument,
  UserProfile,
  Workspace,
  WorkspaceTab,
} from '@/src/types/documind';

interface OverviewViewProps {
  profile: UserProfile | null;
  documents: DocuDocument[];
  conversations: Conversation[];
  workspaces: Workspace[];
  billingStatus: BillingStatusResponse | null;
  onNavigate: (tab: WorkspaceTab) => void;
  onTriggerUpload: () => void;
  onViewDocument: (doc: DocuDocument) => void;
  onOpenConversation: (conversationId: string) => void;
  onStartNewChat: () => void;
}

export function OverviewView({
  profile,
  documents,
  conversations,
  workspaces,
  billingStatus,
  onNavigate,
  onTriggerUpload,
  onViewDocument,
  onOpenConversation,
  onStartNewChat,
}: OverviewViewProps) {
  const readyDocs = documents.filter((d) => d.processingStatus === 'ready');
  const totalBytes = documents.reduce((sum, d) => sum + (d.fileSize || 0), 0);
  const docLimit = billingStatus?.plan.maxDocuments ?? profile?.documentLimit ?? 25;
  const storageLimit =
    billingStatus?.plan.maxStorageBytes ?? profile?.storageLimitBytes ?? 25 * 1024 * 1024;
  const storagePct = Math.min(100, Math.round((totalBytes / storageLimit) * 100));

  const recentDocs = documents.slice(0, 5);

  const activityItems = [
    ...documents.slice(0, 5).map((doc) => ({
      id: `doc_${doc.id}`,
      kind: 'document' as const,
      title: doc.fileName,
      subtitle:
        doc.processingStatus === 'ready'
          ? `Indexed ${doc.chunkCount} chunks · ${doc.pageCount} pages${doc.ocrApplied ? ' (OCR)' : ''}`
          : doc.processingStatus === 'error'
          ? 'Processing failed'
          : 'Processing document',
      timestamp: doc.createdAt,
      action: () => onViewDocument(doc),
    })),
    ...conversations.slice(0, 5).map((conv) => ({
      id: `conv_${conv.id}`,
      kind: 'conversation' as const,
      title: conv.title,
      subtitle: `${conv.messageCount} messages`,
      timestamp: conv.updatedAt ?? conv.createdAt,
      action: () => onOpenConversation(conv.id),
    })),
  ]
    .sort((a, b) => {
      const ta = a.timestamp && typeof a.timestamp.toMillis === 'function' ? a.timestamp.toMillis() : 0;
      const tb = b.timestamp && typeof b.timestamp.toMillis === 'function' ? b.timestamp.toMillis() : 0;
      return tb - ta;
    })
    .slice(0, 6);

  const quickTools: Array<{
    tab: WorkspaceTab;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      tab: 'search',
      title: 'Semantic Search',
      desc: 'Find passages by meaning across all files',
      icon: FileSearch,
    },
    {
      tab: 'compare',
      title: 'Compare Docs',
      desc: 'Detect diffs, missing items & conflicts',
      icon: FileDiff,
    },
    {
      tab: 'extractions',
      title: 'Data Extraction',
      desc: 'Pull dates, amounts & entities to CSV',
      icon: Table2,
    },
    {
      tab: 'reports',
      title: 'AI Reports',
      desc: 'Generate PDF, DOCX & CSV briefs',
      icon: FileSpreadsheet,
    },
    {
      tab: 'workspaces',
      title: 'Workspaces',
      desc: `${workspaces.length} active team knowledge bases`,
      icon: FolderKanban,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome / Quick Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Welcome back, {profile?.fullName?.split(' ')[0] || 'there'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Analyze documents, compare revisions, extract structured tables, and collaborate across
            workspaces.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" onClick={onStartNewChat}>
            <Plus className="h-4 w-4" />
            New Conversation
          </Button>
          <Button variant="primary" onClick={onTriggerUpload}>
            <Upload className="h-4 w-4" />
            Quick Upload
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Accessible Documents</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0F172A] tabular-nums">
            {documents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {readyDocs.length} indexed and searchable
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Conversations</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0F172A] tabular-nums">
            {conversations.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Multi-document Q&amp;A threads</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Plan Tier &amp; Quota</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0F172A] tabular-nums">
            {billingStatus?.plan.name ?? 'Free'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {documents.length} / {docLimit} documents
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Storage Usage</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0F172A] tabular-nums">
            {formatBytes(totalBytes)}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full"
                style={{ width: `${storagePct}%` }}
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {storagePct}% of {formatBytes(storageLimit)}
            </span>
          </div>
        </div>
      </div>

      {/* Intelligence Suite Quick Launch */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {quickTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.tab}
              type="button"
              onClick={() => onNavigate(tool.tab)}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-blue-300 transition-colors cursor-pointer"
            >
              <Icon className="h-4 w-4 text-blue-600" />
              <p className="mt-2.5 font-display text-sm font-semibold text-[#0F172A]">
                {tool.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 leading-snug">{tool.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Empty State Banner for New Users */}
      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            Upload your first document to get started
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Add a PDF, TXT, or scanned image such as a contract, invoice, or research paper.
            DocuMind AI will extract text (using OCR when scanned), index vectors, and unlock Q&amp;A,
            comparisons, structured tables, and executive reports.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="primary" onClick={onTriggerUpload}>
              <Upload className="h-4 w-4" />
              Upload Document
            </Button>
            <Button variant="outline" onClick={() => onNavigate('documents')}>
              Go to My Documents
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Recent Documents */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Documents
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer flex items-center gap-1"
              >
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {recentDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onViewDocument(doc)}
                        className="text-sm font-medium text-slate-900 hover:text-blue-600 truncate block text-left cursor-pointer"
                      >
                        {doc.fileName}
                      </button>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {doc.category ?? 'General'} · {doc.fileType.toUpperCase()} ·{' '}
                        {formatBytes(doc.fileSize)} · {formatDate(doc.createdAt)}
                      </div>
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
                      ? 'Failed'
                      : 'Processing'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer flex items-center gap-1"
              >
                Chat history
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {activityItems.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No recent activity yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activityItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.action}
                    className="w-full px-6 py-3.5 flex items-start gap-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    {item.kind === 'document' ? (
                      <FileText className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                    ) : (
                      <MessageSquare className="h-4 w-4 text-[#4F46E5] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {item.subtitle} · {formatRelativeTime(item.timestamp)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
