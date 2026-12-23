// Presentation contract only. No role in this directory grants database access.
// Keep in parity with the established auth.js ROLE_DASHBOARDS and native registry.
export const ROLE_WORKSPACES = Object.freeze(Object.fromEntries(Object.entries({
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
}).map(([role, [label, path, description]]) => [role, Object.freeze({role,label,path,description})])));

/** Exact server-owned status and role, never a user-selected role or legacy approval flag. */
export function classifyWorkspace(profile, uid) {
  if (!uid || !profile || typeof profile !== 'object' || Array.isArray(profile) ||
      (profile.uid !== undefined && profile.uid !== uid)) return {state:'unavailable'};
  if (profile.status !== 'approved') return {state:'not-approved'};
  if (typeof profile.role !== 'string' || !Object.hasOwn(ROLE_WORKSPACES, profile.role))
    return {state:'unsupported'};
  return {state:'approved', workspace:ROLE_WORKSPACES[profile.role]};
}

/** Race-safe, in-memory role projection. Browser navigation remains guarded by the destination. */
export function createWorkspaceController({ currentUid, readProfile, render, navigate, available }) {
  let generation = 0;
  let presentedRole = null;
  function clear(state = 'hidden') { ++generation; presentedRole = null; render({state}); }
  async function refresh(open = false) {
    const intended = open ? presentedRole : null;
    presentedRole = null;
    const attempt = ++generation;
    const uid = currentUid();
    if (!available()) { render({state:'offline'}); return; }
    if (!uid) { render({state:'guest'}); return; }
    render({state:'checking'});
    let result;
    try { result = classifyWorkspace(await readProfile(uid), uid); }
    catch { result = {state:'unavailable'}; }
    if (generation !== attempt || currentUid() !== uid || !available()) return;
    presentedRole = result.state === 'approved' ? result.workspace.role : null;
    render(result);
    if (open && intended && presentedRole === intended) navigate(result.workspace.path);
  }
  return {clear, refresh};
}
