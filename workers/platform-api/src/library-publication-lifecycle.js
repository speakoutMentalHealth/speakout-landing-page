import {
  projectPublicLibraryFreeContent,
  projectPublicLibraryListing
} from "./library-public-projection.js";

const DOCUMENT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const ACTOR_ID = /^[A-Za-z0-9][A-Za-z0-9_:-]{0,127}$/;
const ADMIN_ROLES = new Set(["admin", "super_admin"]);
const ACTION_REASONS = {
  publish: new Set(["initial_release", "revision_update"]),
  unpublish: new Set(["editorial", "rights", "privacy", "operations"])
};
const COMMAND_KEYS = new Set(["action", "bookId", "revisionId", "operationId", "expectedVersion", "reason"]);
// Conservative UTF-8 cap for the entire stored free artifact, with headroom
// for Firestore field, index and document-name overhead below its 1 MiB limit.
const MAX_CONTENT_BYTES = 800000;

function failure(code, status, message) {
  return Object.assign(new Error(message), { code, status });
}

function validId(value, pattern = DOCUMENT_ID) {
  return typeof value === "string" && pattern.test(value) && !/[\r\n]/.test(value);
}

function validVersion(value) {
  return Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
}

function validObject(value) {
  return !!value && typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function own(object, key) {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

function validateCommand(command) {
  if (!validObject(command) || Object.keys(command).some(key => !COMMAND_KEYS.has(key))) {
    throw failure("INVALID_COMMAND", 400, "Invalid publication command.");
  }
  const action = own(command, "action");
  const reasons = (action === "publish" || action === "unpublish") && ACTION_REASONS[action];
  if (!reasons || !reasons.has(own(command, "reason")) ||
      !validId(own(command, "bookId")) || !validId(own(command, "revisionId")) ||
      !validId(own(command, "operationId")) || !validVersion(own(command, "expectedVersion"))) {
    throw failure("INVALID_COMMAND", 400, "Invalid publication command.");
  }
  return { action, bookId: command.bookId, revisionId: command.revisionId,
    operationId: command.operationId, expectedVersion: command.expectedVersion, reason: command.reason };
}

function validatePointer(pointer, bookId) {
  if (!validObject(pointer) || pointer.bookId !== bookId || !validId(pointer.revisionId) ||
      !validVersion(pointer.version) || pointer.version === 0 ||
      !["free", "paid"].includes(pointer.accessType) ||
      !["published", "unpublished"].includes(pointer.status)) {
    throw failure("INVALID_PUBLICATION_STATE", 409, "Publication state requires review.");
  }
}

function result(event, replayed) {
  return { ok: true, operationId: event.operationId, bookId: event.bookId, revisionId: event.revisionId,
    appliedVersion: event.appliedVersion, appliedState: event.appliedState, replayed };
}

function validateReplay(event, input, actorUid) {
  const state = input.action === "publish" ? "published" : "unpublished";
  if (!validObject(event) || event.actorUid !== actorUid ||
      [...COMMAND_KEYS].some(key => event[key] !== input[key]) ||
      event.appliedVersion !== input.expectedVersion + 1 || event.appliedState !== state) {
    throw failure("OPERATION_ALREADY_USED", 409, "Publication operation identifier is already in use.");
  }
}

function validateReview(revision, review, input) {
  const author = revision?.authorUid;
  const accessType = revision?.metadata?.accessType;
  const matches = item => validObject(item) && item.bookId === input.bookId &&
    item.revisionId === input.revisionId && item.accessType === accessType;
  if (!validObject(revision) || !validObject(revision.metadata) ||
      revision.bookId !== input.bookId || revision.revisionId !== input.revisionId ||
      !validId(author, ACTOR_ID) || !["free", "paid"].includes(accessType) ||
      revision.status !== "approved" || !matches(review) ||
      review.editorialReviewed !== true || review.rightsReviewed !== true ||
      !validId(review.editorialReviewerUid, ACTOR_ID) || !validId(review.rightsReviewerUid, ACTOR_ID) ||
      review.editorialReviewerUid === author || review.rightsReviewerUid === author ||
      typeof revision.clinicalReviewRequired !== "boolean" ||
      revision.clinicalReviewRequired !== review.clinicalReviewRequired ||
      (review.clinicalReview === "approved"
        ? !validId(review.clinicalReviewerUid, ACTOR_ID) || review.clinicalReviewerUid === author
        : revision.clinicalReviewRequired || review.clinicalReview !== "not_required")) {
    throw failure("REVISION_NOT_APPROVED", 409, "This revision has not passed the required reviews.");
  }
}

// No route calls this factory. Integration must pass a verified authentication
// UID (never command data), a real read/write transaction, and server-owned URL
// allowlists. Editorial revisions and review decisions must be protected by a
// separate, trusted immutable workflow; a revision key cannot be reused for edits.
export function createLibraryPublicationLifecycle({ transact, policy = {}, now = () => new Date() } = {}) {
  if (typeof transact !== "function" || typeof now !== "function" || !validObject(policy)) {
    throw new TypeError("Trusted publication dependencies are required.");
  }
  const urlPolicy = Object.freeze({
    coverUrls: Object.freeze(Array.isArray(policy.coverUrls) ? [...policy.coverUrls] : []),
    sellerUrls: Object.freeze(Array.isArray(policy.sellerUrls) ? [...policy.sellerUrls] : []),
    sourceUrls: Object.freeze(Array.isArray(policy.sourceUrls) ? [...policy.sourceUrls] : [])
  });

  return async function applyLibraryPublication({ actorUid, command } = {}) {
    if (!validId(actorUid, ACTOR_ID)) throw failure("AUTH_REQUIRED", 401, "Authentication required.");
    const input = validateCommand(command);
    const { action, bookId, revisionId, operationId, expectedVersion, reason } = input;

    return transact(async tx => {
      // Recheck canonical staff approval in the same transaction as every write,
      // including audit replay. Request claims/profile objects are not accepted.
      const profile = await tx.get("users/" + actorUid);
      if (!validObject(profile) || profile.status !== "approved" || !ADMIN_ROLES.has(profile.role)) {
        throw failure("ADMIN_REQUIRED", 403, "Approved administrator access required.");
      }

      const eventPath = "libraryPublicationEvents/" + operationId;
      const prior = await tx.get(eventPath);
      if (prior !== null && prior !== undefined) {
        validateReplay(prior, input, actorUid);
        return result(prior, true);
      }

      const pointerPath = "libraryPublicationPointers/" + bookId;
      const pointer = await tx.get(pointerPath);
      if (pointer !== null && pointer !== undefined) validatePointer(pointer, bookId);
      const currentVersion = pointer?.version ?? 0;
      if (currentVersion !== expectedVersion || !validVersion(currentVersion + 1)) {
        throw failure("PUBLICATION_CONFLICT", 409, "Publication changed; refresh before trying again.");
      }
      const appliedVersion = currentVersion + 1;
      const appliedState = action === "publish" ? "published" : "unpublished";
      const oldState = pointer?.status ?? "never_published";
      const listingPath = "libraryPublicBooks/" + bookId;
      const contentPath = "libraryPublicContent/" + bookId;
      const revocationPath = pointerPath + "/revokedRevisions/" + revisionId;

      let accessType = pointer?.accessType;
      let listing = null;
      let free = null;

      if (action === "publish") {
        if (oldState === "published" && pointer.revisionId === revisionId) {
          throw failure("ALREADY_PUBLISHED", 409, "This revision is already published.");
        }
        if ((pointer && reason !== "revision_update") || (!pointer && reason !== "initial_release")) {
          throw failure("INVALID_TRANSITION", 409, "Publication reason does not match the current state.");
        }
        // A withdrawn revision cannot be released again; review a replacement revision.
        const revoked = await tx.get(revocationPath);
        if (revoked !== null && revoked !== undefined) {
          throw failure("REVISION_WITHDRAWN", 409, "Create and review a replacement revision.");
        }
        const bookPath = "libraryEditorial/" + bookId;
        const candidate = await tx.get(bookPath);
        if (!validObject(candidate) || candidate.bookId !== bookId || candidate.currentRevisionId !== revisionId) {
          throw failure("CANDIDATE_CHANGED", 409, "The approved revision is no longer the current candidate.");
        }
        const revision = await tx.get(bookPath + "/revisions/" + revisionId);
        const review = await tx.get(bookPath + "/reviews/" + revisionId);
        validateReview(revision, review, input);

        accessType = revision.metadata.accessType;
        const projectionInput = {
          bookId, revisionId, review, metadata: revision.metadata,
          publication: { bookId, revisionId, accessType, status: "published" },
          freeContent: accessType === "free" ? revision.freeContent : undefined
        };
        listing = projectPublicLibraryListing(projectionInput, urlPolicy);
        free = accessType === "free" ? projectPublicLibraryFreeContent(projectionInput) : null;
        const contentFits = free && new TextEncoder().encode(JSON.stringify(free)).byteLength <= MAX_CONTENT_BYTES;
        const hasArtifact = Object.hasOwn(revision, "freeContent");
        // An explicitly provided artifact must pass validation even when a
        // source is approved. Omit the field for an external-only release.
        if (!listing || (accessType === "free" && (hasArtifact ? !contentFits : !listing.sourceUrl)) ||
            (accessType === "paid" && (!listing.purchaseUrl || !listing.price || !listing.currency))) {
          throw failure("PUBLIC_PROJECTION_REJECTED", 409, "This revision is not ready for public reading or listing.");
        }
      } else if (oldState !== "published" || pointer.revisionId !== revisionId) {
        throw failure("INVALID_TRANSITION", 409, "Only the current published revision can be withdrawn.");
      }

      const timestamp = now();
      if (!(timestamp instanceof Date) || !Number.isFinite(timestamp.valueOf())) {
        throw new TypeError("Trusted publication time is invalid.");
      }
      const changedAt = timestamp.toISOString();
      const event = { operationId, action, bookId, revisionId, actorUid, reason,
        expectedVersion, appliedVersion, previousState: oldState, appliedState, changedAt };

      // Firestore transactions require all reads before these first writes.
      // Replace projections, never merge any existing fields. Delete stale free
      // content when replacing a free-text release with paid or external-only.
      tx.set(pointerPath, { bookId, revisionId, accessType, status: appliedState, version: appliedVersion, changedAt });
      if (listing) tx.set(listingPath, listing);
      else tx.delete(listingPath);
      if (free) tx.set(contentPath, free);
      else tx.delete(contentPath);
      if (action === "unpublish") {
        tx.set(revocationPath, { bookId, revisionId, operationId, changedAt });
      }
      tx.set(eventPath, event);
      return result(event, false);
    });
  };
}
