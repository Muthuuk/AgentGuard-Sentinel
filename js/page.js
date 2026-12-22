/* page.js - the welcome notice and the anonymous visit counter. Kept out of index.html so that the page's
 * security policy can refuse any script written directly into the page. */
(function () {
  "use strict";
  const box = document.getElementById("consent"), ok = document.getElementById("consentOk"), go = document.getElementById("consentGo");
  if (box) {
    // Browser storage can be switched off, so every use is protected.
    try { if (sessionStorage.getItem("ag_consent") === "1") box.classList.add("hidden"); } catch (e) { /* show the notice again */ }
    ok.addEventListener("change", () => { go.disabled = !ok.checked; });
    go.addEventListener("click", () => { box.classList.add("hidden"); try { sessionStorage.setItem("ag_consent", "1"); } catch (e) { /* not remembered */ } });
  }
  // GoatCounter: counts visits and button presses. No cookies. Only fixed button names (data-count) are sent, never typed text.
  window.goatcounter = { path: (p) => "agentguard-sentinel" + (p === "/" || p.endsWith("/index.html") || p.endsWith("/AgentGuard-Sentinel/") ? "/home" : "/page"), allow_local: false };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-count], .tile");
    if (!b || !window.goatcounter.count) return;
    const name = b.dataset.count || b.dataset.id;
    window.goatcounter.count({ path: "agentguard-sentinel/click/" + name, title: name, event: true });
  });
})();
