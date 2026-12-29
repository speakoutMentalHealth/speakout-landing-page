/** Fixed origins for an unpublished production-auth candidate. Default stays visitor. */
export type NativeAuthEnvironment = 'visitor' | 'staging' | 'production-candidate';
export const PRODUCTION_API = 'https://speakout-platform-api.speakout-platform-api.workers.dev';
export const STAGING_API_ORIGIN = 'https://speakout-platform-api-staging.speakout-platform-api.workers.dev';
export const PRODUCTION_FIREBASE_CONFIG = {
  apiKey:"AIzaSyARxKEaNvQhl4ZPKj4ZRxA0boiZJGqNOQ4",
  authDomain:"speaakout-portal.firebaseapp.com",
  projectId:"speaakout-portal",
  storageBucket:"speaakout-portal.firebasestorage.app",
  messagingSenderId:"74415388350",
  appId:"1:74415388350:web:f524d4a2822c7c773490ef"
} as const;
export function nativeAuthEnvironment(stage:string|undefined,production:string|undefined):NativeAuthEnvironment {
  if(stage==='1'&&production==='1')throw new Error('Native authentication environments must be mutually exclusive.');
  return stage==='1'?'staging':production==='1'?'production-candidate':'visitor';
}
export function dashboardOrigin(environment:'staging'|'production-candidate'):string {
  if(environment==='staging')return STAGING_API_ORIGIN;
  if(environment==='production-candidate')return PRODUCTION_API;
  throw new Error('Unsupported dashboard environment.');
}
