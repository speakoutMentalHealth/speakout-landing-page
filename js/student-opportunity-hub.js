import { publicPlatformRequest } from "./platform-api.js";
import { isOpenOpportunity, nextOpportunityExpiry } from "./student-opportunity-expiry.js";

const category = document.querySelector("#opportunity-category");
const search = document.querySelector("#opportunity-search");
const sort = document.querySelector("#opportunity-sort");
const status = document.querySelector("#opportunity-status");
const list = document.querySelector("#opportunity-list");
const more = document.querySelector("#opportunity-more");
const clear = document.querySelector("#opportunity-clear");
const alternatives = document.querySelector("#opportunity-alternatives");
const date = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "UTC" });
const verifiedDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });
const categoryNames = {
  scholarship: "Scholarship", internship: "Internship", employment: "Employment",
  fellowship: "Fellowship", grant: "Grant", exchange: "Exchange programme", education: "Education"
};
const loaded = new Map();
let cursor = "";
let requestVersion = 0;
let loading = false;
let failed = false;
let expiryTimer;
function scheduleExpiry(){
  clearTimeout(expiryTimer);
  const delay=nextOpportunityExpiry([...loaded.values()]);
  if(delay!==null) expiryTimer=setTimeout(render,delay);
}
// Page-only shortlist: no account data or persistent shared-device history.
const saved = new Set();
let savedOnly = false;
const shortlist = document.querySelector("#opportunity-shortlist");

function node(tag, text = "", className = "") {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function card(opportunity) {
  const article = node("article", "", "sa-listing");
  const header = node("header");
  const deadline = node("time", "Apply by " + date.format(new Date(opportunity.deadline + "T00:00:00Z")) + (opportunity.deadlineWAT ? " at " + opportunity.deadlineWAT + " WAT" : " (time not stated; apply early)"), "sa-deadline");
  deadline.dateTime = opportunity.deadlineWAT ? opportunity.deadline + "T" + opportunity.deadlineWAT + "+01:00" : opportunity.deadline;
  const today = new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const part = type => today.find(p=>p.type===type).value;
  const remaining = Math.round((Date.parse(opportunity.deadline+"T00:00:00Z")-Date.parse(`${part("year")}-${part("month")}-${part("day")}T00:00:00Z`))/86400000);
  if(remaining===0) deadline.textContent += " · Closes today";
  else if(remaining>0 && remaining<=7) deadline.textContent += ` · ${remaining} day${remaining===1?"":"s"} left`;
  header.append(node("span", categoryNames[opportunity.category] || "Opportunity", "sa-category"), deadline);
  const eligibility = node("p");
  eligibility.append(node("strong", "Eligibility "), opportunity.eligibility);
  const actions = node("div", "", "sa-actions");
  const application = node("a", "Apply with provider", "sa-button sa-primary");
  application.href = opportunity.applicationUrl;
  const source = node("a", "Official source", "sa-button sa-outline");
  source.href = opportunity.sourceUrl;
  const save = node("button", "Shortlist", "sa-button sa-outline");
  save.type = "button";
  save.setAttribute("aria-pressed", String(saved.has(opportunity.id)));
  save.addEventListener("click", () => {
    if(saved.has(opportunity.id)) saved.delete(opportunity.id); else saved.add(opportunity.id);
    render();
    const replacement = [...list.querySelectorAll("button[data-shortlist-id]")].find(b => b.dataset.shortlistId === String(opportunity.id));
    (replacement || shortlist)?.focus();
  });
  save.dataset.shortlistId = String(opportunity.id);
  actions.append(application, source, save);
  article.append(header, node("h3", opportunity.title), node("p", opportunity.organisation), eligibility,
    node("p", "Verified by SpeakOut on " + verifiedDate.format(opportunity.verifiedAt)), actions);
  return article;
}

function render() {
  const term = search.value.trim().toLocaleLowerCase("en");
  const rows = [...loaded.values()]
    .filter(row => isOpenOpportunity(row))
    .filter(row => !savedOnly || saved.has(row.id))
    .filter(row => [row.title, row.organisation, row.eligibility].some(value => value.toLocaleLowerCase("en").includes(term)))
    .sort((a, b) => sort.value === "recent" ? b.verifiedAt - a.verifiedAt : a.deadline.localeCompare(b.deadline) || (a.deadlineAt ?? Infinity) - (b.deadlineAt ?? Infinity));
  list.replaceChildren(...rows.map(card));
  list.setAttribute("aria-busy", String(loading));
  if(shortlist){shortlist.textContent = "Show shortlist";shortlist.setAttribute("aria-pressed",String(savedOnly));}
  alternatives.hidden = savedOnly || loading || failed || Boolean(rows.length || cursor || term || category.value);
  clear.hidden = !savedOnly && !term && !category.value && sort.value === "deadline";
  more.hidden = loading || (!cursor && !failed);
  more.textContent = failed ? "Retry" : "Show more opportunities";
  if (loading) status.textContent = "Loading verified opportunities…";
  else if (failed) status.textContent = "Could not load opportunities. Try again.";
  else if (rows.length) status.textContent = rows.length + (rows.length === 1 ? " opportunity shown." : " opportunities shown.");
  else if (savedOnly) status.textContent = "No shortlisted opportunities in the current loaded results. Change filters or show more.";
  else if (cursor) status.textContent = "No matches in the loaded listings. Show more to continue.";
  else if (term || category.value) status.textContent = "There are no matching verified opportunities at the moment.";
  else status.textContent = "There are no open listings right now. Explore Academy or practise for Talent Discovery while you wait.";
  scheduleExpiry();
}

async function load(reset = false) {
  if (loading && !reset) return;
  const version = ++requestVersion;
  if (reset) {
    loaded.clear();
    cursor = "";
  }
  loading = true;
  failed = false;
  render();
  try {
    const page = await publicPlatformRequest("/v1/public/student-opportunities", { cursor, category: category.value });
    if (version !== requestVersion) return;
    for (const row of page.listings) loaded.set(row.id, row);
    cursor = page.nextCursor;
  } catch {
    if (version !== requestVersion) return;
    failed = true;
  }
  loading = false;
  render();
}

shortlist?.addEventListener("click",()=>{savedOnly=!savedOnly;render();});
category.addEventListener("change", () => load(true));
search.addEventListener("input", render);
sort.addEventListener("change", render);
clear.addEventListener("click", () => {
  const hadCategory = Boolean(category.value);
  category.value = "";
  search.value = "";
  sort.value = "deadline";
  savedOnly = false;
  search.focus();
  if (hadCategory) load(true);
  else render();
});
more.addEventListener("click", () => load());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)render();});
window.addEventListener("pageshow",event=>{if(event.persisted)render();});
load();
