import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { loginUrl, logoutSession } from "./account-session.js";

// Appearance is optional enhancement; a failed theme module must never block login/logout.
import("./learner-appearance.js").then(module=>module.enhanceAppearance()).catch(()=>{});
const header = document.querySelector("header");
if(header){
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("../css/account-controls.css", import.meta.url).href;
  document.head.append(stylesheet);

  // Keep account actions outside navigation panels that collapse on phones.
  const account = document.createElement("nav");
  account.className = "speakout-account";
  account.setAttribute("aria-label", "Account");
  account.innerHTML = `<a class="speakout-account-action" href="${loginUrl}">Login</a><button class="speakout-account-action" type="button" data-logout hidden>Logout</button><span class="speakout-account-status" role="status" aria-live="polite"></span>`;
  const explicitAccountSlot = header.querySelector?.("[data-account-slot]");
  const roleNavigation = header.querySelector?.("#roleNav");
  const accountSlot = explicitAccountSlot || roleNavigation?.parentElement;
  if(!explicitAccountSlot && roleNavigation) account.setAttribute("data-role-account", "");
  if(accountSlot) accountSlot.append(account);
  else header.insertAdjacentElement("afterend", account);
  const login = account.querySelector("a");
  const logout = account.querySelector("button");
  const status = account.querySelector("[role='status']");
  let busy = false;
  let signedIn = false;
  function updateHeaderActions(){
    // Explicit login-only links can also live outside the header (forum sidebar).
    document.querySelectorAll("[data-account-login]").forEach(link=>{
      link.hidden = signedIn;
    });
    // Older pages rebuild role navigation after an asynchronous profile read.
    // Keep those login links in sync too, without changing access/join CTAs.
    header.querySelectorAll("a[href]").forEach(link=>{
      if(!/^(log\s*in|sign\s*in)(\s*\/.*)?$/i.test(link.textContent.trim())) return;
      const target = new URL(link.href, window.location.href);
      if(target.origin !== window.location.origin || !/\/(auth|login)\.html$/.test(target.pathname)) return;
      link.dataset.accountLogin = "";
      link.hidden = signedIn;
    });
    header.querySelectorAll("[data-logout],#logoutBtn,#logoutButton,#logoutLink,.logout").forEach(control=>{
      // The shared account action remains outside collapsible role menus. Hide
      // duplicate legacy logout buttons only once the shared control is mounted.
      control.hidden = control !== logout || !signedIn;
    });
  }
  new MutationObserver(updateHeaderActions).observe(header, {childList:true,subtree:true});
  const logoutSelector = "[data-logout],#logoutBtn,#logoutButton,#logoutLink,.logout";

  async function handleLogout(event){
    const control = event.target.closest(logoutSelector);
    if(!control) return;
    // Supersede legacy redirect-only and duplicate page-specific handlers.
    event.preventDefault();
    event.stopImmediatePropagation();
    if(busy) return;
    busy = true;
    logout.disabled = true;
    status.textContent = "Logging out…";
    try {
      await logoutSession();
    } catch(error){
      console.error("Logout failed", error);
      busy = false;
      logout.disabled = false;
      status.textContent = "Could not log out. Please try again.";
    }
  }
  document.addEventListener("click", handleLogout, true);
  window.speakoutLogout = logoutSession;

  onAuthStateChanged(auth, user=>{
    signedIn = Boolean(user);
    // Sensitive resource hubs can retain account controls without recording a visit as a sign-in.
    if(user && !header.hasAttribute?.("data-no-sign-in-metrics") && typeof user.getIdTokenResult === "function") {
      import("./sign-in-metrics.js").then(module=>module.recordSignIn(user)).catch(()=>{});
    }
    updateHeaderActions();
    login.hidden = signedIn;
    logout.hidden = !user;
    if(!busy) status.textContent = "";
  }, ()=>{
    status.textContent = "Account connection unavailable. Refresh to try again.";
  });
}

