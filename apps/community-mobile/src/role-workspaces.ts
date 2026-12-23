/** Presentation destinations from the existing web auth contract; never an authorization grant. */
const entries = {
  student: ['Student', 'student-dashboard.html', 'Learning, assignments, progress and opportunities.'],
  parent: ['Parent', 'parent-dashboard.html', 'Family learning and verified guardian-linked access.'],
  teacher: ['Teacher', 'teacher-dashboard.html', 'Teaching resources and assigned school learning services.'],
  school: ['School', 'school-dashboard.html', 'Institutional learning and authorized school operations.'],
  school_admin: ['School administrator', 'school-dashboard.html', 'School learning administration and authorized institutional records.'],
  admin: ['Administrator', 'admin-dashboard.html', 'Authorized platform administration and programme operations.'],
  super_admin: ['Super administrator', 'admin-dashboard.html', 'Authorized institutional administration.'],
  ambassador: ['Ambassador', 'ambassador-dashboard.html', 'Approved outreach and advocacy activities.'],
  contributor: ['Contributor', 'contributor.html', 'Approved content and resource contributions.'],
  volunteer: ['Volunteer', 'volunteer-dashboard.html', 'Approved volunteering, training and community programmes.']
} as const;
export type Role = keyof typeof entries;
export type Workspace = { readonly role: Role; readonly label: string; readonly path: string; readonly description: string };
export const ROLE_WORKSPACES = Object.freeze(Object.fromEntries(Object.entries(entries).map(([role, [label,path,description]]) =>
  [role,Object.freeze({role,label,path,description})])) as Record<Role,Workspace>);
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

/** Preserve the existing student-only device record pilot. Other roles never query records. */
export async function resolveStageWorkspace<T>(readRole: () => Promise<Workspace>, readOwnLearning: () => Promise<T>): Promise<{workspace: Workspace; dashboard: T|null}> {
  const workspace = await readRole();
  if (workspace.role !== 'student') return {workspace,dashboard:null};
  const dashboard = await readOwnLearning();
  const current = await readRole();
  if (current.role !== workspace.role) throw new Error('Account access changed. Sign in again.');
  return {workspace:current,dashboard};
}
