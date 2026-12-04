// One same-origin preference across learner, Student Advantage and academic pages.
const KEY = "speakout-learner-appearance";
const modes = ["system","light","dark"];
let preference = "system";
try { const saved = localStorage.getItem(KEY); if (modes.includes(saved)) preference = saved; } catch (_) {}
const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
function eligible() {
  return document.body && (document.body.matches(".talent-page,.sa-experience,.sa-native") ||
    document.querySelector('link[rel="stylesheet"][href*="learner-portal.css"]'));
}
function apply() {
  if (!eligible()) return;
  document.documentElement.dataset.learnerAppearance = preference === "system" ? (media.matches ? "dark" : "light") : preference;
  document.querySelectorAll("select.learner-appearance").forEach(control => { control.value = preference; });
}
export function enhanceAppearance() {
  if (!eligible()) return;
  const header = document.querySelector(".nav .nav-inner") || document.querySelector(".sa-header .sa-top") || document.querySelector("header");
  if (!header) return;
  if (!document.querySelector("link[data-shared-appearance]")) {
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("../css/learner-appearance.css", import.meta.url).href;
    style.dataset.sharedAppearance = "";
    document.head.append(style);
  }
  if (!header.querySelector(".learner-appearance")) {
    const select = document.createElement("select");
    select.className = "learner-appearance";
    select.setAttribute("aria-label","Appearance");
    modes.forEach(mode => {
      const option = document.createElement("option");
      option.value = mode;
      option.textContent = mode === "system" ? "Auto" : mode === "light" ? "Light" : "Dark";
      select.append(option);
    });
    select.addEventListener("change", () => {
      preference = modes.includes(select.value) ? select.value : "system";
      try { localStorage.setItem(KEY,preference); } catch (_) {}
      apply();
    });
    const nav = header.querySelector(".links,.nav-links");
    if (nav && nav.parentNode === header) header.insertBefore(select,nav);
    else header.append(select);
  }
  apply();
}
if (media) {
  if (media.addEventListener) media.addEventListener("change",apply);
  else if (media.addListener) media.addListener(apply);
  window.addEventListener("storage", event => {
    if (event.key === KEY || event.key === null) {
      preference = modes.includes(event.newValue) ? event.newValue : "system";
      apply();
    }
  });
}
