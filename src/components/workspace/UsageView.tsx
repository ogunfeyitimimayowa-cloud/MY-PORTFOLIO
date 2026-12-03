import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { useAuth } from '@/src/contexts/AuthContext';
import { formatBytes, formatDate } from '@/src/lib/utils';
import { downgradePlanToFree, initiatePlanCheckout } from '@/src/services/documindStore';
import type {
  BillingStatusResponse,
  Conversation,
  DocuDocument,
  PlanId,
  UserProfile,
  WorkspaceTab,
} from '@/src/types/documind';

interface UsageViewProps {
  profile: UserProfile | null;
  documents: DocuDocument[];
  conversations: Conversation[];
  billingStatus: BillingStatusResponse | null;
  onRefreshBilling: () => Promise<void>;
  onNavigate: (tab: WorkspaceTab) => void;
}

export function UsageView({
  profile,
  documents,
  conversations,
  billingStatus,
  onRefreshBilling,
  onNavigate,
}: UsageViewProps) {
  const { user } = useAuth();
  const [upgradingPlan, setUpgradingPlan] = useState<PlanId | null>(null);
  const [downgrading, setDowngrading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingCheckoutUrl, setPendingCheckoutUrl] = useState<string | null>(null);
  const [billingMessage, setBillingMessage] = useState<string | null>(null);

  const ownDocs = documents.filter((d) => d.userId === user?.uid);
  const docLimit = billingStatus?.plan.maxDocuments ?? profile?.documentLimit ?? 25;
  const storageLimit =
    billingStatus?.plan.maxStorageBytes ?? profile?.storageLimitBytes ?? 25 * 1024 * 1024;
  const totalBytes = ownDocs.reduce((sum, d) => sum + (d.fileSize || 0), 0);
  const totalChunks = documents.reduce((sum, d) => sum + (d.chunkCount || 0), 0);
  const totalPages = documents.reduce((sum, d) => sum + (d.pageCount || 0), 0);
  const totalMessages = conversations.reduce((sum, c) => sum + (c.messageCount || 0), 0);

  const readyCount = documents.filter((d) => d.processingStatus === 'ready').length;
  const ocrDocsCount = documents.filter((d) => d.ocrApplied || d.processingMethod === 'ocr').length;
  const errorCount = documents.filter((d) => d.processingStatus === 'error').length;

  const docPct = Math.min(100, Math.round((ownDocs.length / docLimit) * 100));
  const storagePct = Math.min(100, Math.round((totalBytes / storageLimit) * 100));

  const aiUsedToday = billingStatus?.usedAiToday ?? 0;
  const aiDailyLimit = billingStatus?.plan.maxAiQueriesPerDay ?? 40;
  const aiDailyPct = Math.min(100, Math.round((aiUsedToday / aiDailyLimit) * 100));

  const dailyBuckets = billingStatus?.dailyAnalytics ?? [];
  const maxDailyTotal = Math.max(
    4,
    ...dailyBuckets.map(
      (b) => b.uploads + b.aiQueries + b.comparisons + b.extractions + b.reports + b.ocrRuns
    )
  );

  const handleUpgrade = async (planId: Exclude<PlanId, 'free'>) => {
    if (!user) return;
    setUpgradingPlan(planId);
    setBillingMessage(null);
    setPendingCheckoutUrl(null);
    try {
      const res = await initiatePlanCheckout(user, planId);
      if (res.checkoutUrl) {
        setPendingCheckoutUrl(res.checkoutUrl);
        setBillingMessage(
          res.message ||
            'Checkout session created. Your plan remains unchanged until the verified Stripe webhook confirms payment.'
        );
        await onRefreshBilling();
      } else {
        setBillingMessage(res.error || 'Checkout is not available yet.');
        toast.error(res.error || 'Stripe checkout is not configured on the server.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start checkout.';
      setBillingMessage(msg);
      toast.error(msg);
    } finally {
      setUpgradingPlan(null);
    }
  };

  const handleDowngrade = async () => {
    if (!user) return;
    setDowngrading(true);
    try {
      await downgradePlanToFree(user);
      setPendingCheckoutUrl(null);
      setBillingMessage(null);
      await onRefreshBilling();
      toast.success('Switched to the Free plan.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to switch plan.');
    } finally {
      setDowngrading(false);
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshBilling();
      toast.success('Usage and subscription status refreshed.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Usage Analytics &amp; Subscriptions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor document processing, OCR activity, 14-day AI demand, and server-enforced plan
            quotas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={refreshing}
            onClick={() => void handleManualRefresh()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" variant="outline" onClick={() => onNavigate('settings')}>
            Settings
          </Button>
        </div>
      </div>

      {/* Quota Progress Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Document Quota</span>
            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {ownDocs.length} / {docLimit}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${docPct >= 90 ? 'bg-red-600' : 'bg-blue-600'}`}
              style={{ width: `${docPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {docPct}% of {billingStatus?.plan.name ?? 'Free'} plan documents used
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Storage Consumption</span>
            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {formatBytes(totalBytes)} / {formatBytes(storageLimit)}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${storagePct >= 90 ? 'bg-red-600' : 'bg-[#4F46E5]'}`}
              style={{ width: `${storagePct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {storagePct}% of server storage quota used
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Daily AI Operations</span>
            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {aiUsedToday} / {aiDailyLimit}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${aiDailyPct >= 90 ? 'bg-red-600' : 'bg-emerald-600'}`}
              style={{ width: `${aiDailyPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            Chat, comparisons, extractions &amp; reports today
          </p>
        </div>
      </div>

      {/* Analytics Totals Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Ready Documents</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {readyCount}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">{errorCount} errors</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">OCR Processed</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {ocrDocsCount}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {billingStatus?.totals.ocrRuns ?? ocrDocsCount} OCR jobs
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">AI Questions</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {billingStatus?.totals.aiQueries ?? Math.floor(totalMessages / 2)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {totalMessages} total messages
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Intelligence Runs</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {(billingStatus?.totals.comparisons ?? 0) +
              (billingStatus?.totals.extractions ?? 0) +
              (billingStatus?.totals.reports ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Compare · Extract · Reports
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Indexed Vectors</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalChunks}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">{totalPages} pages</p>
        </div>
      </div>

      {/* 14-Day Usage Trend Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              14-Day Activity Trend
            </h2>
            <p className="text-xs text-slate-500">
              Daily uploads, OCR runs, AI queries, comparisons, extractions, and generated reports
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-600 inline-block" />
              AI Operations
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#4F46E5] inline-block" />
              Uploads &amp; OCR
            </span>
          </div>
        </div>

        {dailyBuckets.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Activity metrics populate as you upload documents and run AI tasks.
          </div>
        ) : (
          <div className="grid grid-cols-14 gap-1.5 items-end h-40 pt-4">
            {dailyBuckets.map((bucket) => {
              const aiTotal =
                bucket.aiQueries + bucket.comparisons + bucket.extractions + bucket.reports;
              const uploadTotal = bucket.uploads + bucket.ocrRuns;
              const aiHeight = Math.round((aiTotal / maxDailyTotal) * 100);
              const upHeight = Math.round((uploadTotal / maxDailyTotal) * 100);
              return (
                <div
                  key={bucket.date}
                  className="flex flex-col items-center justify-end h-full gap-1 group"
                  title={`${bucket.date}: ${aiTotal} AI ops, ${uploadTotal} upload/OCR jobs`}
                >
                  <div className="w-full flex items-end justify-center gap-0.5 flex-1">
                    <div
                      className="w-2.5 rounded-t-xs bg-blue-600 transition-all"
                      style={{ height: `${Math.max(aiTotal > 0 ? 6 : 2, aiHeight)}%` }}
                    />
                    <div
                      className="w-2.5 rounded-t-xs bg-[#4F46E5] transition-all"
                      style={{ height: `${Math.max(uploadTotal > 0 ? 6 : 2, upHeight)}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {bucket.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SaaS Subscription Plans */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Subscription Plans &amp; Server Quotas
            </h2>
            <p className="text-xs text-slate-600">
              All plan upgrades require verified Stripe webhook confirmation before quotas increase.
            </p>
          </div>
          {billingStatus && (
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>
                Active Plan: <strong>{billingStatus.plan.name}</strong>
              </span>
              {billingStatus.subscriptionStatus === 'pending_webhook' && (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <Clock className="h-3.5 w-3.5" />
                  Awaiting webhook verification ({billingStatus.pendingPlanId})
                </span>
              )}
            </div>
          )}
        </div>

        {billingStatus && !billingStatus.stripeConfigured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Stripe payment credentials not configured</p>
              <p className="mt-1">
                Free tier quotas are active and enforced server-side. To activate live paid
                checkouts and webhook-verified plan upgrades, configure:{' '}
                <code className="font-mono">{billingStatus.missingStripeEnv.join(', ')}</code>.
              </p>
            </div>
          </div>
        )}

        {billingMessage && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-800">
            <span>{billingMessage}</span>
            {pendingCheckoutUrl && (
              <a
                href={pendingCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline shrink-0"
              >
                Open Stripe Checkout
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(billingStatus?.plans ?? []).map((plan) => {
            const isCurrent = billingStatus?.plan.id === plan.id;
            const isPending =
              billingStatus?.subscriptionStatus === 'pending_webhook' &&
              billingStatus?.pendingPlanId === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-6 flex flex-col justify-between bg-white ${
                  isCurrent ? 'border-blue-600' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#0F172A]">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-blue-700">Current Plan</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{plan.tagline}</p>
                  <p className="mt-4 font-display text-3xl font-bold text-[#0F172A] tabular-nums">
                    ${plan.monthlyPriceUsd}
                    <span className="text-xs font-normal text-slate-500"> / month</span>
                  </p>

                  <ul className="mt-5 space-y-2 text-xs text-slate-700">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  {isCurrent ? (
                    plan.id === 'free' ? (
                      <Button variant="outline" disabled className="w-full">
                        Active Tier
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        disabled={downgrading}
                        onClick={() => void handleDowngrade()}
                        className="w-full"
                      >
                        {downgrading ? 'Updating...' : 'Downgrade to Free'}
                      </Button>
                    )
                  ) : plan.id === 'free' ? (
                    <Button
                      variant="outline"
                      disabled={downgrading}
                      onClick={() => void handleDowngrade()}
                      className="w-full"
                    >
                      Switch to Free
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      disabled={upgradingPlan === plan.id || isPending}
                      onClick={() => void handleUpgrade(plan.id as Exclude<PlanId, 'free'>)}
                      className="w-full"
                    >
                      {upgradingPlan === plan.id ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Creating Checkout...
                        </>
                      ) : isPending ? (
                        'Awaiting Payment Webhook...'
                      ) : (
                        <>
                          <CreditCard className="h-4 w-4" />
                          Upgrade to {plan.name}
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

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
                  <th className="py-3 px-4">Method</th>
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
                      {doc.fileType.toUpperCase()} · {doc.ocrApplied ? 'OCR' : 'Text'}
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
