import { initializeApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { pilotProfileStatus, readDashboard, PlatformError, type Dashboard } from './platform';
import { STAGING_FIREBASE_CONFIG } from './staging-config';

// Native device pilot is explicitly enabled during a synthetic staging test only.
export const STAGING_AUTH_ENABLED = process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH === '1';
const app = STAGING_AUTH_ENABLED ? initializeApp(STAGING_FIREBASE_CONFIG, 'speakout-community-staging') : null;
const auth = app ? initializeAuth(app, { persistence: inMemoryPersistence }) : null;
const db = app ? getFirestore(app) : null;

export async function openStageSession(email: string, password: string): Promise<User> {
  if (!auth) throw new Error('Staging sign-in is not enabled in this build.');
  return (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
}

export async function loadLearning(user: User): Promise<Dashboard> {
  if (!auth || !db || auth.currentUser?.uid !== user.uid) throw new PlatformError('Sign in again.', 401);
  const snapshot = await getDocFromServer(doc(db, 'users', user.uid));
  const state = pilotProfileStatus(snapshot.exists() ? snapshot.data() : null);
  if (state !== 'approved') {
    if (state === 'pending') throw new PlatformError('This account is not currently approved.', 403);
    if (state === 'unsupported-role') throw new PlatformError('This device pilot currently supports approved student accounts only.', 403);
    throw new PlatformError('A SpeakOut student profile is unavailable.', 403);
  }
  return readDashboard(() => user.getIdToken(), user.uid);
}

export async function closeStageSession(): Promise<void> {
  if (auth) await signOut(auth);
}

export function friendlyAuthError(error: unknown): string {
  if (error instanceof PlatformError) return error.message;
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return 'Check your connection, then try again.';
  if (code === 'auth/too-many-requests') return 'Please wait before trying to sign in again.';
  if (code === 'permission-denied') return 'This student account is not permitted to access the service.';
  return 'Could not sign in or load your account. Check your synthetic staging credentials and try again.';
}
