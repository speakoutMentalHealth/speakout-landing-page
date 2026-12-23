// Read-only staging Hosting admission. No IAM mutation, secret output, or production path.
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const PROJECT = 'speakout-portal-staging';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const PROJECT_ENDPOINT = 'https://firebase.googleapis.com/v1beta1/projects/' + PROJECT;
const IAM_ENDPOINT = 'https://cloudresourcemanager.googleapis.com/v3/projects/' + PROJECT + ':testIamPermissions';
export const HOSTING_PERMISSIONS = Object.freeze([
  'firebase.projects.get',
  'resourcemanager.projects.get',
  'firebasehosting.sites.get',
  'firebasehosting.sites.list',
  'firebasehosting.sites.update',
  'apikeys.keys.get',
  'apikeys.keys.list',
  'serviceusage.services.get'
]);
const POLICY_PERMISSION = 'resourcemanager.projects.setIamPolicy';
const CHECKED = Object.freeze([...HOSTING_PERMISSIONS, POLICY_PERMISSION]);
const SAFE_REASON = new Set(['SERVICE_DISABLED','ACCESS_TOKEN_SCOPE_INSUFFICIENT','IAM_PERMISSION_DENIED','PERMISSION_DENIED','RESOURCE_PROJECT_INVALID']);
function reason(response) {
  const details = Array.isArray(response?.error?.details) ? response.error.details : [];
  const values = [...details.map(x => x?.reason), response?.error?.status];
  return values.find(x => SAFE_REASON.has(x)) || 'UNSPECIFIED';
}
export function credentialIsStaging(credential) {
  return credential?.type === 'service_account' && credential.project_id === PROJECT
    && typeof credential.client_email === 'string' && /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.gserviceaccount\.com$/.test(credential.client_email)
    && typeof credential.private_key === 'string' && credential.private_key.startsWith('-----BEGIN PRIVATE KEY-----');
}
async function requestJSON(fetcher, url, init) {
  const response = await fetcher(url, {...init, redirect:'error', signal:AbortSignal.timeout(20000)});
  const data = await response.json().catch(() => null);
  return { status: response.status, ok: response.ok, data };
}
export async function auditHosting(credential, fetcher = fetch, now = Date.now()) {
  if (!credentialIsStaging(credential)) throw Error('Credential is not a validated staging service account.');
  const iat = Math.floor(now / 1000);
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const message = enc({alg:'RS256',typ:'JWT'}) + '.' + enc({
    iss: credential.client_email, aud:TOKEN_ENDPOINT,
    scope:'https://www.googleapis.com/auth/cloud-platform.read-only',
    iat, exp:iat+300
  });
  const signer = createSign('RSA-SHA256'); signer.update(message); signer.end();
  const assertion = message + '.' + signer.sign(credential.private_key,'base64url');
  const token = await requestJSON(fetcher,TOKEN_ENDPOINT,{
    method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})
  });
  if (!token.ok || typeof token.data?.access_token !== 'string' || !token.data.access_token) {
    return {project:PROJECT,stageCredentialValidated:true,oauthStatus:token.status,ready:false};
  }
  const headers = {authorization:'Bearer '+token.data.access_token};
  const [project,iam] = await Promise.all([
    requestJSON(fetcher,PROJECT_ENDPOINT,{method:'GET',headers}),
    requestJSON(fetcher,IAM_ENDPOINT,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({permissions:CHECKED})})
  ]);
  const verifiedProject = project.ok && project.data?.projectId === PROJECT;
  const granted = iam.ok && iam.data && typeof iam.data === 'object' && !Array.isArray(iam.data) && (iam.data.permissions === undefined || Array.isArray(iam.data.permissions))
    ? CHECKED.filter(x => iam.data?.permissions?.includes(x)) : null;
  const missing = granted ? HOSTING_PERMISSIONS.filter(x => !granted.includes(x)) : null;
  // Never return account identity, raw upstream bodies, assertions, keys or tokens.
  return {
    project:PROJECT,stageCredentialValidated:true,oauthStatus:token.status,
    firebaseProjectStatus:project.status,firebaseProjectVerified:verifiedProject,
    firebaseProjectReason:project.ok ? null : reason(project.data),
    iamStatus:iam.status,iamReason:iam.ok ? null : reason(iam.data),
    grantedHostingPermissions:granted && HOSTING_PERMISSIONS.filter(x=>granted.includes(x)),
    missingHostingPermissions:missing,
    mayEditProjectIam:granted ? granted.includes(POLICY_PERMISSION) : null,
    ready:verifiedProject && Boolean(missing && missing.length===0)
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.env.FIREBASE_SERVICE_ACCOUNT_FILE;
    if (!file) throw Error('Staging credential file missing.');
    const report = await auditHosting(JSON.parse(await readFile(file,'utf8')));
    console.log(JSON.stringify(report,null,2));
    if (process.env.GITHUB_STEP_SUMMARY) {
      const {appendFile} = await import('node:fs/promises');
      await appendFile(process.env.GITHUB_STEP_SUMMARY, '\n### Read-only staging Hosting permission check\n\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
    }
    if (!report.ready) process.exitCode = 1;
  } catch {
    // A malformed or inaccessible credential or network error must not print raw exceptions.
    console.error('Staging Hosting permission check could not be completed safely.');
    process.exitCode = 1;
  }
}
