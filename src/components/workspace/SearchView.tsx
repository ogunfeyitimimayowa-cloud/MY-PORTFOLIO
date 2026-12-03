import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  FileSearch,
  FileText,
  FolderKanban,
  Loader2,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useAuth } from '@/src/contexts/AuthContext';
import { semanticSearchDocuments } from '@/src/services/documindStore';
import {
  DOCUMENT_CATEGORIES,
  type Citation,
  type DocuDocument,
  type SemanticSearchHit,
  type Workspace,
} from '@/src/types/documind';

interface SearchViewProps {
  documents: DocuDocument[];
  workspaces: Workspace[];
  onInspectHit: (citation: Citation) => void;
  onNavigateToDocuments: () => void;
}

export function SearchView({
  documents,
  workspaces,
  onInspectHit,
  onNavigateToDocuments,
}: SearchViewProps) {
  const { user } = useAuth();
  const [queryText, setQueryText] = useState('');
  const [workspaceFilter, setWorkspaceFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<SemanticSearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);

  const readyDocs = documents.filter((d) => d.processingStatus === 'ready');
  const workspaceMap = new Map(workspaces.map((w) => [w.id, w.name]));

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !queryText.trim()) return;
    setSearching(true);
    setError(null);
    setHasSearched(true);
    try {
      const hits = await semanticSearchDocuments({
        user,
        queryText,
        documents,
        workspaceFilter,
        categoryFilter,
      });
      setResults(hits);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Semantic search failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Semantic Document Search
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Search across all accessible documents by meaning and keywords, with exact page
          references.
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSearch}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              type="search"
              placeholder="Search concepts, clauses, amounts, obligations, or topics..."
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              className="pl-10 h-11"
              maxLength={500}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={searching || !queryText.trim() || readyDocs.length === 0}
            className="h-11 px-6"
          >
            {searching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Search Library
              </>
            )}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex items-center gap-2">
            <label htmlFor="search-ws" className="text-xs font-medium text-slate-500">
              Workspace:
            </label>
            <select
              id="search-ws"
              value={workspaceFilter}
              onChange={(e) => setWorkspaceFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="all">All Workspaces</option>
              <option value="personal">Personal</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="search-cat" className="text-xs font-medium text-slate-500">
              Category:
            </label>
            <select
              id="search-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="all">All Categories</option>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-slate-400 tabular-nums ml-auto">
            {readyDocs.length} indexed document{readyDocs.length === 1 ? '' : 's'} searchable
          </span>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-center gap-2.5 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {readyDocs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileSearch className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No indexed documents available
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Upload a PDF, TXT, or scanned image in My Documents first so DocuMind AI can index
            semantic vectors for instant search.
          </p>
          <Button variant="primary" className="mt-5" onClick={onNavigateToDocuments}>
            Go to My Documents
          </Button>
        </div>
      ) : !hasSearched ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <FileSearch className="mx-auto h-8 w-8 text-blue-600/60" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            Search across your knowledge base
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-lg mx-auto">
            Enter a natural-language question, financial term, clause name, or policy topic above to
            locate matching passages ranked by semantic relevance.
          </p>
        </div>
      ) : searching ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <span>Computing query embedding and ranking document passages...</span>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No strong matches found
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Try broader terms or clear the workspace and category filters.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-medium text-slate-500 tabular-nums">
            Showing {results.length} matching passage{results.length === 1 ? '' : 's'}
          </p>
          {results.map((hit) => {
            const wsName =
              hit.workspaceId === 'personal'
                ? 'Personal'
                : workspaceMap.get(hit.workspaceId) ?? 'Shared Workspace';
            const relevancePct = Math.min(99, Math.round(hit.score * 100));
            return (
              <div
                key={hit.chunkId}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 hover:border-blue-300 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                    <span className="font-display text-sm font-semibold text-slate-900 truncate">
                      {hit.fileName}
                    </span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      Page {hit.pageNumber}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
                      {wsName} · {hit.category}
                    </span>
                    <span className="font-mono font-medium text-blue-700 tabular-nums">
                      {relevancePct}% match
                    </span>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {hit.excerpt}
                </p>

                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onInspectHit({
                        chunkId: hit.chunkId,
                        documentId: hit.documentId,
                        fileName: hit.fileName,
                        pageNumber: hit.pageNumber,
                        quote: hit.excerpt.slice(0, 220),
                        score: hit.score,
                      })
                    }
                  >
                    Open Page {hit.pageNumber}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
