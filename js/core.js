/* core.js - shared user-interface engine, reused from Trust-Sentinel (https://github.com/Muthuuk/Trust-Sentinel).
 * Original notice: MIT License, Copyright (c) 2026 Muthu Ramachandran, Forti5 Technologies Ltd.
 * Changes for AgentGuard-Sentinel: "Reviewed by" line in the report, no ROI calculator, empty items are skipped.
 *
 * It provides:
 *   - the 3D module tiles and the panel each tile opens
 *   - the "agent trace" panel, which shows every plan / act / check step the agent takes
 *   - a report collector that turns results into a printable HTML report
 *   - a guided tour engine (evaluators asked for a guided walk-through of the full app)
 *
 * Nothing here sends data anywhere: everything runs inside the browser.
 */
(function (global) {
  "use strict";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    });
    kids.flat().filter((k) => k != null).forEach((k) => el.append(k instanceof Node ? k : document.createTextNode(String(k))));
    return el;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const Core = {
    modules: {},
    current: null,
    reportItems: [],

    /** Build the tiles and wire them to their render functions. */
    init(opts) {
      this.opts = opts;
      const tiles = $("#tiles");
      opts.modules.forEach((m) => {
        this.modules[m.id] = m;
        const t = h("button", { class: "tile", type: "button", "data-id": m.id, style: `--b:${m.color || "var(--brand)"}`,
          "aria-label": m.label, onclick: () => this.open(m.id) },
          h("span", { class: "ico", "aria-hidden": "true" }, m.icon), h("strong", {}, m.label), h("small", {}, m.desc));
        tiles.append(t);
      });
      $("#btnTour") && $("#btnTour").addEventListener("click", () => this.startTour(opts.tour || []));
      $("#btnReport") && $("#btnReport").addEventListener("click", () => this.exportReport());
      $("#btnClear") && $("#btnClear").addEventListener("click", () => { this.clearTrace(); this.reportItems = []; });
      const cfg = global.APP_CONFIG || {};
      $("#btnFeedback") && $("#btnFeedback").addEventListener("click", () => {
        // Open the in-app feedback tile when the app has one; otherwise the form in a new tab.
        if (window.Core.modules.feedback) window.Core.open("feedback");
        else if (cfg.msFormsUrl && !cfg.msFormsUrl.includes("PASTE")) window.open(cfg.msFormsUrl, "_blank", "noopener");
       
      });
      this.open(opts.modules[0].id);
    },

    open(id) {
      document.querySelectorAll(".tile").forEach((t) => t.classList.toggle("active", t.dataset.id === id));
      const panel = $("#panel");
      panel.innerHTML = "";
      this.current = id;
      this.modules[id].render(panel);
      this.trace("Plan", `Opened the "${this.modules[id].label}" tool.`);
      return panel;
    },

    /** Add a step to the agent trace. kind: "" | "check" | "alert" */
    trace(step, text, kind) {
      const li = h("li", { class: kind || "" }, h("b", {}, step), text);
      const list = $("#trace");
      if (!list) return;
      list.prepend(li);
    },
    clearTrace() { const l = $("#trace"); if (l) l.innerHTML = ""; },

    /** Remember a result for the exported report. */
    addReport(title, html) {
      this.reportItems = this.reportItems.filter((r) => r.title !== title);
      this.reportItems.push({ title, html, time: new Date().toLocaleString("en-GB") });
    },

    exportReport() {
      const cfg = global.APP_CONFIG || {};
      if (!this.reportItems.length) { alertBox("Run at least one tool first, then export the report."); return; }
      const body = this.reportItems.map((r) => `<h2>${esc(r.title)}</h2><p style="color:#666">${esc(r.time)}</p>${r.html}`).join("<hr>");
      const doc = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(cfg.appName)} report</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;max-width:860px;margin:30px auto;color:#22313F;line-height:1.5}
h1{color:${cfg.brand || "#1F3A5F"}}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px}
.note{background:#FFF4E5;padding:10px;border-left:5px solid #B9770E}</style></head><body>
<h1>${esc(cfg.appName)} - summary report</h1>
<p class="note">${esc(cfg.disclaimer)}</p>${body}
<p style="margin-top:30px;color:#666">Reviewed by: ______________________ &nbsp; Date: __________</p></body></html>`;
      const blob = new Blob([doc], { type: "text/html" });
      const a = h("a", { href: URL.createObjectURL(blob), download: `${cfg.appName}_report.html` });
      document.body.append(a); a.click(); a.remove();
      this.trace("Act", "Report exported as an HTML file (open it and print to PDF if needed).", "check");
    },

    /* ---------------- guided tour ---------------- */
    startTour(steps) {
      if (!steps.length) return;
      let i = 0;
      const box = $("#tour");
      const show = () => {
        const s = steps[i];
        if (s.module) this.open(s.module);
        if (s.action) setTimeout(() => s.action(), 60);
        box.innerHTML = "";
        box.append(
          h("div", { class: "count" }, `Guided tour - step ${i + 1} of ${steps.length}`),
          h("h4", {}, s.title),
          h("p", {}, s.text),
          h("div", { class: "row" },
            h("button", { class: "btn3d small light", type: "button", onclick: () => { if (i > 0) { i--; show(); } } }, "Back"),
            i < steps.length - 1
              ? h("button", { class: "btn3d small", type: "button", onclick: () => { i++; show(); } }, "Next")
              : h("button", { class: "btn3d small gold", type: "button", onclick: () => { box.classList.add("hidden"); if (window.Core.modules.feedback) window.Core.open("feedback"); } }, "Finish and give feedback"),
            h("button", { class: "btn3d small danger", type: "button", onclick: () => box.classList.add("hidden") }, "Close"))
        );
        box.classList.remove("hidden");
      };
      this.trace("Plan", "Guided tour started: the agent will run example cases through every tool.");
      show();
    },

  };

  function alertBox(msg) {
    const p = $("#panel");
    const n = h("div", { class: "result amber", role: "status" }, msg);
    p.prepend(n); setTimeout(() => n.remove(), 4000);
  }

  Core.h = h; Core.$ = $; Core.esc = esc; Core.alertBox = alertBox;
  global.Core = Core;
})(typeof window !== "undefined" ? window : globalThis);
