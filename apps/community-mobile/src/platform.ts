/** Fixed-origin read-only native adapter for the existing Cloudflare Worker. */
import {dashboardOrigin} from './native-environment.ts';
export const STAGING_API = 'https://speakout-platform-api-staging.speakout-platform-api.workers.dev';
export const LEARNING_DASHBOARD_PATH = '/v1/learning/dashboard';
import {projectDashboard, type Dashboard} from './passport-model.js';
export {projectDashboard};
export type {Dashboard,ProgressItem,PassportItem} from './passport-model.js';
type JsonRecord = Record<string, unknown>;

export function pilotProfileStatus(profile: unknown): 'approved' | 'pending' | 'unsupported-role' | 'unavailable' {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return 'unavailable';
  const data = profile as JsonRecord;
  if (data.status !== 'approved') return 'pending';
  return data.role === 'student' ? 'approved' : 'unsupported-role';
}

export class PlatformError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) { super(message); this.name = 'PlatformError'; this.status = status; }
}

export function statusMessage(status: number): string {
  if (status === 401) return 'Your session expired. Sign in again.';
  if (status === 403) return 'Your account does not have access to this learning service.';
  if (status === 429) return 'The learning service is busy. Please try again later.';
  return 'The learning service is temporarily unavailable. No records were changed.';
}

/** Injected fetch allows deterministic testing without contacting a live service. No arbitrary route or caller UID. */
export async function readDashboard(
  tokenProvider: () => Promise<string>,
  uid: string,
  request: typeof fetch = fetch,
  environment: 'staging'|'production-candidate' = 'staging'
): Promise<Dashboard> {
  if (!uid) throw new PlatformError('Sign in first.', 401);
  const token = await tokenProvider();
  if (!token || /[\r\n]/.test(token)) throw new PlatformError('Sign in first.', 401);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    let response: Response;
    try {
      response = await request(dashboardOrigin(environment) + LEARNING_DASHBOARD_PATH, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: '{}',
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal
      });
    } catch {
      throw new PlatformError('Could not connect. Check your internet connection and try again.');
    }
    if (!response.ok) throw new PlatformError(statusMessage(response.status), response.status);
    try { return projectDashboard(await response.json(), uid); }
    catch { throw new PlatformError('The learning service returned unexpected records. Please try again later.'); }
  } finally { clearTimeout(timer); }
}
