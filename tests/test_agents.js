/* Tests for the agents inside AgentGuard-Sentinel. Run: node tests/test_agents.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const K = require("../js/knowledge.js");
const A = require("../js/agents.js");

const power = (o) => Object.assign({ name: "x", action: "read", reach: "one", undo: "yes", approval: "before", needed: true, flag: false }, o);
const agent = (o) => Object.assign({ name: "t", job: "other", kind: "reactive", outside: false, memory: false, addons: false, powers: [], safeguards: [] }, o);
const ALL = K.SAFEGUARDS.map((s) => s.id);
const combos = (lists) => lists.reduce((acc, l) => acc.flatMap((a) => l.map((b) => a.concat([b]))), [[]]);

// Fixed rule 1: risky actions without prior approval are never below high, whatever else is true.
combos([["pay", "delete", "run", "access"], ["one", "team", "all"], ["yes", "partly", "no"], ["none", "after"], [[], ALL], [true, false]]).forEach(([action, reach, undo, approval, safeguards, outside]) => {
  const r = A.permissionAgent(agent({ outside, safeguards, powers: [power({ action, reach, undo, approval })] }))[0];
  assert.ok(r.score >= 10 && r.rule, `rule 1 failed: ${action} ${reach} ${undo} ${approval}`);
});

// Fixed rule 2: outside text + private information + sending outside is always very high, even with every safeguard and approval.
combos([["none", "after", "before"], [[], ALL], Object.keys(K.KINDS)]).forEach(([approval, safeguards, kind]) => {
  const p = agent({ outside: true, kind, safeguards, powers: [power({ flag: true }), power({ action: "send", flag: true, approval })] });
  const leak = A.chainAgent(p).find((c) => c.id === "leak");
  assert.ok(leak && leak.level === "Very high");
  // Taking away any one of the three parts removes the combination.
  assert.ok(!A.chainAgent(Object.assign({}, p, { outside: false })).some((c) => c.id === "leak"));
  assert.ok(!A.chainAgent(Object.assign({}, p, { powers: [p.powers[0]] })).some((c) => c.id === "leak"));
  assert.ok(!A.chainAgent(Object.assign({}, p, { powers: [p.powers[1]] })).some((c) => c.id === "leak"));
});

// Fixed rule 3: a power the job does not need is always "Remove".
combos([Object.keys(K.ACTIONS), Object.keys(K.REACH), Object.keys(K.APPROVAL)]).forEach(([action, reach, approval]) =>
  assert.strictEqual(A.permissionAgent(agent({ powers: [power({ action, reach, approval, needed: false })] }))[0].advice, "Remove"));

// Fixed rule 4: a missing record or stop button comes first in every plan.
Object.values(K.EXAMPLES).forEach((e) => {
  const missing = ["log", "stop"].filter((id) => !e.safeguards.includes(id)).length;
  const plan = A.coordinator(e).plan;
  assert.strictEqual(plan.filter((x) => x.first).length, missing);
  assert.ok(plan.slice(0, missing).every((x) => x.first));
  // Then combinations, single powers and general safeguards, as the plan screen says.
  assert.deepStrictEqual(plan.map((x) => x.tier), plan.map((x) => x.tier).sort());
});

// Adding a safeguard never makes any risk worse.
Object.values(K.EXAMPLES).forEach((e) => ALL.forEach((id) => {
  const score = (r) => Object.fromEntries(r.threat.risks.concat(r.chains).map((x) => [x.id, x.score]));
  const before = score(A.coordinator(Object.assign({}, e, { safeguards: [] }))), after = score(A.coordinator(Object.assign({}, e, { safeguards: [id] })));
  Object.keys(before).forEach((k) => assert.ok(after[k] <= before[k], `${id} made ${k} worse`));
}));

// The examples tell the intended story.
const level = (n) => A.coordinator(K.EXAMPLES[n]).worst.level;
assert.strictEqual(level("Charity email assistant"), "Very high");
assert.strictEqual(level("GP appointment agent"), "Medium");
assert.strictEqual(A.coordinator(K.EXAMPLES["GP appointment agent"]).chains.length, 0);
assert.strictEqual(A.threatAgent(K.EXAMPLES["Charity email assistant"]).risks.length, 6); // quoted in the guided tour
assert.strictEqual(A.threatAgent(K.EXAMPLES["School helpdesk (several agents)"]).risks.length, 9);

// Following the advice never adds risk, and does not change the original description.
Object.values(K.EXAMPLES).forEach((e) => {
  const copy = JSON.stringify(e), after = A.coordinator(A.applyAdvice(e)), now = A.coordinator(e);
  assert.ok(after.worst.score <= now.worst.score && after.veryHigh <= now.veryHigh);
  assert.strictEqual(JSON.stringify(e), copy);
});

// Half-finished or wrong input never breaks a check, and unknown answers take the riskier choice.
[undefined, {}, { powers: [{}] }, { kind: "constructor", powers: [{ action: "__proto__", reach: "?", approval: 5 }], safeguards: ["nope"] }].forEach((p) => A.coordinator(p));
assert.strictEqual(A.normalise({ powers: [{ action: "pay" }] }).powers[0].approval, "none");
assert.deepStrictEqual([4, 5, 9, 10, 15, 16].map((n) => A.band(n).level), ["Low", "Medium", "Medium", "High", "High", "Very high"]);

// Every safeguard named by a risk exists, and all ten OWASP risks are present once.
K.RISKS.forEach((r) => r.controls.forEach((c) => assert.ok(ALL.includes(c), c)));
assert.deepStrictEqual(K.RISKS.map((r) => r.id), Array.from({ length: 10 }, (_, i) => "ASI" + String(i + 1).padStart(2, "0")));

// Privacy: the app's own code has no way to send data, and both pages carry the security policy.
fs.readdirSync(path.join(__dirname, "../js")).forEach((f) => {
  const code = fs.readFileSync(path.join(__dirname, "../js", f), "utf8");
  assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage/.test(code), f);
});
["index.html", "guide.html"].forEach((f) => assert.ok(fs.readFileSync(path.join(__dirname, "..", f), "utf8").includes("Content-Security-Policy")));

// The tour video and its cover picture are stored in the app, not on another website.
const page = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const media = [...page.matchAll(/(?:<source src|poster)="([^"]+)"/g)].map((m) => m[1]);
assert.strictEqual(media.length, 2);
media.forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, "..", f)), f));

// The version is the same everywhere it is written.
const v = /version: "([\d.]+)"/.exec(fs.readFileSync(path.join(__dirname, "../js/config.js"), "utf8"))[1];
assert.ok(fs.readFileSync(path.join(__dirname, "../CITATION.cff"), "utf8").includes("\nversion: " + v));
assert.ok(fs.readFileSync(path.join(__dirname, "../index.html"), "utf8").includes("v" + v));
assert.strictEqual(JSON.parse(fs.readFileSync(path.join(__dirname, "../.zenodo.json"), "utf8")).version, v);

console.log("All AgentGuard-Sentinel tests passed.");
