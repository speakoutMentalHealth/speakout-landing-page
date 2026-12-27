/**
 * Versioned public directory, bundled with the native app for offline discovery.
 * A place is a conceptual campus mapping, not a claim that a physical building exists.
 * Route identifiers are stable; web pages remain separate, guarded web journeys.
 */
import {offlinePack} from './offline-packs.ts';

export const DIRECTORY_VERSION = '2026-12-23.1';
const SITE = 'https://speakoutmentalhealth.org';
const MINDCHECK = 'https://mindcheck.speakoutmentalhealth.org';

export type Department = {
  id: string;
  title: string;
  subtitle: string;
  symbol: string;
  zone: 'Welcome' | 'Learning' | 'Care & wellbeing' | 'Community';
  facility: string;
  purpose: string;
  web?: string;
  private?: boolean;
};

export const DEPARTMENTS = [
  { id: 'reception', title: 'Welcome Centre', subtitle: 'Discover the community', symbol: '⌂', zone: 'Welcome', facility: 'Main entrance & reception', purpose: 'Learn how SpeakOut works and find the right department for your needs.', web: SITE + '/pages/about.html' },
  { id: 'academy', title: 'SpeakOut Academy', subtitle: 'Learn and grow', symbol: 'A', zone: 'Learning', facility: 'Classrooms & training studios', purpose: 'Explore existing SpeakHub learning and School Without Walls. The web journey retains its existing account and approval checks.', web: SITE + '/school-without-walls.html' },
  { id: 'library', title: 'SpeakOut Library', subtitle: 'Books and research', symbol: 'B', zone: 'Learning', facility: 'Library & reading rooms', purpose: 'Discover the existing e-library. Access, downloads and book rights remain governed by SpeakOut’s established service.', web: SITE + '/library-welcome.html' },
  { id: 'children', title: 'Children’s Centre', subtitle: 'Age-appropriate discovery', symbol: '✦', zone: 'Learning', facility: 'Children’s learning centre', purpose: 'Explore existing educational materials with the appropriate guardian or educator. Native child profiles and private records are not enabled.', web: SITE + '/school-without-walls.html' },
  { id: 'wellbeing', title: 'Mental health & support', subtitle: 'Resources and guidance', symbol: '♡', zone: 'Care & wellbeing', facility: 'Private support centre', purpose: 'Find existing MindCheck wellbeing resources through its own age and access safeguards. This app does not provide diagnosis, emergency monitoring or confidential counselling.', web: MINDCHECK + '/' },
  { id: 'welfare', title: 'Welfare & social support', subtitle: 'Community support programmes', symbol: '+', zone: 'Care & wellbeing', facility: 'Welfare & social support centre', purpose: 'Learn about programmes and contact routes. Applications and sensitive beneficiary records are not collected by this app.', web: SITE + '/pages/contact.html' },
  { id: 'media', title: 'SpeakOut Media', subtitle: 'Watch, listen and discover', symbol: '▶', zone: 'Community', facility: 'Media & production centre', purpose: 'Discover SpeakOut TV and existing media. Playback and content rights remain with the existing service.', web: SITE + '/tv.html' },
  { id: 'events', title: 'Community Events', subtitle: 'Workshops and outreach', symbol: '◷', zone: 'Community', facility: 'Community hall', purpose: 'Find announcements and public programme information. Native event registration is not enabled.', web: SITE + '/pages/news.html' },
  { id: 'contribution', title: 'Contribution Centre', subtitle: 'Volunteer, mentor and contribute', symbol: '↗', zone: 'Community', facility: 'Volunteer & administration centre', purpose: 'Learn how to support SpeakOut through the organisation’s published information. Existing approval workflows remain in place.', web: SITE + '/pages/contact.html' },
  { id: 'recreation', title: 'Recreation & outdoors', subtitle: 'Future shared wellbeing spaces', symbol: '☀', zone: 'Community', facility: 'Outdoor spaces & recreation', purpose: 'A conceptual future campus facility; no physical venue, booking or construction is represented here.' }
] as const satisfies readonly Department[];


export type DepartmentId = (typeof DEPARTMENTS)[number]['id'];
/** Public actions link to established services only; related destinations are directory IDs. */
export const DEPARTMENT_EXPERIENCE = {
  reception: { action: 'Discover SpeakOut', related: ['academy', 'contribution'] },
  academy: { action: 'Explore School Without Walls', related: ['library', 'children'] },
  library: { action: 'Visit the e-library', related: ['academy', 'children'] },
  children: { action: 'Explore learning with a guardian', related: ['academy', 'library'] },
  wellbeing: { action: 'Visit MindCheck', related: ['welfare', 'reception'] },
  welfare: { action: 'Contact SpeakOut', related: ['wellbeing', 'contribution'] },
  media: { action: 'Watch SpeakOut TV', related: ['events', 'contribution'] },
  events: { action: 'Read community announcements', related: ['media', 'contribution'] },
  contribution: { action: 'Contact the SpeakOut team', related: ['events', 'welfare'] },
  recreation: { action: 'View campus vision', related: ['wellbeing', 'events'] },
} as const satisfies Record<DepartmentId, { action: string; related: readonly DepartmentId[] }>;

export type Tab = 'home' | 'explore' | 'passport' | 'account';
export type ActivityId = 'guided-study' | 'virtual-labs' | 'learning-catalog' | 'community-planner';
export type Route = { tab: Tab; department?: DepartmentId; view?: 'campus'; activity?: ActivityId; pack?: string; academy?: 'protected'; library?: 'native'; mindcheck?: 'hub'; media?: 'studio'|'kids'; participation?: 'events'|'contribution'|'welfare' };
const ACTIVITY_ACCESS: Partial<Record<DepartmentId, readonly ActivityId[]>> = {
  academy: ['guided-study','virtual-labs','learning-catalog','community-planner'],
  library: ['learning-catalog'],
  children: ['learning-catalog'],
  contribution: ['community-planner'],
  recreation: ['community-planner'],
};
export function isActivityAllowed(department: string, activity: string): activity is ActivityId {
  return Object.prototype.hasOwnProperty.call(ACTIVITY_ACCESS, department) &&
    (ACTIVITY_ACCESS[department as DepartmentId]?.some(value => value === activity) ?? false);
}

export function departmentById(id: string): Department | undefined {
  return DEPARTMENTS.find(item => item.id === id);
}

/** Environment-bound custom schemes expose only public department and offline-activity routes. No private IDs, query strings or tokens. */
export function parseDepartmentLink(url: string, scheme: "speakout-community-dev"|"speakout-community-candidate"|"speakout-community" = "speakout-community-dev"): Route | null {
  if(scheme!=="speakout-community-dev"&&scheme!=="speakout-community-candidate"&&scheme!=="speakout-community")return null;
  const prefix=scheme+"://";
  if(!url.startsWith(prefix))return null;
  url="speakout-community-dev://"+url.slice(prefix.length);
  for(const department of ['events','contribution','welfare'] as const){
    if(url==='speakout-community-dev://department/'+department+'/participate')return {tab:'explore',department,participation:department};
  }
  if(url==='speakout-community-dev://department/media/channels')return {tab:'explore',department:'media',media:'studio'};
  if(url==='speakout-community-dev://department/children/family-media')return {tab:'explore',department:'children',media:'kids'};
  const reader = /^speakout-community-dev:\/\/department\/([a-z-]+)\/activity\/learning-catalog\/pack\/([a-z0-9-]+)$/.exec(url);
  if(reader){
    const department=reader[1];
    if(!isActivityAllowed(department,'learning-catalog')||!offlinePack(reader[2],department==='children'))return null;
    return {tab:'explore',department:department as DepartmentId,activity:'learning-catalog',pack:reader[2]};
  }
  const match = /^speakout-community-dev:\/\/department\/([a-z-]+)(?:\/activity\/([a-z-]+))?$/.exec(url);
  if (!match || !departmentById(match[1])) return null;
  const department=match[1] as DepartmentId;
  if(match[2]) return isActivityAllowed(department,match[2]) ? {tab:'explore',department,activity:match[2]} : null;
  return { tab: 'explore', department };
}

export function departmentWebUrl(id: string): string | undefined {
  return departmentById(id)?.web;
}

