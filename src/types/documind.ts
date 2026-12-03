import type { Timestamp } from 'firebase/firestore';

export type WorkspaceTab =
  | 'overview'
  | 'documents'
  | 'assistant'
  | 'history'
  | 'usage'
  | 'settings';

export type DocumentProcessingStatus = 'pending' | 'processing' | 'ready' | 'error';

export interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  documentLimit: number;
  storageLimitBytes: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DocuDocument {
  id: string;
  userId: string;
  fileName: string;
  storagePath: string;
  fileType: 'pdf' | 'txt';
  fileSize: number;
  pageCount: number;
  chunkCount: number;
  processingStatus: DocumentProcessingStatus;
  errorMessage?: string;
  rawTextPreview?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  userId: string;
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
