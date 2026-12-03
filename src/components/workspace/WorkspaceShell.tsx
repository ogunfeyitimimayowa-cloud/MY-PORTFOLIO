import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  FileText,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  createConversation,
  subscribeUserConversations,
  subscribeUserDocuments,
} from '@/src/services/documindStore';
import { OverviewView } from '@/src/components/workspace/OverviewView';
import { DocumentsView } from '@/src/components/workspace/DocumentsView';
import { AssistantView } from '@/src/components/workspace/AssistantView';
import { ChatHistoryView } from '@/src/components/workspace/ChatHistoryView';
import { UsageView } from '@/src/components/workspace/UsageView';
import { SettingsView } from '@/src/components/workspace/SettingsView';
import { DocumentViewerModal } from '@/src/components/workspace/DocumentViewerModal';
import type {
  Citation,
  Conversation,
  DocuDocument,
  WorkspaceTab,
} from '@/src/types/documind';

interface WorkspaceShellProps {
  onGoHome: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'documents', label: 'My Documents', icon: FileText },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'history', label: 'Chat History', icon: History },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function WorkspaceShell({ onGoHome }: WorkspaceShellProps) {
  const { user, profile, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [documents, setDocuments] = useState<DocuDocument[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const [viewerDoc, setViewerDoc] = useState<DocuDocument | null>(null);
  const [viewerHighlightPage, setViewerHighlightPage] = useState<number | null>(null);
  const [viewerHighlightQuote, setViewerHighlightQuote] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { aiConfigured?: boolean }) => {
        setAiConfigured(Boolean(data.aiConfigured));
      })
      .catch(() => {
        setAiConfigured(null);
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubDocs = subscribeUserDocuments(user.uid, setDocuments);
    const unsubConvs = subscribeUserConversations(user.uid, setConversations);
    return () => {
      unsubDocs();
      unsubConvs();
    };
  }, [user?.uid]);

  const handleOpenDocument = (doc: DocuDocument) => {
    setViewerHighlightPage(null);
    setViewerHighlightQuote(null);
    setViewerDoc(doc);
  };

  const handleInspectCitation = (citation: Citation) => {
    const matchedDoc = documents.find((d) => d.id === citation.documentId) ?? null;
    if (!matchedDoc) {
      toast.error('The referenced document is no longer in your library.');
      return;
    }
    setViewerHighlightPage(citation.pageNumber);
    setViewerHighlightQuote(citation.quote);
    setViewerDoc(matchedDoc);
  };

  const handleStartNewChat = async (scopedDocId?: string, title?: string) => {
    if (!user) return;
    try {
      const id = await createConversation(
        user.uid,
        title || 'New Conversation',
        scopedDocId ? [scopedDocId] : []
      );
      setActiveConversationId(id);
      setActiveTab('assistant');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start conversation.');
    }
  };

  const currentTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex">
      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between z-50 transition-transform duration-150 ${
          mobileNavOpen
            ? 'fixed inset-y-0 left-0 translate-x-0 shadow-xl lg:static lg:shadow-none'
            : 'fixed inset-y-0 left-0 -translate-x-full lg:translate-x-0 lg:static'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onGoHome}
              className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap cursor-pointer"
            >
              DocuMind AI
            </button>
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label="Workspace navigation" className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-400'}`} />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-slate-200 space-y-1">
          <button
            type="button"
            onClick={onGoHome}
            className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Back to Homepage</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Workspace Top Header */}
        <header className="h-16 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open workspace menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">{currentTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 truncate max-w-[200px]">
              {profile?.fullName || user.email}
            </span>
            {activeTab !== 'documents' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setActiveTab('documents')}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload
              </Button>
            )}
          </div>
        </header>

        {/* Configuration Notice if AI key is missing on server */}
        {aiConfigured === false && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 flex items-start gap-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">AI service configuration required:</span>{' '}
              <code>GEMINI_API_KEY</code> is not set on the server. Add your API key in{' '}
              <strong>Settings &gt; Secrets</strong> to enable document embedding and AI Q&amp;A.
            </div>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              profile={profile}
              documents={documents}
              conversations={conversations}
              onNavigate={setActiveTab}
              onTriggerUpload={() => setActiveTab('documents')}
              onViewDocument={handleOpenDocument}
              onOpenConversation={(id) => {
                setActiveConversationId(id);
                setActiveTab('assistant');
              }}
              onStartNewChat={() => void handleStartNewChat()}
            />
          )}

          {activeTab === 'documents' && (
            <DocumentsView
              documents={documents}
              onViewDocument={handleOpenDocument}
              onAskAboutDocument={(doc) =>
                void handleStartNewChat(doc.id, `Questions about ${doc.fileName}`)
              }
            />
          )}

          {activeTab === 'assistant' && (
            <AssistantView
              documents={documents}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={setActiveConversationId}
              onInspectCitation={handleInspectCitation}
              onNavigateToDocuments={() => setActiveTab('documents')}
            />
          )}

          {activeTab === 'history' && (
            <ChatHistoryView
              conversations={conversations}
              onOpenConversation={(id) => {
                setActiveConversationId(id);
                setActiveTab('assistant');
              }}
              onCreateConversation={() => void handleStartNewChat()}
            />
          )}

          {activeTab === 'usage' && (
            <UsageView
              profile={profile}
              documents={documents}
              conversations={conversations}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'settings' && <SettingsView documents={documents} />}
        </main>
      </div>

      {/* Global Document Viewer Modal */}
      <DocumentViewerModal
        document={viewerDoc}
        uid={user.uid}
        highlightPage={viewerHighlightPage}
        highlightQuote={viewerHighlightQuote}
        onClose={() => setViewerDoc(null)}
      />
    </div>
  );
}
