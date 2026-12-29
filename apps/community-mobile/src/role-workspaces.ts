import type { DepartmentId } from './community';
/** Presentation destinations from the existing web auth contract; never an authorization grant. */
const entries = {
  student: ['Student', 'student-dashboard.html', 'Learning, assignments, progress and opportunities.', ['academy', 'library', 'events']],
  parent: ['Parent', 'parent-dashboard.html', 'Family learning and verified guardian-linked access.', ['children', 'academy', 'library']],
  teacher: ['Teacher', 'teacher-dashboard.html', 'Teaching resources and assigned school learning services.', ['academy', 'library', 'children']],
  school: ['School', 'school-dashboard.html', 'Institutional learning and authorized school operations.', ['academy', 'events', 'contribution']],
  school_admin: ['School administrator', 'school-dashboard.html', 'School learning administration and authorized institutional records.', ['academy', 'events', 'contribution']],
  admin: ['Administrator', 'admin-dashboard.html', 'Authorized platform administration and programme operations.', ['reception', 'events', 'contribution']],
  super_admin: ['Super administrator', 'admin-dashboard.html', 'Authorized institutional administration.', ['reception', 'events', 'contribution']],
  ambassador: ['Ambassador', 'ambassador-dashboard.html', 'Approved outreach and advocacy activities.', ['events', 'media', 'contribution']],
  contributor: ['Contributor', 'contributor.html', 'Approved content and resource contributions.', ['contribution', 'library', 'media']],
  volunteer: ['Volunteer', 'volunteer-dashboard.html', 'Approved volunteering, training and community programmes.', ['contribution', 'events', 'academy']]
} as const;
export type Role = keyof typeof entries;
export type Workspace = { readonly role: Role; readonly label: string; readonly path: string; readonly description: string; readonly departments: readonly DepartmentId[] };
export const ROLE_WORKSPACES = Object.freeze(Object.fromEntries(Object.entries(entries).map(([role, [label,path,description,departments]]) =>
  [role,Object.freeze({role,label,path,description,departments:Object.freeze([...departments])})])) as Record<Role,Workspace>);
export type RoleResult = { state: 'approved'; workspace: Workspace } | { state: 'unavailable'|'not-approved'|'unsupported' };
export const STAGING_WEB_ORIGIN = 'https://speakout-portal-staging.web.app';

export function classifyWorkspace(profile: unknown, uid: string): RoleResult {
  if (!uid || !profile || typeof profile !== 'object' || Array.isArray(profile)) return {state:'unavailable'};
  const data = profile as Record<string,unknown>;
  if (data.uid !== undefined && data.uid !== uid) return {state:'unavailable'};
  if (data.status !== 'approved') return {state:'not-approved'};
  if (typeof data.role !== 'string' || !Object.hasOwn(ROLE_WORKSPACES,data.role)) return {state:'unsupported'};
  return {state:'approved', workspace: ROLE_WORKSPACES[data.role as Role]};
}

/** A fixed staging browser destination: no UID, credential, query string, or token. */
export function stagingWorkspaceURL(role: Role): string {
  if (!Object.hasOwn(ROLE_WORKSPACES,role)) throw new Error('Unknown workspace.');
  return STAGING_WEB_ORIGIN+'/'+ROLE_WORKSPACES[role].path;
}

/** Fixed production browser route; no identity or token is transferred. */
export function productionWorkspaceURL(role: Role): string {
  if (!Object.hasOwn(ROLE_WORKSPACES,role)) throw new Error('Unknown workspace.');
  return 'https://speakoutmentalhealth.org/'+ROLE_WORKSPACES[role].path;
}

/** Preserve the existing student-only device record pilot. Other roles never query records. */
export async function resolveStageWorkspace<T>(readRole: () => Promise<Workspace>, readOwnLearning: () => Promise<T>): Promise<{workspace: Workspace; dashboard: T|null}> {
  const workspace = await readRole();
  if (workspace.role !== 'student') return {workspace,dashboard:null};
  const dashboard = await readOwnLearning();
  const current = await readRole();
  if (current.role !== workspace.role) throw new Error('Account access changed. Sign in again.');
  return {workspace:current,dashboard};
}
