// Keep the same-origin fallback usable if the image host is unavailable.
for (const image of document.querySelectorAll('picture > img')) {
  const picture = image.parentElement;
  const sources = [...picture.querySelectorAll('source')];
  if (!sources.length || !sources.every(s => s.srcset.startsWith('https://speakout-public-media.speakout-platform-api.workers.dev/images/'))) continue;
  function retryLocal() {
    if (!image.currentSrc.startsWith('https://speakout-public-media.speakout-platform-api.workers.dev/images/')) return;
    for (const source of sources) source.srcset = source.srcset.slice('https://speakout-public-media.speakout-platform-api.workers.dev/'.length);
  }
  image.addEventListener('error', retryLocal, { once: true });
  if (image.complete && !image.naturalWidth) retryLocal();
}

const menuBtn = document.querySelector(".menu");
const nav = document.getElementById("siteNav");

if (menuBtn) {
  menuBtn.addEventListener("click", () => {
    const isOpen = document.body.classList.toggle("menu-open");
    menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");

    if (isOpen && nav) {
      document.documentElement.style.setProperty("--nav-panel-top", nav.getBoundingClientRect().bottom + "px");
    }
  });
}

document.querySelectorAll(".drop > button").forEach((btn) => {
  if (!btn.hasAttribute("aria-expanded")) btn.setAttribute("aria-expanded", "false");
  btn.addEventListener("click", () => {
    const parent = btn.parentElement;
    parent.classList.toggle("open");
    btn.setAttribute("aria-expanded", parent.classList.contains("open") ? "true" : "false");
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    document.body.classList.remove("menu-open");
    document.querySelectorAll(".drop.open").forEach((drop) => {
      drop.classList.remove("open");
      drop.querySelector("button")?.setAttribute("aria-expanded","false");
    });
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
  }
});

document.querySelectorAll(".links a, .nav-actions a").forEach((link) => {
  link.addEventListener("click", () => {
    document.body.classList.remove("menu-open");
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
  });
});

window.addEventListener("scroll", () => {
  if (!nav) return;
  nav.classList.toggle("shrink", window.scrollY > 40);
}, { passive: true });

document.querySelectorAll(".links > a, .drop-menu a").forEach((link) => {
  const href = link.getAttribute("href") || "";
  if (href.startsWith("#")) return;

  if (link.pathname === location.pathname) {
    link.classList.add("active");
    const parentDrop = link.closest(".drop");
    if (parentDrop) {
      const toggle = parentDrop.querySelector("button");
      if (toggle) toggle.classList.add("active");
    }
  }
});

const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

const revealItems = document.querySelectorAll(".reveal");
if (revealItems.length) {
  if (!("IntersectionObserver" in window) || reducedMotion) {
    revealItems.forEach((item) => item.classList.add("show"));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("show");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    revealItems.forEach((item) => revealObserver.observe(item));
  }
}

const counters = document.querySelectorAll("[data-count]");
const finalCounterText = (counter) => {
  const target = Number(counter.dataset.count || "0");
  const suffix = counter.dataset.suffix ?? "+";
  return target.toLocaleString() + suffix;
};

if (counters.length) {
  if (!("IntersectionObserver" in window) || reducedMotion) {
    counters.forEach((counter) => {
      counter.textContent = finalCounterText(counter);
      counter.dataset.done = "true";
    });
  } else {
    const counterObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || entry.target.dataset.done) return;
          entry.target.dataset.done = "true";

          const target = Number(entry.target.dataset.count || "0");
          const suffix = entry.target.dataset.suffix ?? "+";
          const duration = 1200;
          const start = performance.now();

          function tick(now) {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const value = Math.floor(target * eased);
            entry.target.textContent = value.toLocaleString() + suffix;

            if (progress < 1) {
              requestAnimationFrame(tick);
            } else {
              entry.target.textContent = finalCounterText(entry.target);
              counterObserver.unobserve(entry.target);
            }
          }

          requestAnimationFrame(tick);
        });
      },
      { threshold: 0.6 }
    );
    counters.forEach((counter) => counterObserver.observe(counter));
  }
}


/* Load the shared, first-party marketing event layer. It performs no external analytics requests. */
(() => {
  if (window.__speakoutMarketingLoader) return;
  window.__speakoutMarketingLoader = true;
  const current = document.currentScript;
  if (!current?.src) return;
  const script = document.createElement("script");
  script.src = new URL("marketing-foundation.js", current.src).href;
  script.defer = true;
  script.dataset.speakoutMarketing = "foundation";
  document.head.appendChild(script);
})();
