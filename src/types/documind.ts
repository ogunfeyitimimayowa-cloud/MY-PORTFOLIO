import type { Timestamp } from 'firebase/firestore';

export type WorkspaceTab =
  | 'overview'
  | 'documents'
  | 'assistant'
  | 'search'
  | 'compare'
  | 'extractions'
  | 'reports'
  | 'workspaces'
  | 'history'
  | 'usage'
  | 'settings';

export type DocumentProcessingStatus = 'pending' | 'processing' | 'ready' | 'error';

export type DocumentCategory =
  | 'General'
  | 'Finance'
  | 'HR'
  | 'Legal'
  | 'Research'
  | 'Projects';

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'General',
  'Finance',
  'HR',
  'Legal',
  'Research',
  'Projects',
];

export type WorkspaceRole = 'owner' | 'editor' | 'viewer';

export interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  documentLimit: number;
  storageLimitBytes: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Workspace {
  id: string;
  name: string;
  category: DocumentCategory;
  description: string;
  ownerId: string;
  memberIds: string[];
  memberRoles: Record<string, WorkspaceRole>;
  memberEmails: Record<string, string>;
  lastInviteId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  workspaceName: string;
  category: DocumentCategory;
  invitedByUid: string;
  invitedByName: string;
  invitedEmail: string;
  role: 'editor' | 'viewer';
  status: 'pending' | 'accepted' | 'declined' | 'revoked';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DocuDocument {
  id: string;
  userId: string;
  workspaceId?: string;
  category?: DocumentCategory;
  authorizedUids?: string[];
  fileName: string;
  storagePath: string;
  fileType: 'pdf' | 'txt' | 'png' | 'jpg' | 'jpeg' | 'webp';
  fileSize: number;
  pageCount: number;
  chunkCount: number;
  processingStatus: DocumentProcessingStatus;
  ocrApplied?: boolean;
  processingMethod?: 'text' | 'ocr';
  errorMessage?: string;
  rawTextPreview?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  userId: string;
  workspaceId?: string;
  authorizedUids?: string[];
  chunkIndex: number;
  pageNumber: number;
  chunkText: string;
  embedding: number[];
  createdAt: Timestamp;
}

export interface Citation {
  chunkId: string;
  documentId: string;
  fileName: string;
  pageNumber: number;
  quote: string;
  score: number;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  documentIds: string[];
  messageCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  createdAt: Timestamp;
}

export interface DocumentComparisonResult {
  executiveOverview: string;
  changedValues: Array<{
    topic: string;
    docAValue: string;
    docAPage: number;
    docBValue: string;
    docBPage: number;
    severity: 'high' | 'medium' | 'low';
  }>;
  missingInA: Array<{
    item: string;
    docBPage: number;
    excerpt: string;
  }>;
  missingInB: Array<{
    item: string;
    docAPage: number;
    excerpt: string;
  }>;
  conflictingStatements: Array<{
    topic: string;
    docAStatement: string;
    docAPage: number;
    docBStatement: string;
    docBPage: number;
    explanation: string;
  }>;
}

export interface ExtractedEntityRow {
  id: string;
  category:
    | 'Name'
    | 'Date'
    | 'Invoice Number'
    | 'Monetary Amount'
    | 'Address'
    | 'Deadline'
    | 'Obligation'
    | 'Identifier';
  label: string;
  value: string;
  pageNumber: number;
  confidence: 'High' | 'Medium';
  contextExcerpt: string;
}

export interface DocumentExtraction {
  id: string;
  documentId: string;
  documentName: string;
  userId: string;
  workspaceId: string;
  authorizedUids: string[];
  summary: string;
  fields: ExtractedEntityRow[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ReportTemplate =
  | 'executive_summary'
  | 'key_findings'
  | 'action_items'
  | 'audit_brief';

export interface GeneratedReport {
  id: string;
  userId: string;
  workspaceId: string;
  authorizedUids: string[];
  title: string;
  template: ReportTemplate;
  documentIds: string[];
  documentNames: string[];
  executiveSummary: string;
  keyFindings: Array<{
    finding: string;
    fileName: string;
    pageNumber: number;
  }>;
  actionItems: Array<{
    task: string;
    owner: string;
    deadline: string;
    source: string;
  }>;
  risksAndGaps: string[];
  citations: Array<{
    documentId: string;
    fileName: string;
    pageNumber: number;
    quote: string;
  }>;
  createdAt: Timestamp;
}

export interface SemanticSearchHit {
  chunkId: string;
  documentId: string;
  fileName: string;
  category: DocumentCategory;
  workspaceId: string;
  pageNumber: number;
  excerpt: string;
  score: number;
}

export type PlanId = 'free' | 'pro' | 'business';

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

export interface DailyUsageBucket {
  date: string;
  uploads: number;
  aiQueries: number;
  comparisons: number;
  extractions: number;
  reports: number;
  ocrRuns: number;
}

export interface BillingStatusResponse {
  plan: PlanDefinition;
  subscriptionStatus: 'active' | 'pending_webhook' | 'canceled';
  pendingPlanId: PlanId | null;
  verifiedAt: string | null;
  usedAiToday: number;
  totals: {
    uploads: number;
    aiQueries: number;
    comparisons: number;
    extractions: number;
    reports: number;
    ocrRuns: number;
  };
  dailyAnalytics: DailyUsageBucket[];
  plans: PlanDefinition[];
  stripeConfigured: boolean;
  missingStripeEnv: string[];
}
