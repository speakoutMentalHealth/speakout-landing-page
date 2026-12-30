// Public previews remain public. These named doors express a fixed, local
// destination: never accept a URL, user-controlled redirect, or role override.
import { isApprovedProfile } from "./profile-approval.js";
import { getSession } from "./speakout-live-catalogue.js";
const entries = {
  "live": {
    "path": "speakout-live.html#registration",
    "label": "SpeakOut Live",
    "back": "speakout-live.html"
  },
  "nursery": {
    "path": "community-school-nursery.html",
    "label": "Nursery",
    "back": "community-curriculum.html"
  },
  "nursery-1": {
    "path": "community-classroom.html#nursery-1",
    "label": "Nursery 1",
    "back": "community-school-nursery.html"
  },
  "nursery-2": {
    "path": "community-classroom.html#nursery-2",
    "label": "Nursery 2",
    "back": "community-school-nursery.html"
  },
  "nursery-3": {
    "path": "community-classroom.html#nursery-3",
    "label": "Nursery 3",
    "back": "community-school-nursery.html"
  },
  "primary": {
    "path": "community-school-primary.html",
    "label": "Primary",
    "back": "community-curriculum.html"
  },
  "primary-1": {
    "path": "community-classroom.html#primary-1",
    "label": "Primary 1",
    "back": "community-school-primary.html"
  },
  "primary-2": {
    "path": "community-classroom.html#primary-2",
    "label": "Primary 2",
    "back": "community-school-primary.html"
  },
  "primary-3": {
    "path": "community-classroom.html#primary-3",
    "label": "Primary 3",
    "back": "community-school-primary.html"
  },
  "primary-4": {
    "path": "community-classroom.html#primary-4",
    "label": "Primary 4",
    "back": "community-school-primary.html"
  },
  "primary-5": {
    "path": "community-classroom.html#primary-5",
    "label": "Primary 5",
    "back": "community-school-primary.html"
  },
  "primary-6": {
    "path": "community-classroom.html#primary-6",
    "label": "Primary 6",
    "back": "community-school-primary.html"
  },
  "junior": {
    "path": "community-school-junior.html",
    "label": "Junior Secondary",
    "back": "community-curriculum.html"
  },
  "jss-1": {
    "path": "community-classroom.html#jss-1",
    "label": "JSS 1",
    "back": "community-school-junior.html"
  },
  "jss-2": {
    "path": "community-classroom.html#jss-2",
    "label": "JSS 2",
    "back": "community-school-junior.html"
  },
  "jss-3": {
    "path": "community-classroom.html#jss-3",
    "label": "JSS 3",
    "back": "community-school-junior.html"
  },
  "senior": {
    "path": "community-school-senior.html",
    "label": "Senior Secondary",
    "back": "community-curriculum.html"
  },
  "ss-1": {
    "path": "community-classroom.html#ss-1",
    "label": "SS 1",
    "back": "community-school-senior.html"
  },
  "ss-2": {
    "path": "community-classroom.html#ss-2",
    "label": "SS 2",
    "back": "community-school-senior.html"
  },
  "ss-3": {
    "path": "community-classroom.html#ss-3",
    "label": "SS 3",
    "back": "community-school-senior.html"
  },
  "tertiary": {
    "path": "campus-tertiary.html",
    "label": "Tertiary & professional studies",
    "back": "community-curriculum.html"
  },
  "tertiary-programmes": {
    "path": "campus-tertiary.html#programmes",
    "label": "Professional study programmes",
    "back": "community-skills.html"
  },
  "library": {
    "path": "e-library.html",
    "label": "Community Library",
    "back": "library-welcome.html"
  },
  "library-collection": {
    "path": "e-library.html?view=covers",
    "label": "Library collection",
    "back": "library-welcome.html"
  },
  "library-shelf": {
    "path": "e-library.html?saved=1",
    "label": "Reading shelf",
    "back": "library-welcome.html"
  },
  "library-author": {
    "path": "submit-book.html",
    "label": "Book submission",
    "back": "library-welcome.html"
  },
  "member-courses": {
    "path": "speakhub.html",
    "label": "SpeakHub courses",
    "back": "community-skills.html"
  },
  "skills-customers": {
    "path": "learning-resources/so-res-skills-customer-discovery-v1.html",
    "label": "Customer discovery workshop",
    "back": "community-skills.html"
  },
  "skills-budget": {
    "path": "learning-resources/so-res-skills-spreadsheet-budget-v1.html",
    "label": "Budget workshop",
    "back": "community-skills.html"
  },
  "skills-portfolio": {
    "path": "learning-resources/so-res-skills-portfolio-plan-v1.html",
    "label": "Portfolio workshop",
    "back": "community-skills.html"
  },
  "skills-git": {
    "path": "learning-resources/so-res-skills-git-collaboration-v1.html",
    "label": "Version control workshop",
    "back": "community-skills.html"
  },
  "school-agreement": {
    "path": "school-commercial.html",
    "label": "School agreement",
    "back": "community-school-partners.html"
  },
  "student-volunteering": {
    "path": "student-volunteering.html",
    "label": "Student volunteering",
    "back": "community-contribution.html"
  },
  "passport": {
    "path": "community-passport.html",
    "label": "SpeakOut Passport",
    "back": "community.html"
  },
  "member-classroom": {
    "path": "community-member-classroom.html",
    "label": "My classroom practice",
    "back": "community-passport.html"
  }
};
for (const entry of Object.values(entries)) Object.freeze(entry);
export const communityEntries = Object.freeze(entries);
export function communityEntry(id) {
  return typeof id === "string" && Object.hasOwn(communityEntries, id) ? communityEntries[id] : null;
}
export function requestedCommunityEntry(search) {
  const params = new URLSearchParams(search);
  if (params.getAll("communityEntry").length !== 1 ||
      ["forumReturn","libraryReturn","studentReturn","academyReturn","schoolInvite","next","school"].some(key=>params.has(key))) return null;
  const id=params.get("communityEntry"),entry=communityEntry(id);
  if(id!=="live") return params.has("liveEvent") ? null : entry;
  if(!params.has("liveEvent")) return entry;
  if(params.getAll("liveEvent").length!==1) return null;
  const session=getSession(params.get("liveEvent"));
  return session ? Object.freeze({...entry,path:"speakout-live.html?event="+encodeURIComponent(session.id)+"#registration"}) : null;
}
export function communityReturn(search, profile) {
  return isApprovedProfile(profile) ? requestedCommunityEntry(search)?.path || "" : "";
}
export function communitySignIn(id) {
  return communityEntry(id) ? "auth.html?communityEntry="+encodeURIComponent(id)+"#login" : "auth.html#login";
}

// Only already-public, downloaded school learning is available offline. No account records.
export const offlineSchoolEntry=id=>Boolean(communityEntry(id)&&(/^(nursery|primary|junior|senior)$/.test(id)||/^(nursery-[1-3]|primary-[1-6]|jss-[1-3]|ss-[1-3])$/.test(id)));
