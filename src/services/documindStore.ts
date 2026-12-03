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
  BillingStatusResponse,
  ChatMessage,
  Citation,
  Conversation,
  DocuDocument,
  DocumentCategory,
  DocumentChunk,
  DocumentComparisonResult,
  DocumentExtraction,
  ExtractedEntityRow,
  GeneratedReport,
  PlanId,
  ReportTemplate,
  SemanticSearchHit,
  Workspace,
  WorkspaceInvite,
  WorkspaceRole,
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

// --- Subscriptions (Personal + Shared Workspace Safe) ---

export function subscribeUserDocuments(
  uid: string,
  onData: (docs: DocuDocument[]) => void
): Unsubscribe {
  const ownMap = new Map<string, DocuDocument>();
  const sharedMap = new Map<string, DocuDocument>();

  const emit = () => {
    const merged = new Map<string, DocuDocument>([...ownMap, ...sharedMap]);
    const list = Array.from(merged.values()).sort(
      (a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt)
    );
    onData(list);
  };

  const unsubOwn = onSnapshot(
    query(collection(db, 'documents'), where('userId', '==', uid)),
    (snapshot) => {
      ownMap.clear();
      for (const d of snapshot.docs) {
        ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<DocuDocument, 'id'>) });
      }
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'documents')
  );

  const unsubShared = onSnapshot(
    query(collection(db, 'documents'), where('authorizedUids', 'array-contains', uid)),
    (snapshot) => {
      sharedMap.clear();
      for (const d of snapshot.docs) {
        sharedMap.set(d.id, { id: d.id, ...(d.data() as Omit<DocuDocument, 'id'>) });
      }
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'documents')
  );

  return () => {
    unsubOwn();
    unsubShared();
  };
}

export function subscribeUserWorkspaces(
  uid: string,
  onData: (workspaces: Workspace[]) => void
): Unsubscribe {
  const q = query(collection(db, 'workspaces'), where('memberIds', 'array-contains', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Workspace, 'id'>) }))
        .sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'workspaces')
  );
}

export function subscribeWorkspaceInvites(
  uid: string,
  email: string,
  onData: (invites: WorkspaceInvite[]) => void
): Unsubscribe {
  const sentMap = new Map<string, WorkspaceInvite>();
  const receivedMap = new Map<string, WorkspaceInvite>();
  const lowerEmail = email.trim().toLowerCase();

  const emit = () => {
    const merged = new Map<string, WorkspaceInvite>([...sentMap, ...receivedMap]);
    onData(
      Array.from(merged.values()).sort(
        (a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt)
      )
    );
  };

  const unsubSent = onSnapshot(
    query(collection(db, 'workspaceInvites'), where('invitedByUid', '==', uid)),
    (snapshot) => {
      sentMap.clear();
      for (const d of snapshot.docs) {
        sentMap.set(d.id, { id: d.id, ...(d.data() as Omit<WorkspaceInvite, 'id'>) });
      }
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'workspaceInvites')
  );

  const unsubReceived = onSnapshot(
    query(collection(db, 'workspaceInvites'), where('invitedEmail', '==', lowerEmail)),
    (snapshot) => {
      receivedMap.clear();
      for (const d of snapshot.docs) {
        receivedMap.set(d.id, { id: d.id, ...(d.data() as Omit<WorkspaceInvite, 'id'>) });
      }
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'workspaceInvites')
  );

  return () => {
    unsubSent();
    unsubReceived();
  };
}

export function subscribeExtractions(
  uid: string,
  onData: (items: DocumentExtraction[]) => void
): Unsubscribe {
  const ownMap = new Map<string, DocumentExtraction>();
  const sharedMap = new Map<string, DocumentExtraction>();

  const emit = () => {
    const merged = new Map<string, DocumentExtraction>([...ownMap, ...sharedMap]);
    onData(
      Array.from(merged.values()).sort(
        (a, b) => toMillisSafe(b.updatedAt ?? b.createdAt) - toMillisSafe(a.updatedAt ?? a.createdAt)
      )
    );
  };

  const unsubOwn = onSnapshot(
    query(collection(db, 'extractions'), where('userId', '==', uid)),
    (snap) => {
      ownMap.clear();
      snap.docs.forEach((d) =>
        ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<DocumentExtraction, 'id'>) })
      );
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'extractions')
  );

  const unsubShared = onSnapshot(
    query(collection(db, 'extractions'), where('authorizedUids', 'array-contains', uid)),
    (snap) => {
      sharedMap.clear();
      snap.docs.forEach((d) =>
        sharedMap.set(d.id, { id: d.id, ...(d.data() as Omit<DocumentExtraction, 'id'>) })
      );
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'extractions')
  );

  return () => {
    unsubOwn();
    unsubShared();
  };
}

export function subscribeReports(
  uid: string,
  onData: (items: GeneratedReport[]) => void
): Unsubscribe {
  const ownMap = new Map<string, GeneratedReport>();
  const sharedMap = new Map<string, GeneratedReport>();

  const emit = () => {
    const merged = new Map<string, GeneratedReport>([...ownMap, ...sharedMap]);
    onData(
      Array.from(merged.values()).sort(
        (a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt)
      )
    );
  };

  const unsubOwn = onSnapshot(
    query(collection(db, 'reports'), where('userId', '==', uid)),
    (snap) => {
      ownMap.clear();
      snap.docs.forEach((d) =>
        ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<GeneratedReport, 'id'>) })
      );
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reports')
  );

  const unsubShared = onSnapshot(
    query(collection(db, 'reports'), where('authorizedUids', 'array-contains', uid)),
    (snap) => {
      sharedMap.clear();
      snap.docs.forEach((d) =>
        sharedMap.set(d.id, { id: d.id, ...(d.data() as Omit<GeneratedReport, 'id'>) })
      );
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reports')
  );

  return () => {
    unsubOwn();
    unsubShared();
  };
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

async function fetchAccessibleChunks(uid: string): Promise<DocumentChunk[]> {
  try {
    const [ownSnap, sharedSnap] = await Promise.all([
      getDocs(query(collection(db, 'documentChunks'), where('userId', '==', uid))),
      getDocs(
        query(collection(db, 'documentChunks'), where('authorizedUids', 'array-contains', uid))
      ),
    ]);
    const map = new Map<string, DocumentChunk>();
    for (const d of ownSnap.docs) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<DocumentChunk, 'id'>) });
    }
    for (const d of sharedSnap.docs) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<DocumentChunk, 'id'>) });
    }
    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'documentChunks');
  }
}

// --- Document Upload, OCR & Indexing ---

export async function uploadAndIndexDocument(params: {
  user: User;
  file: File;
  currentDocCount: number;
  currentBytesUsed: number;
  documentLimit: number;
  storageLimitBytes: number;
  workspaceId?: string;
  category?: DocumentCategory;
  authorizedUids?: string[];
  forceOcr?: boolean;
  onStageChange?: (stage: 'uploading' | 'extracting' | 'ocr' | 'indexing') => void;
}): Promise<string> {
  const {
    user,
    file,
    currentDocCount,
    currentBytesUsed,
    documentLimit,
    storageLimitBytes,
    workspaceId = 'personal',
    category = 'General',
    authorizedUids = [user.uid],
    forceOcr = false,
    onStageChange,
  } = params;

  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  const isTxt = lower.endsWith('.txt') || file.type === 'text/plain';
  const isPng = lower.endsWith('.png') || file.type === 'image/png';
  const isJpg = lower.endsWith('.jpg') || lower.endsWith('.jpeg') || file.type === 'image/jpeg';
  const isWebp = lower.endsWith('.webp') || file.type === 'image/webp';

  if (!isPdf && !isTxt && !isPng && !isJpg && !isWebp) {
    throw new Error(
      'Unsupported format. Supported formats: PDF (.pdf), Plain Text (.txt), and Images (.png, .jpg, .jpeg, .webp).'
    );
  }
  if (file.size <= 0) {
    throw new Error('This file is empty (0 bytes) and cannot be processed.');
  }
  if (file.size > MAX_SINGLE_FILE_BYTES) {
    throw new Error('File exceeds the 10 MB per-document upload limit.');
  }
  if (currentDocCount >= documentLimit) {
    throw new Error(
      `Document limit reached (${documentLimit} documents). Delete an old file or upgrade your plan.`
    );
  }
  if (currentBytesUsed + file.size > storageLimitBytes) {
    throw new Error(
      'Storage quota exceeded. Remove unused documents or upgrade your subscription plan.'
    );
  }

  const docId = sanitizeId(`doc_${crypto.randomUUID()}`);
  const safeFileName = file.name.trim().slice(0, 200) || 'untitled.txt';
  const initialFileType: DocuDocument['fileType'] = isPdf
    ? 'pdf'
    : isPng
    ? 'png'
    : isWebp
    ? 'webp'
    : isJpg
    ? lower.endsWith('.jpeg')
      ? 'jpeg'
      : 'jpg'
    : 'txt';
  const storagePath = `users/${user.uid}/documents/${docId}/${safeFileName}`.slice(0, 400);
  const safeAuthUids = Array.from(new Set([user.uid, ...authorizedUids])).slice(0, 20);

  const docRef = doc(db, 'documents', docId);
  try {
    await setDoc(docRef, {
      userId: user.uid,
      workspaceId,
      category,
      authorizedUids: safeAuthUids,
      fileName: safeFileName,
      storagePath,
      fileType: initialFileType,
      fileSize: file.size,
      pageCount: 0,
      chunkCount: 0,
      processingStatus: 'processing',
      ocrApplied: isPng || isJpg || isWebp || forceOcr,
      processingMethod: isPng || isJpg || isWebp || forceOcr ? 'ocr' : 'text',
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
    formData.append('currentDocCount', String(currentDocCount));
    formData.append('currentBytesUsed', String(currentBytesUsed));
    formData.append('forceOcr', String(forceOcr));

    onStageChange?.(isPng || isJpg || isWebp || forceOcr ? 'ocr' : 'extracting');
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
      ocrApplied?: boolean;
      processingMethod?: 'text' | 'ocr';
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
          workspaceId,
          authorizedUids: safeAuthUids,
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
      ocrApplied: Boolean(payload.ocrApplied),
      processingMethod: payload.processingMethod ?? 'text',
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
      // Ignore secondary error update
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

export async function updateDocumentOrganization(params: {
  document: DocuDocument;
  uid: string;
  fileName: string;
  category: DocumentCategory;
  workspaceId: string;
  authorizedUids: string[];
}): Promise<void> {
  const { document: docItem, uid, fileName, category, workspaceId, authorizedUids } = params;
  const trimmed = fileName.trim().slice(0, 200);
  if (!trimmed) throw new Error('Document name cannot be empty.');
  const safeAuth = Array.from(new Set([docItem.userId, ...authorizedUids])).slice(0, 20);

  try {
    await updateDoc(doc(db, 'documents', docItem.id), {
      fileName: trimmed,
      category,
      workspaceId,
      authorizedUids: safeAuth,
      updatedAt: serverTimestamp(),
    });

    // Keep chunk ACLs synchronized if workspace changed
    if (workspaceId !== (docItem.workspaceId ?? 'personal')) {
      const chunks = await fetchDocumentChunks(docItem.id, uid);
      for (let i = 0; i < chunks.length; i += 400) {
        const batch = writeBatch(db);
        chunks.slice(i, i + 400).forEach((c) => {
          batch.update(doc(db, 'documentChunks', c.id), {
            authorizedUids: safeAuth,
          });
        });
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docItem.id}`);
  }
}

export async function deleteDocumentAndChunks(docId: string, uid: string): Promise<void> {
  try {
    const chunks = await fetchDocumentChunks(docId, uid);
    for (let i = 0; i < chunks.length; i += 400) {
      const batch = writeBatch(db);
      chunks.slice(i, i + 400).forEach((c) => batch.delete(doc(db, 'documentChunks', c.id)));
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
  const all = await fetchAccessibleChunks(uid);
  return all
    .filter((c) => c.documentId === docId)
    .sort((a, b) => a.chunkIndex - b.chunkIndex);
}

// --- Workspaces & Collaboration ---

export async function createWorkspace(params: {
  ownerUid: string;
  ownerEmail: string;
  name: string;
  category: DocumentCategory;
  description: string;
}): Promise<string> {
  const wsId = sanitizeId(`ws_${crypto.randomUUID()}`);
  try {
    await setDoc(doc(db, 'workspaces', wsId), {
      name: params.name.trim().slice(0, 120),
      category: params.category,
      description: params.description.trim().slice(0, 400),
      ownerId: params.ownerUid,
      memberIds: [params.ownerUid],
      memberRoles: { [params.ownerUid]: 'owner' },
      memberEmails: { [params.ownerUid]: params.ownerEmail.toLowerCase() },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return wsId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${wsId}`);
  }
}

export async function updateWorkspaceDetails(
  workspaceId: string,
  updates: { name: string; category: DocumentCategory; description: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      name: updates.name.trim().slice(0, 120),
      category: updates.category,
      description: updates.description.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

export async function inviteWorkspaceMember(params: {
  workspace: Workspace;
  invitedByUid: string;
  invitedByName: string;
  invitedEmail: string;
  role: 'editor' | 'viewer';
}): Promise<void> {
  const lowerEmail = params.invitedEmail.trim().toLowerCase();
  if (!lowerEmail || !lowerEmail.includes('@')) {
    throw new Error('Enter a valid email address.');
  }
  const existingEmails = Object.values(params.workspace.memberEmails).map((e) => e.toLowerCase());
  if (existingEmails.includes(lowerEmail)) {
    throw new Error('This user is already a member of the workspace.');
  }
  if (params.workspace.memberIds.length >= 20) {
    throw new Error('Workspace member limit (20 seats) reached.');
  }

  const inviteId = sanitizeId(`inv_${crypto.randomUUID()}`);
  try {
    await setDoc(doc(db, 'workspaceInvites', inviteId), {
      workspaceId: params.workspace.id,
      workspaceName: params.workspace.name,
      category: params.workspace.category,
      invitedByUid: params.invitedByUid,
      invitedByName: params.invitedByName.slice(0, 120),
      invitedEmail: lowerEmail,
      role: params.role,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaceInvites/${inviteId}`);
  }
}

export async function acceptWorkspaceInvite(
  invite: WorkspaceInvite,
  workspace: Workspace | undefined,
  user: User
): Promise<void> {
  if (!user.email) throw new Error('Verified email required.');
  try {
    // 1. Update workspace membership first while invite status is still 'pending' (so rule get() succeeds)
    if (workspace) {
      const nextMembers = Array.from(new Set([...workspace.memberIds, user.uid])).slice(0, 20);
      await updateDoc(doc(db, 'workspaces', workspace.id), {
        memberIds: nextMembers,
        memberRoles: { ...workspace.memberRoles, [user.uid]: invite.role },
        memberEmails: { ...workspace.memberEmails, [user.uid]: user.email.toLowerCase() },
        lastInviteId: invite.id,
        updatedAt: serverTimestamp(),
      });
    } else {
      // Fallback: if workspace wasn't subscribed yet, fetch it directly
      const wsSnap = await getDocs(
        query(collection(db, 'workspaces'), where('ownerId', '==', invite.invitedByUid))
      );
      const targetWs = wsSnap.docs.find((d) => d.id === invite.workspaceId);
      if (!targetWs) {
        throw new Error('Workspace no longer exists.');
      }
      const wsData = targetWs.data() as Omit<Workspace, 'id'>;
      const nextMembers = Array.from(new Set([...wsData.memberIds, user.uid])).slice(0, 20);
      await updateDoc(targetWs.ref, {
        memberIds: nextMembers,
        memberRoles: { ...wsData.memberRoles, [user.uid]: invite.role },
        memberEmails: { ...wsData.memberEmails, [user.uid]: user.email.toLowerCase() },
        lastInviteId: invite.id,
        updatedAt: serverTimestamp(),
      });
    }

    // 2. Mark invite accepted
    await updateDoc(doc(db, 'workspaceInvites', invite.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaceInvites/${invite.id}`);
  }
}

export async function syncWorkspaceDocumentAccess(
  workspace: Workspace,
  documents: DocuDocument[],
  uid: string
): Promise<void> {
  const wsDocs = documents.filter((d) => d.workspaceId === workspace.id);
  for (const docItem of wsDocs) {
    const nextAuth = Array.from(new Set([docItem.userId, ...workspace.memberIds])).slice(0, 20);
    await updateDoc(doc(db, 'documents', docItem.id), {
      authorizedUids: nextAuth,
      updatedAt: serverTimestamp(),
    });
    const chunks = await fetchDocumentChunks(docItem.id, uid);
    for (let i = 0; i < chunks.length; i += 400) {
      const batch = writeBatch(db);
      chunks.slice(i, i + 400).forEach((c) => {
        batch.update(doc(db, 'documentChunks', c.id), { authorizedUids: nextAuth });
      });
      await batch.commit();
    }
  }
}

export async function updateInviteStatus(
  inviteId: string,
  status: 'declined' | 'revoked'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaceInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaceInvites/${inviteId}`);
  }
}

export async function updateWorkspaceMemberRole(
  workspace: Workspace,
  memberUid: string,
  role: 'editor' | 'viewer'
): Promise<void> {
  if (memberUid === workspace.ownerId) return;
  try {
    await updateDoc(doc(db, 'workspaces', workspace.id), {
      memberRoles: { ...workspace.memberRoles, [memberUid]: role },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspace.id}`);
  }
}

export async function removeWorkspaceMember(
  workspace: Workspace,
  memberUid: string,
  documents: DocuDocument[]
): Promise<void> {
  if (memberUid === workspace.ownerId) return;
  const nextMembers = workspace.memberIds.filter((id) => id !== memberUid);
  const nextRoles = { ...workspace.memberRoles };
  const nextEmails = { ...workspace.memberEmails };
  delete nextRoles[memberUid];
  delete nextEmails[memberUid];

  try {
    await updateDoc(doc(db, 'workspaces', workspace.id), {
      memberIds: nextMembers,
      memberRoles: nextRoles,
      memberEmails: nextEmails,
      updatedAt: serverTimestamp(),
    });

    const updatedWorkspace: Workspace = {
      ...workspace,
      memberIds: nextMembers,
      memberRoles: nextRoles,
      memberEmails: nextEmails,
    };
    await syncWorkspaceDocumentAccess(updatedWorkspace, documents, workspace.ownerId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspace.id}`);
  }
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}`);
  }
}

// --- Semantic Search ---

export async function semanticSearchDocuments(params: {
  user: User;
  queryText: string;
  documents: DocuDocument[];
  workspaceFilter?: string;
  categoryFilter?: string;
}): Promise<SemanticSearchHit[]> {
  const { user, queryText, documents, workspaceFilter = 'all', categoryFilter = 'all' } = params;
  const cleanQuery = queryText.trim();
  if (!cleanQuery) return [];

  const readyDocs = documents.filter((d) => {
    if (d.processingStatus !== 'ready') return false;
    if (workspaceFilter !== 'all' && (d.workspaceId ?? 'personal') !== workspaceFilter) return false;
    if (categoryFilter !== 'all' && (d.category ?? 'General') !== categoryFilter) return false;
    return true;
  });

  if (readyDocs.length === 0) return [];
  const docMap = new Map(readyDocs.map((d) => [d.id, d]));

  const allChunks = await fetchAccessibleChunks(user.uid);
  const scopedChunks = allChunks.filter((c) => docMap.has(c.documentId));
  if (scopedChunks.length === 0) return [];

  const token = await user.getIdToken();
  const res = await fetch('/api/embeddings/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query: cleanQuery }),
  });
  const payload = (await res.json()) as { embedding?: number[]; error?: string };
  if (!res.ok || !payload.embedding) {
    throw new Error(payload.error || 'Semantic search failed.');
  }

  const queryVec = payload.embedding;
  return scopedChunks
    .map((chunk) => {
      const sem = cosineSimilarity(queryVec, chunk.embedding);
      const lex = lexicalOverlapScore(cleanQuery, chunk.chunkText);
      const score = sem * 0.8 + lex * 0.2;
      const docMeta = docMap.get(chunk.documentId)!;
      return {
        chunkId: chunk.id,
        documentId: chunk.documentId,
        fileName: docMeta.fileName,
        category: docMeta.category ?? 'General',
        workspaceId: docMeta.workspaceId ?? 'personal',
        pageNumber: chunk.pageNumber,
        excerpt: chunk.chunkText,
        score,
      };
    })
    .filter((hit) => hit.score >= 0.22)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
}

// --- Document Comparison ---

export async function compareTwoDocuments(params: {
  user: User;
  docA: DocuDocument;
  docB: DocuDocument;
}): Promise<DocumentComparisonResult> {
  const { user, docA, docB } = params;
  const [chunksA, chunksB] = await Promise.all([
    fetchDocumentChunks(docA.id, user.uid),
    fetchDocumentChunks(docB.id, user.uid),
  ]);

  const token = await user.getIdToken();
  const res = await fetch('/api/documents/compare', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      docAName: docA.fileName,
      docAChunks: chunksA.map((c) => ({ pageNumber: c.pageNumber, chunkText: c.chunkText })),
      docBName: docB.fileName,
      docBChunks: chunksB.map((c) => ({ pageNumber: c.pageNumber, chunkText: c.chunkText })),
    }),
  });

  const payload = (await res.json()) as DocumentComparisonResult & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Document comparison failed.');
  }
  return payload;
}

// --- Structured Extraction ---

export async function runDocumentExtraction(params: {
  user: User;
  document: DocuDocument;
}): Promise<string> {
  const { user, document: docItem } = params;
  const chunks = await fetchDocumentChunks(docItem.id, user.uid);
  const token = await user.getIdToken();

  const res = await fetch('/api/documents/extract', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      documentName: docItem.fileName,
      chunks: chunks.map((c) => ({ pageNumber: c.pageNumber, chunkText: c.chunkText })),
    }),
  });

  const payload = (await res.json()) as {
    summary?: string;
    fields?: ExtractedEntityRow[];
    error?: string;
  };
  if (!res.ok || !payload.fields) {
    throw new Error(payload.error || 'Extraction failed.');
  }

  const extId = sanitizeId(`ext_${crypto.randomUUID()}`);
  const safeAuth = Array.from(
    new Set([user.uid, docItem.userId, ...(docItem.authorizedUids ?? [])])
  ).slice(0, 20);

  try {
    await setDoc(doc(db, 'extractions', extId), {
      documentId: docItem.id,
      documentName: docItem.fileName,
      userId: user.uid,
      workspaceId: docItem.workspaceId ?? 'personal',
      authorizedUids: safeAuth,
      summary: (payload.summary ?? '').slice(0, 2000),
      fields: payload.fields.slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return extId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `extractions/${extId}`);
  }
}

export async function saveExtractionEdits(
  extractionId: string,
  fields: ExtractedEntityRow[],
  summary: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'extractions', extractionId), {
      fields: fields.slice(0, 200),
      summary: summary.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `extractions/${extractionId}`);
  }
}

export async function deleteExtraction(extractionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'extractions', extractionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `extractions/${extractionId}`);
  }
}

// --- AI Reports ---

export async function generateAndSaveReport(params: {
  user: User;
  documents: DocuDocument[];
  template: ReportTemplate;
  focusTopic?: string;
}): Promise<string> {
  const { user, documents, template, focusTopic } = params;
  if (documents.length === 0) {
    throw new Error('Select at least one indexed document.');
  }

  const allChunks = await fetchAccessibleChunks(user.uid);
  const selectedIds = new Set(documents.map((d) => d.id));
  const docNameMap = new Map(documents.map((d) => [d.id, d.fileName]));

  const relevantChunks = allChunks
    .filter((c) => selectedIds.has(c.documentId))
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .slice(0, 65)
    .map((c) => ({
      chunkId: c.id,
      documentId: c.documentId,
      fileName: docNameMap.get(c.documentId) ?? 'Document',
      pageNumber: c.pageNumber,
      chunkText: c.chunkText,
    }));

  if (relevantChunks.length === 0) {
    throw new Error('Selected documents contain no indexed text chunks.');
  }

  const token = await user.getIdToken();
  const res = await fetch('/api/reports/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      template,
      focusTopic,
      chunks: relevantChunks,
    }),
  });

  const payload = (await res.json()) as Omit<
    GeneratedReport,
    'id' | 'userId' | 'workspaceId' | 'authorizedUids' | 'template' | 'documentIds' | 'documentNames' | 'createdAt'
  > & { error?: string };

  if (!res.ok || !payload.title) {
    throw new Error(payload.error || 'Failed to generate report.');
  }

  const reportId = sanitizeId(`rep_${crypto.randomUUID()}`);
  const firstWorkspaceId = documents[0]?.workspaceId ?? 'personal';
  const sameWorkspace = documents.every((d) => (d.workspaceId ?? 'personal') === firstWorkspaceId);
  const workspaceId = sameWorkspace ? firstWorkspaceId : 'personal';
  const authorizedUids = sameWorkspace
    ? Array.from(new Set([user.uid, ...(documents[0]?.authorizedUids ?? [])])).slice(0, 20)
    : [user.uid];

  try {
    await setDoc(doc(db, 'reports', reportId), {
      userId: user.uid,
      workspaceId,
      authorizedUids,
      title: payload.title.slice(0, 200),
      template,
      documentIds: documents.map((d) => d.id).slice(0, 50),
      documentNames: documents.map((d) => d.fileName).slice(0, 50),
      executiveSummary: payload.executiveSummary.slice(0, 10000),
      keyFindings: payload.keyFindings.slice(0, 50),
      actionItems: payload.actionItems.slice(0, 50),
      risksAndGaps: payload.risksAndGaps.slice(0, 50),
      citations: payload.citations.slice(0, 30),
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${reportId}`);
  }
}

// --- Conversations & Multi-Document Chat ---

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
      'No indexed documents are currently selected or ready. Upload a PDF, TXT, or scanned image in My Documents (or wait for processing to finish) to ask questions.';
  } else {
    const allChunks = await fetchAccessibleChunks(user.uid);
    const candidateChunks = allChunks.filter((c) => activeDocIds.has(c.documentId));

    if (candidateChunks.length === 0) {
      answerText =
        'No indexed text chunks were found for the selected documents. Try re-uploading your document.';
    } else {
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
        /\b(summarize|summary|overview|main points|explain|key points|what is this|compare|across)\b/i.test(
          cleanQuestion
        );

      const scored = candidateChunks
        .map((chunk) => {
          const sem = cosineSimilarity(queryVector, chunk.embedding);
          const lex = lexicalOverlapScore(cleanQuestion, chunk.chunkText);
          const combined = sem * 0.85 + lex * 0.15;
          return { chunk, score: combined };
        })
        .sort((a, b) => b.score - a.score);

      const threshold = isBroadOverview ? 0.14 : 0.27;
      let topMatches = scored.filter((s) => s.score >= threshold);

      // Ensure multi-document representation when multiple files are selected
      if (activeDocIds.size > 1) {
        const balanced: typeof topMatches = [];
        const perDocCount = new Map<string, number>();
        for (const item of topMatches) {
          const cnt = perDocCount.get(item.chunk.documentId) ?? 0;
          if (cnt < 3) {
            balanced.push(item);
            perDocCount.set(item.chunk.documentId, cnt + 1);
          }
          if (balanced.length >= 10) break;
        }
        topMatches = balanced;
      } else {
        topMatches = topMatches.slice(0, 8);
      }

      if (isBroadOverview && topMatches.length === 0) {
        topMatches = scored.slice(0, 6);
      }

      const retrievedChunks = topMatches.map((m) => ({
        chunkId: m.chunk.id,
        documentId: m.chunk.documentId,
        fileName: docNameMap.get(m.chunk.documentId) ?? 'Document',
        pageNumber: m.chunk.pageNumber,
        chunkText: m.chunk.chunkText,
        score: m.score,
      }));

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

// --- Billing & Server Analytics ---

export async function fetchBillingStatus(user: User): Promise<BillingStatusResponse> {
  const token = await user.getIdToken();
  const res = await fetch('/api/billing/status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as BillingStatusResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load subscription & usage status.');
  }
  return data;
}

export async function initiatePlanCheckout(
  user: User,
  planId: Exclude<PlanId, 'free'>
): Promise<{
  checkoutUrl?: string;
  status?: string;
  message?: string;
  configured?: boolean;
  missingEnv?: string[];
  error?: string;
}> {
  const token = await user.getIdToken();
  const res = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planId }),
  });
  return (await res.json()) as {
    checkoutUrl?: string;
    status?: string;
    message?: string;
    configured?: boolean;
    missingEnv?: string[];
    error?: string;
  };
}

export async function downgradePlanToFree(user: User): Promise<void> {
  const token = await user.getIdToken();
  const res = await fetch('/api/billing/downgrade', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error || 'Failed to switch plan.');
  }
}
