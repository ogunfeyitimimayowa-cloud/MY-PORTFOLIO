# Security Specification — DocuMind AI Firestore Rules

## 1. Data Invariants

1. **Profile Isolation**: A profile document `/profiles/{userId}` can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`. No user can list other profiles.
2. **Document Ownership**: A document `/documents/{documentId}` must always carry `userId == request.auth.uid`, immutable after creation. File types are strictly constrained to `['pdf', 'txt']`, file sizes to `(0, 15728640]`, and `processingStatus` to `['pending', 'processing', 'ready', 'error']`.
3. **Chunk Relational Integrity**: A chunk `/documentChunks/{chunkId}` can only be created if the referenced `/documents/{documentId}` already exists and belongs to `request.auth.uid`. Chunks are immutable once written (`allow update: if false`).
4. **Conversation Isolation**: A conversation `/conversations/{conversationId}` is readable, creatable, updatable, and deletable exclusively by its verified owner (`userId == request.auth.uid`). `documentIds` is bounded to `<= 50` entries.
5. **Message Master Gate**: A message `/conversations/{conversationId}/messages/{messageId}` can only be created or deleted when the parent `/conversations/{conversationId}` exists and belongs to `request.auth.uid`. Messages are append-only (`allow update: if false`).
6. **Temporal Integrity & Anti-Update-Gap**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt == request.time`. Every `create` validates exact allowed keys (`hasAll` + `hasOnly`); every `update` validates `isValid[Entity](incoming())` and explicit `affectedKeys().hasOnly(...)` action branches.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. Unauthenticated read of `/profiles/user1`.
2. Authenticated unverified (`email_verified: false`) create on `/profiles/user1`.
3. Cross-user profile read: `user2` reading `/profiles/user1`.
4. Shadow field injection on profile create: adding `isAdmin: true`.
5. Oversized ID poisoning: creating `/documents/${'a'.repeat(300)}`.
6. Identity spoofing on document create: `user2` creating a document with `userId: 'user1'`.
7. Client timestamp forgery: creating a document with backdated `createdAt` != `request.time`.
8. Blanket list query on `/documents` without `userId == request.auth.uid` filter.
9. Orphaned chunk creation: creating `/documentChunks/c1` referencing a nonexistent `documentId`.
10. Cross-owner chunk hijacking: `user2` creating `/documentChunks/c1` referencing `user1`'s `documentId`.
11. Unbounded array injection: creating a conversation with 51 `documentIds` or chunk with 2000-element `embedding`.
12. Message update tampering: attempting to `update` an existing `/conversations/conv1/messages/m1` content after creation.
