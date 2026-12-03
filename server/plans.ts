import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type PlanId = 'free' | 'pro' | 'business';
export type SubscriptionStatus = 'active' | 'pending_webhook' | 'canceled';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  maxDocuments: number;
  maxStorageBytes: number;
  maxAiQueriesPerDay: number;
  maxWorkspaces: number;
  ocrMaxPages: number;
  highlights: string[];
}

export const PLAN_CATALOG: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'For individual document evaluation',
    monthlyPriceUsd: 0,
    maxDocuments: 25,
    maxStorageBytes: 25 * 1024 * 1024,
    maxAiQueriesPerDay: 40,
    maxWorkspaces: 2,
    ocrMaxPages: 8,
    highlights: [
      'Up to 25 documents · 25 MB storage',
      '40 AI queries per day',
      'Up to 2 shared workspaces',
      'OCR processing (up to 8 pages/doc)',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'For analysts, legal counsel, and researchers',
    monthlyPriceUsd: 29,
    maxDocuments: 250,
    maxStorageBytes: 500 * 1024 * 1024,
    maxAiQueriesPerDay: 500,
    maxWorkspaces: 15,
    ocrMaxPages: 50,
    highlights: [
      'Up to 250 documents · 500 MB storage',
      '500 AI queries per day',
      'Up to 15 shared team workspaces',
      'Full OCR, comparisons & DOCX/PDF reports',
    ],
  },
  business: {
    id: 'business',
    name: 'Business',
    tagline: 'For organizations and multi-team knowledge bases',
    monthlyPriceUsd: 79,
    maxDocuments: 1500,
    maxStorageBytes: 5 * 1024 * 1024 * 1024,
    maxAiQueriesPerDay: 5000,
    maxWorkspaces: 100,
    ocrMaxPages: 200,
    highlights: [
      'Up to 1,500 documents · 5 GB storage',
      '5,000 AI queries per day',
      'Up to 100 workspaces (20 seats each)',
      'Priority OCR & executive reporting',
    ],
  },
};

export interface DailyUsageBucket {
  date: string;
  uploads: number;
  aiQueries: number;
  comparisons: number;
  extractions: number;
  reports: number;
  ocrRuns: number;
}

export interface UserBillingAndUsage {
  planId: PlanId;
  pendingPlanId: PlanId | null;
  status: SubscriptionStatus;
  stripeCustomerId: string | null;
  lastCheckoutSessionId: string | null;
  lastWebhookEventId: string | null;
  verifiedAt: string | null;
  totals: {
    uploads: number;
    aiQueries: number;
    comparisons: number;
    extractions: number;
    reports: number;
    ocrRuns: number;
  };
  daily: Record<string, DailyUsageBucket>;
}

interface PersistedSaasState {
  users: Record<string, UserBillingAndUsage>;
  processedWebhookIds: string[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'saas_state.json');

let memoryState: PersistedSaasState | null = null;

function loadState(): PersistedSaasState {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedSaasState;
      if (parsed && typeof parsed === 'object' && parsed.users) {
        memoryState = {
          users: parsed.users,
          processedWebhookIds: Array.isArray(parsed.processedWebhookIds)
            ? parsed.processedWebhookIds
            : [],
        };
        return memoryState;
      }
    }
  } catch (err) {
    console.warn('Could not read persisted billing state, initializing fresh:', err);
  }
  memoryState = { users: {}, processedWebhookIds: [] };
  return memoryState;
}

function saveState(state: PersistedSaasState): void {
  memoryState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist billing state to disk:', err);
  }
}

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getUserRecord(uid: string): UserBillingAndUsage {
  const state = loadState();
  if (!state.users[uid]) {
    state.users[uid] = {
      planId: 'free',
      pendingPlanId: null,
      status: 'active',
      stripeCustomerId: null,
      lastCheckoutSessionId: null,
      lastWebhookEventId: null,
      verifiedAt: null,
      totals: {
        uploads: 0,
        aiQueries: 0,
        comparisons: 0,
        extractions: 0,
        reports: 0,
        ocrRuns: 0,
      },
      daily: {},
    };
    saveState(state);
  }
  return state.users[uid];
}

export function getEffectivePlan(uid: string): PlanDefinition {
  const record = getUserRecord(uid);
  return PLAN_CATALOG[record.planId] ?? PLAN_CATALOG.free;
}

export function getTodayAiCount(uid: string): number {
  const record = getUserRecord(uid);
  const bucket = record.daily[getTodayKey()];
  if (!bucket) return 0;
  return bucket.aiQueries + bucket.comparisons + bucket.extractions + bucket.reports;
}

export function assertAiQuota(uid: string): void {
  const plan = getEffectivePlan(uid);
  const usedToday = getTodayAiCount(uid);
  if (usedToday >= plan.maxAiQueriesPerDay) {
    const err = new Error(
      `Daily AI quota reached (${usedToday}/${plan.maxAiQueriesPerDay} requests on the ${plan.name} plan). Upgrade your plan or wait until tomorrow.`
    ) as Error & { status?: number };
    err.status = 429;
    throw err;
  }
}

export function assertUploadQuota(
  uid: string,
  currentDocCount: number,
  currentBytesUsed: number,
  incomingFileSize: number
): void {
  const plan = getEffectivePlan(uid);
  if (currentDocCount >= plan.maxDocuments) {
    const err = new Error(
      `Plan document limit reached (${plan.maxDocuments} documents on ${plan.name} plan). Remove unused documents or upgrade your subscription.`
    ) as Error & { status?: number };
    err.status = 403;
    throw err;
  }
  if (currentBytesUsed + incomingFileSize > plan.maxStorageBytes) {
    const err = new Error(
      `Plan storage quota exceeded (${Math.round(plan.maxStorageBytes / (1024 * 1024))} MB on ${plan.name} plan). Remove files or upgrade your subscription.`
    ) as Error & { status?: number };
    err.status = 403;
    throw err;
  }
}

export function recordUsageEvent(
  uid: string,
  event: 'uploads' | 'aiQueries' | 'comparisons' | 'extractions' | 'reports' | 'ocrRuns'
): void {
  const state = loadState();
  const record = getUserRecord(uid);
  const today = getTodayKey();
  if (!record.daily[today]) {
    record.daily[today] = {
      date: today,
      uploads: 0,
      aiQueries: 0,
      comparisons: 0,
      extractions: 0,
      reports: 0,
      ocrRuns: 0,
    };
  }
  record.daily[today][event] += 1;
  record.totals[event] += 1;
  state.users[uid] = record;
  saveState(state);
}

export function getRollingDailyAnalytics(uid: string, days = 14): DailyUsageBucket[] {
  const record = getUserRecord(uid);
  const result: DailyUsageBucket[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    result.push(
      record.daily[key] ?? {
        date: key,
        uploads: 0,
        aiQueries: 0,
        comparisons: 0,
        extractions: 0,
        reports: 0,
        ocrRuns: 0,
      }
    );
  }
  return result;
}

export function markCheckoutPending(uid: string, targetPlan: PlanId, sessionId: string): void {
  const state = loadState();
  const record = getUserRecord(uid);
  record.pendingPlanId = targetPlan;
  record.status = 'pending_webhook';
  record.lastCheckoutSessionId = sessionId;
  state.users[uid] = record;
  saveState(state);
}

export function downgradeToFree(uid: string): UserBillingAndUsage {
  const state = loadState();
  const record = getUserRecord(uid);
  record.planId = 'free';
  record.pendingPlanId = null;
  record.status = 'active';
  state.users[uid] = record;
  saveState(state);
  return record;
}

export function verifyStripeSignatureHeader(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(',').map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith('t='));
  const sigParts = parts.filter((p) => p.startsWith('v1='));
  if (!timestampPart || sigParts.length === 0) return false;

  const timestamp = timestampPart.slice(2);
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expected = crypto.createHmac('sha256', webhookSecret).update(signedPayload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');

  for (const sig of sigParts) {
    const candidateHex = sig.slice(3);
    if (candidateHex.length !== expected.length) continue;
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    if (candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

export function applyVerifiedWebhookUpgrade(params: {
  eventId: string;
  uid: string;
  planId: PlanId;
  customerId?: string | null;
}): { duplicate: boolean; record: UserBillingAndUsage } {
  const state = loadState();
  if (state.processedWebhookIds.includes(params.eventId)) {
    return { duplicate: true, record: getUserRecord(params.uid) };
  }

  const record = getUserRecord(params.uid);
  record.planId = params.planId;
  record.pendingPlanId = null;
  record.status = 'active';
  record.stripeCustomerId = params.customerId ?? record.stripeCustomerId;
  record.lastWebhookEventId = params.eventId;
  record.verifiedAt = new Date().toISOString();

  state.users[params.uid] = record;
  state.processedWebhookIds.push(params.eventId);
  if (state.processedWebhookIds.length > 500) {
    state.processedWebhookIds = state.processedWebhookIds.slice(-500);
  }
  saveState(state);
  return { duplicate: false, record };
}

export function getStripeConfigurationStatus(): {
  configured: boolean;
  missingEnv: string[];
} {
  const required = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_PRO_PRICE_ID',
    'STRIPE_BUSINESS_PRICE_ID',
  ];
  const missingEnv = required.filter((k) => !process.env[k]?.trim());
  return {
    configured: missingEnv.length === 0,
    missingEnv,
  };
}
