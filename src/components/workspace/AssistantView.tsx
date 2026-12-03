import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  FileText,
  Loader2,
  MessageSquare,
  PanelLeft,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import { Checkbox } from '@/src/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  askDocumentAssistant,
  createConversation,
  deleteConversationAndMessages,
  renameConversation,
  subscribeConversationMessages,
  updateConversationDocuments,
} from '@/src/services/documindStore';
import type {
  ChatMessage,
  Citation,
  Conversation,
  DocuDocument,
  Workspace,
} from '@/src/types/documind';

const SUGGESTED_QUESTIONS = [
  'Summarize the key points across the selected documents.',
  'What obligations, risks, or deadlines appear in these files?',
  'Compare key terms or figures across the selected documents.',
  'Extract all named parties, dates, and financial amounts.',
];

interface AssistantViewProps {
  documents: DocuDocument[];
  workspaces: Workspace[];
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
  onInspectCitation: (citation: Citation) => void;
  onNavigateToDocuments: () => void;
}

export function AssistantView({
  documents,
  workspaces,
  conversations,
  activeConversationId,
  onSelectConversation,
  onInspectCitation,
  onNavigateToDocuments,
}: AssistantViewProps) {
  const { user } = useAuth();
  const readyDocuments = documents.filter((d) => d.processingStatus === 'ready');
  const workspaceMap = new Map(workspaces.map((w) => [w.id, w.name]));

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0] ?? null;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [renamingConv, setRenamingConv] = useState<Conversation | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [deletingConv, setDeletingConv] = useState<Conversation | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeConversation || !user) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    const unsub = subscribeConversationMessages(activeConversation.id, user.uid, (items) => {
      setMessages(items);
      setLoadingMessages(false);
    });
    return () => unsub();
  }, [activeConversation?.id, user?.uid]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleNewConversation = async () => {
    if (!user) return;
    setChatError(null);
    try {
      const id = await createConversation(user.uid, 'New Conversation', []);
      onSelectConversation(id);
      setSidebarOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create conversation.');
    }
  };

  const handleSend = async (questionOverride?: string) => {
    if (!user || sending) return;
    const text = (questionOverride ?? inputText).trim();
    if (!text) return;

    setChatError(null);
    setLastFailedQuestion(null);
    if (!questionOverride) {
      setInputText('');
    }
    setSending(true);

    try {
      let targetConv = activeConversation;
      if (!targetConv) {
        const newId = await createConversation(
          user.uid,
          text.slice(0, 64) + (text.length > 64 ? '...' : ''),
          []
        );
        onSelectConversation(newId);
        targetConv = {
          id: newId,
          userId: user.uid,
          title: text.slice(0, 64),
          documentIds: [],
          messageCount: 0,
          createdAt: activeConversation?.createdAt as Conversation['createdAt'],
          updatedAt: activeConversation?.updatedAt as Conversation['updatedAt'],
        };
      }

      await askDocumentAssistant({
        user,
        conversation: targetConv,
        question: text,
        history: messages,
        documents,
        selectedDocumentIds: targetConv.documentIds ?? [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate assistant response.';
      setChatError(msg);
      setLastFailedQuestion(text);
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  const toggleDocumentScope = async (docId: string) => {
    if (!activeConversation) return;
    const current = activeConversation.documentIds ?? [];
    const next = current.includes(docId)
      ? current.filter((id) => id !== docId)
      : [...current, docId];
    try {
      await updateConversationDocuments(activeConversation.id, next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update document scope.');
    }
  };

  const selectAllDocuments = async () => {
    if (!activeConversation) return;
    try {
      await updateConversationDocuments(
        activeConversation.id,
        readyDocuments.map((d) => d.id)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to select documents.');
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingConv || !renameTitle.trim()) return;
    try {
      await renameConversation(renamingConv.id, renameTitle);
      setRenamingConv(null);
      toast.success('Conversation renamed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename conversation.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingConv || !user) return;
    try {
      await deleteConversationAndMessages(deletingConv.id, user.uid);
      if (activeConversation?.id === deletingConv.id) {
        onSelectConversation(null);
      }
      setDeletingConv(null);
      toast.success('Conversation deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const scopedIds = activeConversation?.documentIds ?? [];
  const validScopedCount = scopedIds.filter((id) => readyDocuments.some((d) => d.id === id)).length;
  const scopeLabel =
    validScopedCount === 0
      ? `Multi-Doc Scope: All ${readyDocuments.length} indexed documents`
      : `Multi-Doc Scope: ${validScopedCount} of ${readyDocuments.length} documents selected`;

  return (
    <div className="h-[calc(100vh-8.5rem)] min-h-[540px] rounded-xl border border-slate-200 bg-white overflow-hidden flex relative">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Conversation & Multi-Document Scope Sidebar */}
      <aside
        className={`w-76 border-r border-slate-200 bg-slate-50/70 flex flex-col shrink-0 z-40 transition-transform duration-150 ${
          sidebarOpen
            ? 'fixed inset-y-0 left-0 bg-white shadow-xl lg:static lg:shadow-none'
            : 'hidden lg:flex'
        }`}
      >
        <div className="p-4 border-b border-slate-200">
          <Button onClick={handleNewConversation} variant="primary" className="w-full">
            <Plus className="h-4 w-4" />
            New Conversation
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-6">
          {/* Threads List */}
          <div>
            <p className="px-2 pb-2 text-xs font-medium text-slate-500">Conversations</p>
            {conversations.length === 0 ? (
              <p className="px-2 text-xs text-slate-400">
                No conversations yet. Ask a question to begin.
              </p>
            ) : (
              <div className="space-y-1">
                {conversations.map((conv) => {
                  const isActive = activeConversation?.id === conv.id;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        isActive
                          ? 'bg-white border border-slate-200 text-slate-900 font-medium shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100/80 border border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          setSidebarOpen(false);
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{conv.title}</span>
                      </button>
                      <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shrink-0 ml-1">
                        <button
                          type="button"
                          aria-label={`Rename ${conv.title}`}
                          onClick={() => {
                            setRenamingConv(conv);
                            setRenameTitle(conv.title);
                          }}
                          className="p-1 rounded hover:bg-slate-200/70 text-slate-500 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${conv.title}`}
                          onClick={() => setDeletingConv(conv)}
                          className="p-1 rounded hover:bg-red-100 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Multi-Document Scope Filter */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between px-2 pb-2 gap-2">
              <p className="text-xs font-medium text-slate-500">Multi-Document Scope</p>
              {activeConversation && readyDocuments.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void selectAllDocuments()}
                    className="text-[11px] text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    Select all
                  </button>
                  {scopedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void updateConversationDocuments(activeConversation.id, [])}
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {readyDocuments.length === 0 ? (
              <div className="px-2 text-xs text-slate-500 space-y-2">
                <p>No ready documents indexed yet.</p>
                <button
                  type="button"
                  onClick={onNavigateToDocuments}
                  className="font-medium text-blue-600 hover:underline cursor-pointer"
                >
                  Upload documents →
                </button>
              </div>
            ) : (
              <div className="space-y-1 px-1">
                <p className="px-1 pb-1 text-[11px] text-slate-400">
                  {validScopedCount === 0
                    ? 'Querying all ready documents. Check specific files to focus multi-doc retrieval:'
                    : `Retrieving balanced passages across ${validScopedCount} selected file${
                        validScopedCount === 1 ? '' : 's'
                      }:`}
                </p>
                {readyDocuments.map((doc) => {
                  const checked = scopedIds.includes(doc.id);
                  const wsLabel =
                    doc.workspaceId && doc.workspaceId !== 'personal'
                      ? workspaceMap.get(doc.workspaceId) ?? 'Shared'
                      : 'Personal';
                  return (
                    <label
                      key={doc.id}
                      className="flex items-start gap-2.5 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={!activeConversation}
                        onCheckedChange={() => void toggleDocumentScope(doc.id)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <span className="block truncate font-medium text-slate-800">
                          {doc.fileName}
                        </span>
                        <span className="block text-[10px] text-slate-400 truncate">
                          {wsLabel} · {doc.category ?? 'General'}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Chat Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Toggle conversations sidebar"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
                {activeConversation?.title || 'AI Multi-Document Assistant'}
              </h2>
              <p className="text-xs text-slate-500 truncate">{scopeLabel}</p>
            </div>
          </div>

          <Button size="sm" variant="outline" onClick={handleNewConversation}>
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </Button>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loadingMessages ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>Loading conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-10 space-y-6">
              <div className="text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <BookOpen className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                  Ask across one or multiple documents
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  {readyDocuments.length === 0
                    ? 'Upload a PDF, TXT, or scanned image in My Documents first, then return here to ask cited questions.'
                    : 'Answers are synthesized across your selected document collection with clickable source file and page citations.'}
                </p>
              </div>

              {readyDocuments.length === 0 ? (
                <div className="flex justify-center">
                  <Button variant="primary" onClick={onNavigateToDocuments}>
                    Upload Your First Document
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-slate-500 text-center">
                    Suggested multi-document prompts
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={sending}
                        onClick={() => void handleSend(q)}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#0F172A] text-white'
                        : 'border border-slate-200 bg-slate-50/60 text-slate-800'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* Source Citation Cards */}
                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 w-full max-w-[88%] space-y-2">
                      <p className="text-[11px] font-medium text-slate-500">
                        Source citations ({msg.citations.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.citations.map((cit, idx) => (
                          <button
                            key={`${msg.id}_cit_${idx}`}
                            type="button"
                            onClick={() => onInspectCitation(cit)}
                            className="text-left rounded-lg border border-blue-200/80 bg-blue-50/35 hover:bg-blue-50/80 p-3 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#1E3A8A]">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{cit.fileName}</span>
                              </span>
                              <span className="font-mono tabular-nums shrink-0">
                                Page {cit.pageNumber}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                              &ldquo;{cit.quote}&rdquo;
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-start">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 flex items-center gap-2.5">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <span>Retrieving document passages and verifying citations...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error Banner */}
        {chatError && (
          <div className="mx-5 mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-red-700">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="truncate">{chatError}</span>
            </div>
            {lastFailedQuestion && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleSend(lastFailedQuestion)}
                className="h-7 text-xs shrink-0"
              >
                Retry
              </Button>
            )}
          </div>
        )}

        {/* Chat Input Bar */}
        <div className="p-4 border-t border-slate-200 bg-white">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="max-w-3xl mx-auto flex items-end gap-2.5"
          >
            <Textarea
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                readyDocuments.length === 0
                  ? 'Upload a document first to ask questions...'
                  : 'Ask a question across your selected documents...'
              }
              disabled={sending}
              className="min-h-[44px] max-h-36 resize-none py-2.5"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={sending || !inputText.trim()}
              className="h-11 px-4"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </div>
      </div>

      {/* Rename Conversation Dialog */}
      <Dialog open={Boolean(renamingConv)} onOpenChange={(o) => !o && setRenamingConv(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Conversation</DialogTitle>
            <DialogDescription>Give this conversation thread a clear title.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <Input
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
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

      {/* Delete Conversation Dialog */}
      <Dialog open={Boolean(deletingConv)} onOpenChange={(o) => !o && setDeletingConv(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Conversation</DialogTitle>
            <DialogDescription>
              Delete &ldquo;{deletingConv?.title}&rdquo; and all of its messages? This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeletingConv(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleDeleteConfirm}>
              Delete Conversation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
