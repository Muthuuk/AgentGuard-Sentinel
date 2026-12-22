/* agents.js - the agents inside AgentGuard-Sentinel. No screens here, so every function can be tested by itself.
 *
 *   permissionAgent  looks at each power and suggests: keep, narrow, add approval or remove
 *   threatAgent      scores the ten OWASP risks for AI agents
 *   chainAgent       looks for powers that are safe alone but harmful together
 *   coordinator      runs all three and merges the findings into one action plan
 *
 * Risk = harm (1 to 5) x likelihood (1 to 5). Fixed rules can raise a score but never lower it.
 * Bands, as in Trust-Sentinel: 16+ very high, 10-15 high, 5-9 medium, below 5 low.
 */
(function (global) {
  "use strict";
  const K = global.AGKnowledge || require("./knowledge.js");
  const clamp = (n) => Math.max(1, Math.min(5, Math.round(n)));

  function band(score) {
    if (score >= 16) return { level: "Very high", colour: "red" };
    if (score >= 10) return { level: "High", colour: "red" };
    if (score >= 5) return { level: "Medium", colour: "amber" };
    return { level: "Low", colour: "green" };
  }

  /** Fill gaps and drop unknown values, so a half-finished form can never break a check. */
  function normalise(raw) {
    const p = raw || {};
    const pick = (v, table, def) => (Object.prototype.hasOwnProperty.call(table, v) ? v : def);
    return {
      name: String(p.name || "My agent").slice(0, 80),
      job: pick(p.job, K.JOBS, "other"), kind: pick(p.kind, K.KINDS, "planner"),
      outside: !!p.outside, memory: !!p.memory, addons: !!p.addons,
      powers: (p.powers || []).map((x) => {
        const action = pick(x.action, K.ACTIONS, "read");
        // Unknown answers take the riskier choice.
        return { name: String(x.name || K.ACTIONS[action].label).slice(0, 80), action, reach: pick(x.reach, K.REACH, "all"), undo: pick(x.undo, K.UNDO, "no"),
          approval: pick(x.approval, K.APPROVAL, "none"), needed: x.needed !== false, flag: !!x.flag };
      }),
      safeguards: (p.safeguards || []).filter((id) => K.SAFEGUARDS.some((s) => s.id === id)),
    };
  }

  /** Facts that several agents need. */
  function facts(p) {
    return {
      has: (action) => p.powers.some((x) => x.action === action),
      acting: p.powers.filter((x) => x.action !== "read"),
      wide: p.powers.filter((x) => x.reach === "all"),
      privateRead: p.powers.some((x) => x.action === "read" && x.flag),
      sendsOut: p.powers.some((x) => x.action === "send" && x.flag),
    };
  }

  /** Harm of one power: starts from its action, and rises if it reaches everything, cannot be undone or shows private data. */
  function powerHarm(x) {
    return clamp(K.ACTIONS[x.action].harm + (x.reach === "all" ? 1 : 0) + (x.undo === "no" ? 1 : 0) + (x.action === "read" && x.flag ? 1 : 0));
  }

  /* ---------- permission agent ---------- */
  function permissionAgent(raw) {
    const p = normalise(raw), job = K.JOBS[p.job];
    return p.powers.map((x) => {
      const harm = powerHarm(x), reasons = [];
      // Approval matters for actions, not for reading. Reading is made safer by giving narrow access.
      let likely = x.action === "read" ? clamp(3 - (p.safeguards.includes("leastAccess") ? 1 : 0))
        : clamp({ none: 4, after: 3, before: 2 }[x.approval] + (p.outside ? 1 : 0) - (p.safeguards.includes("limits") ? 1 : 0));
      let score = harm * likely, rule = "";
      if (K.ACTIONS[x.action].risky && x.approval !== "before") {
        // Fixed rule 1
        if (score < 10) score = 10;
        rule = "Fixed rule: this kind of action is never below high unless a person approves it first.";
      }
      if (x.reach === "all") reasons.push("it reaches everything");
      if (x.undo === "no") reasons.push("it cannot be undone");
      if (x.action === "read" && x.flag) reasons.push("it shows private information");
      if (x.action === "send" && x.flag) reasons.push("it can go outside the organisation");
      if (x.approval === "none" && x.action !== "read") reasons.push("nobody checks it");
      const unusual = !!job.expects && !job.expects.includes(x.action);

      let advice, how;
      if (!x.needed) { advice = "Remove"; how = "The job does not need this power, so take it away."; } // Fixed rule 3
      else if (K.ACTIONS[x.action].risky && x.approval !== "before") { advice = "Add approval"; how = "Have a person approve each one before it happens." + (x.reach === "all" ? " Also limit how far it reaches." : ""); }
      else if (x.reach === "all") { advice = "Narrow"; how = "Limit it to one team, folder or customer at a time."; }
      else if (x.action === "send" && x.flag && x.approval === "none") { advice = "Add approval"; how = "Have a person check messages before they leave the organisation."; }
      else { advice = "Keep"; how = "No change needed for now."; }
      if (x.needed && unusual) how += ` This is unusual for "${job.label.toLowerCase()}", so check that it is really needed.`;
      return Object.assign({}, x, { harm, likely, score, rule, reasons, unusual, advice, how }, band(score));
    });
  }

  /* ---------- threat agent ---------- */
  function threatAgent(raw) {
    const p = normalise(raw), f = facts(p);
    const applies = [], notApplicable = [];
    K.RISKS.forEach((r) => {
      if (!r.when(p, f)) { notApplicable.push({ id: r.id, name: r.name, no: r.no }); return; }
      // The agent's most harmful related power decides how bad this risk could get.
      const related = r.uses === "any" ? p.powers : r.uses === "acting" ? f.acting : r.uses === "wide" ? f.wide : r.uses === "run" ? p.powers.filter((x) => x.action === "run") : [];
      const harm = clamp(Math.max(r.harm, ...related.map(powerHarm)));
      const present = r.controls.filter((c) => p.safeguards.includes(c)).length;
      const likely = clamp(4 + (r.extra || 0) - 3 * (present / r.controls.length));
      const score = harm * likely;
      applies.push(Object.assign({ id: r.id, owasp: r.owasp, name: r.name, example: r.example, why: r.why(p, f), harm, likely, score,
        missing: r.controls.filter((c) => !p.safeguards.includes(c)) }, band(score)));
    });
    applies.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    return { risks: applies, notApplicable };
  }

  /* ---------- chain agent ---------- */
  function chainAgent(raw) {
    const p = normalise(raw), f = facts(p);
    return K.COMBINATIONS.filter((c) => c.when(p, f)).map((c) => {
      const acts = c.action ? p.powers.filter((x) => x.action === c.action) : [];
      const approved = acts.length > 0 && acts.every((x) => x.approval === "before");
      let likely = 4 - (approved ? 2 : 0) - (p.safeguards.includes("inputCheck") ? 1 : 0);
      if (c.id === "code" && p.safeguards.includes("sandbox")) likely -= 1;
      if (c.id === "plant" && p.safeguards.includes("memoryCheck")) likely -= 1;
      if (c.id === "relay" && p.safeguards.includes("agentIdentity")) likely -= 1;
      likely = clamp(likely);
      const score = Math.max(c.harm * likely, c.floor || 0); // Fixed rule 2 is the floor on "leak"
      return Object.assign({ id: c.id, title: c.title, steps: c.steps, breaks: c.breaks, fix: c.fix, action: c.action, harm: c.harm, likely, score, fixed: !!c.floor && c.harm * likely < c.floor }, band(score));
    }).sort((a, b) => b.score - a.score);
  }

  /* ---------- coordinator ---------- */
  function coordinator(raw) {
    const p = normalise(raw);
    const powers = permissionAgent(p), threat = threatAgent(p), chains = chainAgent(p);
    const S = (id) => K.SAFEGUARDS.find((s) => s.id === id);
    const plan = [], add = (tier, text, why, who, score) => plan.push({ tier, text, why, who, score, first: tier === 1 });
    // Tier 1 = record and stop button, 2 = dangerous combinations, 3 = single powers, 4 = general safeguards.

    // Fixed rule 4: no record or no stop button always comes first.
    if (!p.safeguards.includes("log")) add(1, S("log").fix, "Without a record, nobody can tell what went wrong.", S("log").who, 25);
    if (!p.safeguards.includes("stop")) add(1, S("stop").fix, "If it goes wrong, every minute counts.", S("stop").who, 25);
    chains.forEach((c) => add(2, c.fix, c.title + ".", "Manager and IT", c.score));
    const covered = chains.map((c) => c.action).filter(Boolean); // approval already advised by a combination
    powers.filter((x) => x.advice !== "Keep" && !(x.advice === "Add approval" && covered.includes(x.action))).forEach((x) => add(3, `${x.advice}: "${x.name}". ${x.how}`, x.reasons.length ? `Because ${x.reasons.join(", ")}.` : "It is not needed.", "Agent owner", x.score));
    // Each missing safeguard is ranked by the worst risk it would reduce, then by how many risks it helps.
    K.SAFEGUARDS.filter((s) => !p.safeguards.includes(s.id) && s.id !== "log" && s.id !== "stop").forEach((s) => {
      const helps = threat.risks.filter((r) => r.missing.includes(s.id));
      if (helps.length) add(4, s.fix, `Reduces ${helps.length} ${helps.length === 1 ? "risk" : "risks"}, including: ${helps[0].name.charAt(0).toLowerCase() + helps[0].name.slice(1)}.`, s.who, helps[0].score + helps.length / 100);
    });
    plan.sort((a, b) => a.tier - b.tier || b.score - a.score);

    const all = powers.concat(threat.risks, chains);
    const worst = all.reduce((m, x) => Math.max(m, x.score), 0);
    const count = (lvl) => all.filter((x) => x.level === lvl).length;
    return { profile: p, powers, threat, chains, plan, worst: Object.assign({ score: worst }, band(worst)), veryHigh: count("Very high"), high: count("High") };
  }

  /** The same agent after the permission advice is followed: used for the before-and-after view. */
  function applyAdvice(raw) {
    const p = normalise(raw);
    const advice = permissionAgent(p);
    p.powers = p.powers.filter((x, i) => advice[i].advice !== "Remove").map((x) => {
      const y = Object.assign({}, x);
      if (K.ACTIONS[y.action].risky || (y.action === "send" && y.flag)) y.approval = "before";
      if (y.reach === "all") y.reach = "team";
      return y;
    });
    return p;
  }

  const A = { band, normalise, facts, powerHarm, permissionAgent, threatAgent, chainAgent, coordinator, applyAdvice };
  if (typeof module !== "undefined" && module.exports) module.exports = A;
  global.AGAgents = A;
})(typeof window !== "undefined" ? window : globalThis);
