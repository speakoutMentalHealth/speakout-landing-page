import { requireRoles } from "../launch-role-guard.js";
import { platformRequest } from "./platform-api.js";

const request = (action, data) => platformRequest("/v1/admin/student-opportunities/" + action, data);
const form = document.querySelector("#opportunity-editor-form");
const title = document.querySelector("#editor-title");
const status = document.querySelector("#editor-status");
const list = document.querySelector("#admin-opportunity-list");
const more = document.querySelector("#admin-opportunity-more");
const editor = document.querySelector("#opportunity-editor");
const filter = document.querySelector("#opportunity-admin-filter");
const listStatus = document.querySelector("#admin-list-status");
let listings = [];
let loading = false;
let editing = null;
let cursor = "";
let busy = false;

function edit(row = null) {
  editing = row;
  form.reset();
  if (row) for (const field of form.elements) {
    if (field.name) field.value = row[field.name] || "";
  }
  title.textContent = row ? "Edit opportunity draft" : "New opportunity";
  if (row) form.elements.namedItem("title").focus();
}

function control(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.className = "sa-button sa-outline";
  button.addEventListener("click", action);
  return button;
}

function card(row) {
  const article = document.createElement("article");
  article.className = "sa-listing";
  const heading = document.createElement("h3");
  heading.textContent = row.title;
  const details = document.createElement("p");
  details.textContent = row.organisation + " · " + row.status + " · Deadline " + row.deadline + (row.deadlineWAT ? " at " + row.deadlineWAT + " WAT" : " (time not stated)");
  const source = document.createElement("a");
  source.href = row.sourceUrl;
  source.textContent = "Review official source";
  const application = document.createElement("a");
  application.href = row.applicationUrl;
  application.textContent = "Review application link";
  const actions = document.createElement("div");
  actions.className = "sa-actions";
  if (row.status !== "published") actions.append(control("Edit draft", () => edit(row)));
  if (row.status === "draft") {
    const verification = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    verification.append(check, " I checked the official source, eligibility, application link and deadline.");
    const publish = control("Publish verified listing", () =>
      mutate("publish", { id: row.id, revision: row.revision, confirmVerification: check.checked }, "Listing published."));
    publish.className = "sa-button sa-primary";
    publish.disabled = true;
    check.addEventListener("change", () => { publish.disabled = !check.checked; });
    actions.append(verification, publish);
  }
  if (row.status === "published") actions.append(control("Withdraw", () => {
    if (window.confirm("Withdraw this listing from the public hub?")) {
      mutate("withdraw", { id: row.id, revision: row.revision }, "Listing withdrawn.");
    }
  }));
  const eligibility = document.createElement("p");
  eligibility.textContent = "Eligibility: " + row.eligibility;
  article.append(heading, details, eligibility, source, " · ", application, actions);
  return article;
}

function renderListings() {
  const rows = listings.filter(row => !filter.value || row.status === filter.value);
  list.replaceChildren(...rows.map(card));
  listStatus.textContent = rows.length ? rows.length + (rows.length === 1 ? " listing shown." : " listings shown.") :
    cursor ? "No matching listings loaded. Show more to continue." : "No listings match this status.";
}

async function load(reset = false) {
  if (loading) return;
  loading = true;
  if (reset) {
    cursor = "";
    listings = [];
    list.replaceChildren();
  }
  more.disabled = true;
  try {
    const page = await request("list", { cursor });
    listings.push(...page.listings);
    cursor = page.nextCursor;
    more.hidden = !cursor;
    more.textContent = "Show more listings";
    renderListings();
  } catch (error) {
    status.textContent = error.message;
    more.textContent = "Retry loading listings";
    more.hidden = false;
  } finally {
    more.disabled = false;
    loading = false;
  }
}

async function mutate(action, data, success) {
  if (busy) return;
  busy = true;
  editor.inert = true;
  status.textContent = "Saving changes…";
  try {
    await request(action, data);
    edit();
    filter.value = { save:"draft", publish:"published", withdraw:"withdrawn" }[action];
    await load(true);
    if (more.textContent !== "Retry loading listings") status.textContent = success;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    editor.inert = false;
    status.tabIndex = -1;
    status.focus();
    busy = false;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(form));
  if (editing) Object.assign(fields, { id: editing.id, revision: editing.revision });
  mutate("save", fields, "Draft saved. Verify and publish it from the list.");
});
document.querySelector("#new-opportunity").addEventListener("click", () => edit());
more.addEventListener("click", () => load());
filter.addEventListener("change", renderListings);
requireRoles(["admin", "super_admin"], async () => {
  editor.hidden = false;
  status.textContent = "";
  await load(true);
});

const starterPreview = document.querySelector("#starter-preview");
const starterReview = document.querySelector("#starter-review");
const starterList = document.querySelector("#starter-list");
const starterConfirm = document.querySelector("#starter-confirm");
const starterPublish = document.querySelector("#starter-publish");
const starterStatus = document.querySelector("#starter-status");
const selectedStarterIds = () => [...starterList.querySelectorAll("input[data-starter-id]:checked")].map(input => input.dataset.starterId);
const syncStarterPublish = () => { starterPublish.disabled = starterConfirm.disabled || !starterConfirm.checked || !selectedStarterIds().length; };
starterPreview.addEventListener("click", async () => {
  starterPreview.disabled = true;
  starterConfirm.checked = false;
  starterPublish.disabled = true;
  starterReview.hidden = true;
  starterStatus.textContent = "Loading opportunity candidates…";
  try {
    const result = await request("starter-preview", {});
    starterList.replaceChildren(...result.listings.map(row => {
      const article = document.createElement("article");
      article.className = "sa-listing";
      const heading = document.createElement("h4");
      heading.textContent = row.title;
      const description = document.createElement("p");
      description.textContent = row.eligibility;
      const deadline = document.createElement("p");
      deadline.textContent = "Catalogue cutoff: " + row.deadline + (row.deadlineWAT ? " " + row.deadlineWAT + " WAT" : " (provider time not stated; apply early)");
      const source = document.createElement("a");
      source.href = row.sourceUrl;
      source.textContent = "Official source";
      const apply = document.createElement("a");
      apply.href = row.applicationUrl;
      apply.textContent = "Application information";
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.dataset.starterId = row.id;
      check.addEventListener("change", () => { starterConfirm.checked = false; syncStarterPublish(); });
      label.append(check, " Individually verified: " + row.title);
      article.append(heading, description, deadline, source, " · ", apply, label);
      return article;
    }));
    starterReview.hidden = result.listings.length === 0;
    starterStatus.textContent = result.listings.length + " candidate opportunities to review. Select only those you have rechecked.";
  } catch (error) {
    starterStatus.textContent = error.message || "Could not load starter scholarships.";
  } finally {
    starterPreview.disabled = false;
  }
});
starterConfirm.addEventListener("change", syncStarterPublish);
starterPublish.addEventListener("click", async () => {
  const reviewedIds = selectedStarterIds();
  if (!starterConfirm.checked || starterPublish.disabled || !reviewedIds.length) return;
  starterPublish.disabled = true;
  starterPreview.disabled = true;
  starterConfirm.disabled = true;
  starterList.inert = true;
  starterStatus.textContent = "Publishing selected verified opportunities…";
  try {
    const result = await request("publish-starter", { confirmVerification: true, reviewedIds });
    starterStatus.textContent = result.published.length + " published; " + result.skipped.length + " existing or expired records skipped.";
    starterReview.hidden = true;
    starterConfirm.checked = false;
    filter.value = "published";
    await load(true);
  } catch (error) {
    starterStatus.textContent = error.message || "Publication could not be confirmed. Reload and review before retrying.";
  } finally {
    starterList.inert = false;
    starterConfirm.disabled = false;
    starterConfirm.checked = false;
    starterPreview.disabled = false;
    starterPublish.disabled = true;
  }
});
