import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import type { UserProfile } from '@/src/types/documind';

export const DEFAULT_DOCUMENT_LIMIT = 25;
export const DEFAULT_STORAGE_LIMIT_BYTES = 25 * 1024 * 1024; // 25 MB

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authReady: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfileName: (fullName: string) => Promise<void>;
  updateUsageLimits: (documentLimit: number, storageLimitMb: number) => Promise<void>;
  updateUserPassword: (newPassword: string) => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function formatAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completion.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Authentication. Enable it in Firebase Console -> Authentication -> Sign-in method, or use Continue with Google.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized for Firebase sign-in yet. Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before changing your password or deleting your account.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);

  const ensureProfile = async (currentUser: User): Promise<void> => {
    if (!currentUser.emailVerified) {
      setProfile(null);
      return;
    }

    const profileRef = doc(db, 'profiles', currentUser.uid);
    try {
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const displayName =
          currentUser.displayName?.trim() ||
          currentUser.email?.split('@')[0] ||
          'Workspace User';
        const newProfile = {
          userId: currentUser.uid,
          fullName: displayName.slice(0, 120),
          email: (currentUser.email || 'user@documind.ai').slice(0, 254),
          documentLimit: DEFAULT_DOCUMENT_LIMIT,
          storageLimitBytes: DEFAULT_STORAGE_LIMIT_BYTES,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(profileRef, newProfile);
        const createdSnap = await getDoc(profileRef);
        if (createdSnap.exists()) {
          setProfile(createdSnap.data() as UserProfile);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `profiles/${currentUser.uid}`);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await ensureProfile(nextUser);
        } catch (err) {
          console.error('Failed to synchronize user profile:', err);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureProfile(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user.emailVerified) {
      await ensureProfile(cred.user);
    }
  };

  const registerWithEmail = async (fullName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: fullName.trim() });
    await sendEmailVerification(cred.user);
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (!auth.currentUser) throw new Error('No active user session.');
    await sendEmailVerification(auth.currentUser);
  };

  const refreshUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setUser({ ...updated } as User);
    if (updated.emailVerified) {
      await ensureProfile(updated);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setProfile(null);
  };

  const updateProfileName = async (fullName: string) => {
    if (!auth.currentUser) throw new Error('Not authenticated.');
    const trimmed = fullName.trim().slice(0, 120);
    if (!trimmed) throw new Error('Full name cannot be empty.');
    await updateProfile(auth.currentUser, { displayName: trimmed });
    const profileRef = doc(db, 'profiles', auth.currentUser.uid);
    try {
      await updateDoc(profileRef, {
        fullName: trimmed,
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(profileRef);
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${auth.currentUser.uid}`);
    }
  };

  const updateUsageLimits = async (documentLimit: number, storageLimitMb: number) => {
    if (!auth.currentUser) throw new Error('Not authenticated.');
    const clampedDocs = Math.max(1, Math.min(500, Math.round(documentLimit)));
    const clampedBytes = Math.max(1, Math.min(1024, Math.round(storageLimitMb))) * 1024 * 1024;
    const profileRef = doc(db, 'profiles', auth.currentUser.uid);
    try {
      await updateDoc(profileRef, {
        documentLimit: clampedDocs,
        storageLimitBytes: clampedBytes,
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(profileRef);
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${auth.currentUser.uid}`);
    }
  };

  const updateUserPassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Not authenticated.');
    await updatePassword(auth.currentUser, newPassword);
  };

  const deleteAccountAndData = async () => {
    if (!auth.currentUser) throw new Error('Not authenticated.');
    const uid = auth.currentUser.uid;

    // 1. Delete all documentChunks
    try {
      const chunksSnap = await getDocs(
        query(collection(db, 'documentChunks'), where('userId', '==', uid))
      );
      for (let i = 0; i < chunksSnap.docs.length; i += 400) {
        const batch = writeBatch(db);
        chunksSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'documentChunks');
    }

    // 2. Delete all documents
    try {
      const docsSnap = await getDocs(
        query(collection(db, 'documents'), where('userId', '==', uid))
      );
      for (let i = 0; i < docsSnap.docs.length; i += 400) {
        const batch = writeBatch(db);
        docsSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'documents');
    }

    // 3. Delete all conversations & their messages
    try {
      const convSnap = await getDocs(
        query(collection(db, 'conversations'), where('userId', '==', uid))
      );
      for (const convDoc of convSnap.docs) {
        const msgSnap = await getDocs(
          query(
            collection(db, 'conversations', convDoc.id, 'messages'),
            where('userId', '==', uid)
          )
        );
        for (let i = 0; i < msgSnap.docs.length; i += 400) {
          const batch = writeBatch(db);
          msgSnap.docs.slice(i, i + 400).forEach((m) => batch.delete(m.ref));
          await batch.commit();
        }
        await deleteDoc(convDoc.ref);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'conversations');
    }

    // 4. Delete profile
    try {
      await deleteDoc(doc(db, 'profiles', uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `profiles/${uid}`);
    }

    // 5. Delete Firebase Auth user
    await deleteUser(auth.currentUser);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authReady,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendResetEmail,
        resendVerification,
        refreshUser,
        signOut,
        updateProfileName,
        updateUsageLimits,
        updateUserPassword,
        deleteAccountAndData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
