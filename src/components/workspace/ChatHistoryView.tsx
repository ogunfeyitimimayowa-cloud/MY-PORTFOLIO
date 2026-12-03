import React, { useState } from 'react';
import {
  ArrowRight,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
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
import { formatDate, formatRelativeTime } from '@/src/lib/utils';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  deleteConversationAndMessages,
  renameConversation,
} from '@/src/services/documindStore';
import type { Conversation } from '@/src/types/documind';

interface ChatHistoryViewProps {
  conversations: Conversation[];
  onOpenConversation: (conversationId: string) => void;
  onCreateConversation: () => void;
}

export function ChatHistoryView({
  conversations,
  onOpenConversation,
  onCreateConversation,
}: ChatHistoryViewProps) {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingConv, setRenamingConv] = useState<Conversation | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deletingConv, setDeletingConv] = useState<Conversation | null>(null);

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingConv || !renameValue.trim()) return;
    try {
      await renameConversation(renamingConv.id, renameValue);
      toast.success('Conversation renamed.');
      setRenamingConv(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename conversation.');
    }
  };

  const handleDelete = async () => {
    if (!deletingConv || !user) return;
    try {
      await deleteConversationAndMessages(deletingConv.id, user.uid);
      toast.success('Conversation deleted.');
      setDeletingConv(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Chat History
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {conversations.length} saved conversation{conversations.length === 1 ? '' : 's'}
          </p>
        </div>

        <Button variant="primary" onClick={onCreateConversation}>
          <Plus className="h-4 w-4" />
          New Conversation
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <Input
          type="search"
          placeholder="Search conversations by title..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {conversations.length === 0 ? 'No conversations yet' : 'No matching conversations'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {conversations.length === 0
              ? 'Start a new conversation with the AI Assistant to analyze your documents.'
              : 'Try a different search term.'}
          </p>
          {conversations.length === 0 && (
            <div className="mt-5">
              <Button variant="primary" onClick={onCreateConversation}>
                Start First Conversation
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {filtered.map((conv) => (
            <div
              key={conv.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenConversation(conv.id)}
                  className="font-display text-base font-semibold text-slate-900 hover:text-blue-600 truncate block text-left cursor-pointer"
                >
                  {conv.title}
                </button>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                  <span>{conv.messageCount} messages</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {conv.documentIds.length === 0
                      ? 'All ready documents'
                      : `${conv.documentIds.length} scoped file${conv.documentIds.length === 1 ? '' : 's'}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatRelativeTime(conv.updatedAt ?? conv.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Created {formatDate(conv.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button size="sm" variant="outline" onClick={() => onOpenConversation(conv.id)}>
                  Open
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Rename ${conv.title}`}
                  onClick={() => {
                    setRenamingConv(conv);
                    setRenameValue(conv.title);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${conv.title}`}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  onClick={() => setDeletingConv(conv)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={Boolean(renamingConv)} onOpenChange={(o) => !o && setRenamingConv(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Conversation</DialogTitle>
            <DialogDescription>Update the title for this chat thread.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRename} className="space-y-4">
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              maxLength={160}
              required
              autoFocus
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenamingConv(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Title
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deletingConv)} onOpenChange={(o) => !o && setDeletingConv(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Conversation</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{deletingConv?.title}&rdquo; and all of its
              messages?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeletingConv(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete}>
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
