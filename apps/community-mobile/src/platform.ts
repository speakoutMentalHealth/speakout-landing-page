/** Read-only native adapter for the existing Cloudflare Worker, restricted to staging. */
export const STAGING_API = 'https://speakout-platform-api-staging.speakout-platform-api.workers.dev';
export const LEARNING_DASHBOARD_PATH = '/v1/learning/dashboard';
export type ProgressItem = { title: string; percentage: number | null };
export type PassportItem = { title: string; issuer: string; status: string };
export type Dashboard = {
  courses: ProgressItem[];
  certificates: PassportItem[];
  credentials: PassportItem[];
  truncated: boolean;
};
type JsonRecord = Record<string, unknown>;

function object(value: unknown): JsonRecord {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('The learning service returned an unexpected response.');
  return value as JsonRecord;
}
function records(value: unknown): JsonRecord[] {
  if (!Array.isArray(value)) throw new Error('The learning service returned incomplete records.');
  return value.map(object);
}
function label(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 240) : fallback;
}

/** Render only fresh, minimal fields from the existing member-owned endpoint. Never persist them. */
export function projectDashboard(raw: unknown, uid: string): Dashboard {
  const response = object(raw);
  const progress = records(response.progress);
  const certificates = records(response.certificates);
  const credentials = records(response.externalCredentials);
  for (const entry of [...progress, ...certificates]) {
    if (entry.userId !== uid) throw new Error('An unexpected account record was returned.');
  }
  // The existing publicExternalCredentialRecord projection omits userId.
  // If a future response includes it, reject an inconsistent owner as well.
  if (credentials.some(entry => entry.userId !== undefined && entry.userId !== uid)) throw new Error('An unexpected account record was returned.');
  return {
    courses: progress.map(record => {
      const value = record.percent ?? record.progress;
      return { title: label(record.courseTitle, 'Course'), percentage: typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) : null };
    }),
    certificates: certificates.map(record => ({
      title: label(record.courseTitle ?? record.title, 'Certificate'),
      issuer: label(record.issuer ?? record.certificateIssuer, 'SpeakHub'),
      status: label(record.status, 'Recorded')
    })),
    credentials: credentials.map(record => ({
      title: label(record.title, 'Credential'),
      issuer: label(record.issuer, 'Provider'),
      status: label(record.status, 'Unknown')
    })),
    truncated: response.truncated === true
  };
}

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
  request: typeof fetch = fetch
): Promise<Dashboard> {
  if (!uid) throw new PlatformError('Sign in first.', 401);
  const token = await tokenProvider();
  if (!token || /[\r\n]/.test(token)) throw new PlatformError('Sign in first.', 401);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    let response: Response;
    try {
      response = await request(STAGING_API + LEARNING_DASHBOARD_PATH, {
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
