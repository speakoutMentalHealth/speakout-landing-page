import { initializeApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { readDashboard, PlatformError, type Dashboard } from './platform';
import { classifyWorkspace, resolveStageWorkspace, type Workspace } from './role-workspaces';
import { readLibrary, type LibraryRequest, type LibraryResult } from './library-api';
import { readAcademy, type AcademyRequest, type AcademyResult } from './academy-api';
import { readMindCheckStatus } from './mindcheck-api';
import type { MindCheckStatus } from './mindcheck-model';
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

export async function loadStageRole(user: User): Promise<Workspace> {
  if (!auth || !db || auth.currentUser?.uid !== user.uid) throw new PlatformError('Sign in again.', 401);
  const snapshot = await getDocFromServer(doc(db, 'users', user.uid));
  if (auth.currentUser?.uid !== user.uid) throw new PlatformError('Sign in again.', 401);
  const result = classifyWorkspace(snapshot.exists() && snapshot.id === user.uid && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites ? snapshot.data() : null, user.uid);
  if (result.state === 'approved') return result.workspace;
  if (result.state === 'not-approved') throw new PlatformError('This account is not currently approved.', 403);
  if (result.state === 'unsupported') throw new PlatformError('A Community workspace has not been assigned to this account.', 403);
  throw new PlatformError('Your SpeakOut profile could not be verified.', 403);
}

export function loadStageWorkspace(user: User): Promise<{workspace: Workspace; dashboard: Dashboard|null}> {
  return resolveStageWorkspace(() => loadStageRole(user), () => readDashboard(() => user.getIdToken(), user.uid));
}

/** Revalidate the approved account before and after each protected Academy read. */
export async function loadStageAcademy(user: User, request: AcademyRequest): Promise<AcademyResult> {
  const previous = await loadStageRole(user);
  const result = await readAcademy(() => user.getIdToken(),request);
  const current = await loadStageRole(user);
  if (previous.role !== current.role) throw new PlatformError('Your account role changed. Sign in again.',403);
  return result;
}

export async function closeStageSession(): Promise<void> {
  if (auth) await signOut(auth);
}

export function friendlyAuthError(error: unknown): string {
  if (error instanceof PlatformError) return error.message;
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return 'Check your connection, then try again.';
  if (code === 'auth/too-many-requests') return 'Please wait before trying to sign in again.';
  if (code === 'permission-denied') return 'This account is not permitted to access the service.';
  return 'Could not sign in or load your account. Check your synthetic staging credentials and try again.';
}

/** Protected Library calls revalidate the currently approved profile before and after reading. */
export async function loadStageLibrary(user: User, request: LibraryRequest): Promise<LibraryResult> {
  const verify=async()=>{try{return await loadStageRole(user);}catch(error){if(error instanceof PlatformError&&error.status===403)throw new PlatformError(error.message,401);throw error;}};
  const previous=await verify();
  const result=await readLibrary(()=>user.getIdToken(),request);
  const current=await verify();
  if(previous.role!==current.role)throw new PlatformError('Your account role changed. Sign in again.',401);
  return result;
}

/** Read only the approved current member's synthetic staging status. */
export async function loadStageMindCheckStatus(user:User):Promise<MindCheckStatus>{
  const previous=await loadStageRole(user);
  const result=await readMindCheckStatus(()=>user.getIdToken());
  const current=await loadStageRole(user);
  if(previous.role!==current.role)throw new PlatformError('Your account role changed. Sign in again.',401);
  return result;
}
