import { starterOpportunities } from "./student-opportunity-starter.js";

const collection = "studentOpportunities";
const categories = ["scholarship", "internship", "employment", "fellowship", "grant", "exchange", "education"];

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function requiredText(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max) fail(400, "Enter a valid " + label + ".");
  return value.trim();
}

function httpsUrl(value, label) {
  const input = requiredText(value, 600, label);
  let url;
  try { url = new URL(input); } catch { fail(400, "Enter a valid HTTPS " + label + "."); }
  if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) {
    fail(400, "Enter a valid HTTPS " + label + ".");
  }
  return url.href;
}

function deadlineTime(date, time = "") {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return NaN;
  // Legacy date-only listings retain their existing WAT end-of-day cutoff.
  if (time === "") return midnight + 23 * 60 * 60 * 1000;
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  return Date.parse(date + "T" + time + ":00+01:00");
}

function listing(data) {
  if (!categories.includes(data.category)) fail(400, "Choose an opportunity category.");
  const deadlineWAT = data.deadlineWAT ?? "";
  const deadlineAt = deadlineTime(data.deadline, deadlineWAT);
  if (!Number.isFinite(deadlineAt)) fail(400, "Choose a valid deadline.");
  return {
    title: requiredText(data.title, 120, "title"),
    organisation: requiredText(data.organisation, 120, "organisation"),
    category: data.category,
    eligibility: requiredText(data.eligibility, 1600, "eligibility description"),
    sourceUrl: httpsUrl(data.sourceUrl, "source link"),
    applicationUrl: httpsUrl(data.applicationUrl, "application link"),
    deadline: data.deadline,
    deadlineWAT,
    deadlineAt
  };
}

function publicListing(row) {
  const { id, title, organisation, category, eligibility, sourceUrl, applicationUrl, deadline, deadlineWAT = "", deadlineAt, verifiedAt } = row;
  return { id, title, organisation, category, eligibility, sourceUrl, applicationUrl, deadline, deadlineWAT, deadlineAt, verifiedAt };
}

export async function studentOpportunityRoute({ action, data, user, list, transaction, now = Date.now }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) fail(400, "Provide an opportunity request.");
  const isPublic = action === "public";
  if (!isPublic && !["admin", "super_admin"].includes(user?.profile?.role)) fail(403, "SpeakOut admin access is required.");
  if (isPublic || action === "list") {
    const cursor = typeof data.cursor === "string" && data.cursor.length <= 3000 ? data.cursor : "";
    const page = await list(collection, 30, cursor);
    const currentTime = now();
    const rows = isPublic ? page.documents.filter(row =>
      row.status === "published" && row.verifiedAt && currentTime < row.deadlineAt &&
      (!data.category || row.category === data.category)
    ).map(publicListing) : page.documents;
    return { listings: rows, nextCursor: page.nextCursor || "" };
  }
  if (action === "starter-preview") {
    return { listings: starterOpportunities.map(row => ({ id: row.id, ...listing(row) })).filter(row => now() < row.deadlineAt) };
  }
  if (action === "publish-starter") {
    if (data.confirmVerification !== true) fail(409, "Review the official provider information before publishing the starter batch.");
    // A stale admin tab must not publish candidates it never displayed or reviewed.
    // Only explicit reviewed IDs are accepted; publication fields remain server-owned.
    const ids = data.reviewedIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > starterOpportunities.length ||
        ids.some(id => typeof id !== "string") || new Set(ids).size !== ids.length ||
        ids.some(id => !starterOpportunities.some(row => row.id === id))) {
      fail(400, "Reload the starter preview and select the individually verified opportunities.");
    }
    const at = now();
    const selected = new Set(ids);
    const batch = starterOpportunities.filter(row => selected.has(row.id)).map(row => ({ id: row.id, ...listing(row) }));
    const page = await list(collection, 100, "");
    if (page.nextCursor) fail(409, "Catalogue contains more than 100 records; review possible duplicates individually before publishing.");
    const normal = value => String(value || "").trim().toLowerCase();
    const existing = page.documents;
    return transaction(async tx => {
      const [actor, ...prior] = await Promise.all([tx.get("users/" + user.uid), ...batch.map(row => tx.get(collection + "/" + row.id))]);
      if (actor?.status !== "approved" || !["admin", "super_admin"].includes(actor.role)) fail(403, "SpeakOut admin access is required.");
      const published = [], skipped = [];
      for (let i = 0; i < batch.length; i++) {
        const { id, ...fields } = batch[i];
        const duplicate = existing.some(row => normal(row.title) === normal(fields.title) || normal(row.applicationUrl) === normal(fields.applicationUrl));
        if (prior[i] || duplicate || at >= fields.deadlineAt) {
          skipped.push({ id, reason: at >= fields.deadlineAt ? "expired" : "existing" });
          continue;
        }
        const path = collection + "/" + id;
        tx.set(path, { ...fields, status: "published", verifiedAt: at, verifiedBy: user.uid, revision: 1, updatedAt: at, updatedBy: user.uid });
        tx.set(path + "/history/1", { action: "publish-starter", status: "published", actor: user.uid, at });
        published.push(id);
      }
      return { published, skipped };
    });
  }
  if (!["save", "publish", "withdraw"].includes(action)) fail(404, "Opportunity action not found.");

  const id = data.id || (action === "save" ? crypto.randomUUID() : "");
  if (typeof id !== "string" || !/^[a-z0-9-]{1,64}$/.test(id)) fail(400, "Choose a valid opportunity.");
  const path = collection + "/" + id;
  return transaction(async tx => {
    const [actor, old] = await Promise.all([tx.get("users/" + user.uid), tx.get(path)]);
    if (actor?.status !== "approved" || !["admin", "super_admin"].includes(actor.role)) fail(403, "SpeakOut admin access is required.");
    if ((old && old.revision !== data.revision) || (!old && data.id)) fail(409, "This listing changed. Reload it before editing.");
    if (!old && action !== "save") fail(404, "Opportunity not found.");
    const at = now();
    let next;
    if (action === "save") {
      next = { ...listing(data), status: "draft", verifiedAt: null, verifiedBy: null };
    } else if (action === "publish") {
      if (old.status !== "draft" || data.confirmVerification !== true) fail(409, "Verify the provider, deadline and links before publishing.");
      const fields = listing(old);
      if (at >= fields.deadlineAt) fail(409, "The application deadline has passed.");
      next = { ...fields, status: "published", verifiedAt: at, verifiedBy: user.uid };
    } else {
      if (old.status !== "published") fail(409, "Only published opportunities can be withdrawn.");
      next = { ...old, status: "withdrawn" };
    }
    const revision = (old?.revision || 0) + 1;
    tx.set(path, { ...next, revision, updatedAt: at, updatedBy: user.uid });
    tx.set(path + "/history/" + revision, { action, status: next.status, actor: user.uid, at });
    return { id, status: next.status, revision };
  });
}
