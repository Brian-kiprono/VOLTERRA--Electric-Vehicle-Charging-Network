import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured, testFirestoreConnection } from '../lib/firebase';
import { ensureUserDocuments } from '../services/firestoreService';
import type { UserAccount, UserProfile, UserRole } from '../types/volterra';

interface AuthContextValue {
  firebaseUser: User | null;
  account: UserAccount | null;
  profile: UserProfile | null;
  role: UserRole | 'guest';
  isAdmin: boolean;
  isOperatorOrOwner: boolean;
  authReady: boolean;
  firestoreConnected: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    accountType: 'driver' | 'owner';
  }) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUserDocs: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminFlag, setIsAdminFlag] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUser = async (user: User, requestedRole?: 'driver' | 'owner') => {
    try {
      const result = await ensureUserDocuments({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'VOLTERRA Driver',
        photoUrl: user.photoURL || undefined,
        requestedRole,
      });
      setAccount(result.account);
      setProfile(result.profile);
      setIsAdminFlag(result.isAdmin);
    } catch (err) {
      console.error('Failed to sync user profile:', err);
    }
  };

  useEffect(() => {
    testFirestoreConnection().then((res) => {
      setFirestoreConnected(res.connected);
    });

    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncUser(user);
      } else {
        setAccount(null);
        setProfile(null);
        setIsAdminFlag(false);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const mapAuthErrorMessage = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Incorrect email or password. Please check your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Try signing in instead.';
      case 'auth/weak-password':
        return 'Password should be at least 6 characters long.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment before trying again.';
      case 'auth/popup-closed-by-user':
        return 'Sign-in popup was closed before completing authentication.';
      case 'auth/operation-not-allowed':
        return 'This sign-in provider is not enabled yet in Firebase Authentication Console. Try Google Sign-In or enable Email/Password in Firebase Console.';
      case 'auth/network-request-failed':
        return 'Network error while reaching authentication servers. Check your connection.';
      default:
        return err instanceof Error ? err.message : 'Authentication request failed.';
    }
  };

  const signInWithGoogle = async () => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncUser(cred.user);
    } catch (err) {
      const msg = mapAuthErrorMessage(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await syncUser(cred.user);
    } catch (err) {
      const msg = mapAuthErrorMessage(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const registerWithEmail = async (params: {
    email: string;
    password: string;
    displayName: string;
    accountType: 'driver' | 'owner';
  }) => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
      await updateProfile(cred.user, { displayName: params.displayName.trim() });
      await sendEmailVerification(cred.user);
      await syncUser(cred.user, params.accountType);
    } catch (err) {
      const msg = mapAuthErrorMessage(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const sendPasswordReset = async (email: string) => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = mapAuthErrorMessage(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const logout = async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
    setAccount(null);
    setProfile(null);
    setIsAdminFlag(false);
  };

  const refreshUserDocs = async () => {
    if (firebaseUser) {
      await firebaseUser.reload();
      await syncUser(firebaseUser);
    }
  };

  const role: UserRole | 'guest' = account?.role || (firebaseUser ? 'driver' : 'guest');
  const isAdmin = Boolean(firebaseUser?.emailVerified && (isAdminFlag || role === 'admin'));
  const isOperatorOrOwner = isAdmin || role === 'operator' || role === 'owner';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        account,
        profile,
        role,
        isAdmin,
        isOperatorOrOwner,
        authReady,
        firestoreConnected,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        sendPasswordReset,
        logout,
        refreshUserDocs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
