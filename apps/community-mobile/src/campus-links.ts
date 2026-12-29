// Public and account-entry destinations only. Never pass session credentials or learner data.
const CAMPUS_PATHS = Object.freeze({
  campus:'/school-without-walls.html',
  classroom:'/community-member-classroom.html',
  tertiary:'/campus-tertiary.html',
  schools:'/community-school-partners.html',
  passport:'/community-passport.html',
  account:'/community-account.html',
  'account-deletion-pilot':'/account-deletion-request.html',
  talent:'/talent-school-start.html#national-pathway'
} as const);
export type CampusLink = keyof typeof CAMPUS_PATHS;
export function campusWebURL(target: CampusLink, staging = false): string | undefined {
  if (!Object.hasOwn(CAMPUS_PATHS,target)) return undefined;
  // The request-only pilot is not a production account-deletion service.
  if (target==='account-deletion-pilot' && staging!==true) return undefined;
  const origin=staging?'https://speakout-portal-staging.web.app':'https://speakoutmentalhealth.org';
  return origin+CAMPUS_PATHS[target];
}
