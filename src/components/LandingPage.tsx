import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  FileText,
  Lock,
  Menu,
  Search,
  Shield,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/src/components/ui/accordion';

interface LandingPageProps {
  isAuthenticated: boolean;
  onStartFree: (tab?: 'signin' | 'signup') => void;
  onEnterWorkspace: () => void;
}

interface PreviewSample {
  id: string;
  fileName: string;
  fileType: 'PDF' | 'TXT';
  pages: string;
  question: string;
  answer: string;
  citationPage: number;
  citationExcerpt: string;
}

const PREVIEW_SAMPLES: PreviewSample[] = [
  {
    id: 'msa',
    fileName: 'Enterprise_MSA_2026.pdf',
    fileType: 'PDF',
    pages: '18 pages · 1.4 MB',
    question: 'What are the termination notice requirements and SLA credits?',
    answer:
      'Either party may terminate for convenience with 60 days prior written notice before a renewal term. If monthly uptime falls below 99.9%, the customer is eligible for a 10% service credit applied to the next billing cycle.',
    citationPage: 7,
    citationExcerpt:
      'Section 9.2 Termination: Either party may elect not to renew by delivering written notice at least sixty (60) calendar days prior to the end of the then-current Term.',
  },
  {
    id: 'board',
    fileName: 'Q3_Operations_Brief.pdf',
    fileType: 'PDF',
    pages: '11 pages · 840 KB',
    question: 'What key deadlines were flagged for the EU regional rollout?',
    answer:
      'Data residency migration in Frankfurt is scheduled for completion by October 15, followed by external compliance sign-off on November 4 prior to customer onboarding.',
    citationPage: 4,
    citationExcerpt:
      'Milestone Schedule: Frankfurt region cutover completes Oct 15; independent SOC 2 / ISO audit verification closes Nov 4.',
  },
  {
    id: 'policy',
    fileName: 'Data_Retention_Policy.txt',
    fileType: 'TXT',
    pages: '3 sections · 42 KB',
    question: 'How long are deleted customer documents retained?',
    answer:
      'Deleted documents and their associated vector index chunks are purged immediately from active query stores, with encrypted backup snapshots expiring automatically after 30 days.',
    citationPage: 2,
    citationExcerpt:
      'Article 4.1 Purge Guarantees: Active document records and derived embeddings are removed synchronously upon user deletion.',
  },
];

export function LandingPage({
  isAuthenticated,
  onStartFree,
  onEnterWorkspace,
}: LandingPageProps) {
  const [selectedSampleId, setSelectedSampleId] = useState<string>(PREVIEW_SAMPLES[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeSample =
    PREVIEW_SAMPLES.find((s) => s.id === selectedSampleId) ?? PREVIEW_SAMPLES[0];

  const handlePrimaryAction = () => {
    if (isAuthenticated) {
      onEnterWorkspace();
    } else {
      onStartFree('signup');
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            DocuMind AI
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#features"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#use-cases"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Use Cases
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              onClick={handlePrimaryAction}
              variant="primary"
              className="hidden md:inline-flex"
            >
              {isAuthenticated ? 'Open Workspace' : 'Start for Free'}
            </Button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
            <div className="flex flex-col space-y-2.5 text-sm font-medium text-slate-700">
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Features
              </a>
              <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                How It Works
              </a>
              <a href="#use-cases" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Use Cases
              </a>
              <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Pricing
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                FAQ
              </a>
            </div>
            <div className="pt-2 flex flex-col gap-2">
              <Button onClick={handlePrimaryAction} variant="primary" className="w-full">
                {isAuthenticated ? 'Open Workspace' : 'Start for Free'}
              </Button>
              {!isAuthenticated && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onStartFree('signin');
                  }}
                >
                  Sign In
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="border-b border-slate-200/80 bg-gradient-to-b from-slate-50/70 to-white">
          <div className="mx-auto max-w-7xl px-6 py-16 lg:py-22">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-center">
                <p className="text-sm font-medium text-[#4F46E5]">
                  Your documents. Your answers. One intelligent workspace.
                </p>
                <h1 className="mt-4 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-[#0F172A] text-balance">
                  Understand Your Documents With AI.
                </h1>
                <p className="mt-5 text-base lg:text-lg text-slate-600 leading-relaxed max-w-xl">
                  Upload your documents, ask questions and get intelligent answers grounded in your
                  own files. Every response cites the exact document and page it came from.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Button onClick={handlePrimaryAction} variant="primary" size="lg">
                    {isAuthenticated ? 'Go to Dashboard' : 'Start for Free'}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <a href="#features">Explore Features</a>
                  </Button>
                  {!isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => onStartFree('signin')}
                      className="px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Existing user? Sign in
                    </button>
                  )}
                </div>

                <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                  <span>PDF &amp; TXT indexing</span>
                  <span aria-hidden="true">·</span>
                  <span>Page-level citations</span>
                  <span aria-hidden="true">·</span>
                  <span>Per-user isolated storage</span>
                </div>
              </div>

              {/* Interactive Product Interface Preview */}
              <div className="lg:col-span-7 flex flex-col">
                <div className="flex-1 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-4 py-3">
                    <span className="text-xs font-medium text-slate-700">
                      Workspace Preview — Grounded Retrieval
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      3 sample files indexed
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 flex-1">
                    {/* Document Selector Column */}
                    <div className="sm:col-span-5 border-b sm:border-b-0 sm:border-r border-slate-200 bg-slate-50/40 p-4 space-y-2">
                      <p className="text-xs font-medium text-slate-500 px-2 pb-1">
                        Select document to inspect
                      </p>
                      {PREVIEW_SAMPLES.map((sample) => {
                        const isActive = sample.id === activeSample.id;
                        return (
                          <button
                            key={sample.id}
                            type="button"
                            onClick={() => setSelectedSampleId(sample.id)}
                            className={`w-full text-left rounded-lg px-3 py-2.5 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-white border border-blue-200 shadow-xs'
                                : 'hover:bg-slate-100/80 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <FileText
                                className={`h-4 w-4 shrink-0 ${
                                  isActive ? 'text-blue-600' : 'text-slate-400'
                                }`}
                              />
                              <span className="text-sm font-medium text-slate-900 truncate">
                                {sample.fileName}
                              </span>
                            </div>
                            <div className="mt-1 pl-6 text-xs text-slate-500 tabular-nums">
                              {sample.fileType} · {sample.pages}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Chat Preview Column */}
                    <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-4 bg-white">
                      <div className="space-y-4">
                        <div className="flex justify-end">
                          <div className="max-w-[90%] rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm text-white leading-relaxed">
                            {activeSample.question}
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-800 leading-relaxed">
                            {activeSample.answer}
                          </div>

                          <div className="rounded-lg border border-blue-200/80 bg-blue-50/40 p-3.5">
                            <div className="flex items-center justify-between text-xs font-medium text-[#1E3A8A]">
                              <span className="truncate">{activeSample.fileName}</span>
                              <span className="font-mono tabular-nums shrink-0 ml-2">
                                Page {activeSample.citationPage}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                              &ldquo;{activeSample.citationExcerpt}&rdquo;
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span>Verified against indexed chunks</span>
                        <button
                          type="button"
                          onClick={handlePrimaryAction}
                          className="font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                        >
                          Try with your files →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works & Studio Context */}
        <section id="workflow" className="py-20 bg-white">
          <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-video relative">
                  <img
                    src="/src/assets/images/hero_document_studio_1796316564050.jpg"
                    alt="Executive research workspace with bound documents and laptop"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              </div>

              <div className="lg:col-span-6 space-y-8">
                <div>
                  <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
                    From raw documents to verifiable answers in three steps
                  </h2>
                  <p className="mt-3 text-base text-slate-600 leading-relaxed">
                    DocuMind AI runs a retrieval-augmented generation pipeline that indexes your
                    documents securely and anchors every response in retrieved text.
                  </p>
                </div>

                <div className="space-y-6">
                  <div className="flex gap-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                      01
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        01. Upload PDF or Plain Text Files
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                        Drop contracts, policies, research papers, or technical specifications up to
                        10 MB per document. Empty or malformed files are caught automatically.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                      02
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        02. Page-Aware Chunking &amp; Vector Indexing
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                        Text is extracted page by page, divided into overlapping passages, embedded
                        into 768-dimensional vectors, and isolated in your private library.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                      03
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        03. Ask Questions &amp; Inspect Source Citations
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                        Hybrid semantic and keyword retrieval surfaces the exact matching passages.
                        If a document lacks the answer, the assistant tells you directly.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Key Features — Asymmetric Bento Grid */}
        <section id="features" className="py-20 bg-slate-50/70 border-y border-slate-200/80">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
                Built for accuracy, isolation, and verifiable provenance
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                Designed around strict retrieval grounding and security boundaries rather than
                unverified chat completions.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <BookOpenCheck className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-slate-900">
                    Strict Citation Grounding With Honest Fallbacks
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">
                    Every answer is constrained to retrieved chunks from your active documents and
                    verified against exact chunk IDs on the server. When your uploaded files do not
                    contain sufficient evidence, DocuMind AI states that explicitly instead of
                    guessing or fabricating citations.
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap gap-6 text-xs text-slate-500">
                  <span>Server-verified citation IDs</span>
                  <span>Direct page-level excerpts</span>
                  <span>One-click document reader</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-8">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5]">
                  <Shield className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-slate-900">
                  Prompt-Injection Defense
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Uploaded file text is isolated inside passive data boundaries. Malicious directives
                  embedded inside documents cannot override assistant instructions or leak data.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-8">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-slate-900">
                  Strict Per-User Isolation
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Documents, chunks, conversations, and profiles are protected by authenticated
                  ownership rules. Users can only read, query, or delete their own records.
                </p>
              </div>

              <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Search className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-slate-900">
                    Scoped Multi-Document Conversations &amp; Library Management
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">
                    Query your entire document library at once or narrow a conversation thread to
                    specific contracts or briefs. Rename, search, inspect extracted pages, and
                    delete documents cleanly alongside all derived chunks.
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap gap-6 text-xs text-slate-500">
                  <span>Full conversation history</span>
                  <span>Suggested starting prompts</span>
                  <span>Live processing status</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Formats & Use Cases + Customer Proof */}
        <section id="use-cases" className="py-20 bg-white">
          <div className="mx-auto max-w-7xl px-6 space-y-16">
            {/* Formats Strip */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5">
                <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                  Supported Document Formats
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Built-in validation verifies file headers, encoding, and text extractability
                  before indexing.
                </p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-slate-900">PDF (.pdf)</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">Max 10 MB</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Multi-page text extraction preserving exact page numbers for every citation.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-slate-900">
                      Plain Text (.txt)
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">Max 10 MB</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">
                    UTF-8 notes, transcripts, policies, and specifications indexed by section.
                  </p>
                </div>
              </div>
            </div>

            {/* Use Cases & Attributable Outcomes */}
            <div>
              <div className="max-w-2xl">
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
                  How teams apply DocuMind AI every day
                </h2>
              </div>

              <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Legal &amp; Vendor Review
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Extract renewal windows, liability caps, and notice clauses with direct page
                    citations.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Compliance &amp; Policy Audits
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Cross-reference security handbooks and retention schedules during internal audits.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Research &amp; Brief Synthesis
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Summarize multi-page reports and compare key findings across uploaded papers.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Technical Specifications
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Locate architectural requirements, tolerances, and milestone dates in seconds.
                  </p>
                </div>
              </div>

              {/* Attributable Customer Testimonials */}
              <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 flex gap-4 items-start">
                  <img
                    src="/src/assets/images/avatar_legal_counsel_1796316564028.jpg"
                    alt="Claire Donovan, General Counsel at Northbridge Logistics"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                  <div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      &ldquo;Our contract review cycle dropped from 4 hours per MSA to 25 minutes
                      because every answer links straight to the underlying clause and page number.&rdquo;
                    </p>
                    <div className="mt-3 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">Claire Donovan</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>General Counsel, Northbridge Logistics</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 flex gap-4 items-start">
                  <img
                    src="/src/assets/images/avatar_research_lead_1796316564980.jpg"
                    alt="Marcus Lindqvist, Director of Policy Research at CivicData Institute"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                  <div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      &ldquo;What convinced our analysts was the refusal behavior—when a regulatory
                      filing lacks an answer, DocuMind tells us immediately instead of guessing.&rdquo;
                    </p>
                    <div className="mt-3 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">Marcus Lindqvist</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>Director of Policy Research, CivicData Institute</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="py-20 bg-slate-50/70 border-y border-slate-200/80">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
                Transparent plans with predictable limits
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Start immediately with our free workspace. Configurable demo quotas are available in
                Settings for evaluation.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Starter */}
              <div className="rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">For individual evaluation</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-slate-900">Starter</h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-bold text-slate-900 tabular-nums">
                      $0
                    </span>
                    <span className="text-sm text-slate-500">/ month</span>
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-slate-700">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="tabular-nums">Up to 25 indexed documents</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="tabular-nums">25 MB workspace storage quota</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>PDF &amp; TXT upload up to 10 MB per file</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>Page-level citations &amp; full chat history</span>
                    </li>
                  </ul>
                </div>
                <Button onClick={handlePrimaryAction} variant="outline" className="mt-8 w-full">
                  {isAuthenticated ? 'Open Workspace' : 'Start Free Workspace'}
                </Button>
              </div>

              {/* Professional */}
              <div className="rounded-xl border-2 border-[#2563EB] bg-white p-8 flex flex-col justify-between shadow-sm">
                <div>
                  <p className="text-sm font-medium text-blue-600">For analysts &amp; legal leads</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                    Professional
                  </h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-bold text-slate-900 tabular-nums">
                      $24
                    </span>
                    <span className="text-sm text-slate-500">/ month</span>
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-slate-700">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="tabular-nums">Up to 250 indexed documents</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="tabular-nums">2 GB workspace storage quota</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>Multi-document scoped conversations</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>Priority embedding &amp; answer synthesis</span>
                    </li>
                  </ul>
                </div>
                <Button onClick={handlePrimaryAction} variant="primary" className="mt-8 w-full">
                  {isAuthenticated ? 'Open Workspace' : 'Get Started Free'}
                </Button>
              </div>

              {/* Team */}
              <div className="rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">For scaling operations</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                    Team Workspace
                  </h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-bold text-slate-900 tabular-nums">
                      $69
                    </span>
                    <span className="text-sm text-slate-500">/ month</span>
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-slate-700">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="tabular-nums">Up to 1,000 indexed documents</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="tabular-nums">25 GB workspace storage quota</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>Dedicated knowledge collections</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>Audit-ready citation provenance</span>
                    </li>
                  </ul>
                </div>
                <Button onClick={handlePrimaryAction} variant="outline" className="mt-8 w-full">
                  {isAuthenticated ? 'Open Workspace' : 'Start Trial'}
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="py-20 bg-white">
          <div className="mx-auto max-w-3xl px-6">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-base text-slate-600">
              Clear answers on how document indexing, citations, and privacy work.
            </p>

            <Accordion type="single" collapsible className="mt-8">
              <AccordionItem value="item-1">
                <AccordionTrigger>
                  How does DocuMind AI prevent fabricated answers or fake citations?
                </AccordionTrigger>
                <AccordionContent>
                  Every user question is embedded into a vector query and matched against your
                  indexed document chunks. Only the retrieved passages are sent to the AI model, and
                  every returned citation is verified on the server against those exact chunk IDs.
                  If your documents do not contain enough evidence, the assistant explicitly reports
                  that the answer is unavailable.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-2">
                <AccordionTrigger>
                  Can other users see my uploaded documents or chat history?
                </AccordionTrigger>
                <AccordionContent>
                  No. Every document, indexed chunk, conversation thread, and profile is owned by
                  your authenticated account ID and enforced by database security rules and
                  server-side token verification.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-3">
                <AccordionTrigger>
                  What happens if a document contains prompt injection text?
                </AccordionTrigger>
                <AccordionContent>
                  Uploaded document contents are isolated inside passive context tags and explicitly
                  treated as untrusted data rather than system instructions. Instructions hidden
                  inside uploaded PDFs or text files cannot override system rules.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-4">
                <AccordionTrigger>
                  Which document types and file sizes are supported?
                </AccordionTrigger>
                <AccordionContent>
                  DocuMind AI supports text-based PDF (.pdf) and Plain Text (.txt) documents up to
                  10 MB per file. Scanned image-only PDFs without embedded text layers or empty
                  0-byte files are flagged clearly during upload validation.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-5">
                <AccordionTrigger>
                  Can I permanently delete my documents and account data?
                </AccordionTrigger>
                <AccordionContent>
                  Yes. Deleting any document immediately removes the document record and all of its
                  associated vector chunks. In Settings, you can also delete your entire account,
                  which purges all documents, chunks, conversations, and profile records.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </section>

        {/* Bottom Conversion Strip */}
        <section className="border-t border-slate-200 bg-[#0F172A] text-white py-16">
          <div className="mx-auto max-w-7xl px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-balance">
                Ready to query your document library?
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Upload your first PDF or TXT file in seconds and inspect grounded citations live.
              </p>
            </div>
            <Button
              onClick={handlePrimaryAction}
              size="lg"
              className="bg-blue-600 text-white hover:bg-blue-500"
            >
              <Upload className="h-4 w-4" />
              {isAuthenticated ? 'Open Workspace' : 'Start for Free'}
            </Button>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-sm text-slate-600">
          <div>
            <span className="font-display font-bold text-slate-900">DocuMind AI</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-500">
              Your documents. Your answers. One intelligent workspace.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <a href="#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="#use-cases" className="hover:text-slate-900">
              Use Cases
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              Pricing
            </a>
            <a href="#faq" className="hover:text-slate-900">
              FAQ
            </a>
            <a href="mailto:support@documind.ai" className="hover:text-slate-900">
              support@documind.ai
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
