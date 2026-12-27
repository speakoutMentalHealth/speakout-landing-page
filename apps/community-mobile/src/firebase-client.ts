import { initializeApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, runTransaction } from 'firebase/firestore';
import { loadCorePractice, updateCorePractice, STUDY_MARKER_KIND, type CoreMarkerPort } from './core-study-model';
import { readDashboard, PlatformError, type Dashboard } from './platform';
import { classifyWorkspace, resolveStageWorkspace, type Workspace } from './role-workspaces';
import { readLibrary, type LibraryRequest, type LibraryResult } from './library-api';
import { readAcademy, type AcademyRequest, type AcademyResult } from './academy-api';
import { readMindCheckStatus } from './mindcheck-api';
import type { MindCheckStatus } from './mindcheck-model';
import { STAGING_FIREBASE_CONFIG } from './staging-config';
import { nativeAuthEnvironment, PRODUCTION_FIREBASE_CONFIG } from './native-environment';

// Explicit compile-time environments. Default visitor build has no authenticated Firebase client.
export const NATIVE_ENVIRONMENT = nativeAuthEnvironment(process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH,process.env.EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH);
export const STAGING_AUTH_ENABLED = NATIVE_ENVIRONMENT === 'staging';
export const PRODUCTION_CANDIDATE = NATIVE_ENVIRONMENT === 'production-candidate';
export const PRODUCTION_STORE_RELEASE = process.env.EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE === '1';
if(PRODUCTION_STORE_RELEASE&&!PRODUCTION_CANDIDATE)throw new Error('Store builds must use the authorized production environment.');
export const NATIVE_AUTH_ENABLED = STAGING_AUTH_ENABLED || PRODUCTION_CANDIDATE;
const app = STAGING_AUTH_ENABLED ? initializeApp(STAGING_FIREBASE_CONFIG, 'speakout-community-staging') :
  PRODUCTION_CANDIDATE ? initializeApp(PRODUCTION_FIREBASE_CONFIG,'speakout-community-production-candidate') : null;
const auth = app ? initializeAuth(app, { persistence: inMemoryPersistence }) : null;
const db = app ? getFirestore(app) : null;

export async function openStageSession(email: string, password: string): Promise<User> {
  if (!auth) throw new Error('Account sign-in is not enabled in this build.');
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
  return resolveStageWorkspace(() => loadStageRole(user), () => readDashboard(() => user.getIdToken(),user.uid,fetch,PRODUCTION_CANDIDATE?'production-candidate':'staging'));
}

/** Revalidate the approved account before and after each protected Academy read. */
export async function loadStageAcademy(user: User, request: AcademyRequest): Promise<AcademyResult> {
  if(!STAGING_AUTH_ENABLED)throw new PlatformError('Use the approved web Academy for this service.',403);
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
  return STAGING_AUTH_ENABLED?'Could not sign in or load your account. Check your synthetic staging credentials and try again.':'Could not sign in or load your approved account. Check your credentials and try again.';
}

/** Protected Library calls revalidate the currently approved profile before and after reading. */
export async function loadStageLibrary(user: User, request: LibraryRequest): Promise<LibraryResult> {
  if(!STAGING_AUTH_ENABLED)throw new PlatformError('Use the approved web library for this service.',403);
  const verify=async()=>{try{return await loadStageRole(user);}catch(error){if(error instanceof PlatformError&&error.status===403)throw new PlatformError(error.message,401);throw error;}};
  const previous=await verify();
  const result=await readLibrary(()=>user.getIdToken(),request);
  const current=await verify();
  if(previous.role!==current.role)throw new PlatformError('Your account role changed. Sign in again.',401);
  return result;
}

/** Read only the approved current member's synthetic staging status. */
export async function loadStageMindCheckStatus(user:User):Promise<MindCheckStatus>{
  if(!STAGING_AUTH_ENABLED)throw new PlatformError('Use MindCheck’s own web safeguards for this service.',403);
  const previous=await loadStageRole(user);
  const result=await readMindCheckStatus(()=>user.getIdToken());
  const current=await loadStageRole(user);
  if(previous.role!==current.role)throw new PlatformError('Your account role changed. Sign in again.',401);
  return result;
}


// Native classroom practice is deliberately staging-only until cross-device
// acceptance and release-owner approval. Never store answers or scores.
function stagingCorePort(user:User,sessionActive:()=>boolean):CoreMarkerPort {
  if(!STAGING_AUTH_ENABLED||!auth||!db||PRODUCTION_CANDIDATE||db.app.options.projectId!==STAGING_FIREBASE_CONFIG.projectId)throw new PlatformError('Native classroom practice is not enabled for this build.',403);
  const store=db,client=auth;
  const active=()=>sessionActive()&&client.currentUser?.uid===user.uid;
  const assertActive=()=>{if(!active())throw new PlatformError('Sign in again.',401);};
  const verify=async()=>{assertActive();const role=await loadStageRole(user);assertActive();if(role.role!=='student')throw new PlatformError('An approved student account is required.',403);};
  const reference=(planId:string)=>doc(store,'communityStudyProgress',user.uid,'plans',planId);
  return {active,verify,
    async read(planId){
      assertActive();const snapshot=await getDocFromServer(reference(planId));assertActive();
      if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)throw new PlatformError('Reconnect to confirm your practice.');
      return snapshot.exists()?snapshot.data():undefined;
    },
    async transact(planId,compute){
      assertActive();const ref=reference(planId);
      return runTransaction(store,async tx=>{
        assertActive();const snapshot=await tx.get(ref);assertActive();
        const mask=compute(snapshot.exists()?snapshot.data():undefined);assertActive();
        if(mask===0){if(snapshot.exists())tx.delete(ref);}
        else tx.set(ref,{kind:STUDY_MARKER_KIND,mask});
        return mask;
      });
    },
  };
}
export function loadStageCorePractice(user:User,active:()=>boolean,planId:string):Promise<number>{
  return loadCorePractice(stagingCorePort(user,active),planId);
}
export function setStageCorePractice(user:User,active:()=>boolean,planId:string,lessonId:string,marked:boolean):Promise<number>{
  return updateCorePractice(stagingCorePort(user,active),planId,lessonId,marked);
}
