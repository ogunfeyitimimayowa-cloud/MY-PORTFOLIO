import React from 'react';
import { formatBytes, formatDate } from '@/src/lib/utils';
import type { Conversation, DocuDocument, UserProfile, WorkspaceTab } from '@/src/types/documind';
import { Button } from '@/src/components/ui/button';

interface UsageViewProps {
  profile: UserProfile | null;
  documents: DocuDocument[];
  conversations: Conversation[];
  onNavigate: (tab: WorkspaceTab) => void;
}

export function UsageView({
  profile,
  documents,
  conversations,
  onNavigate,
}: UsageViewProps) {
  const docLimit = profile?.documentLimit ?? 25;
  const storageLimit = profile?.storageLimitBytes ?? 25 * 1024 * 1024;
  const totalBytes = documents.reduce((sum, d) => sum + (d.fileSize || 0), 0);
  const totalChunks = documents.reduce((sum, d) => sum + (d.chunkCount || 0), 0);
  const totalPages = documents.reduce((sum, d) => sum + (d.pageCount || 0), 0);
  const totalMessages = conversations.reduce((sum, c) => sum + (c.messageCount || 0), 0);

  const docPct = Math.min(100, Math.round((documents.length / docLimit) * 100));
  const storagePct = Math.min(100, Math.round((totalBytes / storageLimit) * 100));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Usage &amp; Quotas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track document count, storage consumption, and indexed vector chunks. Demo limits can be
            adjusted in Settings.
          </p>
        </div>
        <Button variant="outline" onClick={() => onNavigate('settings')}>
          Adjust Demo Limits
        </Button>
      </div>

      {/* Quota Progress Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700">Document Count Quota</span>
            <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {documents.length} / {docLimit}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${docPct >= 90 ? 'bg-red-600' : 'bg-blue-600'}`}
              style={{ width: `${docPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {docPct}% of configured workspace document limit used.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700">Storage Quota</span>
            <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatBytes(totalBytes)} / {formatBytes(storageLimit)}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${storagePct >= 90 ? 'bg-red-600' : 'bg-[#4F46E5]'}`}
              style={{ width: `${storagePct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {storagePct}% of configured storage allowance used.
          </p>
        </div>
      </div>

      {/* Index Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Indexed Vector Chunks</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalChunks}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Pages Extracted</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalPages}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Assistant Messages</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalMessages}
          </p>
        </div>
      </div>

      {/* Per-Document Usage Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Storage &amp; Index Breakdown by Document
          </h2>
        </div>

        {documents.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No documents uploaded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">File Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 text-right">Pages</th>
                  <th className="py-3 px-4 text-right">Chunks</th>
                  <th className="py-3 px-5 text-right">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {documents.map((doc) => (
                  <tr key={doc.id}>
                    <td className="py-3 px-5 font-medium text-slate-900 max-w-[260px] truncate">
                      {doc.fileName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {doc.fileType.toUpperCase()}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 tabular-nums">
                      {formatBytes(doc.fileSize)}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 tabular-nums">
                      {doc.pageCount}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 tabular-nums">
                      {doc.chunkCount}
                    </td>
                    <td className="py-3 px-5 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(doc.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
