import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
import { doc, getDocFromServer } from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js';
import { createWorkspaceController } from './community-role-workspaces.js';

const departmentLabels = Object.freeze({"reception": "Welcome Centre", "academy": "SpeakOut Academy", "library": "SpeakOut Library", "children": "Children’s Centre", "wellbeing": "Mental health & support", "welfare": "Welfare & social support", "media": "SpeakOut Media", "events": "Community Events", "contribution": "Contribution Centre", "recreation": "Recreation & outdoors"});
const panel = document.querySelector('[data-community-workspace]');
if (panel) {
  const status = panel.querySelector('[data-workspace-status]');
  const title = panel.querySelector('[data-workspace-title]');
  const description = panel.querySelector('[data-workspace-description]');
  const action = panel.querySelector('[data-workspace-open]');
  const retry = panel.querySelector('[data-workspace-retry]');
  const shortcuts = panel.querySelector('[data-workspace-shortcuts]');
  const departments = panel.querySelector('[data-workspace-departments]');
  const messages = {
    checking: 'Checking your approved workspace…',
    offline: 'Workspace access requires an internet connection.',
    'not-approved': 'Your account is not currently approved. Contact SpeakOut support.',
    unsupported: 'A Community workspace has not been assigned to this account.',
    unavailable: 'Your workspace could not be verified. Try again when connected.'
  };
  function render(result) {
    // Remove the preceding person's role on every transition before displaying a new one.
    title.textContent = ''; description.textContent = ''; action.hidden = true; retry.hidden = true;
    shortcuts.hidden = true; departments.replaceChildren();
    panel.hidden = result.state === 'hidden' || result.state === 'guest';
    status.textContent = messages[result.state] || '';
    if (result.state === 'approved') {
      status.textContent = 'Approved account';
      title.textContent = result.workspace.label+' workspace';
      description.textContent = result.workspace.description;
      action.textContent = 'Open '+result.workspace.label.toLowerCase()+' dashboard';
      action.hidden = false;
      // All suggested destinations are already-public Community departments.
      for (const id of result.workspace.departments) {
        const label = Object.hasOwn(departmentLabels,id) ? departmentLabels[id] : null;
        if (!label) continue;
        const link = document.createElement('a'); link.href = 'entrances/'+id+'.html'; link.textContent = label;
        const item = document.createElement('li'); item.append(link); departments.append(item);
      }
      shortcuts.hidden = !departments.childElementCount;
    } else if (['offline','unavailable','not-approved','unsupported'].includes(result.state)) {
      retry.hidden = false;
    }
  }
  const controller = createWorkspaceController({
    currentUid: () => auth.currentUser?.uid || null,
    available: () => document.visibilityState === 'visible' && navigator.onLine !== false,
    readProfile: async uid => {
      const snapshot = await getDocFromServer(doc(db,'users',uid));
      return snapshot.exists() && snapshot.id === uid && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites ? snapshot.data() : null;
    },
    render,
    navigate: path => location.assign(new URL(path,location.href))
  });
  const refresh = () => {
    if (document.visibilityState === 'visible') void controller.refresh();
    else controller.clear();
  };
  onAuthStateChanged(auth,refresh,() => controller.clear('unavailable'));
  action.addEventListener('click',() => void controller.refresh(true));
  retry.addEventListener('click',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('pagehide',() => controller.clear());
  window.addEventListener('online',refresh);
  window.addEventListener('offline',() => controller.clear('offline'));
  // Recheck changes in approval or role during a long, visible session.
  setInterval(() => { if (auth.currentUser && document.visibilityState === 'visible') refresh(); },60_000);
}
