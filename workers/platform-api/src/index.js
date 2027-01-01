import {LIVE_AUTOMATION_CRON,liveAutomationRoute,runLiveAutomationCycle,unsubscribeLive} from "./live-automation.js";
import {sendLiveEmail} from "./live-automation-mailers.js";
import { schoolCommercialRoute } from "./school-commercial.js";
import { signedBookstoreWebhook, reconcileTestRefund } from "./bookstore-reconciliation.js";
import { playgroundPilotRoute } from "./playground-pilot-route.js";
import { authorRoute, requireAuthorPilot } from "./bookstore-authors.js";
import { uploadTestEdition, downloadTestEdition } from "./bookstore-editions.js";
import { requireBookstorePilot, makePaystackTestClient, bookstorePaymentRoute } from "./bookstore-payments.js";
import { studentOpportunityRoute } from "./student-opportunities.js";
import {studentWorkspacePage} from "./student-workspace-access.js";
import {canEnterStudentWorkspace} from "../../../js/student-workspace-policy.js";
import {canEnterAcademyWorkspace} from "../../../js/academy-workspace-policy.js";
import {academyWorkspacePage} from "./academy-workspace-access.js";
import {academyNativeWorkspace} from "./academy-native-access.js";
import {createNativeLibraryService} from "./library-native-access.js";
const nativeLibraryService=createNativeLibraryService();
import { requestStudentAffiliation, reviewStudentAffiliation } from "./student-affiliation.js";
import { academicSummaryPilotRoute } from "./academic-summary-pilot.js";
import { communityEnrolmentRoute } from "./community-enrolment-route.js";
import { communityProgressionRoute } from "./community-progression.js";
import { parentMembershipPilotRoute, requireLegacyParentApprovalAllowed } from "./parent-membership-pilot.js";
import { isTalentSetupAction, talentRoute } from "./talent.js";
import { examsRoute } from "./exams.js";
import {pilotRoute} from './mindcheck-pilot.js';
import {communityMindCheckStatus} from './mindcheck-community-status.js';
import {communityNewsQuery,communityNewsProjection,isCommunityNewsRequest} from './community-news.js';
import { firestoreFailure } from "./firestore-error.js";
import { createPublicMediaCache } from "./public-media-cache.js";
import { notifyAccount, sendAccountEmail } from "./account-email.js";
import { approvalAlertsRoute, runApprovalAlertDigest, APPROVAL_ALERT_CHECK_CRON } from "./approval-alerts.js";
import { studentVolunteerRoute } from "./student-volunteering.js";
import { linkFacilitatorSchool } from "./facilitator-school.js";
import { programmeMaterialsRoute } from "./programme-materials.js";
import { programmeReportsRoute } from "./programme-reports.js";
import { trafficWindow, signInReceipt, loginSummary, mindCheckSummary } from "./admin-traffic.js";
import { validateCoordinator, fairCandidates, modelInput, validateModelDraft } from "./volunteer-allocation.js";
import { institutionalFundPilotRoute } from "./institutional-fund-pilot.js";
import { SUPPORT_SESSION_MS, requireActiveSupportSession } from "./support-session.js";
import { isApprovedProfile } from "../../../js/profile-approval.js";
import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "jose";
import { curatorDiscoveryInput, curatorSourceInput, fetchYouTubeUploads, fetchYouTubeVideosByIds, resolveYouTubeChannel, searchYouTubeVideos } from "./tv-curator.js";
import { VERIFIED_EXTERNAL_COURSE_BY_ID } from "./verified-external-courses.js";

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", ...headers }
});

function corsHeaders(request, env) {
  const origin = request.headers.get("origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  return allowed.includes(origin) ? {
    "access-control-allow-origin": origin,
    "access-control-allow-headers": "authorization,content-type",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "vary": "Origin"
  } : {};
}

const clean = value => String(value || "").trim();
const normalized = value => clean(value).toLowerCase();
const looksLikeEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(clean(value));
function humanName(profile = {}) {
  const candidates = [
    profile.certificateName,
    `${clean(profile.firstName)} ${clean(profile.lastName)}`.trim(),
    profile.fullName,
    profile.displayName,
    profile.name
  ].map(clean);
  return candidates.find(value => value && !looksLikeEmail(value)) || "Learner";
}

function isPlaceholderLearnerName(value = "") {
  const name = normalized(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return !name || name === "learner" || name === "student" || name === "uat student" ||
    name === "test student" || name === "demo student" || name === "test user" || name === "demo user";
}

const publicCourseStatus = course => ["active", "published"].includes(normalized(course?.status));
const publicWebUrl = value => {
  try {
    const url = new URL(clean(value));
    return ["http:", "https:"].includes(url.protocol);
  } catch {
    return false;
  }
};
const countableText = value => {
  if (typeof value === "string") return value.replace(/<[^>]*>/gu, " ");
  if (Array.isArray(value)) return value.map(countableText).join(" ");
  if (value && typeof value === "object") return Object.values(value).map(countableText).join(" ");
  return "";
};
const textWords = value =>
  countableText(value).match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length || 0;

function courseIsCatalogueReady(course = {}) {
  if (!publicCourseStatus(course) || !clean(course.title) || !clean(course.category)) return false;
  const type = normalized(course.courseType || course.type || "internal");
  const external = type === "external" || normalized(course.completionMethod) === "certificate-upload" || course.externalProvider === true;
  if (external) {
    const hasDestination = [course.externalUrl, course.courseUrl, course.providerCourseUrl].some(publicWebUrl);
    return Boolean(clean(course.provider) && hasDestination && textWords([
      course.title, course.shortDescription, course.description, course.fullDescription, course.outcomes, course.prerequisites, course.tags
    ]) >= 75);
  }
  if (type === "instructor-led") {
    return [course.enrollmentUrl, course.contactUrl].some(publicWebUrl) &&
      textWords([course.description, course.shortDescription, course.outcomes, course.prerequisites]) >= 75;
  }
  const modules = Array.isArray(course.modules) ? course.modules : [];
  const completeModules = modules.length > 0 && modules.every(module =>
    clean(module?.title) && Array.isArray(module.lessons) && module.lessons.length > 0 &&
    module.lessons.every(lesson => clean(lesson?.title) && [lesson.content, lesson.videoUrl, lesson.audioUrl, lesson.resourceUrl].some(clean))
  );
  return completeModules && textWords([
    course.description, course.shortDescription, course.outcomes, course.prerequisites, modules, course.finalAssessment
  ]) >= 5000;
}

function publicCourseMetadata(course = {}) {
  const fields = [
    "id", "title", "courseType", "provider", "providerLogo", "category", "audience", "difficulty", "duration",
    "description", "status", "featured", "free", "certificateEligible", "completionMethod", "slug", "instructor",
    "level", "educationStages", "classLevels", "subject", "accessType", "coverUrl", "shortDescription", "fullDescription", "outcomes", "prerequisites", "tags",
    "lessonCount", "minimumCompletion", "minimumScore", "instructionalStandard", "instructionalStructure", "externalProvider",
    "externalUrl", "courseUrl", "providerCourseUrl", "providerUrl", "url", "enrollmentUrl", "contactUrl"
  ];
  const result = Object.fromEntries(fields.filter(field => course[field] !== undefined).map(field => [field, course[field]]));
  if (course.certificate && typeof course.certificate === "object") {
    result.certificate = {
      available: course.certificate.available === true,
      issuer: clean(course.certificate.issuer),
      verificationRequired: course.certificate.verificationRequired === true,
      uploadRequired: course.certificate.uploadRequired === true
    };
  }
  if (Array.isArray(course.modules)) {
    result.modules = course.modules.map((module, index) => ({
      id: clean(module?.id) || `${clean(course.id)}-module-${index + 1}`,
      title: clean(module?.title) || `Module ${index + 1}`,
      description: clean(module?.description),
      lessonCount: Array.isArray(module?.lessons) ? module.lessons.length : Number(module?.lessonCount || 0)
    }));
  }
  return result;
}
function safeId(value, label = "identifier") {
  const id = clean(value);
  if (!/^[A-Za-z0-9_-]{1,180}$/.test(id)) throw Object.assign(new Error(`Invalid ${label}.`), { status: 400 });
  return id;
}

const CMS_COLLECTION_FIELDS = Object.freeze({
  newsEvents: ["title", "description", "body", "category", "date", "location", "imageUrl", "url"],
  homepageStats: ["title", "description", "value", "suffix", "category"],
  homepageMedia: ["title", "description", "type", "url", "imageUrl"],
  homepagePartners: ["title", "description", "logoUrl", "websiteUrl", "category"],
  homepagePodcasts: ["title", "description", "audioUrl", "category", "imageUrl"],
  homepageReports: ["title", "description", "url", "category", "imageUrl"],
  homepageVideos: ["title", "description", "youtubeUrl", "thumbnailUrl", "category"],
  tvEpisodes: ["title", "show", "description", "presenter", "guest", "guestRole", "tags", "url", "tiktokUrl", "imageUrl", "format", "featured", "homePlacement", "programmingDays", "placementPriority", "placementStart", "placementEnd", "contentPillar", "audience", "learningType", "learningCategory", "regionFocus", "bookRights", "publishDate", "scheduledAt", "sponsor", "consentConfirmed", "minorInvolved", "editorialReview"],
  tvAudio: ["title", "audioType", "description", "url", "imageUrl", "publishDate"],
  tvShows: ["title", "slug", "description", "host", "imageUrl", "category"]
});

function cmsCollection(value) {
  const collectionName = clean(value);
  if (!Object.hasOwn(CMS_COLLECTION_FIELDS, collectionName)) {
    throw Object.assign(new Error("Unsupported content collection."), { status: 400 });
  }
  return collectionName;
}

function validatePublicTvShow(record = {}) {
  const slug = clean(record.slug).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) {
    throw Object.assign(new Error("Published TV series requires a valid lowercase URL slug."), { status: 409 });
  }
  if (clean(record.title).length < 3) {
    throw Object.assign(new Error("Published TV series requires a clear title."), { status: 409 });
  }
  if (clean(record.category).length < 2) {
    throw Object.assign(new Error("Published TV series requires a category."), { status: 409 });
  }
  if (clean(record.description).length < 40) {
    throw Object.assign(new Error("Published TV series requires a useful description of at least 40 characters."), { status: 409 });
  }
  if (!publicWebUrl(record.imageUrl)) {
    throw Object.assign(new Error("Published TV series requires a valid artwork URL."), { status: 409 });
  }
}

function cmsRecord(collectionName, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw Object.assign(new Error("Invalid content record."), { status: 400 });
  }
  const record = {};
  for (const field of CMS_COLLECTION_FIELDS[collectionName]) {
    const value = clean(input[field]);
    const maxLength = collectionName === "newsEvents" && field === "body" ? 12000 : 2000;
    if (value.length > maxLength) throw Object.assign(new Error(`${field} is too long.`), { status: 400 });
    record[field] = value;
  }
  if (!record.title) throw Object.assign(new Error("Title is required."), { status: 400 });
  const status = normalized(input.status) || (collectionName === "newsEvents" ? "draft" : "active");
  if (!["active", "published", "draft", "hidden"].includes(status)) {
    throw Object.assign(new Error("Invalid content status."), { status: 400 });
  }
  const order = Number(input.order || 0);
  if (!Number.isFinite(order) || !Number.isInteger(order) || Math.abs(order) > 100000) {
    throw Object.assign(new Error("Invalid content order."), { status: 400 });
  }
  if (collectionName === "newsEvents") {
    const isPublished = ["active", "published"].includes(status);
    const types = ["news", "event", "school", "outreach", "media", "partnership"];
    record.category = normalized(record.category);
    if (record.category && !types.includes(record.category)) {
      throw Object.assign(new Error("Choose an approved news category."), { status: 400 });
    }
    if (record.date) {
      const parsed = new Date(record.date + "T12:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
          Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== record.date) {
        throw Object.assign(new Error("Enter a valid date (YYYY-MM-DD)."), { status: 400 });
      }
    }
    for (const field of ["url", "imageUrl"]) {
      const value = record[field];
      if (!value) continue;
      try {
        const parsed = new URL(value, "https://speakoutmentalhealth.org");
        if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
            value.startsWith("//") || (parsed.hostname === "localhost")) throw new Error();
        if (!value.startsWith("https://") && !value.startsWith("/")) throw new Error();
      } catch {
        throw Object.assign(new Error("News links and images must be public HTTPS or same-site paths."), { status: 400 });
      }
    }
    if (isPublished && (record.title.length < 8 ||
      record.description.length < 40 || !record.category || !record.date)) {
      throw Object.assign(new Error("Publish requires a title (8+ characters), description (40+), category and valid date."), { status: 409 });
    }
  }
  if (collectionName === "tvEpisodes") {
    const format = normalized(record.format || "episode");
    if (!["episode", "live", "short"].includes(format)) {
      throw Object.assign(new Error("Invalid TV content type."), { status: 400 });
    }
    try {
      const mediaUrl = new URL(record.url);
      const host = mediaUrl.hostname.replace(/^www\./u, "").toLowerCase();
      const allowed = host === "youtu.be" || ["youtube.com", "m.youtube.com", "music.youtube.com", "vimeo.com", "player.vimeo.com", "twitch.tv"].includes(host);
      if (!["http:", "https:"].includes(mediaUrl.protocol) || !allowed) throw new Error();
    } catch {
      throw Object.assign(new Error("Use a supported YouTube, Vimeo or Twitch URL."), { status: 400 });
    }
    if (record.tiktokUrl) {
      try {
        const tiktok = new URL(record.tiktokUrl);
        const host = tiktok.hostname.replace(/^www\./u, "").toLowerCase();
        if (!["http:", "https:"].includes(tiktok.protocol) || !["tiktok.com","m.tiktok.com"].includes(host)) throw new Error();
      } catch {
        throw Object.assign(new Error("Use a valid TikTok LIVE profile or live URL."), { status: 400 });
      }
    }
    const homePlacement = normalized(record.homePlacement || "auto");
    if (!["auto", "featured", "daily", "library_only"].includes(homePlacement)) {
      throw Object.assign(new Error("Invalid TV homepage placement."), { status: 400 });
    }
    record.homePlacement = homePlacement;
    const contentPillar = normalized(record.contentPillar || "general");
    if (!["general", "youth", "school", "adhd", "relationships", "motivation", "stories", "community", "advocacy"].includes(contentPillar)) {
      throw Object.assign(new Error("Invalid TV content pillar."), { status: 400 });
    }
    record.contentPillar = contentPillar;
    const audience = normalized(record.audience || "youth");
    if (!["youth", "students", "everyone", "parents", "educators"].includes(audience)) {
      throw Object.assign(new Error("Invalid TV audience."), { status: 400 });
    }
    record.audience = audience;

    const learningType = normalized(record.learningType || "standard");
    if (!["standard", "course", "audiobook"].includes(learningType)) {
      throw Object.assign(new Error("Invalid TV learning type."), { status: 400 });
    }
    record.learningType = learningType;

    const learningCategory = normalized(record.learningCategory || (learningType === "standard" ? "" : "general"));
    const validLearningCategories = [
      "general","medicine_health","nursing","public_health","ai_ml","ict_computing","programming",
      "cybersecurity","data_science","business_entrepreneurship","finance","leadership","communication",
      "research_academic","career_skills","personal_development","psychology","history_culture"
    ];
    if (learningCategory && !validLearningCategories.includes(learningCategory)) {
      throw Object.assign(new Error("Invalid TV learning category."), { status: 400 });
    }
    record.learningCategory = learningCategory;

    const regionFocus = normalized(record.regionFocus || (learningType === "standard" ? "" : "global"));
    if (regionFocus && !["global", "nigeria", "africa"].includes(regionFocus)) {
      throw Object.assign(new Error("Invalid TV regional focus."), { status: 400 });
    }
    record.regionFocus = regionFocus;

    const bookRights = normalized(record.bookRights || (learningType === "audiobook" ? "review_required" : "not_applicable"));
    if (!["not_applicable","review_required","official_author","official_publisher","public_domain","licensed"].includes(bookRights)) {
      throw Object.assign(new Error("Invalid audiobook rights status."), { status: 400 });
    }
    record.bookRights = bookRights;

    const programmingDays = normalized(record.programmingDays || "all");
    if (!["all", "weekdays", "weekend", "mon", "tue", "wed", "thu", "fri", "sat", "sun"].includes(programmingDays)) {
      throw Object.assign(new Error("Invalid TV programming day pattern."), { status: 400 });
    }
    record.programmingDays = programmingDays;

    const placementPriority = Number(record.placementPriority || 100);
    if (!Number.isFinite(placementPriority) || !Number.isInteger(placementPriority) || placementPriority < 0 || placementPriority > 999) {
      throw Object.assign(new Error("TV placement priority must be a whole number from 0 to 999."), { status: 400 });
    }
    record.placementPriority = placementPriority;

    const placementDate = (value, label) => {
      const raw = clean(value);
      if (!raw) return "";
      const parsed = /^\d{4}-\d{2}-\d{2}$/u.test(raw) ? new Date(raw+"T00:00:00Z") : null;
      if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
        throw Object.assign(new Error(`Invalid TV ${label} date.`), { status: 400 });
      }
      return raw;
    };
    record.placementStart = placementDate(record.placementStart, "placement start");
    record.placementEnd = placementDate(record.placementEnd, "placement end");
    if (record.placementStart && record.placementEnd && record.placementEnd < record.placementStart) {
      throw Object.assign(new Error("TV placement end date cannot be before the start date."), { status: 400 });
    }
    const publicTvStatus = ["active", "published"].includes(status);
    const fullAudiobookTitle = /\b(?:full|complete|unabridged)\s+(?:length\s+)?audio\s*book\b|\baudio\s*book\s+(?:full|complete|unabridged)\b/iu.test(record.title);
    if (publicTvStatus && fullAudiobookTitle && learningType !== "audiobook") {
      throw Object.assign(new Error("Content labeled as a full audiobook must use Audiobook / listen & learn so rights verification cannot be bypassed."), { status: 409 });
    }
    if (publicTvStatus) {
      if (record.title.trim().length < 8) {
        throw Object.assign(new Error("Published TV content requires a clear title of at least 8 characters."), { status: 409 });
      }
      if (record.description.trim().length < 50) {
        throw Object.assign(new Error("Published TV content requires a useful description of at least 50 characters."), { status: 409 });
      }
      const tagCount = record.tags.split(",").map(value => value.trim()).filter(Boolean).length;
      if (tagCount < 2) {
        throw Object.assign(new Error("Published TV content requires at least two discovery tags."), { status: 409 });
      }
      try {
        const artworkUrl = new URL(record.imageUrl);
        if (!["http:", "https:"].includes(artworkUrl.protocol)) throw new Error();
      } catch {
        throw Object.assign(new Error("Published TV content requires a valid artwork URL."), { status: 409 });
      }
      if (format === "live" && ["featured", "daily"].includes(homePlacement)) {
        throw Object.assign(new Error("Live broadcasts use the Live channel and cannot use Main Stage or Today’s Focus placement."), { status: 409 });
      }
    }
    if (publicTvStatus && learningType === "audiobook" &&
        !["official_author","official_publisher","public_domain","licensed"].includes(normalized(record.bookRights))) {
      throw Object.assign(new Error("Publishing a full audiobook requires a verified official, licensed or public-domain source."), { status: 409 });
    }
    if (publicTvStatus && normalized(record.editorialReview) !== "complete") {
      throw Object.assign(new Error("Published TV content requires completed editorial review."), { status: 409 });
    }
    if (publicTvStatus && normalized(record.minorInvolved) === "yes" &&
        normalized(record.consentConfirmed) !== "yes") {
      throw Object.assign(new Error("Published content involving a minor requires confirmed consent."), { status: 409 });
    }
  }
  if (collectionName === "tvAudio" && record.url) {
    try {
      const mediaUrl = new URL(record.url);
      if (!["http:", "https:"].includes(mediaUrl.protocol)) throw new Error();
    } catch {
      throw Object.assign(new Error("Use a valid audio or Spotify URL."), { status: 400 });
    }
  }
  if (collectionName === "tvShows") {
    record.slug = clean(record.slug).toLowerCase();
    if (["active", "published"].includes(status)) validatePublicTvShow(record);
  }
  return { ...record, status, order };
}

async function sha1Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function sha1Base64Url(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  let binary = "";
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function deterministicVerificationCode(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].slice(0, 8).map(byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function toFirestore(value) {
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value)
    ? { integerValue: String(value) }
    : { doubleValue: value };
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestore) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toFirestore(v)])) } };
}

function fromFirestore(value) {
  if (!value) return null;
  if ("nullValue" in value) return null;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("stringValue" in value) return value.stringValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(fromFirestore);
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  return null;
}

function decodeFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, fromFirestore(value)]));
}

function encodeFields(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestore(value)]));
}

let firebaseAccessTokenMemory = { token: "", expiresAt: 0, clientEmail: "" };

async function firebaseAccessToken(env) {
  const nowMs = Date.now();
  if (
    firebaseAccessTokenMemory.token &&
    firebaseAccessTokenMemory.clientEmail === clean(env.FIREBASE_CLIENT_EMAIL) &&
    firebaseAccessTokenMemory.expiresAt > nowMs + 60_000
  ) return firebaseAccessTokenMemory.token;

  const cached = await env.TOKEN_CACHE?.get("firebase-access-token", "json");
  if (cached?.token) {
    firebaseAccessTokenMemory = {
      token: cached.token,
      expiresAt: nowMs + 3_000_000,
      clientEmail: clean(env.FIREBASE_CLIENT_EMAIL)
    };
    return cached.token;
  }
  const key = await importPKCS8(String(env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(nowMs / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL)
    .setSubject(env.FIREBASE_CLIENT_EMAIL)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now).setExpirationTime(now + 3500).sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Firebase service authorization failed.");
  firebaseAccessTokenMemory = {
    token: result.access_token,
    expiresAt: nowMs + 3_000_000,
    clientEmail: clean(env.FIREBASE_CLIENT_EMAIL)
  };
  await env.TOKEN_CACHE?.put("firebase-access-token", JSON.stringify({ token: result.access_token }), { expirationTtl: 3300 });
  return result.access_token;
}

const databaseName = env => `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)`;
const databaseUrl = env => `https://firestore.googleapis.com/v1/${databaseName(env)}`;
const documentUrl = (env, path) => `${databaseUrl(env)}/documents/${path}`;

async function firestoreRequest(env, url, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${await firebaseAccessToken(env)}`, "content-type": "application/json", ...(init.headers || {}) }
  });
  if (response.status === 404) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body?.error?.message || "Firestore request failed.");
    error.firestoreStatus = body?.error?.status;
    error.providerFailure = firestoreFailure(body);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function getDocument(env, path, transaction = "") {
  const url = new URL(documentUrl(env, path));
  if (transaction) url.searchParams.set("transaction", transaction);
  const doc = await firestoreRequest(env, url.toString());
  return doc ? { id: doc.name.split("/").pop(), ...decodeFields(doc.fields) } : null;
}

// Progression assessments can require multiple protected result records. Batch
// within the same transaction to avoid exhausting Worker outbound request limits.
async function batchGetDocuments(env, paths, transaction) {
  if (!Array.isArray(paths) || !paths.length || paths.length > 200 || new Set(paths).size !== paths.length) throw new Error("Invalid document batch.");
  const prefix = databaseName(env) + "/documents/";
  const names = paths.map(path => prefix + path);
  const rows = await firestoreRequest(env, databaseUrl(env) + "/documents:batchGet", {
    method: "POST", body: JSON.stringify({documents:names, transaction})
  });
  if (!Array.isArray(rows)) throw new Error("Invalid document batch response.");
  const found = new Map();
  for (const row of rows) {
    const name = row.found?.name || row.missing;
    if (!name) continue; // readTime/transaction-only stream envelope
    if (!names.includes(name) || found.has(name)) throw new Error("Invalid document batch member.");
    found.set(name,row.found ? {id:name.split("/").pop(),...decodeFields(row.found.fields)} : null);
  }
  if (found.size !== names.length) throw new Error("Incomplete document batch response.");
  return names.map(name=>found.get(name));
}

async function listDocuments(env, collectionPath, limit = 1000, cursor = null) {
  const documents = [];
  let pageToken = cursor || "";
  do {
    const url = new URL(documentUrl(env, collectionPath));
    url.searchParams.set("pageSize", String(Math.min(100, limit - documents.length)));
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const page = await firestoreRequest(env, url.toString());
    for (const doc of page?.documents || []) {
      documents.push({ id: doc.name.split("/").pop(), ...decodeFields(doc.fields) });
      if (documents.length >= limit) break;
    }
    pageToken = page?.nextPageToken || "";
  } while (pageToken && documents.length < limit);
  return { documents, truncated: Boolean(pageToken), ...(cursor !== null ? {nextCursor:pageToken} : {}) };
}

// Only approval-alert module's constant, identifier-only queries reach this helper.
async function approvalAlertIdentifiers(env, structuredQuery) {
  const rows=await firestoreRequest(env,`${databaseUrl(env)}/documents:runQuery`,{
    method:"POST",body:JSON.stringify({structuredQuery})
  });
  if(!Array.isArray(rows))throw new Error("Approval queue unavailable.");
  return rows.flatMap(row=>row.document?[row.document.name]:[]);
}

async function queryDocumentsByField(env, collectionId, fieldPath, value, limit = 1000) {
  const rows = await firestoreRequest(env, `${databaseUrl(env)}/documents:runQuery`, {
    method: "POST",
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId }],
      where: { fieldFilter: { field: { fieldPath }, op: "EQUAL", value: toFirestore(value) } },
      limit
    } })
  });
  const documents = (rows || []).flatMap(row => row.document ? [{
    id: row.document.name.split("/").pop(),
    ...decodeFields(row.document.fields)
  }] : []);
  return { documents, truncated: documents.length === limit };
}

async function queryAllDocuments(env, collectionId, limit = 1000) {
  const rows = await firestoreRequest(env, `${databaseUrl(env)}/documents:runQuery`, {
    method: "POST",
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId }],
      limit
    } })
  });
  const documents = (rows || []).flatMap(row => row.document ? [{
    id: row.document.name.split("/").pop(),
    ...decodeFields(row.document.fields)
  }] : []);
  return { documents, truncated: documents.length === limit };
}

async function queryDocumentsByValues(env, collectionId, fieldPath, values, limit = 300) {
  const unique = [...new Set((values || []).map(clean).filter(Boolean))].slice(0, limit);
  const documents = [];
  for (let start = 0; start < unique.length; start += 30) {
    const chunk = unique.slice(start, start + 30);
    const rows = await firestoreRequest(env, `${databaseUrl(env)}/documents:runQuery`, {
      method: "POST",
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId }],
        where: { fieldFilter: { field: { fieldPath }, op: "IN", value: toFirestore(chunk) } },
        limit: Math.min(limit - documents.length, 300)
      } })
    });
    for (const row of rows || []) {
      if (row.document) documents.push({
        id: row.document.name.split("/").pop(),
        ...decodeFields(row.document.fields)
      });
    }
    if (documents.length >= limit) break;
  }
  return { documents: documents.slice(0, limit), truncated: unique.length >= limit || documents.length >= limit };
}

function documentWrite(env, path, data) {
  return { update: { name: `${databaseName(env)}/documents/${path}`, fields: encodeFields(data) } };
}

function documentPatch(env, path, data) {
  return { ...documentWrite(env, path, data), updateMask: { fieldPaths: Object.keys(data) } };
}

function documentDelete(env, path) {
  return { delete: `${databaseName(env)}/documents/${path}` };
}

async function rollbackTransaction(env, transaction) {
  await firestoreRequest(env, `${databaseUrl(env)}/documents:rollback`, {
    method: "POST",
    body: JSON.stringify({ transaction })
  }).catch(() => null);
}

async function runTransaction(env, operation, maxAttempts = 4) {
  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const started = await firestoreRequest(env, `${databaseUrl(env)}/documents:beginTransaction`, {
      method: "POST",
      body: JSON.stringify({ options: { readWrite: {} } })
    });
    const transaction = started.transaction;
    const writes = [];
    let mediaChanged = false;
    const enqueue = (path, write) => {
      if (/^(tvEpisodes|tvShows|tvAudio|homepageVideos)\/[^/]+$/.test(path)) mediaChanged = true;
      return writes.push(write);
    };
    try {
      const result = await operation({
        get: path => getDocument(env, path, transaction),
        getMany: paths => batchGetDocuments(env, paths, transaction),
        set: (path, data) => enqueue(path, documentWrite(env, path, data)),
        patch: (path, data) => enqueue(path, documentPatch(env, path, data)),
        delete: path => enqueue(path, documentDelete(env, path))
      });
      // Publish, edit, hide and delete atomically invalidate both public media bundles.
      if (mediaChanged) writes.push(documentWrite(env, "publicMediaSettings/revision", { revision: crypto.randomUUID() }));
      await firestoreRequest(env, `${databaseUrl(env)}/documents:commit`, {
        method: "POST",
        body: JSON.stringify({ writes, transaction })
      });
      return result;
    } catch (error) {
      lastError = error;
      await rollbackTransaction(env, transaction);
      if (error.firestoreStatus !== "ABORTED" || attempt === maxAttempts - 1) throw error;
    }
  }
  throw lastError;
}

async function transactionalSet(env, path, data) {
  return runTransaction(env, async tx => {
    tx.set(path, data);
    return { ok: true };
  });
}

async function verifiedIdentity(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw Object.assign(new Error("Authentication required."), { status: 401 });
  const issuer = `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`;
  const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
  const { payload } = await jwtVerify(token, jwks, { issuer, audience: env.FIREBASE_PROJECT_ID });
  const uid = clean(payload.sub);
  if (!uid) throw Object.assign(new Error("Invalid authenticated user."), { status: 401 });
  return { uid, email: normalized(payload.email), emailVerified: payload.email_verified === true, authTime: Number(payload.auth_time) };
}

async function authenticatedUser(request, env) {
  const identity = await verifiedIdentity(request, env);
  const profile = await getDocument(env, `users/${identity.uid}`);
  if (!isApprovedProfile(profile)) {
    throw Object.assign(new Error("Approved account required."), { status: 403 });
  }
  return { ...identity, profile };
}

function isSuperAdminUser(user) {
  return normalized(user?.profile?.actualRole || user?.profile?.role) === "super_admin";
}

async function applySuperAdminSchoolContext(env, user, data) {
  if (!isSuperAdminUser(user)) return user;

  const requestedSchoolId = clean(data?.__supportSchoolId);
  const requestedSchoolCode = clean(data?.__supportSchoolCode);

  if (!requestedSchoolId && !requestedSchoolCode) return user;

  let school = null;

  if (requestedSchoolId) {
    school = await getDocument(env, "schools/" + safeId(requestedSchoolId, "school identifier"));
  }

  if (!school && requestedSchoolCode) {
    school = await schoolByCode(env, requestedSchoolCode);
  }

  if (!school) {
    throw Object.assign(new Error("The selected support school is unavailable."), { status: 404 });
  }

  const session = await getDocument(env, "adminSupportSessions/" + safeId(user.uid, "support actor identifier"));
  requireActiveSupportSession(session, user.uid, school.id);

  return {
    ...user,
    supportMode: true,
    supportRole: "school_admin",
    supportSchool: publicSchool(school),
    profile: {
      ...user.profile,
      actualRole: "super_admin",
      supportMode: true,
      schoolId: school.id,
      schoolCode: clean(school.schoolCode),
      schoolName: clean(school.schoolName || school.name)
    }
  };
}

function requireAdmin(user) {
  if (!["admin", "super_admin"].includes(normalized(user.profile.role))) {
    throw Object.assign(new Error("Administrator access required."), { status: 403 });
  }
}

const onTheMoveCollections = {
  hosts: { name: "onTheMoveApplications", statuses: ["new", "under_review", "action_required", "approved", "confirmed", "completed", "declined", "waitlisted", "screening", "needs_assessment", "funding_check", "planning", "delivered", "follow_up", "closed"] },
  sponsors: { name: "onTheMoveSponsorEnquiries", statuses: ["new", "contacted", "qualified", "proposal", "committed", "closed", "declined"] }
};

async function sendOnTheMoveEmail(env, user, data) {
  requireAdmin(user);
  const type = clean(data.type);
  const target = onTheMoveCollections[type];
  if (!target) throw Object.assign(new Error("Invalid request type."), { status: 400 });
  const id = safeId(data.id, "request identifier");
  const requestId = clean(data.requestId);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    throw Object.assign(new Error("Invalid send request identifier."), { status: 400 });
  }
  const subject = clean(data.subject);
  const body = clean(data.body);
  if (!subject || subject.length > 200 || /[\\r\\n]/.test(subject) || !body || body.length > 10000) {
    throw Object.assign(new Error("Subject or message length is invalid."), { status: 400 });
  }
  const path = `${target.name}/${id}`;
  const record = await getDocument(env, path);
  if (!record) throw Object.assign(new Error("Request not found."), { status: 404 });
  if (clean(record[type === "hosts" ? "applicationId" : "enquiryId"]) !== id || !target.statuses.includes(normalized(record.status))) {
    throw Object.assign(new Error("Request identifier or status is invalid."), { status: 409 });
  }
  const previous = (Array.isArray(record.communicationHistory) ? record.communicationHistory : []).find(entry => entry.requestId === requestId);
  if (previous) return { ok: true, entry: previous };
  const to = clean(record.email);
  const name = clean(record.contactName);
  if (!looksLikeEmail(to) || to.length > 160 || !name || name.length > 120) {
    throw Object.assign(new Error("The saved contact details are invalid."), { status: 422 });
  }
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw Object.assign(new Error("Email service is not configured."), { status: 503 });
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", "Idempotency-Key": `on-the-move/${requestId}` },
    body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [to], subject, text: body })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !clean(result.id)) {
    throw Object.assign(new Error("Email provider did not accept the message. Please retry with the same draft."), { status: 502 });
  }
  const entry = { requestId, providerMessageId: clean(result.id), deliveryStatus: "accepted", status: normalized(record.status), subject, channel: "email", sentAt: new Date().toISOString(), recordedByUid: user.uid, recordedByEmail: user.email, recipientEmail: to, recipientName: name };
  await runTransaction(env, async tx => {
    const current = await tx.get(path);
    if (!current) throw Object.assign(new Error("Request disappeared after email acceptance."), { status: 500 });
    const history = Array.isArray(current.communicationHistory) ? current.communicationHistory : [];
    if (history.some(item => item.requestId === requestId)) return;
    tx.patch(path, { communicationHistory: [...history, entry], lastCommunicationAt: entry.sentAt });
  });
  return { ok: true, entry };
}

function requireRole(user, roles) {
  if (isSuperAdminUser(user)) return;
  if (!roles.includes(normalized(user.profile.role))) {
    throw Object.assign(new Error("This account cannot access the requested role data."), { status: 403 });
  }
}

function sameSchool(profile, record) {
  const schoolId = clean(profile.schoolId);
  const schoolCode = clean(profile.schoolCode);
  return Boolean(
    (schoolId && clean(record.schoolId) === schoolId) ||
    (schoolCode && clean(record.schoolCode) === schoolCode)
  );
}

const publicSubject = subject => ({
  id: subject.id,
  fullName: clean(subject.fullName) || `${clean(subject.firstName)} ${clean(subject.lastName)}`.trim() || "Learner",
  firstName: clean(subject.firstName),
  lastName: clean(subject.lastName),
  studentId: clean(subject.studentId),
  role: clean(subject.role),
  status: clean(subject.status),
  classLevel: clean(subject.classLevel || subject.occupation),
  schoolId: clean(subject.schoolId),
  schoolCode: clean(subject.schoolCode),
  schoolName: clean(subject.schoolName)
});

const publicRoleProgress = item => ({
  id: item.id, userId: clean(item.userId), type: clean(item.type), courseId: clean(item.courseId), bookId: clean(item.bookId),
  title: clean(item.title || item.courseTitle || item.bookTitle), status: clean(item.status),
  percent: Math.max(0, Math.min(100, Number(item.percent ?? item.progressPercent ?? item.progress ?? 0) || 0)),
  completed: item.completed === true, updatedAt: item.updatedAt || item.createdAt || null
});

const publicRoleCertificate = item => ({
  id: item.id, userId: clean(item.userId || item.recipientId), courseId: clean(item.courseId),
  title: clean(item.title || item.courseTitle || item.programmeTitle || "Certificate"), type: clean(item.type),
  status: clean(item.status || item.verificationStatus), verificationCode: clean(item.verificationCode),
  issueDate: item.issueDate || item.issuedAt || item.createdAt || null
});

const normalizedParentVisibility = item => {
  const value = normalized(item?.parentVisibility || "progress");
  return ["progress", "progress_feedback", "hidden"].includes(value) ? value : "progress";
};

const publicParentProgramme = item => ({
  id: item.id,
  name: clean(item.name || "Programme"),
  type: clean(item.type || "programme"),
  category: clean(item.category || "General"),
  status: clean(item.status || "active"),
  source: clean(item.source),
  scheduleDay: clean(item.scheduleDay),
  scheduleTime: clean(item.scheduleTime),
  frequency: clean(item.frequency),
  venue: clean(item.venue),
  parentVisibility: normalizedParentVisibility(item)
});

const publicParentMembership = item => ({
  id: item.id,
  programmeId: clean(item.programmeId),
  userId: clean(item.userId),
  status: clean(item.status || "active"),
  joinedAt: item.joinedAt || item.createdAt || null
});

const publicParentSession = item => ({
  id: item.id,
  programmeId: clean(item.programmeId),
  sessionDate: clean(item.sessionDate),
  topic: clean(item.topic || "Session"),
  learningObjective: clean(item.learningObjective),
  status: clean(item.status || "completed")
});

const publicParentAttendance = item => ({
  id: item.id,
  programmeId: clean(item.programmeId),
  sessionId: clean(item.sessionId),
  studentId: clean(item.studentId),
  status: clean(item.status || "present")
});

const publicParentAssignment = item => ({
  id: item.id,
  programmeId: clean(item.programmeId),
  title: clean(item.title || "Assignment"),
  dueDate: clean(item.dueDate),
  status: clean(item.status || "active")
});

const publicParentSubmission = (item, programme) => ({
  id: item.id,
  programmeId: clean(item.programmeId),
  assignmentId: clean(item.assignmentId),
  studentId: clean(item.studentId),
  status: clean(item.status || "submitted"),
  submissionMethod: clean(item.submissionMethod),
  submittedOnBehalf: item.submittedOnBehalf === true,
  feedback: normalizedParentVisibility(programme) === "progress_feedback" ? clean(item.feedback) : "",
  submittedAt: item.submittedAt || item.updatedAt || null
});

async function parentProgrammeOverview(env, subjectIds) {
  if (!subjectIds.length) {
    return {
      programmes: [],
      memberships: [],
      sessions: [],
      attendance: [],
      assignments: [],
      submissions: [],
      truncated: false
    };
  }

  const membershipsPage = await queryDocumentsByValues(env, "programmeMemberships", "userId", subjectIds);
  const activeMemberships = membershipsPage.documents.filter(item => normalized(item.status || "active") !== "inactive");
  const programmeIds = [...new Set(activeMemberships.map(item => clean(item.programmeId)).filter(Boolean))].slice(0, 80);

  const programmeRecords = [];
  for (const programmeId of programmeIds) {
    const programme = await getDocument(env, "programmes/" + safeId(programmeId, "programme identifier"));
    if (
      programme &&
      normalized(programme.status) === "active" &&
      normalizedParentVisibility(programme) !== "hidden"
    ) {
      programmeRecords.push(programme);
    }
  }

  const visibleProgrammeIds = programmeRecords.map(item => item.id);
  const visibleSet = new Set(visibleProgrammeIds);
  const visibleMemberships = activeMemberships.filter(item => visibleSet.has(clean(item.programmeId)));

  const [sessionsPage, attendancePage, assignmentsPage, submissionsPage] = await Promise.all([
    queryDocumentsByValues(env, "programmeSessions", "programmeId", visibleProgrammeIds),
    queryDocumentsByValues(env, "programmeAttendance", "studentId", subjectIds),
    queryDocumentsByValues(env, "programmeAssignments", "programmeId", visibleProgrammeIds),
    queryDocumentsByValues(env, "programmeSubmissions", "studentId", subjectIds)
  ]);

  const programmeMap = new Map(programmeRecords.map(item => [item.id, item]));

  return {
    programmes: programmeRecords.map(publicParentProgramme),
    memberships: visibleMemberships.map(publicParentMembership),
    sessions: sessionsPage.documents
      .filter(item => visibleSet.has(clean(item.programmeId)))
      .map(publicParentSession),
    attendance: attendancePage.documents
      .filter(item => visibleSet.has(clean(item.programmeId)))
      .map(publicParentAttendance),
    assignments: assignmentsPage.documents
      .filter(item => visibleSet.has(clean(item.programmeId)))
      .map(publicParentAssignment),
    submissions: submissionsPage.documents
      .filter(item => visibleSet.has(clean(item.programmeId)))
      .map(item => publicParentSubmission(item, programmeMap.get(clean(item.programmeId)) || {})),
    truncated:
      membershipsPage.truncated ||
      sessionsPage.truncated ||
      attendancePage.truncated ||
      assignmentsPage.truncated ||
      submissionsPage.truncated
  };
}

async function roleOverview(env, user, requestedSubjectId = "") {
  const role = clean(user.supportRole) || normalized(user.profile.role);
  let subjects = [];

  if (["admin", "super_admin"].includes(role)) {
    if (clean(requestedSubjectId)) {
      const subjectId = safeId(requestedSubjectId, "student identifier");
      const subject = await getDocument(env, `users/${subjectId}`);
      if (subject) subjects = [subject];
    } else {
      const usersPage = await listDocuments(env, "users", 300);
      subjects = usersPage.documents.filter(item => normalized(item.role) === "student");
    }
  } else if (role === "parent") {
    const links = await queryDocumentsByField(env, "parentStudentLinks", "parentId", user.uid, 100);
    let subjectIds = links.documents
      .filter(link => normalized(link.status) === "approved")
      .map(link => clean(link.studentId)).filter(Boolean).slice(0, 20);
    if (clean(requestedSubjectId)) {
      const requested = safeId(requestedSubjectId, "student identifier");
      subjectIds = subjectIds.filter(subjectId => subjectId === requested);
    }
    for (const subjectId of subjectIds) {
      const subject = await getDocument(env, `users/${safeId(subjectId, "student identifier")}`);
      if (subject && normalized(subject.role) === "student") subjects.push(subject);
    }
  } else if (role === "teacher") {
    const assignments = await queryDocumentsByField(env, "teacherStudents", "teacherId", user.uid, 100);
    const assignedIds = assignments.documents.map(item => clean(item.studentId || item.userId)).filter(Boolean).slice(0, 40);
    for (const subjectId of assignedIds) {
      const subject = await getDocument(env, `users/${safeId(subjectId, "student identifier")}`);
      if (subject && normalized(subject.role) === "student" && sameSchool(user.profile, subject)) subjects.push(subject);
    }
    if (!subjects.length) {
      const schoolField = clean(user.profile.schoolId) ? "schoolId" : "schoolCode";
      const schoolValue = clean(user.profile.schoolId || user.profile.schoolCode);
      if (schoolValue) {
        const schoolUsers = await queryDocumentsByField(env, "users", schoolField, schoolValue, 200);
        subjects = schoolUsers.documents.filter(item => normalized(item.role) === "student" && sameSchool(user.profile, item));
      }
    }
  } else if (role === "school_admin" || role === "school") {
    const schoolField = clean(user.profile.schoolId) ? "schoolId" : "schoolCode";
    const schoolValue = clean(user.profile.schoolId || user.profile.schoolCode);
    if (schoolValue) {
      const schoolUsers = await queryDocumentsByField(env, "users", schoolField, schoolValue, 300);
      subjects = schoolUsers.documents.filter(item => sameSchool(user.profile, item));
    }
  } else {
    requireRole(user, ["parent", "teacher", "school_admin", "school", "admin", "super_admin"]);
  }

  const uniqueSubjects = [...new Map(subjects.map(subject => [subject.id, subject])).values()].slice(0, 300);
  const subjectIds = uniqueSubjects.map(subject => subject.id);
  const [progressPage, certificatePage, parentProgrammes] = await Promise.all([
    queryDocumentsByValues(env, "userProgress", "userId", subjectIds),
    queryDocumentsByValues(env, "certificates", "userId", subjectIds),
    role === "parent" ? parentProgrammeOverview(env, subjectIds) : Promise.resolve(null)
  ]);
  return {
    role,
    subjects: uniqueSubjects.map(publicSubject),
    progress: progressPage.documents.map(publicRoleProgress),
    certificates: certificatePage.documents.map(publicRoleCertificate),
    parentProgrammes,
    truncated:
      uniqueSubjects.length >= 300 ||
      progressPage.truncated ||
      certificatePage.truncated ||
      Boolean(parentProgrammes?.truncated)
  };
}


const publicSchoolRosterStudent = item => ({
  id: clean(item.id),
  firstName: clean(item.firstName),
  lastName: clean(item.lastName),
  fullName: clean(item.fullName) || [clean(item.firstName), clean(item.lastName)].filter(Boolean).join(" "),
  admissionNumber: clean(item.admissionNumber || item.registrationNumber),
  registrationNumber: clean(item.registrationNumber || item.admissionNumber),
  studentId: clean(item.studentId),
  classLevel: clean(item.classLevel || item.level),
  email: clean(item.email),
  phone: clean(item.phone),
  status: clean(item.status || "pre_enrolled"),
  linkedUserId: clean(item.linkedUserId),
  linkedUserStatus: clean(item.linkedUserStatus),
  source: clean(item.source || "school_roster"),
  createdAt: item.createdAt || null,
  updatedAt: item.updatedAt || null
});

async function schoolForRosterManager(env, user) {
  requireRole(user, ["school_admin", "school"]);
  const schoolId = clean(user.profile.schoolId);
  if (schoolId) {
    const school = await getDocument(env, "schools/" + safeId(schoolId, "school identifier"));
    if (school) return school;
  }
  const schoolCode = clean(user.profile.schoolCode);
  if (schoolCode) return schoolByCode(env, schoolCode);
  throw Object.assign(new Error("No school is linked to this administrator account."), { status: 409 });
}

function normalizedRosterStudent(raw) {
  const firstName = bounded(raw?.firstName, 80, "First name");
  const lastName = bounded(raw?.lastName, 80, "Last name");
  const registrationNumber = normalizedRegistrationNumber(raw?.admissionNumber || raw?.registrationNumber);
  const classLevel = bounded(raw?.classLevel || raw?.level, 80, "Class / Level");
  const email = normalized(raw?.email);
  const phone = bounded(raw?.phone, 60, "Phone");
  if (!firstName || !lastName) {
    throw Object.assign(new Error("Every roster row requires a first name and last name."), { status: 400 });
  }
  if (!registrationNumber || registrationNumber.length > 80) {
    throw Object.assign(new Error("Enter a valid admission number for " + firstName + " " + lastName + "."), { status: 400 });
  }
  if (email && (!looksLikeEmail(email) || email.length > 160)) {
    throw Object.assign(new Error("Enter a valid email for " + firstName + " " + lastName + "."), { status: 400 });
  }
  return { firstName, lastName, registrationNumber, admissionNumber: registrationNumber, classLevel, email, phone };
}

async function schoolRosterList(env, user) {
  const school = await schoolForRosterManager(env, user);
  const page = await queryDocumentsByField(env, "schoolStudentRoster", "schoolId", school.id, 500);
  const students = page.documents
    .map(publicSchoolRosterStudent)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  return {
    school: publicSchool(school),
    students,
    count: students.length,
    truncated: page.truncated
  };
}

async function importSchoolRoster(env, user, data) {
  const school = await schoolForRosterManager(env, user);
  const incoming = Array.isArray(data.students) ? data.students : [];
  if (!incoming.length) {
    throw Object.assign(new Error("Add at least one student to the roster import."), { status: 400 });
  }
  if (incoming.length > 300) {
    throw Object.assign(new Error("Import a maximum of 300 students at a time."), { status: 400 });
  }

  const normalizedRows = incoming.map(normalizedRosterStudent);
  const seen = new Set();
  for (const row of normalizedRows) {
    if (seen.has(row.registrationNumber)) {
      throw Object.assign(new Error("Duplicate admission number in this import: " + row.registrationNumber + "."), { status: 400 });
    }
    seen.add(row.registrationNumber);
  }

  const [existingRosterPage, schoolUsersPage] = await Promise.all([
    queryDocumentsByField(env, "schoolStudentRoster", "schoolId", school.id, 500),
    queryDocumentsByField(env, "users", "schoolId", school.id, 500)
  ]);
  if (existingRosterPage.truncated || schoolUsersPage.truncated) {
    throw Object.assign(new Error("This school roster is too large for a safe single import. Import a smaller batch."), { status: 409 });
  }

  const existingRoster = new Map(
    existingRosterPage.documents.map(item => [normalizedRegistrationNumber(item.registrationNumber || item.admissionNumber), item])
  );
  const existingUsers = new Map();
  for (const item of schoolUsersPage.documents) {
    if (normalized(item.role) !== "student") continue;
    const registrationNumber = normalizedRegistrationNumber(item.registrationNumber || item.admissionNumber);
    if (registrationNumber) existingUsers.set(registrationNumber, item);
  }

  const now = new Date().toISOString();
  const prepared = [];
  for (const row of normalizedRows) {
    const id = await sha256Key(school.id + ":" + row.registrationNumber);
    const existing = existingRoster.get(row.registrationNumber) || null;
    const linkedUser = existingUsers.get(row.registrationNumber) || null;
    const linkedUserId = clean(existing?.linkedUserId || linkedUser?.id);
    const linkedUserStatus = clean(linkedUser?.status || existing?.linkedUserStatus);
    const status = linkedUserId
      ? (normalized(linkedUserStatus) === "approved" ? "active" : "claim_pending")
      : "pre_enrolled";
    prepared.push({
      id,
      record: {
        firstName: row.firstName,
        lastName: row.lastName,
        fullName: (row.firstName + " " + row.lastName).trim(),
        email: row.email,
        phone: row.phone,
        registrationNumber: row.registrationNumber,
        admissionNumber: row.registrationNumber,
        classLevel: row.classLevel,
        level: row.classLevel,
        studentId: clean(existing?.studentId) || clean(linkedUser?.studentId) ||
          ("STU-" + new Date().getUTCFullYear() + "-" + crypto.randomUUID().slice(0, 8).toUpperCase()),
        schoolId: school.id,
        schoolCode: clean(school.schoolCode),
        schoolName: clean(school.schoolName || school.name),
        status,
        linkedUserId,
        linkedUserStatus,
        source: incoming.length > 1 ? "bulk_csv" : "manual_roster",
        createdBy: clean(existing?.createdBy) || user.uid,
        createdAt: existing?.createdAt || now,
        updatedBy: user.uid,
        updatedAt: now
      },
      existed: Boolean(existing)
    });
  }

  await runTransaction(env, async tx => {
    const current = await Promise.all(prepared.map(item => tx.get("schoolStudentRoster/" + item.id)));
    if (current.some(row => row?.source === "community_managed" || row?.managedLearner)) throw Object.assign(new Error("Managed community learner records require the community enrolment workflow."), {status:409});
    for (const item of prepared) {
      tx.set("schoolStudentRoster/" + item.id, item.record);
    }
  });

  return {
    ok: true,
    school: publicSchool(school),
    imported: prepared.length,
    created: prepared.filter(item => !item.existed).length,
    updated: prepared.filter(item => item.existed).length,
    students: prepared.map(item => publicSchoolRosterStudent({ id: item.id, ...item.record }))
  };
}


/* =========================================================
   ACADEMIC RESULTS: PRIVATE STORAGE, FEE CLEARANCE & PIN ACCESS
========================================================= */

function academicResultFile(data) {
  const file = data.file;
  if (!(file instanceof File)) {
    throw Object.assign(new Error("Select a result file to upload."), { status: 400 });
  }
  const allowed = ["application/pdf", "image/jpeg", "image/png"];
  if (!allowed.includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw Object.assign(new Error("Result files must be PDF, JPG or PNG and no larger than 12 MB."), { status: 400 });
  }
  return file;
}

function academicResultExtension(file) {
  return ({
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png"
  })[file.type] || "bin";
}

function academicAccessMode(value) {
  const mode = normalized(value || "fee_and_pin");
  if (!["fee_and_pin", "fee_only", "open_after_publish"].includes(mode)) {
    throw Object.assign(new Error("Invalid result access mode."), { status: 400 });
  }
  return mode;
}

function academicPublicationStatus(value) {
  const status = normalized(value || "draft");
  if (!["draft", "published"].includes(status)) {
    throw Object.assign(new Error("Invalid result publication status."), { status: 400 });
  }
  return status;
}

function academicFeeStatus(value) {
  const status = normalized(value || "pending");
  if (!["pending", "cleared", "waived"].includes(status)) {
    throw Object.assign(new Error("Invalid fee-clearance status."), { status: 400 });
  }
  return status;
}


function publicAcademicResultPolicy(school = {}) {
  const raw = school.academicResultPolicy && typeof school.academicResultPolicy === "object"
    ? school.academicResultPolicy
    : {};
  const requestedMode = normalized(raw.defaultAccessMode || "fee_and_pin");
  return {
    defaultAccessMode: ["fee_and_pin", "fee_only", "open_after_publish"].includes(requestedMode)
      ? requestedMode
      : "fee_and_pin",
    allowImmediatePublish: raw.allowImmediatePublish === true,
    managerAuthority: "school_admin_only",
    feeClearanceAuthority: "school_admin_only",
    pinDeliveryMethod: "school_issued_manual",
    parentReleaseMessage: clean(raw.parentReleaseMessage).slice(0, 500),
    updatedAt: raw.updatedAt || null,
    updatedBy: clean(raw.updatedBy)
  };
}

async function updateAcademicResultPolicy(env, user, data) {
  const school = await academicResultSchool(env, user);
  const defaultAccessMode = academicAccessMode(data.defaultAccessMode || "fee_and_pin");
  const allowImmediatePublish = data.allowImmediatePublish === true || normalized(data.allowImmediatePublish) === "true";
  const parentReleaseMessage = bounded(data.parentReleaseMessage, 500, "Parent result-release message");
  const now = new Date().toISOString();

  const policy = {
    defaultAccessMode,
    allowImmediatePublish,
    managerAuthority: "school_admin_only",
    feeClearanceAuthority: "school_admin_only",
    pinDeliveryMethod: "school_issued_manual",
    parentReleaseMessage,
    updatedAt: now,
    updatedBy: user.uid
  };

  await runTransaction(env, async tx => {
    const current = await tx.get("schools/" + safeId(school.id, "school identifier"));
    if (!current) {
      throw Object.assign(new Error("School record not found."), { status: 404 });
    }
    tx.patch("schools/" + school.id, {
      academicResultPolicy: policy,
      updatedAt: now
    });
  });

  await academicResultAudit(env, user, {
    id: "policy",
    schoolId: school.id,
    studentId: "",
    resultVersion: 1
  }, "result_policy_updated", {
    defaultAccessMode,
    allowImmediatePublish,
    pinDeliveryMethod: policy.pinDeliveryMethod
  });

  return { ok: true, policy };
}

function academicResultSafeFilename(record, format) {
  const base = [
    clean(record.studentCode || record.studentId || "student"),
    clean(record.academicSession || "session"),
    clean(record.academicPeriod || "result")
  ].filter(Boolean).join("-");
  const safe = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 140) || "academic-result";
  return safe + "." + format;
}

async function uploadPrivateAcademicResult(env, user, school, student, file) {
  const assetId = crypto.randomUUID();
  const format = academicResultExtension(file);
  const resourceType = file.type.startsWith("image/") ? "image" : "raw";
  const folder = "speakout/private-results/" + school.id + "/" + student.id;
  const objectName = crypto.randomUUID();
  const r2Key = folder + "/" + objectName + "." + format;

  if (env.EVIDENCE_BUCKET) {
    const stored = await env.EVIDENCE_BUCKET.put(r2Key, file.stream(), {
      httpMetadata: {
        contentType: file.type,
        contentDisposition: "attachment; filename=\"result." + format + "\"",
        cacheControl: "private, no-store, max-age=0"
      },
      customMetadata: {
        schoolId: school.id,
        studentId: student.id,
        assetId,
        format
      }
    });
    if (!stored) {
      throw Object.assign(new Error("Secure result upload failed."), { status: 502 });
    }
    return {
      assetId,
      publicId: r2Key,
      version: 1,
      format,
      resourceType,
      storage: "r2",
      contentType: file.type
    };
  }

  requireCloudinary(env);
  const timestamp = Math.floor(Date.now() / 1000);
  const cloudinaryPublicId = resourceType === "raw" ? objectName + "." + format : objectName;
  const signatureBase =
    "folder=" + folder +
    "&public_id=" + cloudinaryPublicId +
    "&timestamp=" + timestamp +
    "&type=authenticated" +
    env.CLOUDINARY_API_SECRET;

  const upload = new FormData();
  upload.append("file", file);
  upload.append("api_key", env.CLOUDINARY_API_KEY);
  upload.append("timestamp", String(timestamp));
  upload.append("folder", folder);
  upload.append("public_id", cloudinaryPublicId);
  upload.append("type", "authenticated");
  upload.append("signature", await sha1Hex(signatureBase));

  const response = await fetch(
    "https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + "/" + resourceType + "/upload",
    { method: "POST", body: upload }
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !clean(result.public_id)) {
    throw Object.assign(new Error("Secure result upload failed."), { status: 502 });
  }

  return {
    assetId: clean(result.asset_id) || assetId,
    publicId: clean(result.public_id),
    version: Number(result.version || 1),
    format: normalized(result.format || format),
    resourceType,
    storage: "cloudinary",
    contentType: file.type
  };
}

async function removePrivateAcademicResult(env, record) {
  if (!record) return;
  const publicId = clean(record.filePublicId);
  const storage = normalized(record.fileStorage);
  if (!publicId) return;

  if (storage === "r2" && env.EVIDENCE_BUCKET) {
    await env.EVIDENCE_BUCKET.delete(publicId).catch(() => null);
    return;
  }

  if (storage === "cloudinary") {
    requireCloudinary(env);
    const timestamp = Math.floor(Date.now() / 1000);
    const resourceType = normalized(record.fileResourceType || "raw");
    const signature = await sha1Hex(
      "public_id=" + publicId + "&timestamp=" + timestamp + "&type=authenticated" + env.CLOUDINARY_API_SECRET
    );
    const body = new URLSearchParams({
      public_id: publicId,
      timestamp: String(timestamp),
      type: "authenticated",
      api_key: env.CLOUDINARY_API_KEY,
      signature
    });
    await fetch(
      "https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + "/" + resourceType + "/destroy",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body
      }
    ).catch(() => null);
  }
}

function academicResultStorageDescriptor(record) {
  const schoolId = safeId(record.schoolId, "school identifier");
  const studentId = safeId(record.studentId, "student identifier");
  const publicId = clean(record.filePublicId);
  const assetId = clean(record.fileAssetId);
  const format = normalized(record.fileFormat || "pdf");
  const resourceType = normalized(record.fileResourceType || (format === "pdf" ? "raw" : "image"));
  const version = Number(record.fileVersion || 1);
  const expectedPrefix = "speakout/private-results/" + schoolId + "/" + studentId + "/";
  const assetName = publicId.slice(expectedPrefix.length);

  if (
    !publicId.startsWith(expectedPrefix) ||
    !/^[A-Za-z0-9._-]{8,120}$/.test(assetName) ||
    !/^[A-Za-z0-9_-]{8,180}$/.test(assetId) ||
    !/^[a-z0-9]{2,12}$/.test(format) ||
    !["raw", "image"].includes(resourceType) ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    throw Object.assign(new Error("This result file needs migration before it can be downloaded securely."), { status: 409 });
  }

  return { schoolId, studentId, publicId, assetId, format, resourceType, version };
}

async function authenticatedAcademicResultResponse(env, record) {
  const descriptor = academicResultStorageDescriptor(record);
  const filename = academicResultSafeFilename(record, descriptor.format);

  if (env.EVIDENCE_BUCKET) {
    const object = await env.EVIDENCE_BUCKET.get(descriptor.publicId);
    if (object) {
      if (
        clean(object.customMetadata?.schoolId) !== descriptor.schoolId ||
        clean(object.customMetadata?.studentId) !== descriptor.studentId ||
        clean(object.customMetadata?.assetId) !== descriptor.assetId
      ) {
        throw Object.assign(new Error("Academic-result ownership validation failed."), { status: 403 });
      }
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("content-type", headers.get("content-type") || clean(record.fileContentType) || "application/octet-stream");
      headers.set("content-disposition", "attachment; filename=\"" + filename + "\"");
      headers.set("cache-control", "private, no-store, max-age=0");
      headers.set("x-content-type-options", "nosniff");
      headers.set("x-robots-tag", "noindex, nofollow");
      return new Response(object.body, { status: 200, headers });
    }
    if (normalized(record.fileStorage) === "r2") {
      throw Object.assign(new Error("Secure result file was not found."), { status: 404 });
    }
  }

  requireCloudinary(env);
  const encodedPublicId = descriptor.publicId.split("/").map(encodeURIComponent).join("/");
  const deliveryTail = descriptor.resourceType === "raw"
    ? "v" + descriptor.version + "/" + encodedPublicId
    : "v" + descriptor.version + "/" + encodedPublicId + "." + descriptor.format;
  const signature = (await sha1Base64Url(deliveryTail + env.CLOUDINARY_API_SECRET)).slice(0, 8);
  const response = await fetch(
    "https://res.cloudinary.com/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + "/" +
    descriptor.resourceType + "/authenticated/s--" + signature + "--/" + deliveryTail
  );
  if (!response.ok || !response.body) {
    throw Object.assign(new Error("Secure result retrieval failed."), { status: response.status === 404 ? 404 : 502 });
  }

  return new Response(response.body, {
    status: 200,
    headers: {
      "content-type": response.headers.get("content-type") || clean(record.fileContentType) || "application/octet-stream",
      "content-disposition": "attachment; filename=\"" + filename + "\"",
      "cache-control": "private, no-store, max-age=0",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow"
    }
  });
}

function publicAcademicResultForSchool(record) {
  return {
    id: clean(record.id),
    schoolId: clean(record.schoolId),
    schoolCode: clean(record.schoolCode),
    schoolName: clean(record.schoolName),
    studentId: clean(record.studentId),
    studentCode: clean(record.studentCode),
    studentName: clean(record.studentName),
    classLevel: clean(record.classLevel),
    academicSession: clean(record.academicSession),
    academicPeriod: clean(record.academicPeriod),
    title: clean(record.title || "Academic Result"),
    status: clean(record.status || "draft"),
    accessMode: clean(record.accessMode || "fee_and_pin"),
    feeClearanceStatus: clean(record.feeClearanceStatus || "pending"),
    pinActive: record.pinActive === true,
    pinIssuedAt: record.pinIssuedAt || null,
    pinVersion: Number(record.pinVersion || 0),
    resultVersion: Number(record.resultVersion || 1),
    fileFormat: clean(record.fileFormat),
    createdAt: record.createdAt || null,
    updatedAt: record.updatedAt || null,
    publishedAt: record.publishedAt || null
  };
}

function publicAcademicResultForParent(record, unlocked) {
  return {
    id: clean(record.id),
    schoolId: clean(record.schoolId),
    schoolCode: clean(record.schoolCode),
    schoolName: clean(record.schoolName),
    studentId: clean(record.studentId),
    studentCode: clean(record.studentCode),
    studentName: clean(record.studentName),
    classLevel: clean(record.classLevel),
    academicSession: clean(record.academicSession),
    academicPeriod: clean(record.academicPeriod),
    title: clean(record.title || "Academic Result"),
    status: clean(record.status || "published"),
    accessMode: clean(record.accessMode || "fee_and_pin"),
    feeClearanceStatus: clean(record.feeClearanceStatus || "pending"),
    unlocked: unlocked === true,
    resultVersion: Number(record.resultVersion || 1),
    fileFormat: clean(record.fileFormat),
    publishedAt: record.publishedAt || null,
    updatedAt: record.updatedAt || null
  };
}

async function academicResultSchool(env, user) {
  return schoolForRosterManager(env, user);
}

async function academicResultStudent(env, school, studentId) {
  const id = safeId(studentId, "student identifier");
  const student = await getDocument(env, "users/" + id);
  if (!student || normalized(student.role) !== "student") {
    throw Object.assign(new Error("Student account not found."), { status: 404 });
  }
  const same =
    clean(student.schoolId) === clean(school.id) ||
    (clean(school.schoolCode) && clean(student.schoolCode) === clean(school.schoolCode));
  if (!same) {
    throw Object.assign(new Error("The selected student does not belong to this school."), { status: 403 });
  }
  return student;
}

async function academicResultAudit(env, user, record, action, extra = {}) {
  const auditId = "result_" + crypto.randomUUID();
  await transactionalSet(env, "academicResultAuditLogs/" + auditId, {
    action,
    actorUid: user.uid,
    actorEmail: clean(user.email || user.profile.email),
    actorRole: clean(user.supportRole || user.profile.role),
    schoolId: clean(record.schoolId),
    studentId: clean(record.studentId),
    resultId: clean(record.id),
    resultVersion: Number(record.resultVersion || 1),
    createdAt: new Date().toISOString(),
    ...extra
  });
}

async function schoolAcademicResults(env, user) {
  const school = await academicResultSchool(env, user);
  const page = await queryDocumentsByField(env, "academicResults", "schoolId", school.id, 500);
  return {
    school: publicSchool(school),
    policy: publicAcademicResultPolicy(school),
    results: page.documents
      .map(publicAcademicResultForSchool)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))),
    truncated: page.truncated
  };
}

async function uploadAcademicResult(env, user, data) {
  const school = await academicResultSchool(env, user);
  const student = await academicResultStudent(env, school, data.studentId);
  const file = academicResultFile(data);
  const academicSession = bounded(data.academicSession, 40, "Academic session");
  const academicPeriod = bounded(data.academicPeriod, 60, "Academic period");
  const title = bounded(data.title || "Academic Result", 160, "Result title");
  if (!academicSession || !academicPeriod) {
    throw Object.assign(new Error("Academic session and term/semester are required."), { status: 400 });
  }

  const policy = publicAcademicResultPolicy(school);
  const accessMode = academicAccessMode(data.accessMode || policy.defaultAccessMode);
  const status = academicPublicationStatus(data.status || "draft");
  if (status === "published" && !policy.allowImmediatePublish) {
    throw Object.assign(new Error("This school requires result review before publication. Upload the result as a draft, then publish it after review."), { status: 409 });
  }
  const resultId = await sha256Key(
    [school.id, student.id, normalized(academicSession), normalized(academicPeriod)].join("|")
  );
  const existing = await getDocument(env, "academicResults/" + resultId);
  const uploaded = await uploadPrivateAcademicResult(env, user, school, student, file);
  const now = new Date().toISOString();

  const record = {
    id: resultId,
    schoolId: school.id,
    schoolCode: clean(school.schoolCode),
    schoolName: clean(school.schoolName || school.name),
    studentId: student.id,
    studentCode: clean(student.studentId || student.registrationNumber || student.admissionNumber),
    studentName: humanName(student),
    classLevel: clean(student.classLevel || student.level || student.occupation),
    academicSession,
    academicPeriod,
    title,
    status,
    accessMode,
    feeClearanceStatus: existing ? academicFeeStatus(existing.feeClearanceStatus || "pending") : "pending",
    feeClearedAt: existing?.feeClearedAt || null,
    feeClearedBy: existing?.feeClearedBy || "",
    pinHash: "",
    pinActive: false,
    pinIssuedAt: null,
    pinIssuedBy: "",
    pinVersion: Number(existing?.pinVersion || 0) + 1,
    resultVersion: Number(existing?.resultVersion || 0) + 1,
    fileAssetId: uploaded.assetId,
    filePublicId: uploaded.publicId,
    fileVersion: uploaded.version,
    fileFormat: uploaded.format,
    fileResourceType: uploaded.resourceType,
    fileStorage: uploaded.storage,
    fileContentType: uploaded.contentType,
    createdBy: clean(existing?.createdBy) || user.uid,
    createdAt: existing?.createdAt || now,
    updatedBy: user.uid,
    updatedAt: now,
    publishedAt: status === "published" ? now : null,
    publishedBy: status === "published" ? user.uid : ""
  };

  try {
    await transactionalSet(env, "academicResults/" + resultId, record);
  } catch (error) {
    await removePrivateAcademicResult(env, {
      filePublicId: uploaded.publicId,
      fileStorage: uploaded.storage,
      fileResourceType: uploaded.resourceType
    });
    throw error;
  }

  if (existing?.filePublicId) {
    await removePrivateAcademicResult(env, existing);
  }
  await academicResultAudit(env, user, record, existing ? "result_replaced" : "result_uploaded");

  return { ok: true, result: publicAcademicResultForSchool(record) };
}

async function updateAcademicResultFeeClearance(env, user, data) {
  const school = await academicResultSchool(env, user);
  const resultId = safeId(data.resultId, "result identifier");
  const feeClearanceStatus = academicFeeStatus(data.status);

  const output = await runTransaction(env, async tx => {
    const current = await tx.get("academicResults/" + resultId);
    if (!current) throw Object.assign(new Error("Academic result not found."), { status: 404 });
    if (clean(current.schoolId) !== clean(school.id)) {
      throw Object.assign(new Error("You can manage only results in your school."), { status: 403 });
    }
    const now = new Date().toISOString();
    const record = {
      ...current,
      feeClearanceStatus,
      feeClearedAt: ["cleared", "waived"].includes(feeClearanceStatus) ? now : null,
      feeClearedBy: ["cleared", "waived"].includes(feeClearanceStatus) ? user.uid : "",
      updatedAt: now,
      updatedBy: user.uid
    };
    if (!["cleared", "waived"].includes(feeClearanceStatus)) {
      record.pinHash = "";
      record.pinActive = false;
      record.pinIssuedAt = null;
      record.pinIssuedBy = "";
      record.pinVersion = Number(current.pinVersion || 0) + 1;
    }
    tx.set("academicResults/" + resultId, record);
    return { record };
  });

  await academicResultAudit(env, user, { id: resultId, ...output.record }, "result_fee_clearance_updated", {
    feeClearanceStatus
  });
  return { ok: true, result: publicAcademicResultForSchool({ id: resultId, ...output.record }) };
}

async function updateAcademicResultPublication(env, user, data) {
  const school = await academicResultSchool(env, user);
  const resultId = safeId(data.resultId, "result identifier");
  const status = academicPublicationStatus(data.status);

  const output = await runTransaction(env, async tx => {
    const current = await tx.get("academicResults/" + resultId);
    if (!current) throw Object.assign(new Error("Academic result not found."), { status: 404 });
    if (clean(current.schoolId) !== clean(school.id)) {
      throw Object.assign(new Error("You can manage only results in your school."), { status: 403 });
    }
    const now = new Date().toISOString();
    const record = {
      ...current,
      status,
      publishedAt: status === "published" ? (current.publishedAt || now) : null,
      publishedBy: status === "published" ? user.uid : "",
      updatedAt: now,
      updatedBy: user.uid
    };
    tx.set("academicResults/" + resultId, record);
    return { record };
  });

  await academicResultAudit(env, user, { id: resultId, ...output.record }, "result_publication_updated", {
    publicationStatus: status
  });
  return { ok: true, result: publicAcademicResultForSchool({ id: resultId, ...output.record }) };
}

function generateAcademicResultPin() {
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  return String(random[0] % 100000000).padStart(8, "0");
}

async function academicResultPinHash(resultId, pinVersion, pin) {
  return sha256Key("academic-result|" + resultId + "|" + pinVersion + "|" + pin);
}

async function generateAcademicResultPinForSchool(env, user, data) {
  const school = await academicResultSchool(env, user);
  const resultId = safeId(data.resultId, "result identifier");
  const pin = generateAcademicResultPin();

  const output = await runTransaction(env, async tx => {
    const current = await tx.get("academicResults/" + resultId);
    if (!current) throw Object.assign(new Error("Academic result not found."), { status: 404 });
    if (clean(current.schoolId) !== clean(school.id)) {
      throw Object.assign(new Error("You can manage only results in your school."), { status: 403 });
    }
    if (!["cleared", "waived"].includes(academicFeeStatus(current.feeClearanceStatus))) {
      throw Object.assign(new Error("School-fee clearance must be confirmed before a result PIN can be generated."), { status: 409 });
    }
    if (academicAccessMode(current.accessMode) !== "fee_and_pin") {
      throw Object.assign(new Error("This result is not configured for PIN access."), { status: 409 });
    }

    const pinVersion = Number(current.pinVersion || 0) + 1;
    const now = new Date().toISOString();
    const record = {
      ...current,
      pinHash: await academicResultPinHash(resultId, pinVersion, pin),
      pinActive: true,
      pinVersion,
      pinIssuedAt: now,
      pinIssuedBy: user.uid,
      updatedAt: now,
      updatedBy: user.uid
    };
    tx.set("academicResults/" + resultId, record);
    return { record };
  });

  await academicResultAudit(env, user, { id: resultId, ...output.record }, "result_pin_generated");
  return {
    ok: true,
    pin,
    result: publicAcademicResultForSchool({ id: resultId, ...output.record }),
    warning: "This PIN is shown only in this response. Store or send it securely."
  };
}

async function revokeAcademicResultPin(env, user, data) {
  const school = await academicResultSchool(env, user);
  const resultId = safeId(data.resultId, "result identifier");

  const output = await runTransaction(env, async tx => {
    const current = await tx.get("academicResults/" + resultId);
    if (!current) throw Object.assign(new Error("Academic result not found."), { status: 404 });
    if (clean(current.schoolId) !== clean(school.id)) {
      throw Object.assign(new Error("You can manage only results in your school."), { status: 403 });
    }
    const now = new Date().toISOString();
    const record = {
      ...current,
      pinHash: "",
      pinActive: false,
      pinIssuedAt: null,
      pinIssuedBy: "",
      pinVersion: Number(current.pinVersion || 0) + 1,
      updatedAt: now,
      updatedBy: user.uid
    };
    tx.set("academicResults/" + resultId, record);
    return { record };
  });

  await academicResultAudit(env, user, { id: resultId, ...output.record }, "result_pin_revoked");
  return { ok: true, result: publicAcademicResultForSchool({ id: resultId, ...output.record }) };
}

async function approvedParentLink(env, parentId, studentId) {
  const links = await queryDocumentsByField(env, "parentStudentLinks", "parentId", parentId, 100);
  return links.documents.find(link =>
    clean(link.studentId) === clean(studentId) &&
    normalized(link.status) === "approved"
  ) || null;
}

async function parentAcademicResultAccessState(env, user, result) {
  if (normalized(result.status) !== "published") return false;
  const link = await approvedParentLink(env, user.uid, result.studentId);
  if (!link) return false;

  const mode = academicAccessMode(result.accessMode || "fee_and_pin");
  if (mode === "open_after_publish") return true;

  const feesCleared = ["cleared", "waived"].includes(academicFeeStatus(result.feeClearanceStatus || "pending"));
  if (!feesCleared) return false;
  if (mode === "fee_only") return true;

  const unlockId = await sha256Key(result.id + "|" + user.uid);
  const unlock = await getDocument(env, "academicResultUnlocks/" + unlockId);
  return Boolean(
    unlock &&
    clean(unlock.parentId) === user.uid &&
    clean(unlock.resultId) === clean(result.id) &&
    Number(unlock.resultVersion) === Number(result.resultVersion || 1) &&
    Number(unlock.pinVersion) === Number(result.pinVersion || 0) &&
    normalized(unlock.status || "active") === "active"
  );
}

async function parentAcademicResults(env, user) {
  requireRole(user, ["parent"]);
  const links = await queryDocumentsByField(env, "parentStudentLinks", "parentId", user.uid, 100);
  const studentIds = [...new Set(
    links.documents
      .filter(link => normalized(link.status) === "approved")
      .map(link => clean(link.studentId))
      .filter(Boolean)
  )].slice(0, 30);

  if (!studentIds.length) return { results: [], truncated: links.truncated };

  const page = await queryDocumentsByValues(env, "academicResults", "studentId", studentIds);
  const published = page.documents.filter(record => normalized(record.status) === "published");
  const results = [];

  for (const record of published) {
    const unlocked = await parentAcademicResultAccessState(env, user, record);
    results.push(publicAcademicResultForParent(record, unlocked));
  }

  results.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return { results, truncated: links.truncated || page.truncated };
}

async function academicPinAttemptRecord(env, resultId, parentId) {
  const id = await sha256Key(resultId + "|" + parentId);
  return { id, record: await getDocument(env, "academicResultPinAttempts/" + id) };
}

async function recordAcademicPinFailure(env, resultId, parentId, existing) {
  const now = Date.now();
  const previous = Number(existing?.failedCount || 0);
  const failedCount = previous + 1;
  const locked = failedCount >= 5;
  const next = {
    resultId,
    parentId,
    failedCount: locked ? 0 : failedCount,
    lockedUntil: locked ? new Date(now + 15 * 60 * 1000).toISOString() : null,
    updatedAt: new Date(now).toISOString()
  };
  const id = await sha256Key(resultId + "|" + parentId);
  await transactionalSet(env, "academicResultPinAttempts/" + id, next);
  return next;
}

async function unlockAcademicResultForParent(env, user, data) {
  requireRole(user, ["parent"]);
  const resultId = safeId(data.resultId, "result identifier");
  const pin = clean(data.pin).replace(/\s+/g, "");
  if (!/^\d{8}$/.test(pin)) {
    throw Object.assign(new Error("Enter the 8-digit result PIN issued by the school."), { status: 400 });
  }

  const result = await getDocument(env, "academicResults/" + resultId);
  if (!result || normalized(result.status) !== "published") {
    throw Object.assign(new Error("This academic result is not available."), { status: 404 });
  }
  const link = await approvedParentLink(env, user.uid, result.studentId);
  if (!link) {
    throw Object.assign(new Error("This result is not linked to your approved child account."), { status: 403 });
  }
  if (academicAccessMode(result.accessMode) !== "fee_and_pin") {
    throw Object.assign(new Error("This result does not require a PIN."), { status: 409 });
  }
  if (!["cleared", "waived"].includes(academicFeeStatus(result.feeClearanceStatus))) {
    throw Object.assign(new Error("The school has not cleared this result for fee access yet."), { status: 409 });
  }
  if (result.pinActive !== true || !clean(result.pinHash)) {
    throw Object.assign(new Error("The school has not issued an active PIN for this result."), { status: 409 });
  }

  const attempt = await academicPinAttemptRecord(env, resultId, user.uid);
  if (attempt.record?.lockedUntil && Date.parse(attempt.record.lockedUntil) > Date.now()) {
    throw Object.assign(new Error("Too many incorrect PIN attempts. Try again later or contact the school."), { status: 429 });
  }

  const expected = await academicResultPinHash(resultId, Number(result.pinVersion || 0), pin);
  if (expected !== clean(result.pinHash)) {
    await recordAcademicPinFailure(env, resultId, user.uid, attempt.record);
    throw Object.assign(new Error("The result PIN is incorrect."), { status: 403 });
  }

  const unlockId = await sha256Key(resultId + "|" + user.uid);
  const now = new Date().toISOString();
  await runTransaction(env, async tx => {
    tx.set("academicResultUnlocks/" + unlockId, {
      resultId,
      parentId: user.uid,
      studentId: clean(result.studentId),
      schoolId: clean(result.schoolId),
      resultVersion: Number(result.resultVersion || 1),
      pinVersion: Number(result.pinVersion || 0),
      status: "active",
      unlockedAt: now,
      updatedAt: now
    });
    if (attempt.record) tx.delete("academicResultPinAttempts/" + attempt.id);
  });

  await academicResultAudit(env, user, { id: resultId, ...result }, "result_unlocked_by_parent", {
    parentId: user.uid
  });
  return { ok: true, result: publicAcademicResultForParent({ id: resultId, ...result }, true) };
}

async function downloadAcademicResult(env, user, data) {
  const resultId = safeId(data.resultId, "result identifier");
  const result = await getDocument(env, "academicResults/" + resultId);
  if (!result) throw Object.assign(new Error("Academic result not found."), { status: 404 });

  const role = clean(user.supportRole) || normalized(user.profile.role);
  let allowed = false;

  if (["admin", "super_admin", "school_admin", "school"].includes(role)) {
    if (["admin", "super_admin"].includes(role) && !user.supportMode) {
      allowed = true;
    } else {
      const school = await academicResultSchool(env, user);
      allowed = clean(result.schoolId) === clean(school.id);
    }
  } else if (role === "parent") {
    allowed = await parentAcademicResultAccessState(env, user, { id: resultId, ...result });
  }

  if (!allowed) {
    throw Object.assign(new Error("You are not authorized to download this academic result."), { status: 403 });
  }

  await academicResultAudit(env, user, { id: resultId, ...result }, "result_downloaded", {
    accessRole: role
  });
  return authenticatedAcademicResultResponse(env, result);
}


function requireCloudinary(env) {
  for (const name of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
    if (!clean(env[name])) throw Object.assign(new Error("Secure evidence service is not configured."), { status: 503 });
  }
}

function evidenceFile(data) {
  const file = data.file;
  if (!(file instanceof File)) throw Object.assign(new Error("Select an evidence image."), { status: 400 });
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw Object.assign(new Error("Evidence must be a JPG, PNG or WebP image below 8 MB."), { status: 400 });
  }
  return file;
}

function evidenceFormat(file) {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" })[file.type];
}

async function uploadPrivateEvidence(env, user, file) {
  const assetId = crypto.randomUUID();
  const publicId = `speakout/private-evidence/${user.uid}/${crypto.randomUUID()}`;
  const format = evidenceFormat(file);
  if (env.EVIDENCE_BUCKET) {
    const stored = await env.EVIDENCE_BUCKET.put(publicId, file.stream(), {
      httpMetadata: { contentType: file.type, contentDisposition: `inline; filename=\"evidence.${format}\"`, cacheControl: "private, no-store, max-age=0" },
      customMetadata: { ownerId: user.uid, assetId, format }
    });
    if (!stored) throw Object.assign(new Error("Secure evidence upload failed."), { status: 502 });
    return { assetId, publicId, version: 1, format, resourceType: "image", storage: "r2" };
  }
  requireCloudinary(env);
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `speakout/private-evidence/${user.uid}`;
  const cloudinaryPublicId = publicId.slice(folder.length + 1);
  const signatureBase = `folder=${folder}&public_id=${cloudinaryPublicId}&timestamp=${timestamp}&type=authenticated${env.CLOUDINARY_API_SECRET}`;
  const upload = new FormData();
  upload.append("file", file);
  upload.append("api_key", env.CLOUDINARY_API_KEY);
  upload.append("timestamp", String(timestamp));
  upload.append("folder", folder);
  upload.append("public_id", cloudinaryPublicId);
  upload.append("type", "authenticated");
  upload.append("signature", await sha1Hex(signatureBase));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body: upload });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error("Secure evidence upload failed."), { status: 502 });
  return { assetId: result.asset_id, publicId: result.public_id, version: result.version, format: result.format, resourceType: result.resource_type, storage: "cloudinary" };
}

async function removePrivateEvidence(env, uploaded) {
  if (uploaded?.storage === "r2" && env.EVIDENCE_BUCKET) {
    await env.EVIDENCE_BUCKET.delete(uploaded.publicId).catch(() => null);
    return;
  }
  if (uploaded?.storage === "cloudinary") {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await sha1Hex(`public_id=${uploaded.publicId}&timestamp=${timestamp}&type=authenticated${env.CLOUDINARY_API_SECRET}`);
    const body = new URLSearchParams({ public_id: uploaded.publicId, timestamp: String(timestamp), type: "authenticated", api_key: env.CLOUDINARY_API_KEY, signature });
    await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body
    }).catch(() => null);
  }
}

function bounded(value, max, label) {
  const result = clean(value);
  if (result.length > max) throw Object.assign(new Error(`${label} is too long.`), { status: 400 });
  return result;
}

function optionalHttpsUrl(value, label) {
  const result = clean(value);
  if (!result) return "";
  let parsed;
  try { parsed = new URL(result); } catch { throw Object.assign(new Error(`${label} must be a valid HTTPS URL.`), { status: 400 }); }
  if (parsed.protocol !== "https:") throw Object.assign(new Error(`${label} must be a valid HTTPS URL.`), { status: 400 });
  return parsed.toString();
}

function externalCourse(course) {
  return normalized(course?.courseType) === "external" || normalized(course?.completionMethod) === "certificate-upload" || course?.externalProvider === true;
}

const modulesOf = course => Array.isArray(course.modules) ? course.modules : [];
const lessonsOf = module => Array.isArray(module?.lessons) ? module.lessons : [];
const lessonId = (courseId, mi, lesson, li) => lesson?.id || `${courseId}-m${mi + 1}-l${li + 1}`;
const assessmentId = (courseId, type, mi) => type === "final" ? `${courseId}__final` : `${courseId}__module__${mi}`;

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function secureQuestion(question, label) {
  const copy = cloneJson(question || {});
  const options = Array.isArray(copy.options) ? copy.options.map((option, index) => ({ option, correct: index === answerIndex(copy) })) : [];
  const current = answerIndex(copy);
  if (options.length < 2 || !Number.isInteger(current) || current < 0 || current >= options.length) {
    throw Object.assign(new Error(`${label} has an invalid answer key.`), { status: 409 });
  }
  for (let index = options.length - 1; index > 0; index--) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const swap = random[0] % (index + 1);
    [options[index], options[swap]] = [options[swap], options[index]];
  }
  const next = options.findIndex(item => item.correct);
  if (next < 0) throw Object.assign(new Error(`${label} could not preserve its answer key.`), { status: 500 });
  copy.options = options.map(item => item.option);
  copy.answer = next;
  delete copy.correctAnswer;
  return copy;
}

function secureAssessmentRecord(source, expected = {}) {
  const questions = Array.isArray(source?.questions) ? source.questions : [];
  if (!questions.length) throw Object.assign(new Error(`${expected.title || "Assessment"} has no secure questions.`), { status: 409 });
  const rotated = questions.map((question, index) => secureQuestion(question, `${expected.title || "Assessment"} question ${index + 1}`));
  return {
    ...source,
    id: expected.id,
    courseId: expected.courseId,
    type: expected.type,
    ...(expected.type === "module" ? { moduleIndex: expected.moduleIndex } : {}),
    title: clean(source.title) || expected.title,
    passMark: Number(source.passMark || expected.passMark || 70),
    questions: rotated,
    updatedAt: new Date().toISOString()
  };
}

function assessmentMetadata(id, source, fallbackTitle) {
  return {
    id,
    title: clean(source?.title) || fallbackTitle,
    passMark: Number(source?.passMark || 70),
    questionCount: Array.isArray(source?.questions) ? source.questions.length : Number(source?.questionCount || 0)
  };
}

function assertNoEmbeddedAssessmentKeys(course) {
  modulesOf(course).forEach((module, moduleIndex) => {
    if (Array.isArray(module?.quiz?.questions) && module.quiz.questions.length) {
      throw Object.assign(new Error(`Module ${moduleIndex + 1} contains embedded assessment questions. Publish only sanitized course metadata.`), { status: 409 });
    }
  });
  for (const source of [course?.finalAssessment, course?.finalQuiz]) {
    if (Array.isArray(source?.questions) && source.questions.length) {
      throw Object.assign(new Error("Final assessment questions must stay in the secure assessment store."), { status: 409 });
    }
  }
}

async function publishRichInternalCourse(env, user, input) {
  requireAdmin(user);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw Object.assign(new Error("A course record is required."), { status: 400 });
  }
  const course = cloneJson(input);
  const courseId = safeId(course.id || course.slug, "course identifier");
  course.id = courseId;
  course.slug = clean(course.slug) || courseId;
  if (externalCourse(course) || normalized(course.courseType || "internal") !== "internal") {
    throw Object.assign(new Error("This endpoint only publishes internal SpeakHub courses."), { status: 409 });
  }
  if (!["active", "published"].includes(normalized(course.status))) {
    throw Object.assign(new Error("Rich internal courses must be active or published before release."), { status: 409 });
  }
  assertNoEmbeddedAssessmentKeys(course);
  if (!courseIsCatalogueReady(course)) {
    throw Object.assign(new Error("The course does not meet the production curriculum readiness standard."), { status: 409 });
  }
  const modules = modulesOf(course);
  if (!modules.length) throw Object.assign(new Error("The course has no modules."), { status: 409 });
  if (!course.finalAssessment?.id) {
    throw Object.assign(new Error("A secure final assessment reference is required."), { status: 409 });
  }

  return runTransaction(env, async tx => {
    const existing = await tx.get(`courses/${courseId}`);
    const secureAssessments = [];
    const safeModules = [];
    for (let moduleIndex = 0; moduleIndex < modules.length; moduleIndex++) {
      const module = cloneJson(modules[moduleIndex]);
      if (module.quiz) {
        const id = assessmentId(courseId, "module", moduleIndex);
        const stored = await tx.get(`courseAssessments/${id}`);
        if (!stored) throw Object.assign(new Error(`Secure assessment missing for module ${moduleIndex + 1}.`), { status: 409 });
        const secured = secureAssessmentRecord(stored, {
          id,
          courseId,
          type: "module",
          moduleIndex,
          title: clean(module.quiz.title) || `Module ${moduleIndex + 1} Quiz`,
          passMark: Number(module.quiz.passMark || 70)
        });
        secureAssessments.push({ path: `courseAssessments/${id}`, record: { ...secured, updatedBy: user.uid } });
        module.quiz = assessmentMetadata(id, secured, `Module ${moduleIndex + 1} Quiz`);
      }
      safeModules.push(module);
    }

    const finalId = assessmentId(courseId, "final", 0);
    if (clean(course.finalAssessment.id) !== finalId) {
      throw Object.assign(new Error("Final assessment reference does not match this course."), { status: 409 });
    }
    const storedFinal = await tx.get(`courseAssessments/${finalId}`);
    if (!storedFinal) throw Object.assign(new Error("Secure final assessment is missing."), { status: 409 });
    const securedFinal = secureAssessmentRecord(storedFinal, {
      id: finalId,
      courseId,
      type: "final",
      title: clean(course.finalAssessment.title) || "Final Assessment",
      passMark: Number(course.finalAssessment.passMark || 70)
    });
    secureAssessments.push({ path: `courseAssessments/${finalId}`, record: { ...securedFinal, updatedBy: user.uid } });

    const now = new Date().toISOString();
    const published = {
      ...(existing || {}),
      ...course,
      modules: safeModules,
      finalAssessment: assessmentMetadata(finalId, securedFinal, "Final Assessment"),
      assessmentSecurityVersion: 2,
      releaseState: "quality-checked",
      releasedAt: existing?.releasedAt || now,
      updatedAt: now,
      updatedBy: user.uid
    };
    delete published.finalQuiz;

    secureAssessments.forEach(item => tx.set(item.path, item.record));
    tx.set(`courses/${courseId}`, published);
    return {
      ok: true,
      courseId,
      modules: safeModules.length,
      assessmentsRotated: secureAssessments.length,
      assessmentSecurityVersion: 2
    };
  });
}

function emptyProgress(uid, courseId, course) {
  return { userId: uid, courseId, courseTitle: course.title || "", completedLessons: [], passedModuleQuizzes: {}, moduleQuizScores: {}, finalAssessmentPassed: false, finalAssessmentScore: 0, percent: 0, progress: 0, status: "in_progress" };
}

function courseIsLearnable(course) {
  const status = normalized(course?.status || "active");
  const type = normalized(course?.courseType || "internal");
  const completion = normalized(course?.completionMethod);
  return ["active", "published"].includes(status) &&
    !["external", "instructor-led"].includes(type) &&
    completion !== "certificate-upload" &&
    modulesOf(course).some(module => lessonsOf(module).length > 0);
}

function counts(courseId, course, progress) {
  const done = new Set(progress.completedLessons || []);
  let total = 0, complete = 0;
  modulesOf(course).forEach((module, mi) => {
    const ids = lessonsOf(module).map((lesson, li) => lessonId(courseId, mi, lesson, li));
    total += ids.length + (module.quiz ? 1 : 0);
    complete += ids.filter(id => done.has(id)).length + (module.quiz && progress.passedModuleQuizzes?.[String(mi)] === true ? 1 : 0);
  });
  return { total, complete, percent: total ? Math.round(complete / total * 100) : 0 };
}

function moduleComplete(courseId, modules, mi, progress) {
  const done = new Set(progress.completedLessons || []);
  return lessonsOf(modules[mi]).every((lesson, li) => done.has(lessonId(courseId, mi, lesson, li))) &&
    (!modules[mi].quiz || progress.passedModuleQuizzes?.[String(mi)] === true);
}

function previousModulesComplete(courseId, modules, target, progress) {
  for (let i = 0; i < target; i++) if (!moduleComplete(courseId, modules, i, progress)) return false;
  return true;
}

function publicProgress(progress, course) {
  const result = counts(progress.courseId, course, progress);
  return { ...progress, percent: result.percent, progress: result.percent };
}

async function learningContext(env, user, courseId, reader = path => getDocument(env, path)) {
  const course = await reader(`courses/${courseId}`);
  if (!course) throw Object.assign(new Error("Course not found."), { status: 404 });
  if (!courseIsLearnable(course)) throw Object.assign(new Error("This course is not available for guided learning."), { status: 409 });
  const progressPath = `userProgress/${user.uid}_${courseId}`;
  const storedProgress = await reader(progressPath);
  const progress = storedProgress || emptyProgress(user.uid, courseId, course);
  return { course, progress, progressPath, enrolled: Boolean(storedProgress), modules: modulesOf(course) };
}

function requireEnrollment(ctx) {
  if (!ctx.enrolled) throw Object.assign(new Error("Enroll in this course before starting lessons."), { status: 409 });
}

function safeAssessment(assessment) {
  return {
    id: assessment.id,
    type: assessment.type,
    title: assessment.title || "Assessment",
    passMark: Number(assessment.passMark || 70),
    questions: (assessment.questions || []).map((q, index) => ({ index, question: q.question || q.text || `Question ${index + 1}`, options: (q.options || []).map(x => typeof x === "object" ? x.text || x.label || "" : x) }))
  };
}

function answerIndex(question) {
  if (Number.isInteger(question.answer)) return question.answer;
  if (Number.isInteger(question.correctAnswer)) return question.correctAnswer;
  return null;
}

async function assessmentContext(env, user, courseId, type, mi, reader = path => getDocument(env, path)) {
  const ctx = await learningContext(env, user, courseId, reader);
  requireEnrollment(ctx);
  if (!["module", "final"].includes(type)) throw Object.assign(new Error("Invalid assessment type."), { status: 400 });
  if (type === "module") {
    if (!Number.isInteger(mi) || !ctx.modules[mi]) throw Object.assign(new Error("Invalid module."), { status: 400 });
    if (!previousModulesComplete(courseId, ctx.modules, mi, ctx.progress)) throw Object.assign(new Error("Complete the previous module first."), { status: 409 });
    const done = new Set(ctx.progress.completedLessons || []);
    if (!lessonsOf(ctx.modules[mi]).every((lesson, li) => done.has(lessonId(courseId, mi, lesson, li)))) {
      throw Object.assign(new Error("Complete all lessons in this module first."), { status: 409 });
    }
  } else if (counts(courseId, ctx.course, ctx.progress).percent !== 100) {
    throw Object.assign(new Error("Complete all course requirements first."), { status: 409 });
  }
  const assessment = await reader(`courseAssessments/${assessmentId(courseId, type, mi)}`);
  if (!assessment) throw Object.assign(new Error("Secure assessment unavailable."), { status: 404 });
  return { ...ctx, assessment };
}

function trustedExternalCourse(courseId, firestoreCourse = null) {
  const stored = firestoreCourse && externalCourse(firestoreCourse) ? firestoreCourse : null;
  if (stored && ["active", "published"].includes(normalized(stored.status || "active"))) return stored;
  const verified = VERIFIED_EXTERNAL_COURSE_BY_ID.get(courseId);
  if (!verified || !["active", "published"].includes(normalized(verified.status || "active"))) return null;
  return {
    ...verified,
    courseType: "external",
    completionMethod: "certificate-upload",
    certificate: {
      available: verified.certificateEligible === true,
      issuer: verified.certificateIssuer || verified.provider || "External Provider",
      type: verified.certificateType || "completion-certificate"
    }
  };
}

async function externalCourseForTracking(env, courseId, reader = path => getDocument(env, path)) {
  const stored = await reader(`courses/${courseId}`);
  return trustedExternalCourse(courseId, stored);
}

function publicExternalLearningRecord(record = {}) {
  const allowed = [
    "id","courseId","courseTitle","courseCategory","courseType","provider","providerCourseUrl",
    "certificateIssuer","completionDate","certificateNumber","verificationUrl","learnerNote","status",
    "verificationStatus","submittedAt","createdAt","updatedAt","reviewerFeedback","reviewedAt",
    "resubmissionCount","certificateId","startedAt"
  ];
  return Object.fromEntries(allowed.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
}


const EXTERNAL_CREDENTIAL_TYPES = new Set([
  "completion-certificate",
  "digital-badge",
  "award-of-completion",
  "professional-certification",
  "other"
]);

function publicExternalCredentialRecord(record = {}, admin = false) {
  const allowed = [
    "id","title","issuer","credentialType","verifiedCredentialType","credentialNumber","issueDate",
    "verificationUrl","status","reviewNote","reviewedAt","createdAt","updatedAt",
    "certificateId","linkedCertificateId","duplicateOf","duplicateSource","resubmissionCount"
  ];
  if (admin) allowed.push("userId","recipientName","recipientEmail","evidenceUrl","notes","attested","reviewedBy");
  return Object.fromEntries(allowed.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
}

function externalCredentialStatus(record = {}) {
  const value = normalized(record.status || "pending");
  if (value === "approved") return "verified";
  return value;
}

function credentialMatchKey(record = {}) {
  const issuer = normalized(record.issuer || record.externalProvider || record.provider);
  const title = normalized(record.title || record.courseTitle || record.awardTitle);
  const number = normalized(record.credentialNumber || record.certificateNumber);
  const verificationUrl = clean(record.verificationUrl);
  const issueDate = clean(record.issueDate || record.completionDate);
  return { issuer, title, number, verificationUrl, issueDate };
}

function sameCredentialEvidence(a = {}, b = {}) {
  const left = credentialMatchKey(a);
  const right = credentialMatchKey(b);
  if (!left.issuer || !right.issuer || left.issuer !== right.issuer) return false;
  if (left.number && right.number) return left.number === right.number;
  if (left.verificationUrl && right.verificationUrl) return left.verificationUrl === right.verificationUrl;
  return Boolean(left.title && right.title && left.title === right.title && left.issueDate && left.issueDate === right.issueDate);
}

async function credentialFingerprint(userId, record = {}) {
  const key = credentialMatchKey(record);
  const evidenceKey = key.number || key.verificationUrl || key.issueDate || "no-evidence-key";
  return sha256Key([userId, key.issuer, key.title, evidenceKey].join("|"));
}

function publicCertificateProjection(record = {}, docId = "") {
  if (!record) return null;
  return {
    id: clean(docId || record.certificateNumber),
    recipientName: clean(record.recipientName),
    awardTitle: clean(record.awardTitle || record.courseTitle || record.title),
    issuer: clean(record.issuer || record.externalProvider || record.provider || "SpeakOut Mental Health Outreach"),
    provider: clean(record.provider || record.externalProviderName),
    issueDate: clean(record.issueDate || record.completionDate),
    status: clean(record.status || "active"),
    certificateNumber: clean(record.certificateNumber || docId),
    credentialType: clean(record.credentialType || record.certificateType || record.type),
    achievementType: clean(record.achievementType),
    verifiedBy: clean(record.verifiedBy),
    externalProvider: record.externalProvider === true || Boolean(clean(record.provider || record.externalProvider))
  };
}

function evidenceDescriptor(record) {
  const publicId = clean(record.evidencePublicId);
  const ownerId = safeId(record.userId, "evidence owner identifier");
  const version = Number(record.evidenceVersion);
  const format = normalized(record.evidenceFormat || "jpg");
  const resourceType = normalized(record.evidenceResourceType || "image");
  const expectedPrefix = `speakout/private-evidence/${ownerId}/`;
  const assetName = publicId.slice(expectedPrefix.length);
  if (!publicId.startsWith(expectedPrefix) || !/^[A-Za-z0-9-]{8,80}$/.test(assetName) || !Number.isInteger(version) || version < 1 || !/^[a-z0-9]{2,12}$/.test(format) || resourceType !== "image") {
    throw Object.assign(new Error("This evidence record needs migration before it can be viewed securely."), { status: 409 });
  }
  if (!/^[A-Za-z0-9_-]{8,180}$/.test(clean(record.evidenceAssetId))) {
    throw Object.assign(new Error("This evidence record needs migration before it can be viewed securely."), { status: 409 });
  }
  return { publicId, ownerId, version, format, resourceType };
}

async function authenticatedEvidenceResponse(env, record) {
  const { publicId, ownerId, version, format, resourceType } = evidenceDescriptor(record);
  if (env.EVIDENCE_BUCKET) {
    const object = await env.EVIDENCE_BUCKET.get(publicId);
    if (object) {
      if (object.customMetadata?.ownerId !== ownerId || object.customMetadata?.assetId !== clean(record.evidenceAssetId)) {
        throw Object.assign(new Error("Evidence ownership validation failed."), { status: 403 });
      }
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("content-type", headers.get("content-type") || `image/${format}`);
      headers.set("content-disposition", `inline; filename=\"evidence.${format}\"`);
      headers.set("cache-control", "private, no-store, max-age=0");
      headers.set("x-content-type-options", "nosniff");
      headers.set("x-robots-tag", "noindex, nofollow");
      return new Response(object.body, { status: 200, headers });
    }
    if (normalized(record.evidenceStorage) === "r2") throw Object.assign(new Error("Secure evidence was not found."), { status: 404 });
  }
  requireCloudinary(env);
  const encodedPublicId = publicId.split("/").map(encodeURIComponent).join("/");
  const deliveryTail = `v${version}/${encodedPublicId}.${format}`;
  const signature = (await sha1Base64Url(`${deliveryTail}${env.CLOUDINARY_API_SECRET}`)).slice(0, 8);
  const response = await fetch(`https://res.cloudinary.com/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/${resourceType}/authenticated/s--${signature}--/${deliveryTail}`);
  if (!response.ok || !response.body) {
    throw Object.assign(new Error("Secure evidence retrieval failed."), { status: response.status === 404 ? 404 : 502 });
  }
  return new Response(response.body, {
    status: 200,
    headers: {
      "content-type": response.headers.get("content-type") || `image/${format}`,
      "content-disposition": `inline; filename=\"evidence.${format}\"`,
      "cache-control": "private, no-store, max-age=0",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow"
    }
  });
}


const publicMediaStatus = item => ["active","published"].includes(normalized(item?.status));

function pickPublicFields(item, fields) {
  const out = {};
  for (const field of fields) {
    if (item?.[field] !== undefined && item?.[field] !== null) out[field] = item[field];
  }
  return out;
}

function publicTvEpisode(item = {}) {
  return pickPublicFields(item, [
    "id","title","show","description","presenter","guest","guestRole","tags","url","tiktokUrl","imageUrl",
    "format","featured","homePlacement","programmingDays","placementPriority","placementStart",
    "placementEnd","contentPillar","audience","learningType","learningCategory","regionFocus","bookRights","publishDate","scheduledAt","sponsor","status","order",
    "createdAt","updatedAt","sourceType","sourceChannelTitle","sourceChannelId","sourceVideoId",
    "sourceUrl","sourceAttribution","curatedBySpeakOut"
  ]);
}

function publicTvShow(item = {}) {
  return pickPublicFields(item, [
    "id","title","slug","description","host","imageUrl","category","status","order","createdAt","updatedAt"
  ]);
}

function publicTvAudio(item = {}) {
  return pickPublicFields(item, [
    "id","title","audioType","description","url","audioUrl","sourceUrl","sourceGuid","imageUrl","publishDate","status","order",
    "source","durationMs","explicit","createdAt","updatedAt"
  ]);
}

function spotifyEpisodeId(raw) {
  try {
    const url = new URL(clean(raw));
    if (url.hostname.replace(/^www\./u,"").toLowerCase() !== "open.spotify.com") return "";
    return url.pathname.match(/^\/episode\/([^/?#]+)/u)?.[1] || "";
  } catch {
    return "";
  }
}

function decodePodcastText(value) {
  const numericEntity = (match, raw, radix) => {
    const point = Number.parseInt(raw, radix);
    return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  };
  const text = String(value ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gu, "$1")
    .replace(/<br\s*\/?>/giu, " ")
    .replace(/<\/(?:p|div|li|h[1-6])>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&#x([0-9a-f]+);/giu, (match, raw) => numericEntity(match, raw, 16))
    .replace(/&#([0-9]+);/gu, (match, raw) => numericEntity(match, raw, 10))
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, String.fromCharCode(34))
    .replace(/&apos;/giu, "'");
  return clean(text.replace(/\s+/gu, " "));
}

function rssTag(block, tag) {
  const match = String(block || "").match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "iu"));
  return decodePodcastText(match?.[1] || "");
}

function rssAttribute(block, tag, attribute) {
  const match = String(block || "").match(new RegExp("<" + tag + "\\b[^>]*\\b" + attribute + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1[^>]*>", "iu"));
  return decodePodcastText(match?.[2] || "");
}

function podcastDurationMs(value) {
  const raw = clean(value);
  if (!raw) return 0;
  if (/^\d+(?:\.\d+)?$/u.test(raw)) return Math.max(0, Math.round(Number(raw) * 1000));
  const parts = raw.split(":").map(Number);
  if (parts.some(part => !Number.isFinite(part) || part < 0)) return 0;
  if (parts.length === 2) return Math.round((parts[0] * 60 + parts[1]) * 1000);
  if (parts.length === 3) return Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
  return 0;
}

function podcastPublishDate(value) {
  const time = Date.parse(clean(value));
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : "";
}

function podcastExplicit(value) {
  return ["yes", "true", "explicit"].includes(normalized(value));
}

function audioIdentityKeys(item = {}) {
  const keys = [];
  const spotifyId = spotifyEpisodeId(item.url) || spotifyEpisodeId(item.sourceUrl);
  if (spotifyId) keys.push("spotify:" + spotifyId);
  if (clean(item.sourceGuid)) keys.push("guid:" + clean(item.sourceGuid));
  if (clean(item.audioUrl)) keys.push("audio:" + clean(item.audioUrl));
  const title = normalized(item.title).replace(/\s+/gu, " ");
  const date = clean(item.publishDate).slice(0, 10);
  if (title && date) keys.push("title-date:" + title + "|" + date);
  return keys;
}

async function spotifyShowEpisodes(env) {
  const feedUrl = clean(env.SPOTIFY_RSS_URL);
  if (!feedUrl || !publicWebUrl(feedUrl)) return { configured: false, items: [] };

  const response = await fetch(feedUrl, {
    headers: {
      "accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
      "user-agent": "SpeakOut-TV-RSS/1.0"
    },
    redirect: "follow"
  });
  if (!response.ok) throw Object.assign(new Error("Spotify RSS episode sync failed."), { status: 502 });

  const xml = await response.text();
  const channelHead = xml.split(/<item\b/iu)[0] || "";
  const channelImage = rssAttribute(channelHead, "itunes:image", "href");
  const spotifyShowUrl = clean(env.SPOTIFY_SHOW_ID)
    ? "https://open.spotify.com/show/" + encodeURIComponent(clean(env.SPOTIFY_SHOW_ID))
    : "";
  const blocks = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/giu)].map(match => match[1]).slice(0, 250);
  const items = [];

  for (const block of blocks) {
    const title = rssTag(block, "title") || "SpeakOut Podcast";
    const enclosureUrl = rssAttribute(block, "enclosure", "url");
    if (!publicWebUrl(enclosureUrl)) continue;
    const explicit = podcastExplicit(rssTag(block, "itunes:explicit"));
    if (explicit) continue;

    const guid = rssTag(block, "guid") || enclosureUrl;
    const digest = await sha1Hex(guid);
    const sourceUrlCandidate = rssTag(block, "link");
    const sourceUrl = publicWebUrl(sourceUrlCandidate) ? sourceUrlCandidate : spotifyShowUrl;
    const imageUrl = rssAttribute(block, "itunes:image", "href") || channelImage;
    const description = rssTag(block, "content:encoded") || rssTag(block, "description") || rssTag(block, "itunes:summary");

    items.push({
      id: "spotify-rss-" + digest.slice(0, 20),
      title,
      audioType: "Podcast",
      description,
      url: sourceUrl || enclosureUrl,
      audioUrl: enclosureUrl,
      sourceUrl: sourceUrl || enclosureUrl,
      sourceGuid: guid,
      imageUrl: publicWebUrl(imageUrl) ? imageUrl : "",
      publishDate: podcastPublishDate(rssTag(block, "pubDate") || rssTag(block, "dc:date")),
      status: "published",
      order: 0,
      source: "spotify",
      durationMs: podcastDurationMs(rssTag(block, "itunes:duration")),
      explicit: false
    });
  }

  return { configured: true, items };
}

async function publicTvBundle(env) {
  const [episodesPage, showsPage, legacyVideoPage] = await Promise.all([
    queryAllDocuments(env, "tvEpisodes"),
    queryAllDocuments(env, "tvShows"),
    queryAllDocuments(env, "homepageVideos")
  ]);
  const episodes = episodesPage.documents.filter(publicMediaStatus).map(publicTvEpisode);
  const seenUrls = new Set(episodes.map(item => clean(item.url)).filter(Boolean));
  for (const item of legacyVideoPage.documents.filter(publicMediaStatus)) {
    const url = clean(item.youtubeUrl || item.url);
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    episodes.push({
      id: "legacy-" + clean(item.id),
      title: clean(item.title) || "SpeakOut TV",
      show: clean(item.category) || "SpeakOut Stories",
      description: clean(item.description),
      url,
      imageUrl: clean(item.thumbnailUrl || item.imageUrl),
      format: "episode",
      status: "published",
      homePlacement: "auto",
      contentPillar: "general",
      audience: "youth",
      publishDate: clean(item.publishDate || item.createdAt),
      order: Number(item.order || 0),
      source: "legacy-homepage-video"
    });
  }
  const shows = showsPage.documents.filter(publicMediaStatus).map(publicTvShow);
  return {
    episodes,
    shows,
    truncated: episodesPage.truncated || showsPage.truncated || legacyVideoPage.truncated
  };
}

async function publicAudioBundle(env) {
  const page = await queryAllDocuments(env, "tvAudio");
  const manual = page.documents.filter(publicMediaStatus).map(publicTvAudio);
  let spotify = { configured: false, items: [] };
  try {
    spotify = await spotifyShowEpisodes(env);
  } catch (error) {
    console.error("Spotify sync:", error);
  }
  const seen = new Set();
  const items = [];
  for (const item of manual) {
    for (const key of audioIdentityKeys(item)) seen.add(key);
    items.push(item);
  }
  for (const item of spotify.items) {
    const keys = audioIdentityKeys(item);
    if (keys.some(key => seen.has(key))) continue;
    for (const key of keys) seen.add(key);
    items.push(item);
  }
  items.sort((a,b) =>
    String(b.publishDate || "").localeCompare(String(a.publishDate || "")) ||
    Number(a.order || 0) - Number(b.order || 0)
  );
  return { items, spotifyConfigured: spotify.configured, truncated: page.truncated };
}


function youtubeVideoIdFromUrl(raw) {
  try {
    const url = new URL(clean(raw));
    const host = url.hostname.replace(/^www\./u, "").toLowerCase();
    if (host === "youtu.be") return clean(url.pathname.split("/").filter(Boolean)[0]);
    if (["youtube.com","m.youtube.com","music.youtube.com"].includes(host)) {
      if (url.pathname === "/watch") return clean(url.searchParams.get("v"));
      const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/u);
      return clean(match?.[1]);
    }
  } catch {}
  return "";
}

function curatorEpisodeRecord(candidate = {}, source = {}) {
  const keywords = Array.isArray(source.includeKeywords) ? source.includeKeywords : [];
  return {
    title: clean(candidate.title) || "Curated YouTube video",
    show: clean(source.show || candidate.show || "SpeakOut Picks"),
    description: clean(candidate.description).slice(0, 2000),
    presenter: "",
    guest: "",
    guestRole: "",
    tags: keywords.join(", "),
    url: clean(candidate.url),
    tiktokUrl: "",
    imageUrl: clean(candidate.thumbnailUrl),
    format: "episode",
    status: "draft",
    homePlacement: "library_only",
    programmingDays: "all",
    placementPriority: 100,
    placementStart: "",
    placementEnd: "",
    contentPillar: normalized(source.contentPillar || candidate.contentPillar || "motivation") || "motivation",
    audience: normalized(source.audience || candidate.audience || "youth") || "youth",
    learningType: normalized(source.learningType || candidate.learningType || "standard") || "standard",
    learningCategory: normalized(source.learningCategory || candidate.learningCategory || ""),
    regionFocus: normalized(source.regionFocus || candidate.regionFocus || ""),
    bookRights: normalized(source.bookRights || candidate.bookRights || (normalized(source.learningType || candidate.learningType) === "audiobook" ? "review_required" : "not_applicable")),
    featured: "false",
    publishDate: clean(candidate.publishedAt).slice(0, 10),
    order: 0,
    scheduledAt: "",
    sponsor: "",
    consentConfirmed: "no",
    minorInvolved: "no",
    editorialReview: "pending",
    sourceType: "youtube-curated",
    sourceChannelTitle: clean(candidate.channelTitle),
    sourceChannelId: clean(candidate.channelId),
    sourceVideoId: clean(candidate.videoId),
    sourceUrl: clean(candidate.url),
    sourceAttribution: "YouTube · " + clean(candidate.channelTitle || "Original creator"),
    sourceTitle: clean(candidate.title),
    sourceDescription: clean(candidate.description),
    sourceThumbnailUrl: clean(candidate.thumbnailUrl),
    youtubeMetadataRefreshedAt: new Date().toISOString(),
    curatorManagedMetadata: true,
    curatedBySpeakOut: true
  };
}

async function curatorState(env) {
  const [sourcesPage, discoveryPage, candidatesPage] = await Promise.all([
    listDocuments(env, "tvCuratorSources", 250),
    listDocuments(env, "tvCuratorDiscoveries", 50),
    listDocuments(env, "tvCuratorCandidates", 500)
  ]);
  const sources = sourcesPage.documents.sort((a,b) => clean(a.label || a.channelTitle).localeCompare(clean(b.label || b.channelTitle)));
  const discoveries = discoveryPage.documents.sort((a,b) => clean(a.label || a.query).localeCompare(clean(b.label || b.query)));
  const candidates = candidatesPage.documents.sort((a,b) =>
    String(b.discoveredAt || b.publishedAt || "").localeCompare(String(a.discoveredAt || a.publishedAt || ""))
  );
  return {
    configured: Boolean(clean(env.YOUTUBE_API_KEY)),
    sources,
    discoveries,
    candidates,
    truncated: sourcesPage.truncated || discoveryPage.truncated || candidatesPage.truncated
  };
}

async function saveCuratorSource(env, user, data = {}) {
  const input = curatorSourceInput(data.source || data);
  if (!input.channelRef) throw Object.assign(new Error("YouTube channel is required."), { status: 400 });
  const channel = await resolveYouTubeChannel(env.YOUTUBE_API_KEY, input.channelRef);
  if (channel.madeForKids) {
    throw Object.assign(new Error("Made-for-kids channels are not supported by the SpeakOut curator workflow."), { status: 409 });
  }
  const id = data.id ? safeId(data.id, "curator source identifier") : safeId("yt-" + channel.channelId, "curator source identifier");
  const now = new Date().toISOString();
  return runTransaction(env, async tx => {
    const existing = await tx.get("tvCuratorSources/" + id);
    const record = {
      ...(existing || {}),
      ...input,
      channelId: channel.channelId,
      channelTitle: channel.title,
      channelDescription: channel.description,
      channelThumbnailUrl: channel.thumbnailUrl,
      uploadsPlaylistId: channel.uploadsPlaylistId,
      channelMetadataRefreshedAt: now,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      updatedBy: user.uid
    };
    tx.set("tvCuratorSources/" + id, record);
    return { ok: true, source: { id, ...record } };
  });
}


const DEFAULT_CURATOR_DISCOVERIES = Object.freeze([
  {
    id: "discover-default-youth-mental-health",
    label: "Youth Mental Health",
    query: "youth mental health",
    includeKeywords: ["mental health","wellbeing","well-being","anxiety","depression","resilience","self-esteem"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "youth",
    audience: "youth"
  },
  {
    id: "discover-default-adhd-student-focus",
    label: "ADHD & Student Focus",
    query: "ADHD students focus",
    includeKeywords: ["ADHD","focus","attention","study","student","school"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "adhd",
    audience: "students"
  },
  {
    id: "discover-default-school-stress",
    label: "School Stress & Academic Pressure",
    query: "school stress students anxiety",
    includeKeywords: ["stress","anxiety","school","student","exam","academic"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "school",
    audience: "students"
  },
  {
    id: "discover-default-confidence-resilience",
    label: "Confidence & Resilience",
    query: "confidence resilience young people",
    includeKeywords: ["confidence","resilience","self-esteem","motivation","young people","youth"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "motivation",
    audience: "youth"
  },
  {
    id: "discover-default-healthy-relationships",
    label: "Healthy Relationships & Boundaries",
    query: "healthy relationships boundaries youth",
    includeKeywords: ["relationships","boundaries","communication","respect","friendship","dating"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "relationships",
    audience: "youth"
  },
  {
    id: "discover-default-mental-health-awareness",
    label: "Mental Health Awareness",
    query: "mental health awareness young people",
    includeKeywords: ["mental health","awareness","wellbeing","stigma","support","youth"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "advocacy",
    audience: "youth"
  }
]);

const MAX_ACTIVE_DISCOVERIES = 16;
const DISCOVERY_SYNC_BATCH_SIZE = 3;
const SOURCE_SYNC_BATCH_SIZE = 2;
const METADATA_REFRESH_BATCH_SIZE = 25;

const GLOBAL_LEARNING_DISCOVERIES = Object.freeze([
  {
    id: "discover-global-medicine-health",
    label: "Medicine & Health Sciences",
    query: "medicine crash course medical students",
    includeKeywords: ["medicine","medical","anatomy","physiology","pharmacology","pathology","clinical","course","lecture","tutorial"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "school", audience: "students", learningType: "course",
    learningCategory: "medicine_health", regionFocus: "global"
  },
  {
    id: "discover-global-nursing-public-health",
    label: "Nursing & Public Health",
    query: "public health nursing lecture tutorial course community health",
    includeKeywords: ["public health nursing","community health nursing","public health","community health","lecture","tutorial","course","lesson","review","concepts"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto","day in the life","career change","career spotlight","why public health","why nursing","master's","msc nursing","degree program","shorts","students talk","student talk"],
    contentPillar: "school", audience: "students", learningType: "course",
    learningCategory: "public_health", regionFocus: "global"
  },
  {
    id: "discover-global-ai-ml",
    label: "AI & Machine Learning",
    query: "artificial intelligence machine learning course beginners",
    includeKeywords: ["artificial intelligence","machine learning","AI","deep learning","course","tutorial","lecture","beginners"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "school", audience: "students", learningType: "course",
    learningCategory: "ai_ml", regionFocus: "global"
  },
  {
    id: "discover-global-ict-programming",
    label: "ICT, Programming & Cybersecurity",
    query: "ICT programming computer science full course beginners",
    includeKeywords: ["ICT","programming","coding","computer science","cybersecurity","web development","course","tutorial"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "school", audience: "students", learningType: "course",
    learningCategory: "ict_computing", regionFocus: "global"
  },
  {
    id: "discover-global-business",
    label: "Business & Entrepreneurship",
    query: "business entrepreneurship course students beginners",
    includeKeywords: ["business","entrepreneurship","startup","marketing","management","finance","course","lecture","tutorial"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "school", audience: "students", learningType: "course",
    learningCategory: "business_entrepreneurship", regionFocus: "global"
  },
  {
    id: "discover-global-research-academic",
    label: "Research & Academic Skills",
    query: "research methods academic writing course students",
    includeKeywords: ["research methods","academic writing","research","study skills","thesis","statistics","course","lecture","tutorial"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto"],
    contentPillar: "school", audience: "students", learningType: "course",
    learningCategory: "research_academic", regionFocus: "global"
  },
  {
    id: "discover-global-career-skills",
    label: "Career, Leadership & Communication",
    query: "leadership communication skills training course students",
    includeKeywords: ["leadership training","communication skills","presentation skills","interview skills","course","training","workshop","lecture","workplace communication"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto","shorts","resume","conference","placement","career fair","job fair","top 3","checklist"],
    contentPillar: "motivation", audience: "students", learningType: "course",
    learningCategory: "career_skills", regionFocus: "global"
  },
  {
    id: "discover-global-audiobooks",
    label: "Motivational & Personal Development Audiobooks",
    query: "official audiobook author publisher public domain personal development",
    includeKeywords: ["audiobook","audio book","official","public domain","author","publisher","personal development"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto","book summary","audiobook summary","best audiobooks","mindset audiobook","ai generated","audiobook rise","audiobook elevate","audiobook library","growth listen","narrative directions","stillness & power audiobooks","jim fan academy","motivation mentor","leadership mastery"],
    contentPillar: "motivation", audience: "students", learningType: "audiobook",
    learningCategory: "personal_development", regionFocus: "global", bookRights: "review_required"
  }
]);

const AFRICA_LEARNING_DISCOVERIES = Object.freeze([
  {
    id: "discover-africa-crash-courses",
    label: "Nigeria & Africa Crash Courses",
    query: "Nigeria education tutorial lecture students",
    includeKeywords: ["course","crash course","tutorial","lecture","lesson","training","class","explained","education","study"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto","getting ready","day in the life","vlog"],
    contentPillar: "school",
    audience: "students",
    learningType: "course",
    learningCategory: "general",
    regionFocus: "nigeria"
  },
  {
    id: "discover-africa-audiobooks",
    label: "Africa Educational Audiobooks",
    query: "Africa public domain audiobook history biography LibriVox",
    includeKeywords: ["audiobook","audio book","public domain","librivox","history","biography"],
    excludeKeywords: ["giveaway","gambling","betting","casino","prank","politics","celebrity gossip","crypto","ai generated","golden library","3ords"],
    contentPillar: "general",
    audience: "everyone",
    learningType: "audiobook",
    learningCategory: "history_culture",
    regionFocus: "africa",
    bookRights: "review_required"
  }
]);

async function ensureAfricaLearningDiscoveries(env, actor = "system") {
  const markerPath = "tvCuratorSettings/africaLearningDiscoveryBootstrap";
  const marker = await getDocument(env, markerPath);
  if (marker?.completedAt) return { seeded: false, reason: "already-bootstrapped" };
  const currentRules = await listDocuments(env, "tvCuratorDiscoveries", 50);
  let activeSlots = Math.max(0, MAX_ACTIVE_DISCOVERIES - currentRules.documents.filter(item => normalized(item.status || "active") === "active").length);
  const now = new Date().toISOString();
  await runTransaction(env, async tx => {
    const current = await tx.get(markerPath);
    if (current?.completedAt) return { ok: true };
    let seededCount = 0;
    for (const rule of AFRICA_LEARNING_DISCOVERIES) {
      const existing = await tx.get("tvCuratorDiscoveries/" + rule.id);
      if (existing) continue;
      const status = activeSlots > 0 ? "active" : "paused";
      if (activeSlots > 0) activeSlots -= 1;
      const input = curatorDiscoveryInput({
        ...rule,
        status,
        show: "Nigeria & Africa Picks",
        lookbackDays: 0,
        maxResults: 25,
        relevanceLanguage: "en",
        searchOrder: "relevance"
      });
      tx.set("tvCuratorDiscoveries/" + rule.id, {
        ...input,
        mode: "review",
        createdAt: now,
        updatedAt: now,
        updatedBy: actor,
        bootstrapAfricaLearning: true
      });
      seededCount += 1;
    }
    tx.set(markerPath, {
      completedAt: now,
      seededCount,
      updatedBy: actor
    });
    return { ok: true };
  });
  return { seeded: true };
}

async function ensureAfricaLearningDiscoveryTuningV2(env, actor = "system") {
  const markerPath = "tvCuratorSettings/africaLearningDiscoveryTuningV2";
  const marker = await getDocument(env, markerPath);
  if (marker?.completedAt) return { tuned: false, reason: "already-tuned" };
  const now = new Date().toISOString();
  await runTransaction(env, async tx => {
    const currentMarker = await tx.get(markerPath);
    if (currentMarker?.completedAt) return { ok: true };
    let tunedCount = 0;
    for (const rule of AFRICA_LEARNING_DISCOVERIES) {
      const path = "tvCuratorDiscoveries/" + rule.id;
      const existing = await tx.get(path);
      if (!existing) continue;
      const input = curatorDiscoveryInput({
        ...existing,
        ...rule,
        status: existing.status || "active",
        show: "Nigeria & Africa Picks",
        lookbackDays: 0,
        maxResults: 25,
        relevanceLanguage: "en",
        searchOrder: "relevance"
      });
      tx.set(path, {
        ...existing,
        ...input,
        mode: "review",
        updatedAt: now,
        updatedBy: actor,
        tuningVersion: 2
      });
      tunedCount += 1;
    }
    tx.set(markerPath, {
      completedAt: now,
      tunedCount,
      updatedBy: actor
    });
    return { ok: true };
  });
  return { tuned: true };
}

async function ensureGlobalLearningDiscoveries(env, actor = "system") {
  const markerPath = "tvCuratorSettings/globalLearningDiscoveryBootstrap";
  const marker = await getDocument(env, markerPath);
  if (marker?.completedAt) return { seeded: false, reason: "already-bootstrapped" };
  const currentRules = await listDocuments(env, "tvCuratorDiscoveries", 50);
  let activeSlots = Math.max(0, MAX_ACTIVE_DISCOVERIES - currentRules.documents.filter(item => normalized(item.status || "active") === "active").length);
  const now = new Date().toISOString();
  await runTransaction(env, async tx => {
    const current = await tx.get(markerPath);
    if (current?.completedAt) return { ok: true };
    let seededCount = 0;
    for (const rule of GLOBAL_LEARNING_DISCOVERIES) {
      const existing = await tx.get("tvCuratorDiscoveries/" + rule.id);
      if (existing) continue;
      const status = activeSlots > 0 ? "active" : "paused";
      if (activeSlots > 0) activeSlots -= 1;
      const input = curatorDiscoveryInput({
        ...rule,
        status,
        show: rule.learningType === "audiobook" ? "Books & Audiobooks" : "Crash Courses",
        lookbackDays: 0,
        maxResults: 25,
        relevanceLanguage: "en",
        searchOrder: "relevance"
      });
      tx.set("tvCuratorDiscoveries/" + rule.id, {
        ...input,
        mode: "review",
        createdAt: now,
        updatedAt: now,
        updatedBy: actor,
        bootstrapGlobalLearning: true
      });
      seededCount += 1;
    }
    tx.set(markerPath, { completedAt: now, seededCount, updatedBy: actor });
    return { ok: true };
  });
  return { seeded: true };
}

async function ensureLearningDiscoveryArchitectureV3(env, actor = "system") {
  const markerPath = "tvCuratorSettings/learningDiscoveryArchitectureV3";
  const marker = await getDocument(env, markerPath);
  if (marker?.completedAt) return { tuned: false, reason: "already-tuned" };
  const now = new Date().toISOString();
  await runTransaction(env, async tx => {
    const current = await tx.get(markerPath);
    if (current?.completedAt) return { ok: true };
    let updatedCount = 0;
    for (const rule of [...AFRICA_LEARNING_DISCOVERIES, ...GLOBAL_LEARNING_DISCOVERIES]) {
      const path = "tvCuratorDiscoveries/" + rule.id;
      const existing = await tx.get(path);
      if (!existing) continue;
      const input = curatorDiscoveryInput({
        ...existing,
        ...rule,
        status: existing.status || "active",
        show: rule.id.startsWith("discover-africa-")
          ? (rule.learningType === "audiobook" ? "Nigeria & Africa Picks" : "Nigeria & Africa Picks")
          : (rule.learningType === "audiobook" ? "Books & Audiobooks" : "Crash Courses"),
        lookbackDays: 0,
        maxResults: 25,
        relevanceLanguage: "en",
        searchOrder: "relevance"
      });
      tx.set(path, {
        ...existing,
        ...input,
        mode: "review",
        updatedAt: now,
        updatedBy: actor,
        architectureVersion: 3
      });
      updatedCount += 1;
    }
    tx.set(markerPath, { completedAt: now, updatedCount, updatedBy: actor });
    return { ok: true };
  });
  return { tuned: true };
}

async function ensureLearningDiscoveryQualityV4(env, actor = "system") {
  const markerPath = "tvCuratorSettings/learningDiscoveryQualityV4";
  const marker = await getDocument(env, markerPath);
  if (marker?.completedAt) return { tuned: false, reason: "already-tuned" };
  const now = new Date().toISOString();
  const ruleIds = new Set([
    "discover-global-nursing-public-health",
    "discover-global-career-skills",
    "discover-global-audiobooks",
    "discover-africa-crash-courses",
    "discover-africa-audiobooks"
  ]);
  await runTransaction(env, async tx => {
    const current = await tx.get(markerPath);
    if (current?.completedAt) return { ok: true };
    let updatedCount = 0;
    for (const rule of [...GLOBAL_LEARNING_DISCOVERIES, ...AFRICA_LEARNING_DISCOVERIES]) {
      if (!ruleIds.has(rule.id)) continue;
      const path = "tvCuratorDiscoveries/" + rule.id;
      const existing = await tx.get(path);
      if (!existing) continue;
      const input = curatorDiscoveryInput({
        ...existing,
        ...rule,
        status: existing.status || "active",
        show: rule.id.startsWith("discover-africa-") ? "Nigeria & Africa Picks" : (rule.learningType === "audiobook" ? "Books & Audiobooks" : "Crash Courses"),
        lookbackDays: 0,
        maxResults: 25,
        relevanceLanguage: "en",
        searchOrder: "relevance"
      });
      tx.set(path, {
        ...existing,
        ...input,
        mode: "review",
        updatedAt: now,
        updatedBy: actor,
        qualityVersion: 4
      });
      updatedCount += 1;
    }
    tx.set(markerPath, { completedAt: now, updatedCount, updatedBy: actor });
    return { ok: true };
  });
  return { tuned: true };
}

async function ensureCuratorArchitecture(env, actor = "system") {
  const quality = await getDocument(env, "tvCuratorSettings/learningDiscoveryQualityV4");
  if (quality?.completedAt) return { ready: true, version: 4 };
  await ensureDefaultCuratorDiscoveries(env, actor);
  await ensureAfricaLearningDiscoveries(env, actor);
  await ensureAfricaLearningDiscoveryTuningV2(env, actor);
  await ensureGlobalLearningDiscoveries(env, actor);
  await ensureLearningDiscoveryArchitectureV3(env, actor);
  await ensureLearningDiscoveryQualityV4(env, actor);
  return { ready: true, version: 4 };
}

async function ensureDefaultCuratorDiscoveries(env, actor = "system") {
  const markerPath = "tvCuratorSettings/defaultDiscoveryBootstrap";
  const marker = await getDocument(env, markerPath);
  if (marker?.completedAt) return { seeded: false, reason: "already-bootstrapped" };

  const existing = await listDocuments(env, "tvCuratorDiscoveries", 50);
  const now = new Date().toISOString();
  if (existing.documents.length) {
    await runTransaction(env, async tx => {
      const current = await tx.get(markerPath);
      if (!current) tx.set(markerPath, {
        completedAt: now,
        seededCount: 0,
        existingRuleCount: existing.documents.length,
        updatedBy: actor
      });
      return { ok: true };
    });
    return { seeded: false, reason: "existing-rules", existingRuleCount: existing.documents.length };
  }

  await runTransaction(env, async tx => {
    const current = await tx.get(markerPath);
    if (current?.completedAt) return { ok: true };
    for (const rule of DEFAULT_CURATOR_DISCOVERIES) {
      const input = curatorDiscoveryInput({
        ...rule,
        status: "active",
        show: "SpeakOut Picks",
        lookbackDays: 14,
        maxResults: 15,
        relevanceLanguage: "en"
      });
      tx.set("tvCuratorDiscoveries/" + rule.id, {
        ...input,
        mode: "review",
        createdAt: now,
        updatedAt: now,
        updatedBy: actor,
        bootstrapDefault: true
      });
    }
    tx.set(markerPath, {
      completedAt: now,
      seededCount: DEFAULT_CURATOR_DISCOVERIES.length,
      existingRuleCount: 0,
      updatedBy: actor
    });
    return { ok: true };
  });

  return { seeded: true, count: DEFAULT_CURATOR_DISCOVERIES.length };
}

async function saveCuratorDiscovery(env, user, data = {}) {
  const input = curatorDiscoveryInput(data.discovery || data);
  if (!input.query) throw Object.assign(new Error("YouTube discovery search query is required."), { status: 400 });
  const id = data.id ? safeId(data.id, "discovery rule identifier") : safeId("discover-" + crypto.randomUUID(), "discovery rule identifier");
  if (input.status === "active") {
    const page = await listDocuments(env, "tvCuratorDiscoveries", 50);
    const active = page.documents.filter(item => item.id !== id && normalized(item.status || "active") === "active");
    if (active.length >= MAX_ACTIVE_DISCOVERIES) {
      throw Object.assign(new Error("Pause another YouTube discovery rule before activating more than sixteen scheduled searches."), { status: 409 });
    }
  }
  const now = new Date().toISOString();
  return runTransaction(env, async tx => {
    const existing = await tx.get("tvCuratorDiscoveries/" + id);
    const record = {
      ...(existing || {}),
      ...input,
      mode: "review",
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      updatedBy: user.uid
    };
    tx.set("tvCuratorDiscoveries/" + id, record);
    return { ok: true, discovery: { id, ...record } };
  });
}

async function draftCuratorCandidate(env, tx, candidate, source, actor) {
  const episodeId = safeId("curated-" + candidate.videoId, "curated episode identifier");
  const existing = await tx.get("tvEpisodes/" + episodeId);
  if (!existing) {
    const now = new Date().toISOString();
    tx.set("tvEpisodes/" + episodeId, {
      ...curatorEpisodeRecord(candidate, source),
      createdAt: now,
      updatedAt: now,
      updatedBy: actor
    });
  }
  return episodeId;
}

async function syncCuratorSource(env, source, actor = "system") {
  if (!clean(env.YOUTUBE_API_KEY)) {
    throw Object.assign(new Error("YouTube curator is not configured. Add the YOUTUBE_API_KEY Worker secret."), { status: 503 });
  }
  const channel = await resolveYouTubeChannel(env.YOUTUBE_API_KEY, source.channelId || source.channelRef);
  if (channel.madeForKids) {
    throw Object.assign(new Error("Made-for-kids channels are not supported by the SpeakOut curator workflow."), { status: 409 });
  }
  const refreshedSource = {
    ...source,
    channelId: channel.channelId,
    channelTitle: channel.title,
    channelDescription: channel.description,
    channelThumbnailUrl: channel.thumbnailUrl,
    uploadsPlaylistId: channel.uploadsPlaylistId,
    channelMetadataRefreshedAt: new Date().toISOString()
  };
  const videos = await fetchYouTubeUploads(env.YOUTUBE_API_KEY, refreshedSource, 25);
  const [candidatePage, episodePage] = await Promise.all([
    listDocuments(env, "tvCuratorCandidates", 1000),
    listDocuments(env, "tvEpisodes", 1000)
  ]);
  const knownVideos = new Set();
  candidatePage.documents.forEach(item => {
    if (clean(item.videoId)) knownVideos.add(clean(item.videoId));
  });
  episodePage.documents.forEach(item => {
    const id = clean(item.sourceVideoId) || youtubeVideoIdFromUrl(item.url);
    if (id) knownVideos.add(id);
  });
  const fresh = videos.filter(video => !knownVideos.has(video.videoId));
  const now = new Date().toISOString();
  const result = await runTransaction(env, async tx => {
    let created = 0, drafted = 0;
    for (const video of fresh) {
      const candidateId = safeId("yt-" + video.videoId, "curator candidate identifier");
      const record = {
        ...video,
        sourceId: clean(refreshedSource.id),
        sourceLabel: clean(refreshedSource.label || refreshedSource.channelTitle),
        show: clean(refreshedSource.show || "SpeakOut Picks"),
        contentPillar: normalized(refreshedSource.contentPillar || "motivation"),
        audience: normalized(refreshedSource.audience || "youth"),
        learningType: normalized(refreshedSource.learningType || "standard"),
        learningCategory: normalized(refreshedSource.learningCategory || ""),
        regionFocus: normalized(refreshedSource.regionFocus || ""),
        bookRights: normalized(refreshedSource.bookRights || (normalized(refreshedSource.learningType) === "audiobook" ? "review_required" : "not_applicable")),
        sourceMode: normalized(refreshedSource.mode || "review"),
        status: normalized(refreshedSource.mode) === "draft" ? "drafted" : "pending",
        discoveredAt: now,
        youtubeMetadataRefreshedAt: now,
        updatedAt: now,
        reviewedAt: "",
        reviewedBy: "",
        draftEpisodeId: ""
      };
      if (normalized(refreshedSource.mode) === "draft") {
        record.draftEpisodeId = await draftCuratorCandidate(env, tx, record, refreshedSource, actor);
        drafted += 1;
      }
      tx.set("tvCuratorCandidates/" + candidateId, record);
      created += 1;
    }
    const existingSource = await tx.get("tvCuratorSources/" + safeId(refreshedSource.id, "curator source identifier"));
    if (existingSource) {
      tx.set("tvCuratorSources/" + refreshedSource.id, {
        ...existingSource,
        channelId: refreshedSource.channelId,
        channelTitle: refreshedSource.channelTitle,
        channelDescription: refreshedSource.channelDescription,
        channelThumbnailUrl: refreshedSource.channelThumbnailUrl,
        uploadsPlaylistId: refreshedSource.uploadsPlaylistId,
        channelMetadataRefreshedAt: refreshedSource.channelMetadataRefreshedAt,
        lastSyncedAt: now,
        lastSyncNewCount: created,
        lastSyncError: "",
        updatedAt: now,
        updatedBy: actor
      });
    }
    return { created, drafted, scanned: videos.length };
  });
  return { sourceId: source.id, sourceTitle: refreshedSource.label || refreshedSource.channelTitle, ...result };
}


async function syncCuratorDiscovery(env, discovery, actor = "system") {
  if (!clean(env.YOUTUBE_API_KEY)) {
    throw Object.assign(new Error("YouTube curator is not configured. Add the YOUTUBE_API_KEY Worker secret."), { status: 503 });
  }
  const rule = { ...discovery, ...curatorDiscoveryInput(discovery) };
  const videos = await searchYouTubeVideos(env.YOUTUBE_API_KEY, rule, rule.maxResults);
  const [candidatePage, episodePage] = await Promise.all([
    listDocuments(env, "tvCuratorCandidates", 1000),
    listDocuments(env, "tvEpisodes", 1000)
  ]);
  const knownVideos = new Set();
  candidatePage.documents.forEach(item => {
    if (clean(item.videoId)) knownVideos.add(clean(item.videoId));
  });
  episodePage.documents.forEach(item => {
    const id = clean(item.sourceVideoId) || youtubeVideoIdFromUrl(item.url);
    if (id) knownVideos.add(id);
  });
  const fresh = videos.filter(video => !knownVideos.has(video.videoId));
  const now = new Date().toISOString();
  const result = await runTransaction(env, async tx => {
    let created = 0;
    for (const video of fresh) {
      const candidateId = safeId("yt-" + video.videoId, "curator candidate identifier");
      tx.set("tvCuratorCandidates/" + candidateId, {
        ...video,
        sourceId: clean(rule.id),
        sourceKind: "discovery",
        sourceLabel: clean(rule.label || rule.query || "YouTube Discovery"),
        discoveryQuery: clean(rule.query),
        show: clean(rule.show || "SpeakOut Picks"),
        contentPillar: normalized(rule.contentPillar || "motivation"),
        audience: normalized(rule.audience || "youth"),
        learningType: normalized(rule.learningType || "standard"),
        learningCategory: normalized(rule.learningCategory || ""),
        regionFocus: normalized(rule.regionFocus || ""),
        bookRights: normalized(rule.bookRights || (normalized(rule.learningType) === "audiobook" ? "review_required" : "not_applicable")),
        sourceMode: "review",
        status: "pending",
        discoveredAt: now,
        youtubeMetadataRefreshedAt: now,
        updatedAt: now,
        reviewedAt: "",
        reviewedBy: "",
        draftEpisodeId: ""
      });
      created += 1;
    }
    const existing = await tx.get("tvCuratorDiscoveries/" + safeId(rule.id, "discovery rule identifier"));
    if (existing) {
      tx.set("tvCuratorDiscoveries/" + rule.id, {
        ...existing,
        lastSyncedAt: now,
        lastSyncNewCount: created,
        lastSyncScannedCount: videos.length,
        lastSyncError: "",
        updatedAt: now,
        updatedBy: actor
      });
    }
    return { created, scanned: videos.length };
  });
  return { sourceId: rule.id, sourceTitle: rule.label || rule.query, sourceKind: "discovery", ...result };
}

async function syncAllCuratorDiscoveries(env, actor = "system", discoveryId = "", cursor = 0, options = {}) {
  if (!clean(env.YOUTUBE_API_KEY)) return { configured: false, results: [], error: "YOUTUBE_API_KEY is not configured." };
  if (options.bootstrap !== false) await ensureCuratorArchitecture(env, actor);

  const page = await listDocuments(env, "tvCuratorDiscoveries", 50);
  const active = page.documents
    .filter(item => normalized(item.status || "active") === "active" && (!discoveryId || item.id === discoveryId))
    .sort((a,b) => clean(a.label || a.query).localeCompare(clean(b.label || b.query)));

  let discoveries = active;
  let start = 0;
  let hasMore = false;
  let nextCursor = 0;

  if (!discoveryId) {
    const total = active.length;
    start = total ? Math.max(0, Number(cursor) || 0) % total : 0;
    if (options.wrap && total) {
      discoveries = [...active.slice(start), ...active.slice(0, start)].slice(0, DISCOVERY_SYNC_BATCH_SIZE);
      nextCursor = (start + discoveries.length) % total;
      hasMore = total > discoveries.length;
    } else {
      discoveries = active.slice(start, start + DISCOVERY_SYNC_BATCH_SIZE);
      nextCursor = start + discoveries.length;
      hasMore = nextCursor < total;
    }
  }

  const results = [];
  for (const discovery of discoveries) {
    try {
      results.push(await syncCuratorDiscovery(env, discovery, actor));
    } catch (error) {
      const now = new Date().toISOString();
      await runTransaction(env, async tx => {
        const current = await tx.get("tvCuratorDiscoveries/" + discovery.id);
        if (current) {
          tx.set("tvCuratorDiscoveries/" + discovery.id, {
            ...current,
            lastSyncedAt: now,
            lastSyncError: clean(error.message).slice(0, 500),
            updatedAt: now,
            updatedBy: actor
          });
        }
        return { ok: true };
      });
      results.push({ sourceId: discovery.id, sourceTitle: discovery.label || discovery.query, sourceKind: "discovery", error: error.message || "Discovery sync failed." });
    }
  }

  return {
    configured: true,
    results,
    cursor: start,
    nextCursor,
    hasMore,
    total: active.length,
    batchSize: discoveries.length
  };
}

async function refreshStoredYouTubeMetadata(env, actor = "system", maxItems = METADATA_REFRESH_BATCH_SIZE) {
  if (!clean(env.YOUTUBE_API_KEY)) return { configured: false, refreshed: 0, unavailable: 0 };
  const [candidatePage, episodePage] = await Promise.all([
    listDocuments(env, "tvCuratorCandidates", 1000),
    listDocuments(env, "tvEpisodes", 1000)
  ]);
  const threshold = Date.now() - 20*24*60*60*1000;
  const stale = value => {
    const time = Date.parse(clean(value));
    return !Number.isFinite(time) || time < threshold;
  };
  const candidateRows = candidatePage.documents.filter(item => clean(item.videoId) && stale(item.youtubeMetadataRefreshedAt));
  const episodeRows = episodePage.documents.filter(item =>
    item.sourceType === "youtube-curated" && clean(item.sourceVideoId) && stale(item.youtubeMetadataRefreshedAt)
  );
  const ids = [...new Set([
    ...candidateRows.map(item => clean(item.videoId)),
    ...episodeRows.map(item => clean(item.sourceVideoId))
  ])].filter(Boolean).slice(0, Math.max(1, Math.min(METADATA_REFRESH_BATCH_SIZE, Number(maxItems) || METADATA_REFRESH_BATCH_SIZE)));
  if (!ids.length) return { configured: true, refreshed: 0, unavailable: 0 };

  const selectedIds = new Set(ids);
  const metadata = await fetchYouTubeVideosByIds(env.YOUTUBE_API_KEY, ids);
  const now = new Date().toISOString();
  let refreshed = 0, unavailable = 0;

  const chunks = [];
  const operations = [
    ...candidateRows.filter(item => selectedIds.has(clean(item.videoId))).map(item => ({ kind:"candidate", item, videoId:clean(item.videoId) })),
    ...episodeRows.filter(item => selectedIds.has(clean(item.sourceVideoId))).map(item => ({ kind:"episode", item, videoId:clean(item.sourceVideoId) }))
  ];
  for (let start=0; start<operations.length; start+=150) chunks.push(operations.slice(start,start+150));

  for (const chunk of chunks) {
    await runTransaction(env, async tx => {
      for (const op of chunk) {
        const video = metadata.get(op.videoId);
        if (!video?.eligible) {
          unavailable += 1;
          if (op.kind === "candidate") {
            tx.set("tvCuratorCandidates/" + op.item.id, {
              ...op.item,
              title: "",
              description: "",
              channelTitle: "",
              thumbnailUrl: "",
              tags: [],
              status: "unavailable",
              youtubeMetadataRefreshedAt: now,
              updatedAt: now,
              updatedBy: actor
            });
          } else {
            const managed = op.item.curatorManagedMetadata !== false;
            tx.set("tvEpisodes/" + op.item.id, {
              ...op.item,
              ...(managed ? { title:"Unavailable YouTube video", description:"", imageUrl:"" } : {}),
              status: "hidden",
              sourceChannelTitle: "",
              sourceAttribution: "",
              sourceTitle: "",
              sourceDescription: "",
              sourceThumbnailUrl: "",
              youtubeMetadataRefreshedAt: now,
              updatedAt: now,
              updatedBy: actor
            });
          }
          continue;
        }

        refreshed += 1;
        if (op.kind === "candidate") {
          tx.set("tvCuratorCandidates/" + op.item.id, {
            ...op.item,
            title: video.title,
            description: video.description,
            channelId: video.channelId,
            channelTitle: video.channelTitle,
            tags: video.tags,
            publishedAt: video.publishedAt,
            thumbnailUrl: video.thumbnailUrl,
            url: video.url,
            status: op.item.status === "unavailable" ? (op.item.draftEpisodeId ? "drafted" : "pending") : op.item.status,
            youtubeMetadataRefreshedAt: now,
            updatedAt: now,
            updatedBy: actor
          });
        } else {
          const managed = op.item.curatorManagedMetadata !== false;
          tx.set("tvEpisodes/" + op.item.id, {
            ...op.item,
            ...(managed ? {
              title: video.title,
              description: video.description,
              imageUrl: video.thumbnailUrl,
              publishDate: video.publishedAt.slice(0,10),
              url: video.url
            } : {}),
            sourceChannelTitle: video.channelTitle,
            sourceChannelId: video.channelId,
            sourceUrl: video.url,
            sourceAttribution: "YouTube · " + video.channelTitle,
            sourceTitle: video.title,
            sourceDescription: video.description,
            sourceThumbnailUrl: video.thumbnailUrl,
            youtubeMetadataRefreshedAt: now,
            updatedAt: now,
            updatedBy: actor
          });
        }
      }
      return { ok:true };
    });
  }
  return { configured:true, refreshed, unavailable };
}

async function syncAllCuratorSources(env, actor = "system", sourceId = "", cursor = 0, options = {}) {
  if (!clean(env.YOUTUBE_API_KEY)) return { configured: false, results: [], error: "YOUTUBE_API_KEY is not configured." };
  const page = await listDocuments(env, "tvCuratorSources", 250);
  const active = page.documents
    .filter(source => normalized(source.status || "active") === "active" && (!sourceId || source.id === sourceId))
    .sort((a,b) => clean(a.label || a.channelTitle || a.channelRef).localeCompare(clean(b.label || b.channelTitle || b.channelRef)));
  let sources = active;
  let start = 0;
  let hasMore = false;
  let nextCursor = 0;
  if (!sourceId) {
    const total = active.length;
    start = total ? Math.max(0, Number(cursor) || 0) % total : 0;
    if (options.wrap && total) {
      sources = [...active.slice(start), ...active.slice(0, start)].slice(0, SOURCE_SYNC_BATCH_SIZE);
      nextCursor = (start + sources.length) % total;
      hasMore = total > sources.length;
    } else {
      sources = active.slice(start, start + SOURCE_SYNC_BATCH_SIZE);
      nextCursor = start + sources.length;
      hasMore = nextCursor < total;
    }
  }
  const results = [];
  for (const source of sources) {
    try {
      results.push(await syncCuratorSource(env, source, actor));
    } catch (error) {
      const now = new Date().toISOString();
      await runTransaction(env, async tx => {
        const current = await tx.get("tvCuratorSources/" + source.id);
        if (current) {
          const refreshedAt = Date.parse(clean(current.channelMetadataRefreshedAt));
          const metadataExpired = !Number.isFinite(refreshedAt) || Date.now()-refreshedAt > 30*24*60*60*1000;
          tx.set("tvCuratorSources/" + source.id, {
            ...current,
            ...(metadataExpired ? { channelTitle:"", channelDescription:"", channelThumbnailUrl:"" } : {}),
            lastSyncedAt: now,
            lastSyncError: clean(error.message).slice(0, 500),
            updatedAt: now,
            updatedBy: actor
          });
        }
        return { ok: true };
      });
      results.push({ sourceId: source.id, sourceTitle: source.label || source.channelTitle || source.channelRef, error: error.message || "Sync failed." });
    }
  }
  return { configured: true, results, cursor:start, nextCursor, hasMore, total:active.length, batchSize:sources.length };
}

async function reviewCuratorCandidate(env, user, data = {}) {
  const candidateId = safeId(data.id, "curator candidate identifier");
  const decision = normalized(data.decision);
  if (!["draft","reject"].includes(decision)) throw Object.assign(new Error("Choose draft or reject."), { status: 400 });
  return runTransaction(env, async tx => {
    const candidate = await tx.get("tvCuratorCandidates/" + candidateId);
    if (!candidate) throw Object.assign(new Error("Curator candidate not found."), { status: 404 });
    if (decision === "reject") {
      const updated = {
        ...candidate,
        status: "rejected",
        reviewedAt: new Date().toISOString(),
        reviewedBy: user.uid,
        updatedAt: new Date().toISOString()
      };
      tx.set("tvCuratorCandidates/" + candidateId, updated);
      return { ok: true, candidate: { id: candidateId, ...updated } };
    }
    const source = candidate.sourceId
      ? await tx.get((candidate.sourceKind === "discovery" ? "tvCuratorDiscoveries/" : "tvCuratorSources/") + safeId(candidate.sourceId, "curator source identifier"))
      : {};
    const draftEpisodeId = candidate.draftEpisodeId || await draftCuratorCandidate(env, tx, candidate, source || {}, user.uid);
    const updated = {
      ...candidate,
      status: "drafted",
      draftEpisodeId,
      reviewedAt: new Date().toISOString(),
      reviewedBy: user.uid,
      updatedAt: new Date().toISOString()
    };
    tx.set("tvCuratorCandidates/" + candidateId, updated);
    return { ok: true, candidate: { id: candidateId, ...updated }, draftEpisodeId };
  });
}


function normalizedRegistrationNumber(value) {
  return clean(value).toUpperCase().replace(/\s+/g, "");
}

async function sha256Key(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function schoolByCode(env, rawCode) {
  const code = clean(rawCode).toUpperCase();
  if (!/^[A-Z0-9-]{3,40}$/.test(code)) {
    throw Object.assign(new Error("Enter a valid school code."), { status: 400 });
  }
  const page = await queryDocumentsByField(env, "schools", "schoolCode", code, 5);
  const school = page.documents.find(item => ["approved", "active"].includes(normalized(item.status)));
  if (!school) throw Object.assign(new Error("This school code is not active or could not be verified."), { status: 404 });
  return school;
}

function publicSchool(school) {
  return {
    id: school.id,
    schoolName: clean(school.schoolName || school.name),
    schoolCode: clean(school.schoolCode),
    schoolType: clean(school.schoolType),
    city: clean(school.city),
    state: clean(school.state),
    country: clean(school.country)
  };
}

async function registerSchoolApplication(env, data) {
  if (clean(data.website)) throw Object.assign(new Error("Registration could not be accepted."), { status: 400 });
  const schoolName = bounded(data.schoolName, 180, "School name");
  const schoolType = bounded(data.schoolType, 80, "School type");
  const address = bounded(data.address, 240, "School address");
  const state = bounded(data.state, 100, "State or region");
  const country = bounded(data.country || "Nigeria", 100, "Country");
  const adminName = bounded(data.adminName, 160, "Administrator name");
  const adminPosition = bounded(data.adminPosition, 120, "Administrator position");
  const adminEmail = normalized(data.adminEmail);
  const adminPhone = bounded(data.adminPhone, 60, "Administrator phone");
  const interestArea = bounded(data.interestArea, 120, "Interest area");
  if (!schoolName || !schoolType || !address || !state || !adminName || !adminPosition || !looksLikeEmail(adminEmail) || !adminPhone || !interestArea) {
    throw Object.assign(new Error("Complete the required school and administrator details."), { status: 400 });
  }
  const existingEmail = await queryDocumentsByField(env, "schools", "adminEmail", adminEmail, 10);
  const duplicate = existingEmail.documents.find(item => !["rejected", "suspended"].includes(normalized(item.status)));
  if (duplicate) {
    throw Object.assign(new Error("A school registration already exists for this administrator email."), { status: 409 });
  }
  const applicationId = `school-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const schoolWebsite = optionalHttpsUrl(data.schoolWebsite, "School website");
  const estimatedStudents = Math.max(0, Math.min(1000000, Number(data.estimatedStudents || 0) || 0));
  await transactionalSet(env, `schools/${applicationId}`, {
    schoolName,
    schoolType,
    address,
    city: bounded(data.city, 100, "City"),
    state,
    country,
    estimatedStudents,
    schoolWebsite,
    adminName,
    adminPosition,
    adminEmail,
    adminPhone,
    email: adminEmail,
    phone: adminPhone,
    interestArea,
    reason: bounded(data.needs, 2000, "School needs"),
    status: "pending",
    schoolCode: "",
    partnershipStatus: "application",
    registrationSource: "unified-auth-gateway",
    createdAt: now,
    updatedAt: now
  });
  return { ok: true, applicationId, status: "pending" };
}

async function onboardSchoolUser(request, env, data) {
  const identity = await verifiedIdentity(request, env);
  const existingProfile = await getDocument(env, `users/${identity.uid}`);
  if (existingProfile) throw Object.assign(new Error("A SpeakOut profile already exists for this account."), { status: 409 });

  const role = normalized(data.role);
  if (!["student", "teacher", "parent"].includes(role)) {
    throw Object.assign(new Error("This role cannot use school-linked onboarding."), { status: 400 });
  }
  const school = await schoolByCode(env, data.schoolCode);
  const firstName = bounded(data.firstName, 80, "First name");
  const lastName = bounded(data.lastName, 80, "Last name");
  if (!firstName || !lastName || !identity.email) {
    throw Object.assign(new Error("Complete your name and email before joining the school."), { status: 400 });
  }
  const registrationNumber = normalizedRegistrationNumber(data.registrationNumber);
  const staffId = normalizedRegistrationNumber(data.staffId);
  const relationship = bounded(data.relationship, 80, "Relationship");
  if (role === "student" && (!registrationNumber || registrationNumber.length > 80)) {
    throw Object.assign(new Error("Enter a valid student registration or matric number."), { status: 400 });
  }
  if (role === "teacher" && (!staffId || staffId.length > 80)) {
    throw Object.assign(new Error("Enter a valid Staff ID or Employee Number."), { status: 400 });
  }
  if (role === "parent" && !relationship) {
    throw Object.assign(new Error("Enter your relationship to the student."), { status: 400 });
  }

  const now = new Date().toISOString();
  const generatedStudentId = role === "student"
    ? `STU-${new Date().getUTCFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    : "";
  const studentLockId = role === "student"
    ? await sha256Key(`${school.id}:${registrationNumber}`)
    : "";
  const staffLockId = role === "teacher"
    ? await sha256Key(`${school.id}:${staffId}`)
    : "";

  const created = await runTransaction(env, async tx => {
    if (await tx.get(`users/${identity.uid}`)) {
      throw Object.assign(new Error("A SpeakOut profile already exists for this account."), { status: 409 });
    }
    let rosterStudent = null;
    if (studentLockId) {
      const lock = await tx.get(`schoolStudentRegistrations/${studentLockId}`);
      if (lock && clean(lock.userId) !== identity.uid) {
        throw Object.assign(new Error("This student registration number is already linked to another account. Contact your school administrator if this is an error."), { status: 409 });
      }
      rosterStudent = await tx.get(`schoolStudentRoster/${studentLockId}`);
      if (rosterStudent?.source === "community_managed" || rosterStudent?.managedLearner) throw Object.assign(new Error("This registration requires a community learner identity review."), {status:409});
      if (rosterStudent && clean(rosterStudent.linkedUserId) && clean(rosterStudent.linkedUserId) !== identity.uid) {
        throw Object.assign(new Error("This school roster record is already claimed by another account. Contact your school administrator if this is an error."), { status: 409 });
      }
    }
    if (staffLockId) {
      const lock = await tx.get(`schoolStaffRegistrations/${staffLockId}`);
      if (lock && clean(lock.userId) !== identity.uid) {
        throw Object.assign(new Error("This Staff ID is already linked to another account. Contact your school administrator if this is an error."), { status: 409 });
      }
    }

    const profile = {
      uid: identity.uid,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),
      email: identity.email,
      phone: bounded(data.phone, 60, "Phone"),
      role,
      schoolId: school.id,
      schoolCode: clean(school.schoolCode),
      schoolName: clean(school.schoolName || school.name),
      location: bounded(data.location, 160, "Location"),
      reason: bounded(data.reason, 1200, "Reason"),
      contentType: bounded(data.contentType, 80, "Content type"),
      registrationNumber: role === "student" ? registrationNumber : "",
      admissionNumber: role === "student" ? registrationNumber : "",
      staffId: role === "teacher" ? staffId : "",
      department: bounded(data.department, 140, "Department"),
      classLevel: role === "student" ? (bounded(data.level, 80, "Level") || clean(rosterStudent?.classLevel || rosterStudent?.level)) : "",
      level: role === "student" ? (bounded(data.level, 80, "Level") || clean(rosterStudent?.classLevel || rosterStudent?.level)) : "",
      position: role === "teacher" ? bounded(data.position, 120, "Position") : "",
      occupation: role === "teacher" ? bounded(data.position, 120, "Position") : "",
      relationship: role === "parent" ? relationship : "",
      parentRole: role === "parent" ? relationship : "",
      studentId: role === "student" ? (clean(rosterStudent?.studentId) || generatedStudentId) : "",
      rosterId: role === "student" && rosterStudent ? studentLockId : "",
      rosterMatched: role === "student" ? Boolean(rosterStudent) : false,
      status: "pending_school_approval",
      approved: false,
      schoolVerificationStatus: "pending",
      verificationMethod:
        role === "student" ? "registration-number-and-school-admin" :
        role === "teacher" ? "staff-id-and-school-admin" :
        "school-admin-and-parent-child-link",
      accountSource: role === "student" && rosterStudent ? "school-roster-claim" : "school-code-signup",
      profileCompleted: false,
      createdAt: now,
      updatedAt: now
    };
    tx.set(`users/${identity.uid}`, profile);
    if (studentLockId) {
      tx.set(`schoolStudentRegistrations/${studentLockId}`, {
        userId: identity.uid,
        schoolId: school.id,
        schoolCode: clean(school.schoolCode),
        registrationNumber,
        status: "pending",
        createdAt: now,
        updatedAt: now
      });
      if (rosterStudent) {
        tx.set(`schoolStudentRoster/${studentLockId}`, {
          ...rosterStudent,
          linkedUserId: identity.uid,
          linkedUserStatus: "pending_school_approval",
          status: "claim_pending",
          claimedAt: now,
          updatedAt: now
        });
      }
    }
    if (staffLockId) {
      tx.set(`schoolStaffRegistrations/${staffLockId}`, {
        userId: identity.uid,
        schoolId: school.id,
        schoolCode: clean(school.schoolCode),
        staffId,
        status: "pending",
        createdAt: now,
        updatedAt: now
      });
    }
    return { ok: true, school: publicSchool(school), status: "pending_school_verification" };
  });
  created.email=await accountEmail(env,identity.uid,"pending",{identityEmail:identity.email,authorize:()=>{}}).catch(()=>({status:"unavailable"}));
  return created;
}

async function uniqueSchoolCode(env, school) {
  const letters = clean(school.schoolName || school.name || "SCH").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 5) || "SCH";
  for (let attempt = 0; attempt < 8; attempt++) {
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase();
    const code = `${letters}-${suffix}`;
    const existing = await queryDocumentsByField(env, "schools", "schoolCode", code, 2);
    if (!existing.documents.length) return code;
  }
  throw Object.assign(new Error("Could not generate a unique school code. Try again."), { status: 503 });
}

async function sendSchoolAdminInvite(env, school, activationUrl) {
  // Staging invites are exercised using synthetic accounts; never call an outbound provider there.
  if (env.FIREBASE_PROJECT_ID === "speakout-portal-staging") return false;
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL || !looksLikeEmail(school.adminEmail)) return false;
  const subject = `Activate your SpeakOut School Portal — ${clean(school.schoolName || "Partner School")}`;
  const text = [
    `Hello ${clean(school.adminName) || "School Administrator"},`,
    "",
    `SpeakOut has approved ${clean(school.schoolName || "your institution")}.`,
    `School code: ${clean(school.schoolCode)}`,
    "",
    "Use this private one-time link to activate the primary School Administrator account:",
    activationUrl,
    "",
    "After activation, you can review school-linked students and manage the School Portal."
  ].join("\n");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [school.adminEmail], subject, text })
  });
  return response.ok;
}

async function updateSchoolStatus(request, env, user, data) {
  requireAdmin(user);
  const schoolId = safeId(data.schoolId, "school identifier");
  const status = normalized(data.status);
  if (!["pending", "approved", "active", "rejected", "suspended"].includes(status)) {
    throw Object.assign(new Error("Invalid school status."), { status: 400 });
  }
  const school = await getDocument(env, `schools/${schoolId}`);
  if (!school) throw Object.assign(new Error("School record not found."), { status: 404 });

  const now = new Date().toISOString();
  let schoolCode = clean(school.schoolCode);
  let activationUrl = "";
  let emailSent = false;

  if (["approved", "active"].includes(status)) {
    if (!schoolCode) schoolCode = await uniqueSchoolCode(env, school);
    const inviteEmail = normalized(school.adminEmail || school.email);
    if (looksLikeEmail(inviteEmail) && !clean(school.adminUid)) {
      const inviteToken = crypto.randomUUID();
      const origin = request.headers.get("origin") || "https://speakoutmentalhealth.org";
      activationUrl = new URL(`/auth.html?schoolInvite=${encodeURIComponent(inviteToken)}`, origin).toString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await transactionalSet(env, `schoolAdminInvites/${inviteToken}`, {
        schoolId,
        schoolCode,
        schoolName: clean(school.schoolName || school.name),
        email: inviteEmail,
        adminName: clean(school.adminName || school.principalName || school.coordinatorName),
        status: "active",
        createdBy: user.uid,
        createdAt: now,
        expiresAt,
        usedAt: null
      });
      emailSent = await sendSchoolAdminInvite(env, { ...school, adminEmail: inviteEmail, schoolCode }, activationUrl).catch(() => false);
    }
  }

  await runTransaction(env, async tx => {
    const current = await tx.get(`schools/${schoolId}`);
    if (!current) throw Object.assign(new Error("School record not found."), { status: 404 });
    tx.set(`schools/${schoolId}`, {
      ...current,
      status,
      schoolCode,
      approvedAt: ["approved", "active"].includes(status) ? (current.approvedAt || now) : current.approvedAt || null,
      reviewedAt: now,
      reviewedBy: user.uid,
      updatedAt: now
    });
  });

  return { ok: true, schoolId, status, schoolCode, activationUrl, emailSent };
}


async function schoolLinkedDocuments(env, collectionName, schoolId, schoolCode) {
  const records = new Map();
  for (const [field, value] of [["schoolId", schoolId], ["schoolCode", schoolCode]]) {
    if (!clean(value)) continue;
    const page = await queryDocumentsByField(env, collectionName, field, value, 1000);
    if (page.truncated) {
      throw Object.assign(new Error(`Too many linked ${collectionName} records to delete safely in one operation.`), { status: 409 });
    }
    for (const record of page.documents) records.set(record.id, record);
  }
  return [...records.values()];
}

async function deleteSchoolPermanently(env, user, data) {
  requireAdmin(user);
  const schoolId = safeId(data.schoolId, "school identifier");
  const school = await getDocument(env, `schools/${schoolId}`);
  if (!school) throw Object.assign(new Error("School record not found."), { status: 404 });

  const schoolCode = clean(school.schoolCode);
  const schoolName = clean(school.schoolName || school.name) || "School";
  const deleteCollections = [
    "schoolStudentRegistrations",
    "schoolStudentRoster",
    "schoolStaffRegistrations",
    "schoolAdminInvites",
    "parentStudentLinks",
    "teacherStudents",
    "schoolAnnouncements",
    "schoolResources",
    "schoolReports",
    "workshops",
    "programmes",
    "programmeMemberships",
    "programmeSessions",
    "programmeAttendance",
    "programmeAssignments",
    "programmeSubmissions",
    "programmeMaterials",
    "programmeWeeklyReports",
    "programmeWeeklyReportAudits"
  ];

  const linkedByCollection = [];
  let linkedRecordCount = 0;
  for (const collectionName of deleteCollections) {
    const documents = await schoolLinkedDocuments(env, collectionName, schoolId, schoolCode);
    linkedByCollection.push({ collectionName, documents });
    linkedRecordCount += documents.length;
  }

  const linkedUsers = await schoolLinkedDocuments(env, "users", schoolId, schoolCode);
  const writeCount = 1 + linkedRecordCount + linkedUsers.length;
  if (writeCount > 450) {
    throw Object.assign(new Error("This school has too many linked records for a safe one-step deletion. Remove or archive linked records first."), { status: 409 });
  }

  const now = new Date().toISOString();
  await runTransaction(env, async tx => {
    const current = await tx.get(`schools/${schoolId}`);
    if (!current) throw Object.assign(new Error("School record not found."), { status: 404 });

    for (const profile of linkedUsers) {
      const schoolAdmin = ["school_admin", "school"].includes(normalized(profile.role));
      tx.patch(`users/${safeId(profile.id, "user identifier")}`, {
        schoolId: "",
        schoolCode: "",
        schoolName: "",
        schoolVerificationStatus: schoolAdmin ? "removed" : "",
        ...(schoolAdmin ? {
          status: "suspended",
          approved: false,
          suspensionReason: "school_deleted"
        } : {}),
        updatedAt: now
      });
    }

    for (const group of linkedByCollection) {
      for (const record of group.documents) {
        tx.delete(`${group.collectionName}/${safeId(record.id, "record identifier")}`);
      }
    }

    tx.delete(`schools/${schoolId}`);
  });

  return {
    ok: true,
    schoolId,
    schoolName,
    detachedUsers: linkedUsers.length,
    deletedLinkedRecords: linkedRecordCount
  };
}

async function activateSchoolAdmin(request, env, data) {
  const identity = await verifiedIdentity(request, env);
  const inviteToken = safeId(data.inviteToken, "activation token");
  const invite = await getDocument(env, `schoolAdminInvites/${inviteToken}`);
  if (!invite || normalized(invite.status) !== "active") {
    throw Object.assign(new Error("This school administrator activation link is invalid or has already been used."), { status: 404 });
  }
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
    throw Object.assign(new Error("This activation link has expired. Ask SpeakOut to issue a new one."), { status: 410 });
  }
  if (normalized(invite.email) !== identity.email) {
    throw Object.assign(new Error("Use the same official email address that received this school invitation."), { status: 403 });
  }
  const school = await getDocument(env, `schools/${safeId(invite.schoolId, "school identifier")}`);
  if (!school || !["approved", "active"].includes(normalized(school.status))) {
    throw Object.assign(new Error("This school is not currently approved for portal access."), { status: 403 });
  }
  const existing = await getDocument(env, `users/${identity.uid}`);
  if (existing) throw Object.assign(new Error("A SpeakOut profile already exists for this account."), { status: 409 });

  const now = new Date().toISOString();
  const fullName = bounded(data.fullName, 160, "Full name");
  const position = bounded(data.position, 120, "Position");
  if (!fullName || !position) throw Object.assign(new Error("Complete the administrator name and position."), { status: 400 });

  await runTransaction(env, async tx => {
    const currentInvite = await tx.get(`schoolAdminInvites/${inviteToken}`);
    if (!currentInvite || normalized(currentInvite.status) !== "active") {
      throw Object.assign(new Error("This activation link has already been used."), { status: 409 });
    }
    tx.set(`users/${identity.uid}`, {
      uid: identity.uid,
      fullName,
      firstName: fullName.split(/\s+/)[0] || fullName,
      lastName: fullName.split(/\s+/).slice(1).join(" "),
      email: identity.email,
      phone: bounded(data.phone, 60, "Phone"),
      position,
      occupation: position,
      role: "school_admin",
      status: "approved",
      approved: true,
      schoolId: school.id,
      schoolCode: clean(school.schoolCode),
      schoolName: clean(school.schoolName || school.name),
      accountSource: "school-admin-invite",
      profileCompleted: false,
      createdAt: now,
      updatedAt: now,
      approvedAt: now
    });
    tx.set(`schools/${school.id}`, {
      ...school,
      adminUid: identity.uid,
      adminName: fullName,
      adminEmail: identity.email,
      adminPhone: bounded(data.phone, 60, "Phone"),
      activationStatus: "activated",
      updatedAt: now
    });
    tx.set(`schoolAdminInvites/${inviteToken}`, {
      ...currentInvite,
      status: "used",
      usedBy: identity.uid,
      usedAt: now
    });
  });
  return { ok: true, schoolId: school.id, schoolName: clean(school.schoolName || school.name), schoolCode: clean(school.schoolCode) };
}

const trafficReportCache = new Map();
const TRAFFIC_REPORT_LIMIT = 2000;
const TRAFFIC_REPORT_CACHE_MS = 300000;
async function queryTrafficLogins(env, window, limit=TRAFFIC_REPORT_LIMIT+1) {
  const rows=await firestoreRequest(env, `${databaseUrl(env)}/documents:runQuery`, {
    method:"POST", body:JSON.stringify({structuredQuery:{from:[{collectionId:"trafficSignIns"}],where:{compositeFilter:{op:"AND",filters:[
      {fieldFilter:{field:{fieldPath:"authenticatedAt"},op:"GREATER_THAN_OR_EQUAL",value:{stringValue:window.start}}},
      {fieldFilter:{field:{fieldPath:"authenticatedAt"},op:"LESS_THAN",value:{stringValue:window.end}}}
    ]}},orderBy:[{field:{fieldPath:"authenticatedAt"},direction:"ASCENDING"}],limit}})
  });
  return rows.filter(row=>row.document).map(row=>decodeFields(row.document.fields));
}
async function recordTrafficSignIn(request,env) {
  const identity=await verifiedIdentity(request,env);
  const receipt=await signInReceipt(identity,Date.now(),env.FIREBASE_PROJECT_ID);
  if(!receipt)return {recorded:false};
  return runTransaction(env,async tx=>{
    const path=`trafficSignIns/${receipt.id}`;
    if(await tx.get(path))return {recorded:false};
    tx.set(path,receipt.data);return {recorded:true};
  });
}
async function adminTrafficReport(env,user,data) {
  requireAdmin(user);
  if(user.supportMode)throw Object.assign(new Error("Exit school support mode to view organisation traffic."),{status:403});
  const window=trafficWindow(data.period||"day");
  const key=env.FIREBASE_PROJECT_ID+":"+window.start+":"+window.end;
  const cached=trafficReportCache.get(key);
  if(cached&&cached.until>Date.now())return cached.report;
  const [mindcheck,logins]=await Promise.all([
    mindCheckSummary(env,window),
    queryTrafficLogins(env,window).then(rows=>loginSummary(rows.slice(0,TRAFFIC_REPORT_LIMIT),rows.length>TRAFFIC_REPORT_LIMIT)).catch(()=>({status:"unavailable",signIns:null,accounts:null,daily:[]}))
  ]);
  const report={window,mindcheck,logins,updatedAt:new Date().toISOString()};
  if(trafficReportCache.size>=20)trafficReportCache.clear();
  trafficReportCache.set(key,{until:Date.now()+TRAFFIC_REPORT_CACHE_MS,report});return report;
}
async function cleanupTrafficLogins(env,now=Date.now()) {
  const cutoff=new Date(now-31*86400000).toISOString();
  const rows=await firestoreRequest(env,`${databaseUrl(env)}/documents:runQuery`,{method:"POST",body:JSON.stringify({structuredQuery:{from:[{collectionId:"trafficSignIns"}],where:{fieldFilter:{field:{fieldPath:"authenticatedAt"},op:"LESS_THAN",value:{stringValue:cutoff}}},limit:500}})});
  const writes=rows.filter(row=>row.document).map(row=>({delete:row.document.name}));
  if(writes.length)await firestoreRequest(env,`${databaseUrl(env)}/documents:commit`,{method:"POST",body:JSON.stringify({writes})});
}

// Admin-only volunteer workflow. Firestore IAM access is server-side; clients
// cannot write coordinator loads, draft approvals or assignment audit records.
function volunteerAdmin(user) {
  requireAdmin(user);
  if(!isSuperAdminUser(user) && normalized(user.profile.status)!=="approved") {
    throw Object.assign(new Error("Approved administrator required."),{status:403});
  }
}
async function volunteerCoordinatorList(env,user) {
  volunteerAdmin(user);
  const result=await listDocuments(env,"volunteerCoordinators",100);
  if(result.truncated)throw Object.assign(new Error("Coordinator directory exceeds the supported pilot limit."),{status:409});
  return {coordinators:result.documents.map(x=>({
    id:x.id,name:clean(x.name),email:clean(x.email),
    active:x.active===true,capacity:x.capacity,baselineLoad:x.baselineLoad,
    assignedCount:x.assignedCount,focusAreas:x.focusAreas,availabilityDays:x.availabilityDays,
    participationModes:x.participationModes,city:x.city,state:x.state
  }))};
}
async function volunteerCoordinatorSave(env,user,data) {
  volunteerAdmin(user);
  const id=data.coordinatorId?safeId(data.coordinatorId,"coordinator identifier"):"vc_"+crypto.randomUUID().replaceAll("-","");
  return runTransaction(env,async tx=>{
    const existing=await tx.get("volunteerCoordinators/"+id);
    // Never accept allocated count from the browser. A legacy assigned load
    // may be entered only as a deliberate administrator baseline.
    const c=validateCoordinator({...data.coordinator,assignedCount:existing?.assignedCount??0});
    if(existing && c.baselineLoad+c.assignedCount>c.capacity)throw Object.assign(new Error("Capacity is below existing commitments."),{status:409});
    tx.set("volunteerCoordinators/"+id,{
      ...c,createdAt:existing?.createdAt||new Date().toISOString(),
      updatedAt:new Date().toISOString(),updatedBy:user.uid
    });
    return {ok:true,id};
  });
}
async function volunteerGeminiDraft(env,user,data) {
  volunteerAdmin(user);
  if(!env.GEMINI_API_KEY)throw Object.assign(new Error("Gemini is not configured. Add the Worker GEMINI_API_KEY secret before generating AI drafts."),{status:503});
  const volunteerId=safeId(data.volunteerId,"volunteer identifier");
  const [application,profile,existing,dir]=await Promise.all([
    getDocument(env,"volunteerApplications/"+volunteerId),
    getDocument(env,"users/"+volunteerId),
    getDocument(env,"volunteerAssignments/"+volunteerId),
    volunteerCoordinatorList(env,user)
  ]);
  if(!application || !profile || normalized(profile.role)!=="volunteer" || !isApprovedProfile(profile)) {
    throw Object.assign(new Error("Approved volunteer application not found."),{status:404});
  }
  if(existing)throw Object.assign(new Error("An assignment already exists. Resolve it before suggesting a new one."),{status:409});
  if(["declined","paused"].includes(application.reviewStage)||application.safeguardingStatus==="blocked") {
    throw Object.assign(new Error("No assignment can be suggested for a declined or paused application."),{status:409});
  }
  const shortlist=fairCandidates(application,dir.coordinators);
  if(!shortlist.length)return {ok:true,waitlisted:true,message:"No eligible coordinator has matching availability, expertise and capacity. Keep the volunteer unassigned."};
  const model=String(env.VOLUNTEER_GEMINI_MODEL||"gemini-2.5-flash");
  if(!/^gemini-[a-z0-9.-]{3,60}$/u.test(model))throw Object.assign(new Error("Configured Gemini model name is invalid."),{status:503});
  const redacted=modelInput(application,shortlist);
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
    method:"POST",
    headers:{"x-goog-api-key":String(env.GEMINI_API_KEY),"content-type":"application/json"},
    body:JSON.stringify({
      systemInstruction:{parts:[{text:"You prepare brief nonclinical SpeakOut volunteer assignments. Use only the supplied categories and eligible coordinator IDs. Choose one listed coordinatorId. Do not invent people or contact details, claim credentials or clearance, include beneficiary information, diagnosis, counselling or treatment. Responsibilities must be supervised and suitable for a general community volunteer. Write professional actionable reporting instructions. Return only the required JSON fields."}]},
      contents:[{role:"user",parts:[{text:JSON.stringify(redacted)}]}],
      generationConfig:{
        temperature:0.2,responseMimeType:"application/json",
        responseSchema:{type:"OBJECT",properties:{
          coordinatorId:{type:"STRING"},roleTitle:{type:"STRING"},
          scope:{type:"STRING"},reportingInstructions:{type:"STRING"}
        },required:["coordinatorId","roleTitle","scope","reportingInstructions"]}
      }
    }),
    signal:AbortSignal.timeout(15000)
  }).catch(()=>{throw Object.assign(new Error("Gemini is temporarily unavailable. No assignment was created."),{status:503});});
  if(!response.ok)throw Object.assign(new Error("Gemini could not prepare a draft. No assignment was created."),{status:503});
  const json=await response.json();
  const generated=json.candidates?.[0]?.content?.parts?.map(x=>x.text||"").join("")||"";
  let suggestion;
  try{suggestion=validateModelDraft(JSON.parse(generated),shortlist);}
  catch{throw Object.assign(new Error("The AI suggestion did not pass role or coordinator validation. Nothing was published."),{status:422});}
  const coordinator=shortlist.find(x=>x.id===suggestion.coordinatorId);
  const now=Date.now();
  const draftId="draft_"+crypto.randomUUID().replaceAll("-","");
  const record={
    volunteerId,coordinatorId:coordinator.id,roleTitle:suggestion.roleTitle,
    scope:suggestion.scope,reportingInstructions:suggestion.reportingInstructions,
    status:"pending",draftId,model,generatedAt:new Date(now).toISOString(),
    expiresAt:new Date(now+24*3600000).toISOString(),createdBy:user.uid
  };
  await transactionalSet(env,"volunteerAllocationDrafts/"+volunteerId,record);
  return {ok:true,waitlisted:false,draft:{
    ...record,coordinatorName:coordinator.name,coordinatorEmail:coordinator.email,
    coordinatorLoad:coordinator.load,coordinatorCapacity:coordinator.capacity,
    eligibility:"Await independent verification of assessment and safeguarding, then administrator approval."
  }};
}
async function volunteerDraftStatus(env,user,data) {
  volunteerAdmin(user);
  const volunteerId=safeId(data.volunteerId,"volunteer identifier");
  const draft=await getDocument(env,"volunteerAllocationDrafts/"+volunteerId);
  if(!draft)return {draft:null};
  const c=await getDocument(env,"volunteerCoordinators/"+draft.coordinatorId);
  return {draft:{...draft,coordinatorName:clean(c?.name),coordinatorEmail:clean(c?.email),coordinatorLoad:Number(c?.baselineLoad||0)+Number(c?.assignedCount||0),coordinatorCapacity:c?.capacity}};
}
async function volunteerApproveAI(env,user,data) {
  volunteerAdmin(user);
  const volunteerId=safeId(data.volunteerId,"volunteer identifier");
  const draftId=safeId(data.draftId,"draft identifier");
  return runTransaction(env,async tx=>{
    const [draft,application,profile,assignment]=await Promise.all([
      tx.get("volunteerAllocationDrafts/"+volunteerId),
      tx.get("volunteerApplications/"+volunteerId),
      tx.get("users/"+volunteerId),
      tx.get("volunteerAssignments/"+volunteerId)
    ]);
    if(!draft || draft.draftId!==draftId || draft.status!=="pending"||Date.parse(draft.expiresAt)<=Date.now()) {
      throw Object.assign(new Error("This AI draft is no longer pending. Generate a fresh recommendation."),{status:409});
    }
    if(!application||!profile||!isApprovedProfile(profile)||normalized(profile.role)!=="volunteer" ||
       !["eligible","active"].includes(application.reviewStage) ||
       application.assessmentStatus!=="passed"||application.safeguardingStatus!=="cleared"||
       application.placementStatus!=="not_assigned"||assignment) {
      throw Object.assign(new Error("Assessment, safeguarding and eligibility must be independently approved before publishing."),{status:409});
    }
    const c=await tx.get("volunteerCoordinators/"+draft.coordinatorId);
    if(!c||!c.active||Number(c.baselineLoad)+Number(c.assignedCount)>=Number(c.capacity)) {
      throw Object.assign(new Error("The selected coordinator is no longer available. Generate a fresh recommendation."),{status:409});
    }
    // Fresh revalidation before publication (the model never controls these).
    const available=fairCandidates(application,[{id:draft.coordinatorId,...c}]);
    if(!available.length)throw Object.assign(new Error("The selected coordinator no longer matches availability and skills."),{status:409});
    const now=new Date().toISOString();
    const allocation={
      volunteerId,coordinatorId:draft.coordinatorId,
      coordinatorName:c.name,coordinatorEmail:c.email,roleTitle:draft.roleTitle,
      scope:draft.scope,reportingInstructions:draft.reportingInstructions,
      updatedAt:new Date(),approvedBy:user.uid,draftId
    };
    const eventId="allocation_"+crypto.randomUUID().replaceAll("-","");
    tx.set("volunteerAssignments/"+volunteerId,allocation);
    tx.patch("volunteerApplications/"+volunteerId,{reviewStage:"active",placementStatus:"assigned",updatedAt:new Date()});
    tx.patch("volunteerCoordinators/"+draft.coordinatorId,{assignedCount:Number(c.assignedCount)+1,updatedAt:now});
    tx.patch("volunteerAllocationDrafts/"+volunteerId,{status:"approved",reviewedAt:now,reviewedBy:user.uid});
    tx.set("volunteerAllocationAudits/"+eventId,{event:"approved",volunteerId,coordinatorId:draft.coordinatorId,draftId,actorUid:user.uid,createdAt:now});
    tx.set("volunteerNotifications/"+volunteerId+"/messages/"+eventId,{
      recipientUid:volunteerId,senderUid:user.uid,category:"assignment",
      title:"Your approved coordinator and duties are ready",
      body:"Your SpeakOut assignment was approved. Open your Volunteer Hub for your coordinator, approved duties and reporting steps.",
      createdAt:new Date(),readAt:null
    });
    return {ok:true,volunteerId,coordinatorId:draft.coordinatorId,approvedAt:now};
  });
}
async function volunteerRejectAI(env,user,data) {
  volunteerAdmin(user);
  const volunteerId=safeId(data.volunteerId,"volunteer identifier");
  const draftId=safeId(data.draftId,"draft identifier");
  const reason=clean(data.reason).slice(0,180);
  if(reason.length<8)throw Object.assign(new Error("Enter a brief revision reason."),{status:400});
  return runTransaction(env,async tx=>{
    const draft=await tx.get("volunteerAllocationDrafts/"+volunteerId);
    if(!draft||draft.status!=="pending"||draft.draftId!==draftId)throw Object.assign(new Error("Draft not pending."),{status:409});
    const now=new Date().toISOString();
    tx.patch("volunteerAllocationDrafts/"+volunteerId,{status:"revision_requested",reviewedBy:user.uid,reviewedAt:now});
    tx.set("volunteerAllocationAudits/"+"allocation_"+crypto.randomUUID().replaceAll("-"),{
      event:"revision_requested",volunteerId,coordinatorId:draft.coordinatorId,draftId,actorUid:user.uid,reason,createdAt:now
    });
    return {ok:true};
  });
}


/**
 * Remove an AI-managed assignment and release exactly one reserved coordinator
 * slot as a single authenticated transaction. Never let the legacy browser
 * review form change AI-managed assignment state without adjusting workload.
 */
async function volunteerPauseAI(env,user,data) {
  volunteerAdmin(user);
  const volunteerId=safeId(data.volunteerId,"volunteer identifier");
  const reason=clean(data.reason);
  if(reason.length<8||reason.length>180)throw Object.assign(new Error("Explain the reason for pausing this placement (8–180 characters)."),{status:400});
  return runTransaction(env,async tx=>{
    const [assignment,application,draft]=await Promise.all([
      tx.get("volunteerAssignments/"+volunteerId),
      tx.get("volunteerApplications/"+volunteerId),
      tx.get("volunteerAllocationDrafts/"+volunteerId)
    ]);
    if(!assignment || !assignment.coordinatorId || !assignment.draftId || !application) {
      throw Object.assign(new Error("No active AI-managed placement found; no coordinator capacity was changed."),{status:409});
    }
    const coordinatorId=safeId(assignment.coordinatorId,"coordinator identifier");
    const coordinator=await tx.get("volunteerCoordinators/"+coordinatorId);
    if(!coordinator||!Number.isInteger(Number(coordinator.assignedCount))||Number(coordinator.assignedCount)<1) {
      throw Object.assign(new Error("Coordinator workload requires reconciliation before this placement can be released."),{status:409});
    }
    const now=new Date();
    const eventId="allocation_"+crypto.randomUUID().replaceAll("-","");
    tx.delete("volunteerAssignments/"+volunteerId);
    if(draft && draft.draftId===assignment.draftId) tx.patch("volunteerAllocationDrafts/"+volunteerId,{status:"paused",reviewedAt:now.toISOString(),reviewedBy:user.uid});
    tx.patch("volunteerApplications/"+volunteerId,{reviewStage:"paused",placementStatus:"paused",updatedAt:now});
    tx.patch("volunteerCoordinators/"+coordinatorId,{
      assignedCount:Number(coordinator.assignedCount)-1,updatedAt:now
    });
    tx.set("volunteerAllocationAudits/"+eventId,{
      event:"paused_and_released",volunteerId,coordinatorId,draftId:assignment.draftId,
      actorUid:user.uid,reason,createdAt:now
    });
    tx.set("volunteerNotifications/"+volunteerId+"/messages/"+eventId,{
      recipientUid:volunteerId,senderUid:user.uid,category:"assignment",
      title:"Your volunteer assignment is on hold",
      body:"SpeakOut has paused your placement. Please contact your coordinator or the SpeakOut team for approved next steps.",
      createdAt:now,readAt:null
    });
    return {ok:true,volunteerId,coordinatorId,remainingAllocated:Number(coordinator.assignedCount)-1};
  });
}

// Public-only, short-lived per-isolate cache; never store private student data.
const publicCourseCatalogCache = new Map();
const readPublicMedia = createPublicMediaCache();
async function accountEmail(env,uid,kind,options={}){
 try{
  return await notifyAccount({uid,kind,...options,enabled:env.ACCOUNT_EMAIL_ENABLED==="true"&&env.FIREBASE_PROJECT_ID==="speaakout-portal",
   transaction:fn=>runTransaction(env,fn),send:message=>sendAccountEmail(env,message)});
 }catch(error){
  // Authorization failures still fail closed. Provider/ledger failure cannot undo a committed account decision.
  if(error.status===403||error.status===404)throw error;
  return {status:"unavailable"};
 }
}
let liveIdentityTokenCache;
async function liveLookupAuth(env,uid){
  // Separate token/cache and narrow permission required, never read credentials from browser.
  if(env.LIVE_AUTH_LOOKUP_APPROVED!=="true")throw new Error("Live identity lookup disabled.");
  let token=liveIdentityTokenCache;
  if(!token||token.email!==env.FIREBASE_CLIENT_EMAIL||token.expiresAt<Date.now()+60000){
    const key=await importPKCS8(String(env.FIREBASE_PRIVATE_KEY).replace(/\\n/g,"\n"),"RS256");
    const now=Math.floor(Date.now()/1000);
    const assertion=await new SignJWT({scope:"https://www.googleapis.com/auth/identitytoolkit"})
      .setProtectedHeader({alg:"RS256",typ:"JWT"}).setIssuer(env.FIREBASE_CLIENT_EMAIL)
      .setSubject(env.FIREBASE_CLIENT_EMAIL).setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt(now).setExpirationTime(now+3500).sign(key);
    const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
    const result=await response.json();if(!response.ok||!result.access_token)throw new Error("Live lookup unavailable.");
    token=liveIdentityTokenCache={email:env.FIREBASE_CLIENT_EMAIL,accessToken:result.access_token,expiresAt:Date.now()+3000000};
  }
  const response=await fetch("https://identitytoolkit.googleapis.com/v1/projects/"+encodeURIComponent(env.FIREBASE_PROJECT_ID)+"/accounts:lookup",{method:"POST",headers:{"authorization":"Bearer "+token.accessToken,"content-type":"application/json"},body:JSON.stringify({localId:[uid]})});
  if(!response.ok)throw new Error("Live identity lookup temporarily unavailable.");
  const data=await response.json(),u=data.users?.find(x=>x.localId===uid);
  return u&&!u.disabled?{uid,email:u.email,emailVerified:u.emailVerified===true}:null;
}
async function liveDue(env,collectionId,t,limit){
  const rows=await firestoreRequest(env,databaseUrl(env)+"/documents:runQuery",{method:"POST",body:JSON.stringify({structuredQuery:{from:[{collectionId}],where:{fieldFilter:{field:{fieldPath:"dueAt"},op:"LESS_THAN_OR_EQUAL",value:toFirestore(t)}},orderBy:[{field:{fieldPath:"dueAt"},direction:"ASCENDING"}],limit}})});
  return rows.flatMap(row=>row.document?[{id:row.document.name.split("/").pop(),...decodeFields(row.document.fields)}]:[]);
}
async function runLiveQueue(env){
  return runLiveAutomationCycle({env,get:p=>getDocument(env,p),readMany:p=>batchGetDocuments(env,p),transaction:op=>runTransaction(env,op),
    dueCampaigns:(t,n)=>liveDue(env,"liveAutomationCampaigns",t,n),dueJobs:(t,n)=>liveDue(env,"liveAutomationJobs",t,n),
    listPreferences:(cursor,n)=>listDocuments(env,"liveAutomationPreferences",n,cursor),
    requestedRegistrations:(id,cursor,n)=>listDocuments(env,"liveEvents/"+id+"/registrations",n,cursor),
    lookupAuth:uid=>liveLookupAuth(env,uid),send:message=>sendLiveEmail(env,message),now:Date.now});
}

async function route(request, env, path, data, ctx) {
  if(path==="/v1/live-automation"){
    const identity=await verifiedIdentity(request,env);
    const admin=String(data.action||"").startsWith("admin-");
    if(admin&&(data.__supportSchoolId||data.__supportSchoolCode))throw Object.assign(new Error("Central role required."),{status:403});
    const user=admin?await authenticatedUser(request,env):identity;
    return liveAutomationRoute({env,action:data.action,user,data,get:p=>getDocument(env,p),transaction:op=>runTransaction(env,op)});
  }

  if(path==="/v1/school-commercial"){
    const enabled=env.FIREBASE_PROJECT_ID==="speakout-portal-staging"||env.SCHOOL_COMMERCIAL_ENABLED==="true";
    if(!enabled)return schoolCommercialRoute({enabled:false,data});
    const user=await authenticatedUser(request,env);
    const result=await schoolCommercialRoute({enabled,user,data,transaction:operation=>runTransaction(env,operation),digest:sha256Key});
    return json(result,200,{"cache-control":"private, no-store, no-cache, max-age=0, must-revalidate","pragma":"no-cache","expires":"0","vary":"Authorization, Origin"});
  }
  if(path==="/v1/mindcheck/community-status"){
    if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging")return communityMindCheckStatus({enabled:false,data});
    const user=await authenticatedUser(request,env);
    return communityMindCheckStatus({enabled:true,user,data,get:p=>getDocument(env,p)});
  }
  if(path==="/v1/library/native"){
    if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging")return nativeLibraryService({enabled:false,data});
    const user=request.headers.has("Authorization")?await authenticatedUser(request,env):null;
    return nativeLibraryService({enabled:true,user,data,get:p=>getDocument(env,p),
      listBooks:()=>listDocuments(env,"books",500),listPersonal:uid=>listDocuments(env,"libraryPersonal/"+uid+"/books",200),
      listHistory:uid=>queryDocumentsByField(env,"readingProgress","userId",uid,200),transaction:operation=>runTransaction(env,operation)});
  }
  if(path==="/v1/academy-workspace/native"){
    // Native structured preview pilot is staging-only and uses the existing Academy approval policy.
    if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging")return academyNativeWorkspace(null,data,null,false);
    const user=await authenticatedUser(request,env);
    if(!canEnterAcademyWorkspace(user.profile))return academyNativeWorkspace(user,data,null,true);
    const {academyNativeData}=await import("./academy-workspace-pages.js");
    return academyNativeWorkspace(user,data,academyNativeData,true);
  }
  if(path==="/v1/academy-workspace/page"){
    const user=await authenticatedUser(request,env);
    if(!canEnterAcademyWorkspace(user.profile))return academyWorkspacePage(user,data,{},null);
    const {academyWorkspacePages,academyNativeData}=await import("./academy-workspace-pages.js");
    return academyWorkspacePage(user,data,academyWorkspacePages,academyNativeData);
  }
  if(path==="/v1/student-workspace/page"){
    const user=await authenticatedUser(request,env);
    if(!canEnterStudentWorkspace(user.profile))return studentWorkspacePage(user,data,{});
    // Only approved workspace requests load the Worker-bundled HTML text modules.
    const {studentWorkspacePages}=await import("./student-workspace-pages.js");
    return studentWorkspacePage(user,data,studentWorkspacePages);
  }
  if (path.startsWith("/v1/playground-pilot/")) {
    const privateHeaders={"cache-control":"private, no-store"};
    if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging"||env.PLAYGROUND_SYNTHETIC_PILOT!=="true")return json({error:"Synthetic preview unavailable."},503,privateHeaders);
    try {
      const pilotUser=await authenticatedUser(request,env);
      const result=await playgroundPilotRoute({path,data,user:pilotUser,env,transaction:fn=>runTransaction(env,fn),digest:sha256Key});
      return json(result,200,privateHeaders);
    } catch(error) {
      const capacity=error.firestoreStatus==="RESOURCE_EXHAUSTED"||error.providerFailure?.status==="RESOURCE_EXHAUSTED";
      const status=capacity?429:[400,403,404,409,503].includes(error.status)?error.status:503;
      return json({error:status===429?"Database capacity temporarily unavailable.":status===400?"Invalid preview request.":"Synthetic preview unavailable or not assigned."},status,{...privateHeaders,...(capacity?{"retry-after":"300"}:{})});
    }
  }
  if (path === "/v1/bookstore/author-test/admin-upload-edition") {
    requireAuthorPilot(env);
    const user=await authenticatedUser(request,env);
    return uploadTestEdition({env,user,data,get:path=>getDocument(env,path),transaction:fn=>runTransaction(env,fn)});
  }
  if (path === "/v1/bookstore/test/download-edition") {
    requireBookstorePilot(env);
    const user=await verifiedIdentity(request,env);
    return downloadTestEdition({env,user,data,get:path=>getDocument(env,path)});
  }
  if (path.startsWith("/v1/bookstore/author-test/")) {
    requireAuthorPilot(env);
    const action=path.slice("/v1/bookstore/author-test/".length);
    const user=action.startsWith("admin-")?await authenticatedUser(request,env):await verifiedIdentity(request,env);
    return authorRoute({action,user,data,get:path=>getDocument(env,path),
      transaction:fn=>runTransaction(env,fn),
      query:(collection,field,value,limit)=>queryDocumentsByField(env,collection,field,value,limit),
      list:(collection,limit)=>listDocuments(env,collection,limit)});
  }
  if (path === "/v1/bookstore/test/reconcile-refund") {
    requireBookstorePilot(env);
    const user=await authenticatedUser(request,env);
    return reconcileTestRefund({user,data,get:path=>getDocument(env,path),
      transaction:fn=>runTransaction(env,fn),provider:makePaystackTestClient(env.BOOKSTORE_PAYSTACK_SECRET)});
  }
  if (path.startsWith("/v1/bookstore/test/")) {
    requireBookstorePilot(env);
    const user = await verifiedIdentity(request, env);
    return bookstorePaymentRoute({
      action: path.slice("/v1/bookstore/test/".length), user, data,
      get: path => getDocument(env, path),
      transaction: fn => runTransaction(env, fn),
      provider: makePaystackTestClient(env.BOOKSTORE_PAYSTACK_SECRET)
    });
  }

  if(path.startsWith("/v1/student-volunteering/")){
    const user=await authenticatedUser(request,env);
    return studentVolunteerRoute({action:path.slice("/v1/student-volunteering/".length),user,data,
      transaction:fn=>runTransaction(env,fn),get:path=>getDocument(env,path),
      list:(collection,limit,cursor)=>listDocuments(env,collection,limit,cursor),
      query:(collection,field,value,limit)=>queryDocumentsByField(env,collection,field,value,limit),
      resolveSchool:code=>schoolByCode(env,code),
      mailEnabled:env.ACCOUNT_EMAIL_ENABLED==="true"&&env.FIREBASE_PROJECT_ID==="speaakout-portal",
      send:message=>sendAccountEmail(env,message)});
  }
  if(path==="/v1/onboarding/account-email"){
    const identity=await verifiedIdentity(request,env);
    return {email:await accountEmail(env,safeId(identity.uid),"pending",{identityEmail:identity.email,authorize:()=>{}})};
  }
  if(path==="/v1/admin/users/account-email"){
    const reviewer=await authenticatedUser(request,env);
    requireAdmin(reviewer);
    return {email:await accountEmail(env,safeId(data.userId),data.kind,{authorize:()=>{},confirmLegacy:data.confirmLegacyRecipient===true})};
  }
  if (path === "/v1/public/student-opportunities" || path.startsWith("/v1/admin/student-opportunities/")) {
    const publicListing = path === "/v1/public/student-opportunities";
    const user = publicListing ? null : await authenticatedUser(request, env);
    return studentOpportunityRoute({
      action: publicListing ? "public" : path.slice("/v1/admin/student-opportunities/".length),
      data, user, list: (collection, limit, cursor) => listDocuments(env, collection, limit, cursor),
      transaction: fn => runTransaction(env, fn)
    });
  }
  if(path === "/v1/auth/sign-in") return recordTrafficSignIn(request,env);
  if (path === "/v1/catalog/courses") {
    // This endpoint is public and already permits a 120-second browser cache.
    // Avoid fetching up to 500 Firestore documents for every uncached request
    // arriving at the same warm Worker isolate. Do not cache authenticated
    // data or failures; the cache is scoped to the Firebase project.
    const cacheKey = clean(env.FIREBASE_PROJECT_ID);
    const now = Date.now();
    let cached = publicCourseCatalogCache.get(cacheKey);
    if (!cached || cached.until <= now) {
      publicCourseCatalogCache.delete(cacheKey);
      const page = await listDocuments(env, "courses", 500);
      const courses = page.documents.filter(courseIsCatalogueReady).map(publicCourseMetadata)
        .sort((a, b) => Number(b.featured === true) - Number(a.featured === true) || clean(a.title).localeCompare(clean(b.title)));
      cached = { until: Date.now() + 60000, data: { courses, truncated: page.truncated } };
      publicCourseCatalogCache.set(cacheKey, cached);
    }
    return json(cached.data, 200, {
      "cache-control": "public, max-age=120, s-maxage=300",
      "x-content-type-options": "nosniff"
    });
  }
  if (path === "/v1/media/tv") {
    const revision = await getDocument(env, "publicMediaSettings/revision");
    const cached = await readPublicMedia({project:clean(env.FIREBASE_PROJECT_ID),kind:"tv",revision:clean(revision?.revision)||"initial",origin:new URL(request.url).origin,edge:globalThis.caches?.default,load:()=>publicTvBundle(env)});
    return json(cached.data, 200, {
      "cache-control": "no-cache, must-revalidate",
      "x-content-type-options": "nosniff"
    });
  }
  if (path === "/v1/media/audio") {
    const revision = await getDocument(env, "publicMediaSettings/revision");
    const cached = await readPublicMedia({project:clean(env.FIREBASE_PROJECT_ID),kind:"audio",revision:clean(revision?.revision)||"initial",origin:new URL(request.url).origin,edge:globalThis.caches?.default,load:()=>publicAudioBundle(env)});
    return json(cached.data, 200, {
      "cache-control": "no-cache, must-revalidate",
      "x-content-type-options": "nosniff"
    });
  }
  if (path === "/v1/public/schools/resolve-code") {
    return { school: publicSchool(await schoolByCode(env, data.schoolCode)) };
  }
  if (path === "/v1/public/schools/register") {
    return registerSchoolApplication(env, data);
  }
  if (path === "/v1/onboarding/student-affiliation/list" || path === "/v1/onboarding/student-affiliation/review") {
    const reviewer = await authenticatedUser(request, env);
    requireRole(reviewer, ["school", "school_admin"]);
    const schoolId = safeId(reviewer.profile.schoolId, "school identifier");
    if (path.endsWith("/review")) {
      const targetId = safeId(data.userId, "student identifier");
      return runTransaction(env, tx => reviewStudentAffiliation({
        tx, reviewerId: reviewer.uid, targetId, decision: data.decision, digest: sha256Key
      }));
    }
    const page = await queryDocumentsByField(env, "users", "pendingAffiliationSchoolId", schoolId, 100);
    return { requests: page.documents.filter(row => row.role === "student" && isApprovedProfile(row) &&
      !row.schoolId && !row.schoolCode).map(row => ({
      userId: row.id, name: clean(row.fullName) || [row.firstName, row.lastName].filter(Boolean).join(" "),
      registrationNumber: row.pendingAffiliationRegistration
    })) };
  }
  if (path === "/v1/onboarding/student-affiliation") {
    const identity = await verifiedIdentity(request, env);
    if (typeof data?.schoolCode !== "string" || typeof data.registrationNumber !== "string") {
      throw Object.assign(new Error("Enter the school code and your student registration number."), { status: 400 });
    }
    const school = await schoolByCode(env, data.schoolCode);
    return requestStudentAffiliation({
      uid: identity.uid, school, registrationNumber: normalizedRegistrationNumber(data.registrationNumber),
      transaction: fn => runTransaction(env, fn), digest: sha256Key
    });
  }
  if (path.startsWith("/v1/parent-membership-pilot/")) {
    const identity=await verifiedIdentity(request,env);
    return parentMembershipPilotRoute({path,data,uid:identity.uid,env,transaction:fn=>runTransaction(env,fn),digest:sha256Key});
  }
  if (path === "/v1/onboarding/school-user") {
    return onboardSchoolUser(request, env, data);
  }
  if (path === "/v1/onboarding/school-admin") {
    return activateSchoolAdmin(request, env, data);
  }
  if (path === "/v1/public/certificates/verify") {
    const supplied = bounded(data.code || data.certificateId, 180, "Certificate identifier");
    if (!supplied) throw Object.assign(new Error("Enter a certificate identifier."), { status: 400 });
    let record = null;
    try {
      record = await getDocument(env, `publicCertificateVerifications/${safeId(supplied, "certificate identifier")}`);
    } catch (error) {
      if (error.status !== 400) throw error;
    }
    if (!record) {
      const page = await queryDocumentsByField(env, "publicCertificateVerifications", "certificateNumber", supplied, 5);
      record = page.documents[0] || null;
    }
    if (!record) return { record: null };
    let projection = publicCertificateProjection(record, record.id || supplied);
    const certificateNumber = clean(record.certificateNumber);
    if (certificateNumber && /^[A-Za-z0-9_-]{1,180}$/.test(certificateNumber)) {
      const canonical = await getDocument(env, `certificates/${certificateNumber}`);
      const provider = clean(canonical?.externalProvider || canonical?.provider || canonical?.issuer);
      const external = canonical && (
        Boolean(provider) ||
        normalized(canonical.type).startsWith("external") ||
        normalized(canonical.achievementType).includes("external")
      );
      if (external && provider) {
        projection = {
          ...projection,
          awardTitle: clean(canonical.courseTitle || canonical.title || projection.awardTitle),
          issuer: provider,
          provider,
          credentialType: clean(canonical.credentialType || canonical.certificateType || projection.credentialType),
          achievementType: clean(canonical.achievementType || projection.achievementType || "external credential verified by SpeakOut"),
          verifiedBy: clean(canonical.verifiedBy || "SpeakOut Mental Health Outreach"),
          externalProvider: true
        };
      }
    }
    return { record: projection };
  }

  if (path.startsWith("/v1/talent/")) {
    const user = await authenticatedUser(request, env);
    return talentRoute({
      action:path.slice("/v1/talent/".length), data, user, get:doc => getDocument(env,doc),
      deliveryEnabled:env.SPEAKOUT_TALENT_ENABLED === "true" && env.SPEAKOUT_EXAMS_ENABLED === "true",
      list:(collection,limit,cursor) => listDocuments(env,collection,limit,cursor),
      schoolStaff:schoolId => queryDocumentsByField(env,"users","schoolId",schoolId,100),
      transaction:fn => runTransaction(env,fn), digest:sha256Key, normalizeRegistration:normalizedRegistrationNumber
    });
  }
  if (path.startsWith("/v1/exams/")) {
    const action = path.slice("/v1/exams/".length);
    if (!["context", "children", "entry", "report-card", "save-notice-settings", "banks", "import-bank", "list", "create", "approve", "rotate-key", "cancel",
      "monitor", "start", "resume", "save", "submit", "collect", "theory", "grade", "approve-result",
      "release-result", "result"].includes(action)) {
      throw Object.assign(new Error("Exam endpoint not found."), {status:404});
    }
    const user = await authenticatedUser(request, env);
    return examsRoute({
      action, data, user, get:doc => getDocument(env, doc),
      list:(collection, limit, cursor) => listDocuments(env, collection, limit, cursor),
      parentLinks:parentId => queryDocumentsByField(env, "parentStudentLinks", "parentId", parentId, 100),
      transaction:fn => runTransaction(env, fn), digest:sha256Key, academyAnswerIndex:answerIndex, normalizeRegistration:normalizedRegistrationNumber,
      talentEnabled:env.SPEAKOUT_TALENT_ENABLED === "true"
    });
  }

  let user = await authenticatedUser(request, env);
  // Same canonical approval guard as all protected routes; no dashboard queries.
  if (path === "/v1/auth/approval-check") return {approved:true,role:clean(user.profile.role)};
  if (path.startsWith("/v1/academic-summary-pilot/")) {
    const privateHeaders={"cache-control":"private, no-store"};
    if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging"||env.COMMUNITY_ACADEMIC_SYNTHETIC_PILOT!=="true")return json({error:"Synthetic preview unavailable."},503,privateHeaders);
    try {
      const pilotUser=await authenticatedUser(request,env);
      const result=await academicSummaryPilotRoute({path,data,user:pilotUser,env,transaction:fn=>runTransaction(env,fn),digest:sha256Key});
      return json(result,200,privateHeaders);
    } catch(error) {
      const capacity=error.firestoreStatus==="RESOURCE_EXHAUSTED"||error.providerFailure?.status==="RESOURCE_EXHAUSTED";
      const status=capacity?429:[400,403,404,409,503].includes(error.status)?error.status:503;
      return json({error:status===429?"Database capacity temporarily unavailable.":status===400?"Invalid preview request.":"Synthetic preview unavailable or not assigned."},status,{...privateHeaders,...(capacity?{"retry-after":"300"}:{})});
    }
  }
  if (path.startsWith("/v1/community-progression/")) return communityProgressionRoute({path,data,user,env,transaction:fn=>runTransaction(env,fn),digest:sha256Key,normalizeRegistration:normalizedRegistrationNumber,listApplications:cursor=>listDocuments(env,"communityAcademic/v1/structuredApplications",25,cursor)});
  if (path.startsWith("/v1/community-enrolment/")) return communityEnrolmentRoute({path,data,user,env,transaction:fn=>runTransaction(env,fn),digest:sha256Key});
  if (path.startsWith("/v1/programme-materials/")) {
    return programmeMaterialsRoute({path, data, user, env, getDocument, queryDocumentsByField, transactionalSet, runTransaction, sha1Hex, sha1Base64Url});
  }
  if (path.startsWith("/v1/programme-reports/")) {
    return programmeReportsRoute({path, data, user, env, getDocument, queryDocumentsByField, runTransaction});
  }
  if (["/v1/mindcheck/status", "/v1/mindcheck/token", "/v1/admin/mindcheck/access"].includes(path)) {
    const origin=request.headers.get('origin');
    if(!['https://speakoutmentalhealth.org','https://www.speakoutmentalhealth.org','https://speakout-portal-staging.web.app'].includes(origin))throw Object.assign(Error('Portal origin required.'),{status:403});
    return pilotRoute({path,data,user,env,get:p=>getDocument(env,p),transaction:fn=>runTransaction(env,fn)});
  }

  if (path.startsWith("/v1/institutional-fund-pilot/")) {
    const privateHeaders={"cache-control":"private, no-store"};
    if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging"||env.INSTITUTIONAL_FINANCE_SYNTHETIC_PILOT!=="true")return json({error:"Synthetic preview unavailable."},503,privateHeaders);
    try {
      const result=await institutionalFundPilotRoute({path,data,user,env,transaction:fn=>runTransaction(env,fn)});
      return json(result,200,privateHeaders);
    } catch(error) {
      const capacity=error.firestoreStatus==="RESOURCE_EXHAUSTED"||error.providerFailure?.status==="RESOURCE_EXHAUSTED";
      const status=capacity?429:[400,403,404,409,503].includes(error.status)?error.status:503;
      return json({error:status===429?"Database capacity temporarily unavailable.":status===400?"Invalid preview request.":"Synthetic preview unavailable or not assigned."},status,{...privateHeaders,...(capacity?{"retry-after":"300"}:{})});
    }
  }
  if (path === "/v1/admin/support/school/start") {
    if (!isSuperAdminUser(user)) {
      throw Object.assign(new Error("Super Admin access required."), { status: 403 });
    }
    const schoolId = safeId(data.schoolId, "school identifier");
    const school = await getDocument(env, "schools/" + schoolId);
    if (!school) throw Object.assign(new Error("School not found."), { status: 404 });
    const now = new Date().toISOString();
    const auditId = safeId("support_" + crypto.randomUUID(), "support audit identifier");
    await transactionalSet(env, "adminAuditLogs/" + auditId, {
      action: "school_support_started",
      actorUid: user.uid,
      actorEmail: clean(user.email || user.profile.email),
      actorRole: "super_admin",
      schoolId: school.id,
      schoolCode: clean(school.schoolCode),
      schoolName: clean(school.schoolName || school.name),
      createdAt: now
    });
    const expiresAt = new Date(Date.now() + SUPPORT_SESSION_MS).toISOString();
    await transactionalSet(env, "adminSupportSessions/" + safeId(user.uid, "support actor identifier"), {
      actorUid: user.uid,
      schoolId: school.id,
      active: true,
      startedAt: now,
      expiresAt,
      auditId
    });
    return { ok: true, school: publicSchool(school), auditId, expiresAt };
  }

  if (path === "/v1/admin/support/school/end") {
    if (!isSuperAdminUser(user)) {
      throw Object.assign(new Error("Super Admin access required."), { status: 403 });
    }
    const schoolId = safeId(data.schoolId || data.__supportSchoolId, "school identifier");
    const school = await getDocument(env, "schools/" + schoolId);
    const now = new Date().toISOString();
    // Revoke first, so an audit-write failure cannot leave support access active.
    const sessionPath = "adminSupportSessions/" + safeId(user.uid, "support actor identifier");
    await runTransaction(env, async tx => {
      const session = await tx.get(sessionPath);
      if (session && session.schoolId !== schoolId) {
        throw Object.assign(new Error("The active support session belongs to another school."), { status: 409 });
      }
      tx.set(sessionPath, {
        actorUid: user.uid, schoolId, active: false, endedAt: now, expiresAt: now
      });
    });
    const auditId = safeId("support_" + crypto.randomUUID(), "support audit identifier");
    await transactionalSet(env, "adminAuditLogs/" + auditId, {
      action: "school_support_ended",
      actorUid: user.uid,
      actorEmail: clean(user.email || user.profile.email),
      actorRole: "super_admin",
      schoolId,
      schoolCode: clean(school?.schoolCode),
      schoolName: clean(school?.schoolName || school?.name),
      createdAt: now
    });
    return { ok: true, schoolId, auditId };
  }

  user = await applySuperAdminSchoolContext(env, user, data);
  // Approval alerts never grant a review decision or expose personal source records.
  if (path.startsWith("/v1/admin/approval-alerts/")) {
    return approvalAlertsRoute({
      user,action:path.slice("/v1/admin/approval-alerts/".length),data,env,
      get:documentPath=>getDocument(env,documentPath),
      transaction:operation=>runTransaction(env,operation),
      query:structuredQuery=>approvalAlertIdentifiers(env,structuredQuery),
      retain:promise=>ctx?.waitUntil(promise.catch(()=>{}))
    });
  }


  if (path === "/v1/admin/volunteers/coordinators/list") return volunteerCoordinatorList(env,user);
  if (path === "/v1/admin/volunteers/coordinators/save") return volunteerCoordinatorSave(env,user,data);
  if (path === "/v1/admin/volunteers/ai/suggest") return volunteerGeminiDraft(env,user,data);
  if (path === "/v1/admin/volunteers/ai/draft") return volunteerDraftStatus(env,user,data);
  if (path === "/v1/admin/volunteers/ai/approve") return volunteerApproveAI(env,user,data);
  if (path === "/v1/admin/volunteers/ai/pause") return volunteerPauseAI(env,user,data);
  if (path === "/v1/admin/volunteers/ai/revise") return volunteerRejectAI(env,user,data);
  if (path === "/v1/admin/traffic/summary") return adminTrafficReport(env,user,data);

  if (path === "/v1/admin/schools/status") return updateSchoolStatus(request, env, user, data);
  if (path === "/v1/admin/schools/delete") return deleteSchoolPermanently(env, user, data);
  if (path === "/v1/admin/on-the-move/send-email") return sendOnTheMoveEmail(env, user, data);
  if (path === "/v1/admin/courses/publish-rich") return publishRichInternalCourse(env, user, data.course);
  const courseSpecificLearningPaths = new Set([
    "/v1/learning/enroll",
    "/v1/learning/state",
    "/v1/learning/lessons/complete",
    "/v1/learning/assessments/get",
    "/v1/learning/assessments/submit"
  ]);
  const courseId = courseSpecificLearningPaths.has(path) ? safeId(data.courseId, "course identifier") : clean(data.courseId);

  if (path === "/v1/admin/media/evidence") {
    requireAdmin(user);
    const recordId = safeId(data.recordId, "record identifier");
    const record = await getDocument(env, `externalLearningRecords/${recordId}`);
    if (!record) throw Object.assign(new Error("Evidence record not found."), { status: 404 });
    return authenticatedEvidenceResponse(env, record);
  }

  if (path === "/v1/external-learning/status") {
    const requestedCourseId = safeId(data.courseId, "course identifier");
    const page = await queryDocumentsByField(env, "externalLearningRecords", "userId", user.uid);
    const records = page.documents.filter(item => item.courseId === requestedCourseId)
      .sort((a, b) => String(b.updatedAt || b.submittedAt || b.startedAt || "").localeCompare(String(a.updatedAt || a.submittedAt || a.startedAt || "")));
    return { record: records[0] ? publicExternalLearningRecord(records[0]) : null };
  }

  if (path === "/v1/external-learning/start") {
    const requestedCourseId = safeId(data.courseId, "course identifier");
    const course = await externalCourseForTracking(env, requestedCourseId);
    if (!course) throw Object.assign(new Error("This external course is not available for tracking."), { status: 409 });
    const recordId = safeId(`${user.uid}_${requestedCourseId}`, "record identifier");
    return runTransaction(env, async tx => {
      const existing = await tx.get(`externalLearningRecords/${recordId}`);
      if (existing) return { ok: true, created: false, record: publicExternalLearningRecord({ id: recordId, ...existing }) };
      const now = new Date().toISOString();
      const provider = bounded(course.provider || "External Provider", 160, "Provider");
      const record = {
        userId: user.uid,
        userEmail: user.email || clean(user.profile.email),
        learnerName: humanName(user.profile),
        learnerRole: clean(user.profile.role) || "user",
        schoolId: clean(user.profile.schoolId),
        schoolCode: clean(user.profile.schoolCode),
        courseId: requestedCourseId,
        courseTitle: bounded(course.title || "External course", 240, "Course title"),
        courseCategory: bounded(course.category, 120, "Course category"),
        courseType: "external",
        provider,
        providerCourseUrl: optionalHttpsUrl(course.externalUrl || course.courseUrl || course.providerCourseUrl || course.providerUrl || course.url, "Provider course URL"),
        certificateIssuer: bounded(course.certificate?.issuer || course.certificateIssuer || provider, 160, "Certificate issuer"),
        status: "started",
        verificationStatus: "not_submitted",
        startedAt: now,
        createdAt: now,
        updatedAt: now
      };
      tx.set(`externalLearningRecords/${recordId}`, record);
      return { ok: true, created: true, record: publicExternalLearningRecord({ id: recordId, ...record }) };
    });
  }

  if (path === "/v1/external-learning/submit") {
    const requestedCourseId = safeId(data.courseId, "course identifier");
    const course = await externalCourseForTracking(env, requestedCourseId);
    if (!course) {
      throw Object.assign(new Error("This external course is not available for submission."), { status: 409 });
    }
    const completionDate = bounded(data.completionDate, 10, "Completion date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(completionDate) || completionDate > new Date().toISOString().slice(0, 10)) {
      throw Object.assign(new Error("Enter a valid completion date that is not in the future."), { status: 400 });
    }
    const certificateNumber = bounded(data.certificateNumber, 120, "Certificate number");
    const learnerNote = bounded(data.learnerNote, 1200, "Learner note");
    const verificationUrl = optionalHttpsUrl(data.verificationUrl, "Verification URL");
    const uploaded = await uploadPrivateEvidence(env, user, evidenceFile(data));
    const recordId = safeId(`${user.uid}_${requestedCourseId}`, "record identifier");
    try {
      return await runTransaction(env, async tx => {
        const existing = await tx.get(`externalLearningRecords/${recordId}`);
        if (existing && !["started", "rejected", "resubmission_required"].includes(normalized(existing.status))) {
          throw Object.assign(new Error("This submission is already awaiting review or has been approved."), { status: 409 });
        }
        const now = new Date().toISOString();
        const provider = bounded(course.provider || "External Provider", 160, "Provider");
        const record = {
          ...(existing || {}), userId: user.uid, userEmail: user.email || clean(user.profile.email),
          learnerName: humanName(user.profile),
          learnerRole: clean(user.profile.role) || "user", schoolId: clean(user.profile.schoolId), schoolCode: clean(user.profile.schoolCode),
          courseId: requestedCourseId, courseTitle: bounded(course.title || "External course", 240, "Course title"),
          courseCategory: bounded(course.category, 120, "Course category"), courseType: "external", provider,
          providerCourseUrl: optionalHttpsUrl(course.externalUrl || course.courseUrl || course.providerCourseUrl || course.providerUrl || course.url, "Provider course URL"),
          certificateIssuer: bounded(course.certificate?.issuer || course.certificateIssuer || provider, 160, "Certificate issuer"),
          completionDate, certificateNumber, verificationUrl, learnerNote,
          proofType: uploaded.storage === "r2" ? "private-r2-image" : "cloudinary-authenticated-image",
          evidenceAssetId: uploaded.assetId, evidencePublicId: uploaded.publicId, evidenceVersion: uploaded.version,
          evidenceFormat: uploaded.format, evidenceResourceType: uploaded.resourceType, evidenceStorage: uploaded.storage,
          status: "pending_review", verificationStatus: "pending", submittedBy: user.uid, submittedAt: now,
          createdAt: existing?.createdAt || now, updatedAt: now,
          resubmissionCount: ["rejected", "resubmission_required"].includes(normalized(existing?.status))
            ? Number(existing?.resubmissionCount || 0) + 1
            : Number(existing?.resubmissionCount || 0),
          reviewerFeedback: "", reviewedBy: "", reviewedAt: null
        };
        tx.set(`externalLearningRecords/${recordId}`, record);
        return { ok: true, record: { id: recordId, ...record } };
      });
    } catch (error) {
      await removePrivateEvidence(env, uploaded);
      throw error;
    }
  }


  if (path === "/v1/academic-results/school/list") {
    return schoolAcademicResults(env, user);
  }

  if (path === "/v1/academic-results/policy") {
    return updateAcademicResultPolicy(env, user, data);
  }

  if (path === "/v1/academic-results/upload") {
    return uploadAcademicResult(env, user, data);
  }

  if (path === "/v1/academic-results/fee-clearance") {
    return updateAcademicResultFeeClearance(env, user, data);
  }

  if (path === "/v1/academic-results/publication") {
    return updateAcademicResultPublication(env, user, data);
  }

  if (path === "/v1/academic-results/pin/generate") {
    return generateAcademicResultPinForSchool(env, user, data);
  }

  if (path === "/v1/academic-results/pin/revoke") {
    return revokeAcademicResultPin(env, user, data);
  }

  if (path === "/v1/academic-results/parent/list") {
    return parentAcademicResults(env, user);
  }

  if (path === "/v1/academic-results/parent/unlock") {
    return unlockAcademicResultForParent(env, user, data);
  }

  if (path === "/v1/academic-results/download") {
    return downloadAcademicResult(env, user, data);
  }

  if (path === "/v1/roles/school/roster/list") {
    return schoolRosterList(env, user);
  }

  if (path === "/v1/roles/school/roster/import") {
    return importSchoolRoster(env, user, data);
  }

  if (path === "/v1/roles/parent-links/find-student") {
    requireRole(user, ["parent"]);
    const term = clean(data.search);
    if (!term || term.length > 180) {
      throw Object.assign(new Error("Enter the student's exact Student ID or email address."), { status: 400 });
    }

    let matches = [];
    const byStudentId = await queryDocumentsByField(env, "users", "studentId", term, 10);
    matches = byStudentId.documents.filter(item => normalized(item.role) === "student");

    if (!matches.length && looksLikeEmail(term)) {
      const byEmail = await queryDocumentsByField(env, "users", "email", normalized(term), 10);
      matches = byEmail.documents.filter(item => normalized(item.role) === "student");
    }

    const student = matches.find(item =>
      normalized(item.status) === "approved" &&
      sameSchool(user.profile, item)
    );

    if (!student) {
      throw Object.assign(new Error("No approved student in your verified school matched that Student ID or email."), { status: 404 });
    }

    return { student: publicSubject(student) };
  }

  if (path === "/v1/roles/parent-links/request") {
    requireRole(user, ["parent"]);
    const studentId = safeId(data.studentId, "student identifier");
    const relationship = bounded(data.relationship || "Guardian", 80, "Relationship");
    const note = bounded(data.note, 500, "Request note");
    const student = await getDocument(env, "users/" + studentId);

    if (!student || normalized(student.role) !== "student" || normalized(student.status) !== "approved") {
      throw Object.assign(new Error("This student account is not available for parent linking."), { status: 404 });
    }
    if (!sameSchool(user.profile, student)) {
      throw Object.assign(new Error("The parent and student must belong to the same verified school."), { status: 403 });
    }

    const linkId = await sha256Key(user.uid + ":" + studentId);
    const now = new Date().toISOString();

    return runTransaction(env, async tx => {
      const existing = await tx.get("parentStudentLinks/" + linkId);
      if (existing && !["rejected", "cancelled"].includes(normalized(existing.status))) {
        throw Object.assign(new Error("A parent-link request already exists for this student."), { status: 409 });
      }

      const record = {
        ...(existing || {}),
        parentId: user.uid,
        parentName: humanName(user.profile),
        parentEmail: clean(user.email || user.profile.email),
        studentId,
        studentName: humanName(student),
        studentCode: clean(student.studentId),
        studentClass: clean(student.classLevel || student.occupation),
        studentSchoolName: clean(student.schoolName || student.schoolCode),
        relationship,
        note,
        schoolId: clean(student.schoolId),
        schoolCode: clean(student.schoolCode),
        status: "pending",
        approvalRequired: true,
        approvedAt: null,
        reviewedAt: null,
        reviewedBy: "",
        reviewSource: "",
        createdAt: existing?.createdAt || now,
        updatedAt: now
      };

      tx.set("parentStudentLinks/" + linkId, record);
      return { ok: true, link: { id: linkId, ...record } };
    });
  }

  if (path === "/v1/roles/parent-links/status") {
    const linkId = safeId(data.linkId, "parent link identifier");
    const nextStatus = normalized(data.status);
    if (!["approved", "rejected", "cancelled", "pending"].includes(nextStatus)) {
      throw Object.assign(new Error("Invalid parent-link status."), { status: 400 });
    }

    return runTransaction(env, async tx => {
      const link = await tx.get("parentStudentLinks/" + linkId);
      if (!link) throw Object.assign(new Error("Parent-child link not found."), { status: 404 });

      const role = normalized(user.profile.role);
      const schoolManager = ["school_admin", "school", "admin", "super_admin"].includes(role);
      const ownStudent = role === "student" && clean(link.studentId) === user.uid;
      const ownParent = role === "parent" && clean(link.parentId) === user.uid;

      if (ownParent && nextStatus !== "cancelled") {
        throw Object.assign(new Error("Parents can cancel their own request, but cannot approve a child link."), { status: 403 });
      }
      if (ownStudent && !["approved", "rejected"].includes(nextStatus)) {
        throw Object.assign(new Error("Students can approve or reject only their own parent-link requests."), { status: 403 });
      }
      if (schoolManager && !["admin", "super_admin"].includes(role) && !sameSchool(user.profile, link)) {
        throw Object.assign(new Error("You can manage only parent-child links in your school."), { status: 403 });
      }
      if (!schoolManager && !ownStudent && !ownParent) {
        throw Object.assign(new Error("This account cannot manage the requested parent-child link."), { status: 403 });
      }

      if(nextStatus==="approved") await requireLegacyParentApprovalAllowed({tx,env,parentId:link.parentId});
      const parent = await tx.get("users/" + safeId(link.parentId, "parent identifier"));
      const student = await tx.get("users/" + safeId(link.studentId, "student identifier"));
      if (!parent || normalized(parent.role) !== "parent") {
        throw Object.assign(new Error("The linked parent account is unavailable."), { status: 409 });
      }
      if (!student || normalized(student.role) !== "student") {
        throw Object.assign(new Error("The linked student account is unavailable."), { status: 409 });
      }
      if (nextStatus === "approved") {
        if (normalized(parent.status) !== "approved" || normalized(student.status) !== "approved") {
          throw Object.assign(new Error("Both the parent and student accounts must be school-approved before the child link can be activated."), { status: 409 });
        }
        if (clean(parent.schoolId) !== clean(student.schoolId) && clean(parent.schoolCode) !== clean(student.schoolCode)) {
          throw Object.assign(new Error("Parent and student must belong to the same verified school."), { status: 409 });
        }
      }

      const now = new Date().toISOString();
      tx.set("parentStudentLinks/" + linkId, {
        ...link,
        status: nextStatus,
        updatedAt: now,
        reviewedAt: now,
        reviewedBy: user.uid,
        reviewSource:
          ownStudent ? "student" :
          ownParent ? "parent" :
          "school"
      });

      return {
        ok: true,
        linkId,
        status: nextStatus,
        reviewSource:
          ownStudent ? "student" :
          ownParent ? "parent" :
          "school"
      };
    });
  }

  if (path === "/v1/admin/users/link-facilitator-school") {
    return linkFacilitatorSchool(env, user, data, { runTransaction, safeId });
  }

  if (path === "/v1/roles/overview") {
    return roleOverview(env, user, clean(data.subjectId));
  }

  if (path === "/v1/roles/school/users/status") {
    requireRole(user, ["school_admin", "school", "admin", "super_admin"]);
    const targetUserId = safeId(data.userId, "user identifier");
    const status = normalized(data.status);
    if (!["approved", "pending_school_approval", "rejected", "suspended"].includes(status)) {
      throw Object.assign(new Error("Invalid account status."), { status: 400 });
    }
    const decision = await runTransaction(env, async tx => {
      const target = await tx.get(`users/${targetUserId}`);
      if (!target) throw Object.assign(new Error("User account not found."), { status: 404 });
      if (!["admin", "super_admin"].includes(normalized(user.profile.role)) && !sameSchool(user.profile, target)) {
        throw Object.assign(new Error("You can update only users in your school."), { status: 403 });
      }
      if (!["student", "teacher", "parent"].includes(normalized(target.role))) {
        throw Object.assign(new Error("This account role cannot be managed here."), { status: 403 });
      }
      const now = new Date().toISOString();
      if(status==="approved"&&normalized(target.role)==="parent") await requireLegacyParentApprovalAllowed({tx,env,parentId:targetUserId});
      const verificationStatus =
        status === "approved" ? "verified" :
        status === "rejected" ? "rejected" :
        status === "suspended" ? "suspended" : "pending";
      tx.set(`users/${targetUserId}`, {
        ...target,
        status,
        approved: status === "approved",
        schoolVerificationStatus: verificationStatus,
        updatedAt: now,
        reviewedAt: now,
        reviewedBy: user.uid
      });
      if (normalized(target.role) === "student") {
        const registrationNumber = normalizedRegistrationNumber(target.registrationNumber || target.admissionNumber);
        const schoolId = clean(target.schoolId);
        if (registrationNumber && schoolId) {
          const lockId = await sha256Key(`${schoolId}:${registrationNumber}`);
          const lock = await tx.get(`schoolStudentRegistrations/${lockId}`);
          const rosterStudent = await tx.get(`schoolStudentRoster/${lockId}`);
          if (rosterStudent?.source === "community_managed" || rosterStudent?.managedLearner) throw Object.assign(new Error("This registration requires a community learner identity review."), {status:409});
          if (status === "rejected") {
            if (lock) tx.delete(`schoolStudentRegistrations/${lockId}`);
            if (rosterStudent) {
              tx.set(`schoolStudentRoster/${lockId}`, {
                ...rosterStudent,
                linkedUserId: "",
                linkedUserStatus: "",
                status: "pre_enrolled",
                lastRejectedClaimUserId: targetUserId,
                reviewedAt: now,
                reviewedBy: user.uid,
                updatedAt: now
              });
            }
          } else {
            tx.set(`schoolStudentRegistrations/${lockId}`, {
              ...(lock || {}),
              userId: targetUserId,
              schoolId,
              schoolCode: clean(target.schoolCode),
              registrationNumber,
              status: verificationStatus,
              reviewedAt: now,
              reviewedBy: user.uid,
              updatedAt: now
            });
            if (rosterStudent) {
              tx.set(`schoolStudentRoster/${lockId}`, {
                ...rosterStudent,
                linkedUserId: targetUserId,
                linkedUserStatus: status,
                status:
                  status === "approved" ? "active" :
                  status === "suspended" ? "suspended" :
                  "claim_pending",
                reviewedAt: now,
                reviewedBy: user.uid,
                updatedAt: now
              });
            }
          }
        }
      }
      if (normalized(target.role) === "teacher") {
        const staffId = normalizedRegistrationNumber(target.staffId);
        const schoolId = clean(target.schoolId);
        if (staffId && schoolId) {
          const lockId = await sha256Key(`${schoolId}:${staffId}`);
          const lock = await tx.get(`schoolStaffRegistrations/${lockId}`);
          if (status === "rejected") {
            if (lock) tx.delete(`schoolStaffRegistrations/${lockId}`);
          } else {
            tx.set(`schoolStaffRegistrations/${lockId}`, {
              ...(lock || {}),
              userId: targetUserId,
              schoolId,
              schoolCode: clean(target.schoolCode),
              staffId,
              status: verificationStatus,
              reviewedAt: now,
              reviewedBy: user.uid,
              updatedAt: now
            });
          }
        }
      }
      return { ok: true, userId: targetUserId, status, schoolVerificationStatus: verificationStatus };
    });
    if(status==="approved") decision.email=await accountEmail(env,targetUserId,"approved",{
      authorize:profile=>{
        if(!["admin","super_admin"].includes(normalized(user.profile.role))&&!sameSchool(user.profile,profile))
          throw Object.assign(Error("School account scope changed."),{status:403});
      }
    }).catch(()=>({status:"unavailable"}));
    return decision;
  }

  if (path === "/v1/credentials/list") {
    const page = await queryDocumentsByField(env, "externalCredentials", "userId", user.uid);
    const records = page.documents
      .map(record => publicExternalCredentialRecord(record))
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    return { records, truncated: page.truncated };
  }

  if (path === "/v1/credentials/submit") {
    if (data.attested !== true) throw Object.assign(new Error("Confirm that the credential belongs to you and the information is accurate."), { status: 400 });
    const title = bounded(data.title, 240, "Credential title");
    const issuer = bounded(data.issuer, 180, "Issuer");
    const credentialType = normalized(data.credentialType || "completion-certificate");
    if (!title || !issuer || !EXTERNAL_CREDENTIAL_TYPES.has(credentialType)) {
      throw Object.assign(new Error("Enter a valid credential title, issuer and credential type."), { status: 400 });
    }
    const credentialNumber = bounded(data.credentialNumber, 120, "Credential number");
    const issueDate = bounded(data.issueDate, 10, "Issue date");
    if (issueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate) || issueDate > new Date().toISOString().slice(0, 10))) {
      throw Object.assign(new Error("Enter a valid issue date that is not in the future."), { status: 400 });
    }
    const verificationUrl = optionalHttpsUrl(data.verificationUrl, "Verification URL");
    const evidenceUrl = optionalHttpsUrl(data.evidenceUrl, "Evidence URL");
    const notes = bounded(data.notes, 1200, "Reviewer note");
    if (!credentialNumber && !verificationUrl && !evidenceUrl) {
      throw Object.assign(new Error("Add a credential number, public provider verification URL or provider-hosted evidence URL."), { status: 400 });
    }
    const recipientName = humanName(user.profile);
    if (recipientName === "Learner" || isPlaceholderLearnerName(recipientName)) {
      throw Object.assign(new Error("Complete your real first and last name in your profile before submitting a credential."), { status: 409 });
    }
    const draft = { title, issuer, credentialType, credentialNumber, issueDate, verificationUrl, evidenceUrl };
    const fingerprint = await credentialFingerprint(user.uid, draft);
    const recordId = safeId(`${user.uid}_${fingerprint.slice(0, 24)}`, "credential identifier");
    const externalLearning = await queryDocumentsByField(env, "externalLearningRecords", "userId", user.uid);
    const trackedDuplicate = externalLearning.documents.find(item =>
      ["approved","verified","pending_review","pending","submitted"].includes(normalized(item.status || item.verificationStatus)) &&
      sameCredentialEvidence(draft, {
        issuer: item.certificateIssuer || item.provider,
        title: item.courseTitle,
        credentialNumber: item.certificateNumber,
        verificationUrl: item.verificationUrl,
        issueDate: item.completionDate
      })
    );
    if (trackedDuplicate) {
      throw Object.assign(new Error("This credential already matches a tracked external learning record. Use that pathway instead of submitting it again."), { status: 409 });
    }
    return runTransaction(env, async tx => {
      const existing = await tx.get(`externalCredentials/${recordId}`);
      if (existing && ["verified","pending","pending_review","submitted"].includes(externalCredentialStatus(existing))) {
        return { ok: true, created: false, record: publicExternalCredentialRecord({ id: recordId, ...existing }) };
      }
      const now = new Date().toISOString();
      const record = {
        ...(existing || {}),
        userId: user.uid,
        recipientName,
        recipientEmail: user.email || clean(user.profile.email),
        title,
        issuer,
        credentialType,
        credentialNumber,
        issueDate,
        verificationUrl,
        evidenceUrl,
        notes,
        attested: true,
        status: "pending_review",
        verifiedCredentialType: "",
        certificateId: "",
        linkedCertificateId: "",
        reviewNote: "",
        reviewedBy: "",
        reviewedAt: null,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        resubmissionCount: ["rejected","resubmission_required"].includes(normalized(existing?.status))
          ? Number(existing?.resubmissionCount || 0) + 1
          : Number(existing?.resubmissionCount || 0)
      };
      tx.set(`externalCredentials/${recordId}`, record);
      return { ok: true, created: !existing, record: publicExternalCredentialRecord({ id: recordId, ...record }) };
    });
  }

  if (path === "/v1/admin/credentials/list") {
    requireAdmin(user);
    const page = await queryAllDocuments(env, "externalCredentials");
    const records = page.documents
      .map(record => publicExternalCredentialRecord(record, true))
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    return { records, truncated: page.truncated };
  }

  if (path === "/v1/admin/credentials/review") {
    requireAdmin(user);
    const recordId = safeId(data.recordId, "credential identifier");
    const decision = normalized(data.decision);
    if (!["verified","rejected","resubmission_required"].includes(decision)) {
      throw Object.assign(new Error("Invalid credential review decision."), { status: 400 });
    }
    const existingRecord = await getDocument(env, `externalCredentials/${recordId}`);
    if (!existingRecord) throw Object.assign(new Error("Credential submission not found."), { status: 404 });
    if (!["pending","pending_review","submitted"].includes(normalized(existingRecord.status))) {
      throw Object.assign(new Error("This credential is not awaiting review."), { status: 409 });
    }

    let duplicateCertificate = null;
    if (decision === "verified") {
      const certificatePage = await queryDocumentsByField(env, "certificates", "userId", safeId(existingRecord.userId, "learner identifier"));
      duplicateCertificate = certificatePage.documents.find(item => sameCredentialEvidence(existingRecord, {
        issuer: item.externalProvider || item.provider || item.issuer,
        title: item.courseTitle || item.title,
        credentialNumber: item.credentialNumber || item.certificateNumber,
        verificationUrl: item.verificationUrl,
        issueDate: item.issueDate || item.completionDate
      })) || null;
    }

    return runTransaction(env, async tx => {
      const record = await tx.get(`externalCredentials/${recordId}`);
      if (!record) throw Object.assign(new Error("Credential submission not found."), { status: 404 });
      if (!["pending","pending_review","submitted"].includes(normalized(record.status))) {
        throw Object.assign(new Error("This credential is not awaiting review."), { status: 409 });
      }
      const now = new Date().toISOString();
      let certificateId = clean(record.certificateId || record.linkedCertificateId);
      let certificate = null;
      if (decision === "verified") {
        if (duplicateCertificate) {
          certificateId = duplicateCertificate.id;
          certificate = { id: duplicateCertificate.id, verificationCode: duplicateCertificate.verificationCode || "" };
        } else {
          certificateId = `credential_${recordId}`;
          const currentCertificate = await tx.get(`certificates/${certificateId}`);
          if (!currentCertificate) {
            const verificationCode = await deterministicVerificationCode(`credential:${certificateId}`);
            const provider = clean(record.issuer || "External Provider");
            const certificateRecord = {
              id: certificateId,
              userId: safeId(record.userId, "learner identifier"),
              recipientId: safeId(record.userId, "learner identifier"),
              recipientName: clean(record.recipientName) || "Learner",
              recipientEmail: clean(record.recipientEmail),
              courseTitle: clean(record.title) || "External credential",
              title: clean(record.title) || "External credential",
              externalProvider: provider,
              provider,
              issuer: provider,
              sourceCredentialId: recordId,
              credentialType: clean(record.credentialType || "credential"),
              type: "external-credential-verification",
              status: "active",
              credentialNumber: clean(record.credentialNumber),
              verificationUrl: clean(record.verificationUrl),
              verificationCode,
              issueDate: clean(record.issueDate) || now.slice(0, 10),
              verifiedBy: "SpeakOut Mental Health Outreach",
              achievementType: "external credential verified by SpeakOut",
              createdAt: now
            };
            tx.set(`certificates/${certificateId}`, certificateRecord);
            tx.set(`publicCertificateVerifications/${verificationCode}`, {
              recipientName: certificateRecord.recipientName,
              awardTitle: certificateRecord.courseTitle,
              issuer: provider,
              provider,
              issueDate: certificateRecord.issueDate,
              status: certificateRecord.status,
              certificateNumber: certificateId,
              credentialType: certificateRecord.credentialType,
              achievementType: certificateRecord.achievementType,
              verifiedBy: certificateRecord.verifiedBy,
              externalProvider: true
            });
            certificate = { id: certificateId, verificationCode };
          } else {
            certificate = { id: certificateId, verificationCode: currentCertificate.verificationCode || "" };
          }
        }
      }
      tx.set(`externalCredentials/${recordId}`, {
        ...record,
        status: decision,
        verifiedCredentialType: decision === "verified" ? clean(record.credentialType) : "",
        certificateId: decision === "verified" ? certificateId : clean(record.certificateId),
        linkedCertificateId: decision === "verified" && duplicateCertificate ? duplicateCertificate.id : clean(record.linkedCertificateId),
        duplicateOf: decision === "verified" && duplicateCertificate ? duplicateCertificate.id : "",
        duplicateSource: decision === "verified" && duplicateCertificate ? "certificate" : "",
        reviewNote: bounded(data.note, 1200, "Review note"),
        reviewedBy: user.uid,
        reviewedAt: now,
        updatedAt: now
      });
      return { ok: true, decision, certificate };
    });
  }

  if (path === "/v1/learning/dashboard") {
    const [progressPage, certificatesPage, externalPage, credentialPage] = await Promise.all([
      queryDocumentsByField(env, "userProgress", "userId", user.uid),
      queryDocumentsByField(env, "certificates", "userId", user.uid),
      queryDocumentsByField(env, "externalLearningRecords", "userId", user.uid),
      queryDocumentsByField(env, "externalCredentials", "userId", user.uid)
    ]);
    return {
      progress: progressPage.documents,
      certificates: certificatesPage.documents,
      externalLearning: externalPage.documents.map(publicExternalLearningRecord),
      externalCredentials: credentialPage.documents.map(record => publicExternalCredentialRecord(record)),
      truncated: progressPage.truncated || certificatesPage.truncated || externalPage.truncated || credentialPage.truncated
    };
  }

  if (path === "/v1/learning/enroll") {
    return runTransaction(env, async tx => {
      const ctx = await learningContext(env, user, courseId, tx.get);
      if (ctx.enrolled) return { created: false, progress: publicProgress(ctx.progress, ctx.course) };
      const now = new Date().toISOString();
      const progress = publicProgress({ ...ctx.progress, enrolledAt: now, updatedAt: now }, ctx.course);
      tx.set(ctx.progressPath, progress);
      return { created: true, progress };
    });
  }

  if (path === "/v1/learning/state") {
    const ctx = await learningContext(env, user, courseId);
    requireEnrollment(ctx);
    return { progress: publicProgress(ctx.progress, ctx.course) };
  }

  if (path === "/v1/learning/lessons/complete") {
    return runTransaction(env, async tx => {
      const ctx = await learningContext(env, user, courseId, tx.get);
      requireEnrollment(ctx);
      const target = clean(data.lessonId);
      let found;
      ctx.modules.forEach((module, mi) => lessonsOf(module).forEach((lesson, li) => {
        if (lessonId(courseId, mi, lesson, li) === target) found = { mi, li };
      }));
      if (!found) throw Object.assign(new Error("Lesson not found."), { status: 404 });
      if (!previousModulesComplete(courseId, ctx.modules, found.mi, ctx.progress)) throw Object.assign(new Error("Complete the previous module first."), { status: 409 });
      if (found.li > 0) {
        const prior = lessonId(courseId, found.mi, ctx.modules[found.mi].lessons[found.li - 1], found.li - 1);
        if (!(ctx.progress.completedLessons || []).includes(prior)) throw Object.assign(new Error("Complete the previous lesson first."), { status: 409 });
      }
      const completed = [...new Set([...(ctx.progress.completedLessons || []), target])];
      const updated = publicProgress({ ...ctx.progress, completedLessons: completed, updatedAt: new Date().toISOString() }, ctx.course);
      tx.set(ctx.progressPath, updated);
      return { progress: updated };
    });
  }

  if (path === "/v1/learning/assessments/get" || path === "/v1/learning/assessments/submit") {
    const type = normalized(data.type);
    const mi = Number(data.moduleIndex);
    if (path.endsWith("/get")) {
      const ctx = await assessmentContext(env, user, courseId, type, mi);
      return { assessment: safeAssessment(ctx.assessment) };
    }
    return runTransaction(env, async tx => {
      const ctx = await assessmentContext(env, user, courseId, type, mi, tx.get);
      const answers = Array.isArray(data.answers) ? data.answers : [];
      const questions = ctx.assessment.questions || [];
      if (!questions.length || answers.length !== questions.length) throw Object.assign(new Error("Answer every question."), { status: 400 });
      let correct = 0;
      questions.forEach((question, index) => {
        const key = answerIndex(question);
        if (key === null) throw Object.assign(new Error("Assessment configuration error."), { status: 500 });
        if (Number(answers[index]) === key) correct++;
      });
      const score = Math.round(correct / questions.length * 100);
      const passMark = Number(ctx.assessment.passMark || 70);
      const passed = score >= passMark;
      const now = new Date().toISOString();
      const updated = { ...ctx.progress, passedModuleQuizzes: { ...(ctx.progress.passedModuleQuizzes || {}) }, moduleQuizScores: { ...(ctx.progress.moduleQuizScores || {}) }, updatedAt: now };
      let certificate = null;
      if (type === "module") {
        updated.moduleQuizScores[String(mi)] = Math.max(Number(updated.moduleQuizScores[String(mi)] || 0), score);
        if (passed) updated.passedModuleQuizzes[String(mi)] = true;
      } else {
        updated.finalAssessmentScore = Math.max(Number(updated.finalAssessmentScore || 0), score);
        if (passed) {
          updated.finalAssessmentPassed = true;
          updated.status = "completed";
          const id = `${user.uid}_${courseId}`;
          const existing = await tx.get(`certificates/${id}`);
          if (!existing) {
            const verificationCode = await deterministicVerificationCode(`course:${id}`);
            const recipientName = humanName(user.profile);
            if (recipientName === "Learner" || isPlaceholderLearnerName(recipientName)) {
              throw Object.assign(new Error("Complete your real first and last name in your profile before a certificate can be issued."), { status: 409 });
            }
            const record = { id, userId: user.uid, recipientId: user.uid, recipientName, recipientEmail: user.email || clean(user.profile.email), recipientEmailNormalized: normalized(user.email || user.profile.email), courseId, courseTitle: ctx.course.title || "Course", type: "course", status: "active", finalScore: score, verificationCode, issueDate: now.slice(0, 10), createdAt: now };
            tx.set(`certificates/${id}`, record);
            tx.set(`publicCertificateVerifications/${verificationCode}`, { recipientName: record.recipientName, awardTitle: record.courseTitle, issuer: "SpeakOut Mental Health Outreach", issueDate: record.issueDate, status: record.status, certificateNumber: id });
            certificate = { id, verificationCode };
          } else certificate = { id, verificationCode: existing.verificationCode };
          updated.certificateId = id;
        }
      }
      const finalProgress = publicProgress(updated, ctx.course);
      tx.set(ctx.progressPath, finalProgress);
      return { score, passMark, passed, progress: finalProgress, certificate };
    });
  }

  if (path === "/v1/admin/certificates/repair-names") {
    requireRole(user, ["admin", "super_admin"]);
    const certificatesPage = await listDocuments(env, "certificates");
    let repaired = 0, skipped = 0;
    for (const certificate of certificatesPage.documents) {
      const ownerId = clean(certificate.userId || certificate.recipientId || certificate.learnerId);
      if (!ownerId) { skipped++; continue; }
      const profile = await getDocument(env, `users/${safeId(ownerId, "learner identifier")}`);
      const name = profile ? humanName(profile) : "Learner";
      const storedName = clean(certificate.recipientName);
      if (!profile || name === "Learner" || isPlaceholderLearnerName(name)) { skipped++; continue; }
      if (storedName && !isPlaceholderLearnerName(storedName) && storedName !== name) { skipped++; continue; }
      if (storedName !== name) {
        await transactionalSet(env, `certificates/${certificate.id}`, { ...certificate, recipientName: name, recipientId: ownerId, nameRepairedAt: new Date().toISOString() });
        const code = clean(certificate.verificationCode);
        if (code) {
          const projection = await getDocument(env, `publicCertificateVerifications/${code}`);
          if (projection) await transactionalSet(env, `publicCertificateVerifications/${code}`, { ...projection, recipientName: name, nameRepairedAt: new Date().toISOString() });
        }
        repaired++;
      }
    }
    return { ok: true, scanned: certificatesPage.documents.length, repaired, skipped, truncated: certificatesPage.truncated };
  }

  if (path === "/v1/admin/assessments/migrate") {
    requireAdmin(user);
    if (data.dryRun !== true) throw Object.assign(new Error("Only dry-run migration inventory is enabled."), { status: 409 });
    const [coursesPage, assessmentsPage, certificatesPage, projectionsPage, evidencePage] = await Promise.all([
      listDocuments(env, "courses"),
      listDocuments(env, "courseAssessments"),
      listDocuments(env, "certificates"),
      listDocuments(env, "publicCertificateVerifications"),
      listDocuments(env, "externalLearningRecords")
    ]);
    const assessmentIds = new Set(assessmentsPage.documents.map(item => item.id));
    let embeddedModuleAssessments = 0;
    let embeddedFinalAssessments = 0;
    let missingSecureAssessments = 0;
    for (const course of coursesPage.documents) {
      modulesOf(course).forEach((module, mi) => {
        if (!module.quiz) return;
        embeddedModuleAssessments++;
        if (!assessmentIds.has(assessmentId(course.id, "module", mi))) missingSecureAssessments++;
      });
      if (course.finalAssessment || course.finalQuiz) {
        embeddedFinalAssessments++;
        if (!assessmentIds.has(assessmentId(course.id, "final", 0))) missingSecureAssessments++;
      }
    }
    const certificateCodes = new Map();
    let certificatesMissingCode = 0;
    let duplicateVerificationCodes = 0;
    let missingPublicProjections = 0;
    const projectionIds = new Set(projectionsPage.documents.map(item => item.id));
    for (const certificate of certificatesPage.documents) {
      const code = clean(certificate.verificationCode);
      if (!code) certificatesMissingCode++;
      else {
        certificateCodes.set(code, (certificateCodes.get(code) || 0) + 1);
        if (!projectionIds.has(code)) missingPublicProjections++;
      }
    }
    certificateCodes.forEach(count => { if (count > 1) duplicateVerificationCodes += count - 1; });
    const orphanPublicProjections = projectionsPage.documents.filter(item => !certificateCodes.has(item.id)).length;
    const evidenceMetadataIncomplete = evidencePage.documents.filter(item => {
      const hasLegacyEvidence = Boolean(item.proofData || item.proofUrl || item.evidenceUrl || item.secureUrl);
      const hasAnySecureMetadata = Boolean(item.evidenceAssetId || item.evidencePublicId || item.evidenceVersion || item.evidenceFormat || item.evidenceResourceType);
      const hasCompleteSecureMetadata = Boolean(item.evidenceAssetId && item.evidencePublicId && item.evidenceVersion && item.evidenceFormat && item.evidenceResourceType);
      return hasLegacyEvidence || (hasAnySecureMetadata && !hasCompleteSecureMetadata);
    }).length;
    return {
      dryRun: true,
      generatedAt: new Date().toISOString(),
      writesPerformed: 0,
      assessments: {
        coursesScanned: coursesPage.documents.length,
        secureAssessments: assessmentsPage.documents.length,
        embeddedModuleAssessments,
        embeddedFinalAssessments,
        missingSecureAssessments
      },
      certificates: {
        certificatesScanned: certificatesPage.documents.length,
        publicProjections: projectionsPage.documents.length,
        certificatesMissingCode,
        duplicateVerificationCodes,
        missingPublicProjections,
        orphanPublicProjections
      },
      evidence: { recordsScanned: evidencePage.documents.length, evidenceMetadataIncomplete },
      truncated: [coursesPage, assessmentsPage, certificatesPage, projectionsPage, evidencePage].some(page => page.truncated),
      safeToMigrate: missingSecureAssessments === 0 && certificatesMissingCode === 0 && duplicateVerificationCodes === 0 && evidenceMetadataIncomplete === 0,
      message: "Inventory only. No data was changed. Back up Firestore and review every reported exception before enabling a migration write path."
    };
  }

  if (path === "/v1/admin/book-submissions/review") {
    requireAdmin(user);
    const submissionId = safeId(data.submissionId, "submission identifier");
    const decision = normalized(data.decision);
    if (!submissionId || !["approved", "rejected"].includes(decision)) throw Object.assign(new Error("Invalid review request."), { status: 400 });
    return runTransaction(env, async tx => {
      const submission = await tx.get(`bookSubmissions/${submissionId}`);
      if (!submission) throw Object.assign(new Error("Submission not found."), { status: 404 });
      if (normalized(submission.status) !== "pending") throw Object.assign(new Error("This submission has already been reviewed."), { status: 409 });
      const now = new Date().toISOString();
      tx.set(`bookSubmissions/${submissionId}`, { ...submission, status: decision, reviewerFeedback: clean(data.note), reviewedBy: user.uid, reviewedAt: now, updatedAt: now });
      let bookId = null;
      if (decision === "approved") {
        bookId = safeId(clean(submission.bookId) || `submitted-${submissionId}`, "book identifier");
        tx.set(`books/${bookId}`, {
          title: submission.title || "Untitled resource", author: submission.authorName || "Independent contributor",
          category: submission.category || "general", audience: submission.audience || ["general"],
          shortDescription: submission.shortDescription || "", description: submission.description || "",
          coverUrl: submission.coverUrl || "", accessType: submission.accessType || "free",
          price: Number(submission.price || 0), currency: submission.currency || "₦",
          purchasePlatform: submission.purchasePlatform || "", purchaseUrl: submission.purchaseUrl || "",
          status: "active", source: "approved-submission", sourceSubmissionId: submissionId,
          createdAt: now, updatedAt: now
        });
      }
      return { ok: true, decision, bookId };
    });
  }

  if (path === "/v1/admin/external-learning/list") {
    requireAdmin(user);
    const page = await queryAllDocuments(env, "externalLearningRecords");
    const records = page.documents
      .filter(record => normalized(record.status) !== "started")
      .map(({ proofData, proofUrl, evidenceUrl, secureUrl, ...record }) => record)
      .sort((a, b) => String(b.updatedAt || b.submittedAt || "").localeCompare(String(a.updatedAt || a.submittedAt || "")));
    return { records, truncated: page.truncated };
  }

  if (path === "/v1/admin/external-learning/review") {
    requireAdmin(user);
    const recordId = safeId(data.recordId, "record identifier");
    const decision = normalized(data.decision);
    if (!recordId || !["approved", "rejected", "resubmission_required"].includes(decision)) throw Object.assign(new Error("Invalid review request."), { status: 400 });
    return runTransaction(env, async tx => {
      const record = await tx.get(`externalLearningRecords/${recordId}`);
      if (!record) throw Object.assign(new Error("Submission not found."), { status: 404 });
      if (!["pending_review", "pending", "submitted"].includes(normalized(record.status))) throw Object.assign(new Error("This submission is not awaiting review."), { status: 409 });
      if (decision === "approved") evidenceDescriptor(record);
      const now = new Date().toISOString();
      const recordCourseId = safeId(record.courseId, "course identifier");
      const recordUserId = safeId(record.userId, "user identifier");
      const externalCertificateId = decision === "approved" ? `external_${recordUserId}_${recordCourseId}` : clean(record.certificateId);
      tx.set(`externalLearningRecords/${recordId}`, {
        ...record,
        status: decision,
        verificationStatus: decision === "approved" ? "verified" : decision,
        certificateId: externalCertificateId,
        reviewerFeedback: clean(data.note),
        reviewedBy: user.uid,
        reviewedAt: now,
        updatedAt: now
      });
      let certificate = null;
      if (decision === "approved") {
        const id = externalCertificateId;
        const existing = await tx.get(`certificates/${id}`);
        if (!existing) {
          const verificationCode = await deterministicVerificationCode(`external:${id}`);
          const provider = record.provider || "External Provider";
          const certificateRecord = { id, userId: recordUserId, recipientName: record.learnerName || "Learner", courseId: recordCourseId, courseTitle: record.courseTitle || "External course", externalProvider: provider, provider, issuer: provider, sourceRecordId: recordId, type: "external-completion", status: "active", verificationCode, issueDate: now.slice(0, 10), verifiedBy: "SpeakOut Mental Health Outreach", achievementType: "externally-completed course verified by SpeakOut", createdAt: now };
          tx.set(`certificates/${id}`, certificateRecord);
          tx.set(`publicCertificateVerifications/${verificationCode}`, { recipientName: certificateRecord.recipientName, awardTitle: certificateRecord.courseTitle, issuer: provider, provider, issueDate: certificateRecord.issueDate, status: certificateRecord.status, certificateNumber: id, achievementType: certificateRecord.achievementType, verifiedBy: certificateRecord.verifiedBy, externalProvider: true });
          certificate = { id, verificationCode };
        } else certificate = { id, verificationCode: existing.verificationCode };
      }
      return { ok: true, decision, certificate };
    });
  }

  if (path === "/v1/admin/tv-curator/list") {
    requireAdmin(user);
    return curatorState(env);
  }

  if (path === "/v1/admin/tv-curator/source/save") {
    requireAdmin(user);
    return saveCuratorSource(env, user, data);
  }

  if (path === "/v1/admin/tv-curator/source/delete") {
    requireAdmin(user);
    const sourceId = safeId(data.id, "curator source identifier");
    return runTransaction(env, async tx => {
      const existing = await tx.get("tvCuratorSources/" + sourceId);
      if (!existing) throw Object.assign(new Error("Curator source not found."), { status: 404 });
      tx.delete("tvCuratorSources/" + sourceId);
      return { ok: true, id: sourceId };
    });
  }

  if (path === "/v1/admin/tv-curator/discovery/save") {
    requireAdmin(user);
    return saveCuratorDiscovery(env, user, data);
  }

  if (path === "/v1/admin/tv-curator/discovery/delete") {
    requireAdmin(user);
    const discoveryId = safeId(data.id, "discovery rule identifier");
    return runTransaction(env, async tx => {
      const existing = await tx.get("tvCuratorDiscoveries/" + discoveryId);
      if (!existing) throw Object.assign(new Error("YouTube discovery rule not found."), { status: 404 });
      tx.delete("tvCuratorDiscoveries/" + discoveryId);
      return { ok: true, id: discoveryId };
    });
  }

  if (path === "/v1/admin/tv-curator/discovery/sync") {
    requireAdmin(user);
    const discoveryId = clean(data.id) ? safeId(data.id, "discovery rule identifier") : "";
    const cursor = Math.max(0, Number(data.cursor) || 0);
    return syncAllCuratorDiscoveries(env, user.uid, discoveryId, cursor, { bootstrap: cursor === 0 });
  }

  if (path === "/v1/admin/tv-curator/sync") {
    requireAdmin(user);
    const sourceId = clean(data.id) ? safeId(data.id, "curator source identifier") : "";
    const cursor = Math.max(0, Number(data.cursor) || 0);
    return syncAllCuratorSources(env, user.uid, sourceId, cursor);
  }

  if (path === "/v1/admin/tv-curator/review") {
    requireAdmin(user);
    return reviewCuratorCandidate(env, user, data);
  }

  if (path === "/v1/admin/content/upsert") {
    requireAdmin(user);
    const collectionName = cmsCollection(data.collection);
    const record = cmsRecord(collectionName, data.record);
    const recordId = data.id ? safeId(data.id, "content identifier") : `cms-${crypto.randomUUID()}`;
    return runTransaction(env, async tx => {
      const existing = await tx.get(`${collectionName}/${recordId}`);
      const now = new Date().toISOString();
      const curatorSourceFields = collectionName === "tvEpisodes" && existing?.sourceType === "youtube-curated" ? {
        sourceType: existing.sourceType,
        sourceChannelTitle: existing.sourceChannelTitle,
        sourceChannelId: existing.sourceChannelId,
        sourceVideoId: existing.sourceVideoId,
        sourceUrl: existing.sourceUrl,
        sourceAttribution: existing.sourceAttribution,
        sourceTitle: existing.sourceTitle,
        sourceDescription: existing.sourceDescription,
        sourceThumbnailUrl: existing.sourceThumbnailUrl,
        youtubeMetadataRefreshedAt: existing.youtubeMetadataRefreshedAt,
        curatorManagedMetadata: false,
        curatedBySpeakOut: existing.curatedBySpeakOut === true
      } : {};
      tx.set(`${collectionName}/${recordId}`, {
        ...curatorSourceFields,
        ...record,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        updatedBy: user.uid
      });
      return { ok: true, id: recordId };
    });
  }

  if (path === "/v1/admin/content/status") {
    requireAdmin(user);
    const collectionName = cmsCollection(data.collection);
    const recordId = safeId(data.id, "content identifier");
    const status = normalized(data.status);
    if (!["active", "published", "draft", "hidden"].includes(status)) {
      throw Object.assign(new Error("Invalid content status."), { status: 400 });
    }
    return runTransaction(env, async tx => {
      const existing = await tx.get(`${collectionName}/${recordId}`);
      if (!existing) throw Object.assign(new Error("Content record not found."), { status: 404 });
      if (collectionName === "tvShows" && ["active", "published"].includes(status)) validatePublicTvShow(existing);
      const validated = ["tvEpisodes", "newsEvents"].includes(collectionName) && ["active", "published"].includes(status)
        ? cmsRecord(collectionName, { ...existing, status })
        : null;
      tx.set(`${collectionName}/${recordId}`, {
        ...existing,
        ...(validated || {}),
        status,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid
      });
      return { ok: true, id: recordId, status };
    });
  }

  if (path === "/v1/admin/content/delete") {
    requireAdmin(user);
    const collectionName = cmsCollection(data.collection);
    const recordId = safeId(data.id, "content identifier");
    return runTransaction(env, async tx => {
      const existing = await tx.get(`${collectionName}/${recordId}`);
      if (!existing) throw Object.assign(new Error("Content record not found."), { status: 404 });
      tx.delete(`${collectionName}/${recordId}`);
      return { ok: true, id: recordId };
    });
  }

  if (path.startsWith("/v1/admin/")) {
    throw Object.assign(new Error("This privileged endpoint is not enabled until its Phase 1 audit implementation is complete."), { status: 501 });
  }

  throw Object.assign(new Error("Endpoint not found."), { status: 404 });
}

export default {
  async scheduled(controller, env, ctx) {
    if(controller.cron===LIVE_AUTOMATION_CRON){ctx.waitUntil(runLiveQueue(env).catch(()=>console.error("Live automation temporarily unavailable.")));return;}
    if(controller.cron===APPROVAL_ALERT_CHECK_CRON){
      ctx.waitUntil(runApprovalAlertDigest({
        env,get:path=>getDocument(env,path),query:structuredQuery=>approvalAlertIdentifiers(env,structuredQuery),
        transaction:operation=>runTransaction(env,operation),send:message=>sendAccountEmail(env,message)
      }).catch(()=>console.error("Approval alert digest temporarily unavailable.")));
      return;
    }

    // No automated discovery or source ingestion. Manual editorial tools remain available.
    // Retain only daily privacy retention and essential stored YouTube metadata maintenance.
    ctx.waitUntil(cleanupTrafficLogins(env).catch(()=>console.error("Traffic retention cleanup unavailable.")));
    ctx.waitUntil(refreshStoredYouTubeMetadata(env, "maintenance-cron", METADATA_REFRESH_BATCH_SIZE)
      .catch(()=>console.error("TV metadata maintenance unavailable.")));
  },
  async fetch(request, env, ctx) {
    const headers = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const path = new URL(request.url).pathname;
    if(path.startsWith("/v1/live-automation"))Object.assign(headers,{"cache-control":"private, no-store","referrer-policy":"no-referrer"});
    if(path==="/v1/student-workspace/page"||path==="/v1/academy-workspace/page"||path==="/v1/academy-workspace/native")Object.assign(headers,{"cache-control":"private, no-store"});
    if(path==="/v1/library/native")Object.assign(headers,{"cache-control":"private, no-store"});
    if(path==="/v1/school-commercial")Object.assign(headers,{"cache-control":"private, no-store, no-cache, max-age=0, must-revalidate","pragma":"no-cache","expires":"0","vary":"Authorization, Origin"});
    if(path==="/v1/learning/dashboard")Object.assign(headers,{"cache-control":"private, no-store"});
    if(path.startsWith("/v1/admin/approval-alerts/"))Object.assign(headers,{"cache-control":"private, no-store, max-age=0","pragma":"no-cache","vary":"Authorization, Origin"});
    if(path==="/v1/mindcheck/community-status")Object.assign(headers,{"cache-control":"private, no-store"});
    if(path.startsWith("/v1/community-progression/"))Object.assign(headers,{"cache-control":"private, no-store"});
    if (path.startsWith("/v1/parent-membership-pilot/") || path.startsWith("/v1/community-enrolment/") || path.startsWith("/v1/bookstore/") || path.startsWith("/v1/student-volunteering/") || path === "/v1/public/assessment-availability" || path === "/v1/public/student-opportunities" || path.startsWith("/v1/admin/student-opportunities/") || path.startsWith("/v1/talent/") || path.startsWith("/v1/exams/") || path.startsWith("/v1/onboarding/student-affiliation") || [ "/v1/mindcheck/status", "/v1/mindcheck/token", "/v1/admin/mindcheck/access", "/v1/admin/traffic/summary", "/v1/auth/sign-in", "/v1/auth/approval-check", "/v1/onboarding/account-email", "/v1/admin/users/account-email", "/v1/roles/school/users/status"].includes(path)) Object.assign(headers, { "cache-control": "private, no-store" });
    if(path==="/v1/community/news"){
      Object.assign(headers,{"cache-control":"no-store","x-content-type-options":"nosniff"});
      if(!isCommunityNewsRequest(request))return json({error:"Only an anonymous GET without parameters is supported."},request.method==="GET"?400:405,headers);
      if(request.headers.has("origin")&&!headers["access-control-allow-origin"])return json({error:"Origin not allowed."},403,headers);
      try{
        const rows=await firestoreRequest(env,`${databaseUrl(env)}/documents:runQuery`,{method:"POST",body:JSON.stringify({structuredQuery:communityNewsQuery()})});
        return json(communityNewsProjection(rows,env.FIREBASE_PROJECT_ID),200,headers);
      }catch(error){
        const limited=error.firestoreStatus==="RESOURCE_EXHAUSTED"||error.providerFailure?.status==="RESOURCE_EXHAUSTED";
        return json({error:"Community news temporarily unavailable."},limited?429:503,limited?{...headers,"retry-after":"300"}:headers);
      }
    }
    const publicGetPaths = new Set(["/v1/public/assessment-availability","/v1/catalog/courses","/v1/media/tv","/v1/media/audio"]);
    const isPublicGet = request.method === "GET" && publicGetPaths.has(path);
    if (request.method !== "POST" && !isPublicGet) return json({ error: "Method not allowed." }, 405, headers);
    const origin = request.headers.get("origin") || "";
    if (origin && !headers["access-control-allow-origin"]) return json({ error: "Origin not allowed." }, 403);
    try {
      if (path === "/v1/public/assessment-availability" && request.method === "GET") {
        const exams = env.SPEAKOUT_EXAMS_ENABLED === "true";
        return json({examsEnabled:exams,talentEnabled:exams && env.SPEAKOUT_TALENT_ENABLED === "true"},200,headers);
      }
      if (path.startsWith("/v1/exams/") && env.SPEAKOUT_EXAMS_ENABLED !== "true") {
        return json({error:"SpeakOut Exams is not available on this deployment."}, 503, headers);
      }
      if (path.startsWith("/v1/talent/") && !isTalentSetupAction(path.slice("/v1/talent/".length)) &&
          (env.SPEAKOUT_TALENT_ENABLED !== "true" || env.SPEAKOUT_EXAMS_ENABLED !== "true")) {
        return json({error:"Talent Discovery is not available on this deployment."},503,headers);
      }
      if (path === "/v1/bookstore/test/paystack-webhook") {
        requireBookstorePilot(env);
        const result=await signedBookstoreWebhook({request,env,get:path=>getDocument(env,path),
          transaction:fn=>runTransaction(env,fn),provider:makePaystackTestClient(env.BOOKSTORE_PAYSTACK_SECRET)});
        return json(result,200,headers);
      }
      if(path==="/v1/live-automation/unsubscribe"){
        if(env.FIREBASE_PROJECT_ID!=="speaakout-portal")return json({ok:false},503,headers);
        const url=new URL(request.url),type=request.headers.get("content-type")||"";
        let token="";
        if(type.includes("application/json"))token=(await request.json()).token;
        else if(type.includes("application/x-www-form-urlencoded")||type.includes("multipart/form-data")){
          const form=await request.formData();if(form.get("List-Unsubscribe")==="One-Click")token=url.searchParams.get("t");
        }
        const result=await unsubscribeLive({env,token,transaction:op=>runTransaction(env,op)});
        return json(result,result.ok?200:400,headers);
      }
      const type = request.headers.get("content-type") || "";
      let data = {};
      if (type.includes("application/json")) data = await request.json();
      else if (type.includes("multipart/form-data")) {
        const form = await request.formData();
        data = Object.fromEntries(form.entries());
      }
      const result = await route(request, env, path, data, ctx);
      if (result instanceof Response) {
        const responseHeaders = new Headers(result.headers);
        Object.entries(headers).forEach(([key, value]) => responseHeaders.set(key, value));
        return new Response(result.body, { status: result.status, statusText: result.statusText, headers: responseHeaders });
      }
      return json(result, 200, headers);
    } catch (error) {
      // Firestore capacity errors can contain provider metadata and document paths.
      // Never expose raw upstream messages or force callers into high-frequency retries.
      if (error.firestoreStatus === "RESOURCE_EXHAUSTED" ||
          error.providerFailure?.status === "RESOURCE_EXHAUSTED") {
        console.warn("Firestore capacity unavailable", error.providerFailure || { status: "RESOURCE_EXHAUSTED" });
        return json(
          { error: "Database capacity temporarily unavailable. No change was confirmed; try again later.", code: "DATABASE_CAPACITY" },
          429,
          { ...headers, "retry-after": "300", "cache-control": "no-store" }
        );
      }
      if(path.startsWith("/v1/live-automation")){
        const status=error.liveAutomationError?error.status:[401,403].includes(error.status)?error.status:503;
        return json({error:error.liveAutomationError?error.message:"Live email service unavailable. No change confirmed."},status,headers);
      }
      if(path==="/v1/school-commercial"){
        const status=[400,401,403,404,409,429,503].includes(error.status)?error.status:503;
        return json({error:status>=500?"Commercial agreement service unavailable. No change confirmed; reload before retrying.":error.message},status,headers);
      }
      if(path.startsWith("/v1/admin/approval-alerts/")){
        const status=error.approvalAlertError?error.status:[401,403].includes(error.status)?error.status:503;
        return json({error:error.approvalAlertError?error.message:status===401?"Authentication required.":status===403?"Approved central super-admin access required.":"Approval alerts temporarily unavailable. No preference change was confirmed."},status,headers);
      }
      if(path==="/v1/mindcheck/community-status"){
        const status=[401,403,429].includes(error.status)?error.status:503;
        return json({error:status===401?"Authentication required.":status===403?"Approved account required.":"MindCheck status unavailable."},status,headers);
      }
      if(path==="/v1/library/native"){
        const status=[401,403,404,429].includes(error.status)?error.status:503;
        return json({error:status===401?"Authentication required.":status===403?"Approved access required.":"Library service unavailable."},status,headers);
      }
      if(path==="/v1/academy-workspace/page"||path==="/v1/academy-workspace/native"){
        const status=[401,403,404].includes(error.status)?error.status:503;
        return json({error:status===401?"Authentication required.":status===403?"Approved learning account required.":"Workspace unavailable."},status,headers);
      }
      if(path==="/v1/student-workspace/page"){
        const status=[401,403,404].includes(error.status)?error.status:503;
        return json({error:status===401?"Authentication required.":status===403?"Approved student account required.":"Workspace unavailable."},status,headers);
      }
      if (path.startsWith("/v1/talent/") || path.startsWith("/v1/exams/")) {
        if (error.firestoreStatus || !error.status || error.status >= 500) {
          return json({error:"The exam service is temporarily unavailable. Please try again."}, 503, headers);
        }
        return json({error:error.message}, error.status, headers);
      }
      if (path.startsWith("/v1/parent-membership-pilot/")) {
        const status=error.status || 500;
        return json({error:status>=500?"Parent membership pilot unavailable. No change confirmed.":error.message},status,headers);
      }
      if (path.startsWith("/v1/community-progression/")) {
        const status=[400,401,403,404,409,503].includes(error.status)?error.status:503;
        return json({error:status>=500?"Academic progression unavailable. No change confirmed.":error.message},status,headers);
      }
      if (path.startsWith("/v1/community-enrolment/")) {
        const status=error.status || 500;
        return json({error:status>=500?"Community enrolment unavailable. No change confirmed.":error.message},status,headers);
      }
      if (path.startsWith("/v1/bookstore/")) {
        const status = error.status || 500;
        return json({error: status >= 500 ? "Bookstore test service unavailable. Recover using your existing purchase reference." : error.message},status,headers);
      }
      console.error(error);
      return json({ error: error.message || "Request failed.", ...(error.providerFailure ? {providerFailure:error.providerFailure} : {}) }, error.status || 500, headers);
    }
  }
};
