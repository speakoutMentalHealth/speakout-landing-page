import { publicPlatformRequest } from "./platform-api.js";

const filter = document.querySelector("#opportunity-category");
const status = document.querySelector("#opportunity-status");
const list = document.querySelector("#opportunity-list");
const more = document.querySelector("#opportunity-more");
let cursor = "";
let requestVersion = 0;

function card(opportunity) {
  const article = document.createElement("article");
  article.className = "tile";
  const heading = document.createElement("h3");
  heading.textContent = opportunity.title;
  const details = document.createElement("p");
  const deadline = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(opportunity.deadline + "T00:00:00Z"));
  details.textContent = opportunity.organisation + " · Apply by " + deadline + " (WAT)";
  const eligibility = document.createElement("p");
  eligibility.textContent = "Eligibility: " + opportunity.eligibility;
  const verified = document.createElement("p");
  verified.textContent = "Verified by SpeakOut on " + new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium", timeZone: "Africa/Lagos"
  }).format(opportunity.verifiedAt);
  const application = document.createElement("a");
  application.href = opportunity.applicationUrl;
  application.textContent = "Apply with provider";
  const source = document.createElement("a");
  source.href = opportunity.sourceUrl;
  source.textContent = "Official source";
  article.append(heading, details, eligibility, verified, application, " · ", source);
  return article;
}

async function load({ reset = false } = {}) {
  const version = ++requestVersion;
  if (reset) {
    list.replaceChildren();
    cursor = "";
  }
  more.hidden = true;
  status.textContent = "Loading verified opportunities…";
  try {
    const page = await publicPlatformRequest("/v1/public/student-opportunities", { cursor, category: filter.value });
    if (version !== requestVersion) return;
    list.append(...page.listings.map(card));
    cursor = page.nextCursor;
    status.textContent = list.children.length ? "" : cursor ?
      "No matching opportunities on this page." : "There are no matching verified opportunities at the moment.";
    more.textContent = "Show more opportunities";
    more.hidden = !cursor;
  } catch {
    if (version !== requestVersion) return;
    status.textContent = "Could not load opportunities. Try again.";
    more.textContent = "Retry";
    more.hidden = false;
  }
}

filter.addEventListener("change", () => load({ reset: true }));
more.addEventListener("click", () => load());
load();
