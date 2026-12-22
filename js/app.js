/* app.js - the screens of AgentGuard-Sentinel. One description of the agent is shared by every screen:
 *   1 Describe your agent   2 What could go wrong   3 Permission check   4 Dangerous combinations
 *   5 Action plan           6 Give feedback         7 About and sources
 * All checking happens in agents.js. Text typed by the user is always escaped with esc() before it is shown.
 */
(function () {
  "use strict";
  const { h, $, esc } = Core;
  const K = window.AGKnowledge, A = window.AGAgents;
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const first = Object.keys(K.EXAMPLES)[0];
  const state = { profile: Object.assign({ name: first }, copy(K.EXAMPLES[first])), result: null };

  const pill = (x) => `<span class="pill ${x.colour}">${esc(x.level)}</span>`;
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const wrap = (html) => h("div", { class: "scroll", html });

  /* ---------- running the agents ---------- */
  function run(quiet) {
    const r = (state.result = A.coordinator(state.profile));
    if (!quiet) {
      Core.trace("Perceive", `Read the description of "${r.profile.name}": ${r.profile.powers.length} powers and ${r.profile.safeguards.length} safeguards.`);
      Core.trace("Act", `Permission agent: ${r.powers.filter((x) => x.advice !== "Keep").length} of ${r.powers.length} powers should change.`);
      Core.trace("Act", `Threat agent: ${r.threat.risks.length} of 10 known risks apply.`);
      Core.trace("Check", r.chains.length ? `Chain agent: ${r.chains.length} dangerous combination(s) found.` : "Chain agent: no dangerous combinations found.", r.chains.length ? "alert" : "check");
      Core.trace("Explain", `Coordinator: highest risk is ${lower(r.worst.level)}; ${r.plan.length} actions in the plan.`, "check");
    }
    // The report always matches the current description.
    Core.reportItems = [];
    Core.addReport("The agent", describeHtml(r));
    Core.addReport("What could go wrong", riskTable(r));
    Core.addReport("Permission check", powerTable(r));
    Core.addReport("Dangerous combinations", r.chains.length ? r.chains.map((c) => `<h3>${esc(c.title)}: ${esc(c.level)}</h3><ol>${c.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><p><b>Best fix:</b> ${esc(c.fix)}</p>`).join("") : "<p>None found.</p>");
    Core.addReport("Action plan", planTable(r));
    return r;
  }

  function describeHtml(r) {
    const p = r.profile, yn = (v) => (v ? "Yes" : "No");
    return `<table class="data"><tr><th>Name</th><td>${esc(p.name)}</td></tr><tr><th>Job</th><td>${esc(K.JOBS[p.job].label)}</td></tr><tr><th>How it works</th><td>${esc(K.KINDS[p.kind])}</td></tr>
      <tr><th>Reads text from outside</th><td>${yn(p.outside)}</td></tr><tr><th>Remembers between sessions</th><td>${yn(p.memory)}</td></tr><tr><th>Uses add-ons or outside services</th><td>${yn(p.addons)}</td></tr>
      <tr><th>Safeguards in place</th><td>${p.safeguards.length ? p.safeguards.map((id) => esc(K.SAFEGUARDS.find((s) => s.id === id).text)).join("; ") : "None"}</td></tr>
      <tr><th>Highest risk found</th><td>${esc(r.worst.level)}</td></tr></table>`;
  }

  /** The short verdict shown at the top of each result screen. */
  function verdict() {
    const r = state.result;
    const top = r.chains[0] || r.threat.risks[0];
    return h("div", { class: "result " + r.worst.colour }, h("div", { html: `<b>${esc(r.profile.name)}</b> &nbsp; ${pill(r.worst)}<br>${r.veryHigh} very high and ${r.high} high findings. Biggest concern: <b>${esc(lower(top.title || top.name))}</b>.` }),
      h("div", { class: "row" }, h("button", { class: "btn3d small light", type: "button", "data-count": "change-agent", onclick: () => Core.open("describe") }, "Change the description")));
  }
  const next = (id, label) => h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", "data-count": "next-" + id, onclick: () => { Core.open(id); window.scrollTo({ top: $("#panel").offsetTop - 10, behavior: "smooth" }); } }, label));

  /* ---------- 1. Describe your agent ---------- */
  function select(id, label, options, value, onchange) {
    const s = h("select", { id, onchange: (e) => onchange(e.target.value) }, ...options.map(([v, t]) => { const o = h("option", { value: v }, t); if (v === value) o.selected = true; return o; }));
    return h("div", {}, h("label", { for: id }, label), s);
  }
  function tick(id, label, value, onchange) {
    const i = h("input", { type: "checkbox", id, onchange: (e) => onchange(e.target.checked) }); i.checked = !!value;
    return h("label", { class: "check", for: id }, i, label);
  }
  const pairs = (table) => Object.entries(table).map(([k, v]) => [k, v.label || v]);
  const YESNO = [["yes", "Yes"], ["no", "No"]];

  function renderDescribe(p) {
    const pr = state.profile;
    const load = (name) => {
      state.profile = name === "blank"
        ? { name: "My agent", job: "other", kind: "planner", outside: true, memory: false, addons: false, powers: [{ name: "", action: "read", reach: "all", undo: "yes", approval: "none", needed: true, flag: true }], safeguards: [] }
        : Object.assign({ name }, copy(K.EXAMPLES[name]));
      run(); Core.open("describe");
    };
    const current = Object.keys(K.EXAMPLES).includes(pr.name) ? pr.name : "blank";
    const groups = {};
    K.SAFEGUARDS.forEach((s) => (groups[s.group] = groups[s.group] || []).push(s));
    const name = h("input", { type: "text", id: "ag_name", maxlength: "80", value: pr.name, oninput: (e) => { pr.name = e.target.value; run(true); } });

    p.append(h("div", { class: "card" },
      h("h2", {}, "Describe your AI agent"),
      h("p", { class: "hint" }, "An AI agent is an AI program that can act, not only answer. Start from a made-up example or a blank form. If you are unsure between two answers, choose the riskier one."),
      select("ag_example", "Start from", Object.keys(K.EXAMPLES).map((k) => [k, k + " (made-up)"]).concat([["blank", "My own agent (blank form)"]]), current, load),
      h("div", { class: "grid2" },
        h("div", {}, h("label", { for: "ag_name" }, "Name of the agent"), name),
        select("ag_job", "What is its job?", pairs(K.JOBS), pr.job, (v) => { pr.job = v; run(true); }),
        select("ag_kind", "How does it work?", pairs(K.KINDS), pr.kind, (v) => { pr.kind = v; run(true); })),
      h("h3", {}, "Three quick questions"),
      tick("ag_outside", "It reads text from outside, such as emails, web pages or uploaded files", pr.outside, (v) => { pr.outside = v; run(true); }),
      tick("ag_memory", "It remembers things from one day to the next", pr.memory, (v) => { pr.memory = v; run(true); }),
      tick("ag_addons", "It uses add-ons, plug-ins or services from other companies", pr.addons, (v) => { pr.addons = v; run(true); })));

    const list = h("div", { id: "powers" });
    p.append(h("div", { class: "card" }, h("h2", {}, "What can it do?"),
      h("p", { class: "hint" }, "Add one entry for each thing the agent can do. We call each of these a power."), list,
      h("div", { class: "row" }, h("button", { class: "btn3d alt", type: "button", "data-count": "add-power", onclick: () => {
        pr.powers.push({ name: "", action: "read", reach: "all", undo: "yes", approval: "none", needed: true, flag: true });
        drawPowers(list); run(true); const n = $("#pw_name_" + (pr.powers.length - 1)); if (n) n.focus();
      } }, "+ Add a power"))));
    drawPowers(list);

    p.append(h("div", { class: "card" }, h("h2", {}, "Which safeguards are already in place?"),
      h("p", { class: "hint" }, "Tick only what is working today and could be shown to someone else."),
      h("div", { class: "grid2" }, ...Object.entries(groups).map(([g, items]) => h("div", {}, h("h3", {}, g), ...items.map((s) =>
        tick("sg_" + s.id, s.text, pr.safeguards.includes(s.id), (v) => { pr.safeguards = v ? pr.safeguards.concat(s.id) : pr.safeguards.filter((x) => x !== s.id); run(true); }))))),
      h("div", { class: "row" }, h("button", { class: "btn3d gold", type: "button", "data-count": "check-agent", onclick: () => { run(); Core.open("risks"); window.scrollTo({ top: $("#panel").offsetTop - 10, behavior: "smooth" }); } }, "Check this agent"))));
  }

  function drawPowers(list) {
    const pr = state.profile;
    list.innerHTML = "";
    if (!pr.powers.length) list.append(h("p", { class: "result amber" }, "No powers added yet. Add at least one to get a useful result."));
    pr.powers.forEach((x, i) => {
      const set = (key) => (v) => { x[key] = v; run(true); };
      const flagLabel = { read: "Is any of it private?", send: "Can it go outside the organisation?" }[x.action];
      list.append(h("fieldset", { class: "power" }, h("legend", {}, "Power " + (i + 1)),
        h("div", { class: "grid3" },
          h("div", {}, h("label", { for: "pw_name_" + i }, "In your own words"), h("input", { type: "text", id: "pw_name_" + i, maxlength: "80", placeholder: "e.g. Read the shared inbox", value: x.name, oninput: (e) => { x.name = e.target.value; run(true); } })),
          select("pw_action_" + i, "Type of action", pairs(K.ACTIONS), x.action, (v) => { x.action = v; x.flag = v === "read" || v === "send"; drawPowers(list); run(true); $("#pw_action_" + i).focus(); }),
          select("pw_reach_" + i, "How far does it reach?", pairs(K.REACH), x.reach, set("reach")),
          select("pw_undo_" + i, "Can it be undone?", pairs(K.UNDO), x.undo, set("undo")),
          select("pw_approval_" + i, "Who approves it?", pairs(K.APPROVAL), x.approval, set("approval")),
          select("pw_needed_" + i, "Does the job need it?", YESNO, x.needed === false ? "no" : "yes", (v) => { x.needed = v === "yes"; run(true); }),
          flagLabel ? select("pw_flag_" + i, flagLabel, YESNO, x.flag ? "yes" : "no", (v) => { x.flag = v === "yes"; run(true); }) : null),
        h("div", { class: "row" }, h("button", { class: "btn3d small light", type: "button", "data-count": "remove-power", "aria-label": "Delete power " + (i + 1), onclick: () => { pr.powers.splice(i, 1); drawPowers(list); run(true); } }, "Delete this entry"))));
    });
  }

  /* ---------- picture of the agent ---------- */
  /** One-page picture: what feeds the agent on the left, what it can do on the right. Drawn as SVG. */
  function agentMap(r) {
    const p = r.profile, ins = [];
    if (p.outside) ins.push("Outside text"); if (p.memory) ins.push("Its memory"); if (p.addons) ins.push("Add-ons"); if (p.kind === "multi") ins.push("Other agents");
    if (!ins.length) ins.push("Requests from staff");
    const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
    const rows = Math.max(ins.length, r.powers.length, 2), H = rows * 46 + 40, mid = H / 2;
    const col = { red: "#C0392B", amber: "#B9770E", green: "#1E8449" };
    const y = (i, n) => mid + (i - (n - 1) / 2) * 46;
    let s = "";
    ins.forEach((t, i) => { const yy = y(i, ins.length); s += `<path d="M150 ${yy} C190 ${yy} 190 ${mid} 228 ${mid}" fill="none" stroke="#8A97A6" stroke-width="2"/><rect x="8" y="${yy - 17}" width="142" height="34" rx="8" fill="#EEF2F7" stroke="#8A97A6"/><text x="79" y="${yy + 5}" text-anchor="middle" font-size="13" fill="#22313F">${esc(t)}</text>`; });
    r.powers.forEach((x, i) => { const yy = y(i, r.powers.length), c = col[x.colour]; s += `<path d="M352 ${mid} C390 ${mid} 390 ${yy} 420 ${yy}" fill="none" stroke="${c}" stroke-width="2"/><rect x="420" y="${yy - 17}" width="332" height="34" rx="8" fill="#fff" stroke="${c}" stroke-width="2"/><text x="430" y="${yy + 5}" font-size="13" fill="#22313F">${esc(cut(x.name, 34))}</text><text x="742" y="${yy + 5}" font-size="12" font-weight="700" text-anchor="end" fill="${c}">${esc(x.level)}</text>`; });
    s += `<rect x="228" y="${mid - 28}" width="124" height="56" rx="12" fill="#1F2A44"/><text x="290" y="${mid - 3}" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">AI agent</text><text x="290" y="${mid + 15}" text-anchor="middle" font-size="11" fill="#fff">${esc(cut(p.name, 18))}</text>`;
    return `<svg viewBox="0 0 760 ${H}" role="img" aria-label="Picture of the agent: what feeds it and what it can do" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">${s}</svg>`;
  }

  /* ---------- 2. What could go wrong ---------- */
  const riskTable = (r) => `<table class="data stack"><tr><th>What could go wrong</th><th>Risk</th><th>Why it applies here</th></tr>${r.threat.risks.map((x) => `<tr><td><b>${esc(x.name)}</b><br><span class="hint">OWASP ${x.id}: ${esc(x.owasp)}</span></td><td>${pill(x)}<br><span class="hint">Harm ${x.harm} × likelihood ${x.likely} = ${x.score}</span></td><td>${esc(x.why)}<br><i>Example: ${esc(x.example)}</i></td></tr>`).join("")}</table>`;

  function renderRisks(p) {
    const r = state.result;
    p.append(verdict(), h("div", { class: "card" }, h("h2", {}, "Your agent in one picture"), h("p", { class: "hint" }, "What feeds the agent is on the left. What it can do is on the right, with the risk of each power."), h("p", { class: "hint phone-only" }, "Slide the picture sideways to see all of it."), h("div", { class: "chartbox scroll", html: agentMap(r) })),
      h("div", { class: "card" }, h("h2", {}, `${r.threat.risks.length} of the 10 known risks apply`),
        h("p", { class: "hint" }, "The ten come from OWASP, an international group of security volunteers. Harm and likelihood are each scored from 1 to 5, then multiplied. 16 or more is very high, 10 to 15 high, 5 to 9 medium, and below 5 low."),
        wrap(riskTable(r)),
        r.threat.notApplicable.length ? h("details", {}, h("summary", {}, "Risks that do not apply, and why"), h("ul", {}, ...r.threat.notApplicable.map((x) => h("li", {}, `${x.name}: ${x.no}.`)))) : null,
        next("permissions", "Next: check its permissions")));
  }

  /* ---------- 3. Permission check ---------- */
  const COLOUR = { Remove: "red", "Add approval": "red", Narrow: "amber", Keep: "green" };
  const powerTable = (r) => r.powers.length ? `<table class="data stack"><tr><th>Power</th><th>Risk</th><th>Advice</th></tr>${r.powers.map((x) => `<tr><td><b>${esc(x.name)}</b><br><span class="hint">${esc(K.ACTIONS[x.action].label)}; ${esc(lower(K.REACH[x.reach]))}</span></td><td>${pill(x)}${x.reasons.length ? `<br><span class="hint">Because ${esc(x.reasons.join(", "))}.</span>` : ""}</td><td><span class="pill ${COLOUR[x.advice]}">${esc(x.advice)}</span><br>${esc(x.how)}${x.rule ? `<br><span class="hint">${esc(x.rule)}</span>` : ""}</td></tr>`).join("")}</table>` : "<p>No powers were described.</p>";

  function renderPermissions(p) {
    const r = state.result, after = A.coordinator(A.applyAdvice(state.profile));
    const bar = (label, x) => `<tr><th>${label}</th><td>${pill(x.worst)}</td><td>${x.veryHigh}</td><td>${x.high}</td></tr>`;
    p.append(verdict(), h("div", { class: "card" }, h("h2", {}, "Does it need every power it has?"),
      h("p", { class: "hint" }, "The safest agent has the smallest set of powers that still does the job. This idea is called least privilege."), wrap(powerTable(r))),
    h("div", { class: "card" }, h("h2", {}, "Before and after"), h("p", {}, "This is what changes if you follow the permission advice above, and add approval before any message leaves the organisation."),
      wrap(`<table class="data"><tr><th></th><th>Highest risk</th><th>Very high findings</th><th>High findings</th></tr>${bar("Now", r)}${bar("After", after)}</table>`),
      after.worst.score >= 16 ? h("p", { class: "hint" }, "Permissions alone are not enough here. The remaining risks need the safeguards in the action plan" + (after.chains.some((c) => c.id === "leak") ? ", and private information could still be stolen until one link in that chain is cut." : ".")) : null,
      next("combinations", "Next: look for dangerous combinations")));
  }

  /* ---------- 4. Dangerous combinations ---------- */
  function renderCombinations(p) {
    const r = state.result;
    p.append(verdict(), h("div", { class: "card" }, h("h2", {}, "Powers that are safe alone but harmful together"),
      h("p", { class: "hint" }, "A kitchen knife and an open door are both ordinary. Together they can be a problem. Attackers look for combinations like these."),
      r.chains.length ? null : h("div", { class: "result green" }, "None of the seven combinations that this app knows was found. Check again whenever the agent is given a new power.")));
    r.chains.forEach((c) => p.append(h("div", { class: "card" }, h("h2", {}, c.title), h("div", { html: `${pill(c)} <span class="hint">Harm ${c.harm} × likelihood ${c.likely} = ${c.harm * c.likely}${c.fixed ? `, raised to ${c.score} by a fixed rule` : ""}</span>` }),
      h("ol", { class: "chain", "aria-label": "How it could happen" }, ...c.steps.map((s) => h("li", {}, s))),
      h("h3", {}, "Where to break the chain"), h("ul", {}, ...c.breaks.map((b) => h("li", {}, b))))));
    p.append(h("div", { class: "card" }, next("plan", "Next: see the action plan")));
  }

  /* ---------- 5. Action plan ---------- */
  const planTable = (r) => r.plan.length ? `<table class="data stack"><tr><th>Order</th><th>What to do</th><th>Why</th><th>Who</th></tr>${r.plan.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.text.replace(/\.$/, ""))}.</td><td>${esc(x.why)}</td><td>${esc(x.who)}</td></tr>`).join("")}</table>` : "<p>No actions needed for the risks this app checks.</p>";

  function renderPlan(p) {
    const r = state.result;
    p.append(verdict(), h("div", { class: "card" }, h("h2", {}, "What to do, most important first"),
      h("p", { class: "hint" }, "A missing record or stop button always comes first. Dangerous combinations are next, then single powers, then general safeguards."), wrap(planTable(r)),
      h("div", { class: "row" }, h("button", { class: "btn3d gold", type: "button", "data-count": "report", onclick: () => Core.exportReport() }, "Download the report"),
        h("span", { class: "hint" }, "Saved on your own device as a web page. Open it and print to PDF if needed."))));
  }

  /* ---------- 6. Give feedback ---------- */
  function renderFeedback(p) {
    const url = window.APP_CONFIG.msFormsUrl;
    p.append(h("div", { class: "card" }, h("h2", {}, "Help to improve AgentGuard-Sentinel"),
      h("p", {}, "The short form opens in a new tab. It is anonymous unless you choose to leave an email address. Please do not include confidential details about your own systems."),
      h("div", { class: "row" }, h("a", { class: "btn3d gold", href: url, target: "_blank", rel: "noopener", "data-count": "feedback-form" }, "Open the feedback form"))));
  }

  /* ---------- 7. About ---------- */
  function renderAbout(p) {
    p.append(h("div", { class: "card" }, h("h2", {}, "About AgentGuard-Sentinel"),
      h("p", {}, "This app helps the people who approve, buy or look after AI agents to see what could go wrong and what to change first. It was made by Prof Muthu Ramachandran to accompany his Springer books on AI for cybersecurity."),
      h("h3", {}, "What it cannot do"),
      h("ul", {}, h("li", {}, "It checks your description, not the agent itself. A wrong answer gives a wrong result."), h("li", {}, "It uses fixed, published rules. It does not use a chatbot, and version 0.1 has no trained model."),
        h("li", {}, "Its scores have not yet been compared with experts' ratings."), h("li", {}, "A low score does not prove that an agent is safe.")),
      h("h3", {}, "Your privacy"),
      h("p", {}, "Your description stays in this browser tab and disappears when you close or refresh it. The app sends only an anonymous count of visits and button presses, never what you type."),
      h("h3", {}, "Sources"), wrap(`<table class="data"><tr><th>Source</th><th>Used for</th></tr>${K.SOURCES.map(([n, u, w]) => `<tr><td><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a></td><td>${esc(w)}</td></tr>`).join("")}</table>`),
      h("p", { class: "hint" }, `Knowledge last checked: ${K.LAST_CHECKED}. Version ${window.APP_CONFIG.version}.`)));
  }

  /* ---------- start ---------- */
  const loadTour = () => { state.profile = Object.assign({ name: first }, copy(K.EXAMPLES[first])); run(true); Core.open("describe"); };
  const tour = [
    { module: "describe", title: "Meet the agent", text: "This made-up charity assistant reads the inbox, looks up donors, sends replies and deletes old emails. Nobody checks its work.", action: loadTour },
    { module: "risks", title: "What could go wrong", text: "Six of the ten known risks apply. The biggest: someone hides an instruction in an email, and the agent obeys it." },
    { module: "permissions", title: "Does it need every power?", text: "The app says to remove the power to delete, because the job does not need it. The other powers should be narrower." },
    { module: "combinations", title: "Dangerous combinations", text: "Reading outside emails, seeing donor details and sending messages are each ordinary. Together they let a stranger steal the donor list." },
    { module: "plan", title: "The action plan", text: "Recording every action and having a stop button come first. You can download the full report here." },
    { module: "describe", title: "Now try your own", text: "Choose \"My own agent (blank form)\", or change an example and see how the results move." },
  ];
  run(true);
  Core.init({ tour, modules: [
    { id: "describe", icon: "📝", label: "1. Describe your agent", desc: "What it does and can reach", render: renderDescribe, color: "#1F2A44" },
    { id: "risks", icon: "⚠️", label: "2. What could go wrong", desc: "Ten known risks, in plain words", render: renderRisks, color: "#A93226" },
    { id: "permissions", icon: "🔑", label: "3. Permission check", desc: "Keep, narrow, approve or remove", render: renderPermissions, color: "#1B6F7A" },
    { id: "combinations", icon: "🔗", label: "4. Dangerous combinations", desc: "Safe alone, harmful together", render: renderCombinations, color: "#6C3483" },
    { id: "plan", icon: "✅", label: "5. Action plan", desc: "What to fix first, and a report", render: renderPlan, color: "#1E6B3A" },
    { id: "feedback", icon: "💬", label: "6. Give feedback", desc: "Help to improve the app", render: renderFeedback, color: "#8A5A00" },
    { id: "about", icon: "ℹ️", label: "7. About and sources", desc: "Limits, privacy and references", render: renderAbout, color: "#475569" },
  ] });
})();
