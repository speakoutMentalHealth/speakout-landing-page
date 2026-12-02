import { requireRoles } from "../launch-role-guard.js";
import { platformRequest } from "./platform-api.js";

const request = (action, data) => platformRequest("/v1/admin/student-opportunities/" + action, data);
const form = document.querySelector("#opportunity-editor-form");
const title = document.querySelector("#editor-title");
const status = document.querySelector("#editor-status");
const list = document.querySelector("#admin-opportunity-list");
const more = document.querySelector("#admin-opportunity-more");
const editor = document.querySelector("#opportunity-editor");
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
  if (row) form.elements.title.focus();
}

function control(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

function card(row) {
  const article = document.createElement("article");
  const heading = document.createElement("h3");
  heading.textContent = row.title;
  const details = document.createElement("p");
  details.textContent = row.organisation + " · " + row.status + " · Deadline " + row.deadline;
  const source = document.createElement("a");
  source.href = row.sourceUrl;
  source.textContent = "Review official source";
  const application = document.createElement("a");
  application.href = row.applicationUrl;
  application.textContent = "Review application link";
  const actions = document.createElement("div");
  actions.className = "actions";
  if (row.status !== "published") actions.append(control("Edit draft", () => edit(row)));
  if (row.status === "draft") {
    const verification = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    verification.append(check, " I checked the official source, eligibility, application link and deadline.");
    const publish = control("Publish verified listing", () =>
      mutate("publish", { id: row.id, revision: row.revision, confirmVerification: check.checked }, "Listing published."));
    publish.disabled = true;
    check.addEventListener("change", () => { publish.disabled = !check.checked; });
    actions.append(verification, publish);
  }
  if (row.status === "published") actions.append(control("Withdraw", () => {
    if (window.confirm("Withdraw this listing from the public hub?")) {
      mutate("withdraw", { id: row.id, revision: row.revision }, "Listing withdrawn.");
    }
  }));
  article.append(heading, details, source, " · ", application, actions);
  return article;
}

async function load(reset = false) {
  if (reset) {
    cursor = "";
    list.replaceChildren();
  }
  more.disabled = true;
  try {
    const page = await request("list", { cursor });
    list.append(...page.listings.map(card));
    cursor = page.nextCursor;
    more.hidden = !cursor;
    more.textContent = "Show more listings";
    if (!list.children.length) status.textContent = "No listings yet. Create a draft to get started.";
  } catch (error) {
    status.textContent = error.message;
    more.textContent = "Retry loading listings";
    more.hidden = false;
  } finally {
    more.disabled = false;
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
requireRoles(["admin", "super_admin"], async () => {
  editor.hidden = false;
  status.textContent = "";
  await load(true);
});
