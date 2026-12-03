import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { cosineSimilarity, sanitizeId } from '@/src/lib/utils';
import type {
  ChatMessage,
  Citation,
  Conversation,
  DocuDocument,
  DocumentChunk,
} from '@/src/types/documind';

export const MAX_SINGLE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function toMillisSafe(value: unknown): number {
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function subscribeUserDocuments(
  uid: string,
  onData: (docs: DocuDocument[]) => void
): Unsubscribe {
  const q = query(collection(db, 'documents'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DocuDocument, 'id'>),
        }))
        .sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'documents');
    }
  );
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void
): Unsubscribe {
  const q = query(collection(db, 'conversations'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Conversation, 'id'>),
        }))
        .sort(
          (a, b) =>
            toMillisSafe(b.updatedAt ?? b.createdAt) - toMillisSafe(a.updatedAt ?? a.createdAt)
        );
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'conversations');
    }
  );
}

export function subscribeConversationMessages(
  conversationId: string,
  uid: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    where('userId', '==', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }))
        .sort((a, b) => toMillisSafe(a.createdAt) - toMillisSafe(b.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function uploadAndIndexDocument(params: {
  user: User;
  file: File;
  currentDocCount: number;
  currentBytesUsed: number;
  documentLimit: number;
  storageLimitBytes: number;
  onStageChange?: (stage: 'uploading' | 'extracting' | 'indexing') => void;
}): Promise<string> {
  const {
    user,
    file,
    currentDocCount,
    currentBytesUsed,
    documentLimit,
    storageLimitBytes,
    onStageChange,
  } = params;

  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  const isTxt = lower.endsWith('.txt') || file.type === 'text/plain';

  if (!isPdf && !isTxt) {
    throw new Error('Unsupported format. Please upload a PDF (.pdf) or Plain Text (.txt) file.');
  }
  if (file.size <= 0) {
    throw new Error('This file is empty (0 bytes) and cannot be processed.');
  }
  if (file.size > MAX_SINGLE_FILE_BYTES) {
    throw new Error('File exceeds the 10 MB per-document upload limit.');
  }
  if (currentDocCount >= documentLimit) {
    throw new Error(
      `Document limit reached (${documentLimit} documents). Delete an old file or adjust demo limits in Settings.`
    );
  }
  if (currentBytesUsed + file.size > storageLimitBytes) {
    throw new Error(
      'Storage quota exceeded. Remove unused documents or increase your demo storage limit in Settings.'
    );
  }

  const docId = sanitizeId(`doc_${crypto.randomUUID()}`);
  const safeFileName = file.name.trim().slice(0, 200) || 'untitled.txt';
  const fileType: 'pdf' | 'txt' = isPdf ? 'pdf' : 'txt';
  const storagePath = `users/${user.uid}/documents/${docId}/${safeFileName}`.slice(0, 400);

  const docRef = doc(db, 'documents', docId);
  try {
    await setDoc(docRef, {
      userId: user.uid,
      fileName: safeFileName,
      storagePath,
      fileType,
      fileSize: file.size,
      pageCount: 0,
      chunkCount: 0,
      processingStatus: 'processing',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `documents/${docId}`);
  }

  try {
    onStageChange?.('uploading');
    const token = await user.getIdToken();
    const formData = new FormData();
    formData.append('file', file);

    onStageChange?.('extracting');
    const response = await fetch('/api/documents/process', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const payload = (await response.json()) as {
      error?: string;
      pageCount?: number;
      chunkCount?: number;
      rawTextPreview?: string;
      chunks?: Array<{
        chunkIndex: number;
        pageNumber: number;
        chunkText: string;
        embedding: number[];
      }>;
    };

    if (!response.ok || !payload.chunks) {
      throw new Error(payload.error || 'Server failed to extract and index document.');
    }

    onStageChange?.('indexing');
    const chunks = payload.chunks;
    for (let i = 0; i < chunks.length; i += 250) {
      const batch = writeBatch(db);
      const slice = chunks.slice(i, i + 250);
      for (const chunk of slice) {
        const chunkId = sanitizeId(`${docId}_c_${chunk.chunkIndex}`);
        const chunkRef = doc(db, 'documentChunks', chunkId);
        batch.set(chunkRef, {
          documentId: docId,
          userId: user.uid,
          chunkIndex: chunk.chunkIndex,
          pageNumber: Math.max(1, chunk.pageNumber),
          chunkText: chunk.chunkText.slice(0, 4000),
          embedding: chunk.embedding,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await updateDoc(docRef, {
      pageCount: payload.pageCount ?? 1,
      chunkCount: chunks.length,
      processingStatus: 'ready',
      rawTextPreview: (payload.rawTextPreview ?? '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    });

    return docId;
  } catch (error) {
    const errMsg = (error instanceof Error ? error.message : 'Document processing failed.').slice(0, 500);
    try {
      await updateDoc(docRef, {
        processingStatus: 'error',
        errorMessage: errMsg,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore secondary error update failure
    }
    throw new Error(errMsg);
  }
}

export async function renameDocument(docId: string, newFileName: string): Promise<void> {
  const trimmed = newFileName.trim().slice(0, 200);
  if (!trimmed) throw new Error('Document name cannot be empty.');
  const docRef = doc(db, 'documents', docId);
  try {
    await updateDoc(docRef, {
      fileName: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docId}`);
  }
}

export async function deleteDocumentAndChunks(docId: string, uid: string): Promise<void> {
  try {
    const chunksSnap = await getDocs(
      query(collection(db, 'documentChunks'), where('userId', '==', uid))
    );
    const matching = chunksSnap.docs.filter((d) => d.data().documentId === docId);
    for (let i = 0; i < matching.length; i += 400) {
      const batch = writeBatch(db);
      matching.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'documentChunks');
  }

  try {
    await deleteDoc(doc(db, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `documents/${docId}`);
  }
}

export async function fetchDocumentChunks(docId: string, uid: string): Promise<DocumentChunk[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'documentChunks'), where('userId', '==', uid))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentChunk, 'id'>) }))
      .filter((c) => c.documentId === docId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'documentChunks');
  }
}

export async function createConversation(
  uid: string,
  title = 'New Conversation',
  documentIds: string[] = []
): Promise<string> {
  const convId = sanitizeId(`conv_${crypto.randomUUID()}`);
  const convRef = doc(db, 'conversations', convId);
  try {
    await setDoc(convRef, {
      userId: uid,
      title: title.trim().slice(0, 160) || 'New Conversation',
      documentIds: documentIds.slice(0, 50),
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${convId}`);
  }
}

export async function renameConversation(conversationId: string, title: string): Promise<void> {
  const trimmed = title.trim().slice(0, 160);
  if (!trimmed) throw new Error('Conversation title cannot be empty.');
  const convRef = doc(db, 'conversations', conversationId);
  try {
    await updateDoc(convRef, {
      title: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function updateConversationDocuments(
  conversationId: string,
  documentIds: string[]
): Promise<void> {
  const convRef = doc(db, 'conversations', conversationId);
  try {
    await updateDoc(convRef, {
      documentIds: documentIds.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function deleteConversationAndMessages(
  conversationId: string,
  uid: string
): Promise<void> {
  try {
    const msgSnap = await getDocs(
      query(
        collection(db, 'conversations', conversationId, 'messages'),
        where('userId', '==', uid)
      )
    );
    for (let i = 0; i < msgSnap.docs.length; i += 400) {
      const batch = writeBatch(db);
      msgSnap.docs.slice(i, i + 400).forEach((m) => batch.delete(m.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}`);
  }
}

function lexicalOverlapScore(queryText: string, chunkText: string): number {
  const terms = queryText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  if (terms.length === 0) return 0;
  const hay = chunkText.toLowerCase();
  let hits = 0;
  for (const term of terms) {
    if (hay.includes(term)) hits++;
  }
  return hits / terms.length;
}

export async function askDocumentAssistant(params: {
  user: User;
  conversation: Conversation;
  question: string;
  history: ChatMessage[];
  documents: DocuDocument[];
  selectedDocumentIds: string[];
}): Promise<void> {
  const { user, conversation, question, history, documents, selectedDocumentIds } = params;
  const cleanQuestion = question.trim();
  if (!cleanQuestion) return;

  // 1. Persist user message immediately
  const userMsgId = sanitizeId(`msg_${crypto.randomUUID()}`);
  const userMsgRef = doc(db, 'conversations', conversation.id, 'messages', userMsgId);
  try {
    await setDoc(userMsgRef, {
      conversationId: conversation.id,
      userId: user.uid,
      role: 'user',
      content: cleanQuestion.slice(0, 20000),
      citations: [],
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${conversation.id}/messages/${userMsgId}`
    );
  }

  // 2. Gather ready documents & candidate chunks
  const readyDocs = documents.filter((d) => d.processingStatus === 'ready');
  const activeDocIds =
    selectedDocumentIds.length > 0
      ? new Set(selectedDocumentIds.filter((id) => readyDocs.some((d) => d.id === id)))
      : new Set(readyDocs.map((d) => d.id));

  const docNameMap = new Map<string, string>();
  for (const d of readyDocs) {
    docNameMap.set(d.id, d.fileName);
  }

  const token = await user.getIdToken();
  let answerText = '';
  let citations: Citation[] = [];

  if (activeDocIds.size === 0) {
    answerText =
      'No indexed documents are currently selected or ready. Upload a PDF or TXT file in My Documents (or wait for processing to finish) to ask questions.';
  } else {
    let candidateChunks: DocumentChunk[] = [];
    try {
      const snap = await getDocs(
        query(collection(db, 'documentChunks'), where('userId', '==', user.uid))
      );
      candidateChunks = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentChunk, 'id'>) }))
        .filter((c) => activeDocIds.has(c.documentId));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'documentChunks');
    }

    if (candidateChunks.length === 0) {
      answerText =
        'No indexed text chunks were found for the selected documents. Try re-uploading your document.';
    } else {
      // 3. Embed query on server
      const embedRes = await fetch('/api/embeddings/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ query: cleanQuestion }),
      });

      const embedPayload = (await embedRes.json()) as {
        embedding?: number[];
        error?: string;
      };
      if (!embedRes.ok || !embedPayload.embedding) {
        throw new Error(embedPayload.error || 'Failed to compute search embedding.');
      }

      const queryVector = embedPayload.embedding;
      const isBroadOverview =
        /\b(summarize|summary|overview|main points|explain|key points|what is this)\b/i.test(
          cleanQuestion
        );

      const scored = candidateChunks
        .map((chunk) => {
          const sem = cosineSimilarity(queryVector, chunk.embedding);
          const lex = lexicalOverlapScore(cleanQuestion, chunk.chunkText);
          const combined = sem * 0.85 + lex * 0.15;
          return { chunk, score: combined, sem };
        })
        .sort((a, b) => b.score - a.score);

      const threshold = isBroadOverview ? 0.15 : 0.28;
      let topMatches = scored.filter((s) => s.score >= threshold).slice(0, 8);
      if (isBroadOverview && topMatches.length === 0) {
        topMatches = scored.slice(0, 5);
      }

      const retrievedChunks = topMatches.map((m) => ({
        chunkId: m.chunk.id,
        documentId: m.chunk.documentId,
        fileName: docNameMap.get(m.chunk.documentId) ?? 'Document',
        pageNumber: m.chunk.pageNumber,
        chunkText: m.chunk.chunkText,
        score: m.score,
      }));

      // 4. Generate grounded answer on server
      const answerRes = await fetch('/api/chat/answer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: cleanQuestion,
          history: history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          retrievedChunks,
        }),
      });

      const answerPayload = (await answerRes.json()) as {
        answer?: string;
        citations?: Citation[];
        error?: string;
      };
      if (!answerRes.ok || !answerPayload.answer) {
        throw new Error(answerPayload.error || 'AI assistant failed to generate a response.');
      }

      answerText = answerPayload.answer;
      citations = Array.isArray(answerPayload.citations) ? answerPayload.citations.slice(0, 10) : [];
    }
  }

  // 5. Persist assistant message & update conversation summary
  const assistantMsgId = sanitizeId(`msg_${crypto.randomUUID()}`);
  const assistantMsgRef = doc(db, 'conversations', conversation.id, 'messages', assistantMsgId);
  try {
    await setDoc(assistantMsgRef, {
      conversationId: conversation.id,
      userId: user.uid,
      role: 'assistant',
      content: answerText.slice(0, 20000),
      citations,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${conversation.id}/messages/${assistantMsgId}`
    );
  }

  const nextTitle =
    conversation.title === 'New Conversation' && conversation.messageCount === 0
      ? cleanQuestion.slice(0, 64) + (cleanQuestion.length > 64 ? '...' : '')
      : conversation.title;

  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      title: nextTitle,
      messageCount: conversation.messageCount + 2,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversation.id}`);
  }
}
