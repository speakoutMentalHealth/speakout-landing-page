// Presentation contract only. No role in this directory grants database access.
// Keep in parity with the established auth.js ROLE_DASHBOARDS and native registry.
export const ROLE_WORKSPACES = Object.freeze(Object.fromEntries(Object.entries({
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
}).map(([role, [label, path, description, departments]]) => [role, Object.freeze({role,label,path,description,departments:Object.freeze([...departments])})])));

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
