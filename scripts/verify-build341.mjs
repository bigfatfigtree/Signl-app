#!/usr/bin/env node
// verify-build341.mjs — Build -341: Claim First Paint + Early API
// Overlap (Jeff pressing on claim-link speed, 2026-12-12).
// Build -339 fixed the server-side claim-hook compute (hook TTFB
// ~1s), but rendered time-to-invite stayed 5.8-8.7s because the
// invite's first paint was serially gated on: claim document ->
// the 3.35MB app.js download/parse -> init() awaiting bootstrap
// -> render() of the generic invite -> claim-hook upgrade.
// This build changes WHEN bytes move, never WHAT they say:
//   PART 1: the index.html head script builds the SPA's generic
//     claim invite inside .splash-first-paint as the first paint
//     for claim arrivals (DOM APIs + textContent ONLY — handle
//     and market are URL params and must render as inert text),
//     replacing the "Your invite is on its way" loading text.
//     Non-claim arrivals keep the dark splash untouched.
//   PART 2: the head script starts raw fetches for /bootstrap
//     and /auth/me (plus the claim-hook on claim arrivals, keyed
//     by the exact path app.js requests) and stashes them on
//     window.__earlyFetch; app.js's api() consumes a stashed
//     promise once for a GET of that exact path instead of
//     issuing a new fetch, with all existing processing
//     (noteServerBuild, JSON parse, error shaping, GET cache)
//     applying identically.
// Proven here:
//   A. Stamp pins (lib/build.js + shell) read 2026.12.12-341.
//   B. Static pins: head script starts the early fetches and
//      builds the claim paint with textContent; NO innerHTML
//      anywhere in the new shell code; the old ::after loading
//      text is gone from index.html and intro.css; intro.css
//      carries the claim-shell rules in sync.
//   C. Behavioral (the real head script, run in a vm against a
//      fake DOM/fetch): a claim arrival with a markup-bearing
//      handle paints the invite with the handle as INERT TEXT;
//      early fetches fire for bootstrap/auth/me/claim-hook with
//      the exact claim-hook key; a non-claim arrival stashes
//      only bootstrap/auth/me and builds no paint.
//   D. Behavioral (the real api() extracted from app.js): a GET
//      consumes the stashed early promise (no new fetch, entry
//      deleted, one-shot), repeats ride the GET cache, an
//      unstashed GET fetches as today, and a POST never
//      consumes an early entry.
//   E. Diff discipline: the production diff vs the -340 base
//      (7258fec) touches ONLY public/index.html,
//      public/intro.css, public/app.js,
//      netlify/functions/lib/build.js, package.json and this
//      script; the claim door render (renderClaimWelcome) in
//      app.js and claimHookFor / computeCheckedNeighborSet /
//      the founding-lock code in router.js are byte-identical
//      to the base.
// Run: node scripts/verify-build341.mjs
import fs from "node:fs";
import vm from "node:vm";
import { execSync } from "node:child_process";

const root = process.cwd();
const read = (p) => fs.readFileSync(p, "utf8");
const indexHtml = read("public/index.html");
const introCss = read("public/intro.css");
const appJs = read("public/app.js");
const buildJs = read("netlify/functions/lib/build.js");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// ---- A. Stamp pins ----
check("A stamp: lib/build.js BUILD_ID is 2026.12.12-341",
  buildJs.includes('exports.BUILD_ID = "2026.12.12-341";'));
check("A stamp: shell window.__SIGNL_BUILD__ is 2026.12.12-341",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.12-341";'));
check("A stamp: versioned asset params read 2026.12.12-341",
  indexHtml.includes("/app.js?v=2026.12.12-341") &&
  indexHtml.includes("/styles.css?v=2026.12.12-341") &&
  indexHtml.includes("/theme-v2.css?v=2026.12.12-341") &&
  indexHtml.includes("/theme-v3.css?v=2026.12.12-341") &&
  !indexHtml.includes("2026.12.12-340"));

// ---- B. Static pins on the shell code ----
// The -341 head script is the <script> block that mentions __earlyFetch.
const scriptBlocks = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const shell341 = scriptBlocks.find((b) => b.includes("__earlyFetch")) || "";
check("B shell: a head script stashes window.__earlyFetch", shell341.length > 0);
check("B shell: early fetch starts /api/bootstrap in the head script",
  shell341.includes('"/bootstrap": fetch("/api/bootstrap", { credentials: "same-origin" })'));
check("B shell: early fetch starts /api/auth/me in the head script",
  shell341.includes('"/auth/me": fetch("/api/auth/me", { credentials: "same-origin" })'));
check("B shell: claim-hook early fetch keyed by the exact path app.js requests",
  shell341.includes('"/claim-hook?handle=" + encodeURIComponent(handle341 || "") + "&market=" + encodeURIComponent(market341 || "")') &&
  shell341.includes('fetch("/api/claim-hook?handle=" + encodeURIComponent(handle341 || "") + "&market=" + encodeURIComponent(market341 || "")'));
check("B shell: early fetch + paint guarded in try/catch",
  (shell341.match(/try \{/g) || []).length >= 1 && shell341.includes("catch (e)"));
check("B shell: claim paint built with textContent (heading, id line, copy, button)",
  shell341.includes('heading.textContent = "You\'re invited.";') &&
  shell341.includes("idLine.textContent = idParts.join(") &&
  shell341.includes('strong.textContent = "On Magpie, 800 followers who live here beats 90,000 followers who don\'t.";') &&
  shell341.includes('btn.textContent = "Claim my page";') &&
  shell341.includes('document.createTextNode(" Add your platforms in the next step and we count your local followers.")'));
check("B shell: handle shown with @ only from the handle param, parts joined only when present",
  shell341.includes('if (handle341) idParts.push("@" + handle341);') &&
  shell341.includes("if (market341) idParts.push(market341);") &&
  shell341.includes("if (idParts.length)"));
check("B shell: NO innerHTML anywhere in the new shell code (URL params never become markup)",
  !shell341.includes("innerHTML"));
check("B shell: paint lands inside .splash-first-paint and the button is not wired to navigation/submit",
  shell341.includes('document.querySelector(".splash-first-paint")') &&
  shell341.includes("splash.appendChild(wrap)") &&
  !/btn\.(onclick|addEventListener)/.test(shell341) &&
  !shell341.includes("location.href") && !shell341.includes("location.assign"));
check("B shell: the old 'Your invite is on its way' ::after paint is gone from index.html and intro.css",
  !indexHtml.includes('content:"Your invite is on its way"') &&
  !introCss.includes('content: "Your invite is on its way"') &&
  !indexHtml.includes("splash-first-paint::after") &&
  !introCss.includes("splash-first-paint::after"));
check("B shell: claim-shell styles present in BOTH index.html inline CSS and intro.css",
  [".claim-shell-invite", ".claim-shell-h", ".claim-shell-id", ".claim-shell-copy", ".claim-shell-btn"]
    .every((sel) => indexHtml.includes(sel) && introCss.includes(sel)));
check("B shell: generic copy matches the SPA claim door's own generic line",
  appJs.includes("On Magpie, 800 followers who live here beats 90,000 followers who don't.") &&
  appJs.includes("Add your platforms in the next step and we count your local followers.") &&
  shell341.includes("On Magpie, 800 followers who live here beats 90,000 followers who don't."));

// ---- C. Behavioral: run the real head script in a vm ----
function fakeEl(tag) {
  return {
    tagName: tag, className: "", children: [], text: "",
    setAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    set textContent(v) { this.text = String(v); },
    get textContent() { return this.text; },
  };
}
function runShell(search) {
  const splash = fakeEl("div");
  const fetchCalls = [];
  const documentFake = {
    readyState: "complete",
    documentElement: { classList: { add() {} } },
    querySelector(sel) { return sel === ".splash-first-paint" ? splash : null; },
    createElement: (tag) => fakeEl(tag),
    createTextNode: (t) => ({ nodeType: 3, text: String(t) }),
    addEventListener() {},
  };
  const ctx = {
    window: {},
    document: documentFake,
    location: { search },
    URLSearchParams,
    fetch: (url) => { fetchCalls.push(url); return Promise.resolve({ url }); },
  };
  ctx.window = ctx; // window.* lands on the context global, as in a browser
  vm.createContext(ctx);
  vm.runInContext(shell341, ctx);
  return { ctx, splash, fetchCalls };
}
const evilHandle = '<img src=x onerror="alert(1)">';
const claimRun = runShell("?handle=" + encodeURIComponent(evilHandle) + "&market=" + encodeURIComponent("Austin, Texas"));
check("C behavior: claim arrival stashes bootstrap + auth/me + claim-hook early fetches",
  claimRun.fetchCalls.includes("/api/bootstrap") &&
  claimRun.fetchCalls.includes("/api/auth/me") &&
  claimRun.fetchCalls.some((u) => u.startsWith("/api/claim-hook?handle=")),
  JSON.stringify(claimRun.fetchCalls));
check("C behavior: claim-hook stash key is the EXACT path app.js requests",
  Object.prototype.hasOwnProperty.call(claimRun.ctx.__earlyFetch,
    "/claim-hook?handle=" + encodeURIComponent(evilHandle) + "&market=" + encodeURIComponent("Austin, Texas")));
check("C behavior: claim paint built inside the splash (one invite wrapper)",
  claimRun.splash.children.length === 1 && claimRun.splash.children[0].className === "claim-shell-invite",
  `children=${claimRun.splash.children.length}`);
const wrapKids = claimRun.splash.children.length ? claimRun.splash.children[0].children : [];
check("C behavior: heading is 'You're invited.'",
  wrapKids.length >= 1 && wrapKids[0].textContent === "You're invited.");
check("C behavior: markup-bearing handle renders as INERT TEXT in the id line",
  wrapKids.length >= 2 && wrapKids[1].textContent === "@" + evilHandle + " · Austin, Texas",
  wrapKids.length >= 2 ? wrapKids[1].textContent : "no id line");
check("C behavior: copy carries the door's generic line and the button reads 'Claim my page'",
  wrapKids.length === 4 &&
  wrapKids[2].children.length === 2 &&
  wrapKids[2].children[0].textContent === "On Magpie, 800 followers who live here beats 90,000 followers who don't." &&
  wrapKids[3].textContent === "Claim my page");
const plainRun = runShell("");
check("C behavior: non-claim arrival stashes ONLY bootstrap + auth/me and builds no paint",
  plainRun.fetchCalls.length === 2 &&
  Object.keys(plainRun.ctx.__earlyFetch).sort().join(",") === "/auth/me,/bootstrap" &&
  plainRun.splash.children.length === 0,
  JSON.stringify(plainRun.fetchCalls));

// ---- D. Behavioral: the real api() from app.js ----
const apiStart = appJs.indexOf("async function api(method, path, body, opts) {");
const apiEndMarker = appJs.indexOf("// Skeleton loading state", apiStart);
const apiSrc = apiStart >= 0 && apiEndMarker > apiStart
  ? appJs.slice(apiStart, appJs.lastIndexOf("}", apiEndMarker) + 1)
  : "";
check("D static: api() source extracted for the behavioral run", apiSrc.length > 500);
check("D static: api() consumes __earlyFetch for GETs and deletes the entry after use",
  apiSrc.includes("window.__earlyFetch") &&
  apiSrc.includes("delete window.__earlyFetch[path]") &&
  apiSrc.includes("isGet &&") &&
  apiSrc.includes("await early341"));
check("D static: api() documents that the early fetch carries no AbortController signal",
  /early fetch[\s\S]{0,400}NO AbortController signal/.test(apiSrc) || /no AbortController signal/i.test(apiSrc) || apiSrc.includes("carries NO AbortController signal"));

async function runApiBehavior() {
  const getCache = new Map();
  const getInflight = new Map();
  const GET_CACHE_TTL_MS = 30000;
  const cloneJson = (x) => JSON.parse(JSON.stringify(x));
  const noteServerBuild = () => {};
  const pingAdminHomeRefresh212 = () => {};
  const window = { __earlyFetch: {} };
  let fetchCount = 0;
  const fetch = async () => {
    fetchCount += 1;
    return { ok: true, headers: { get: () => null }, json: async () => ({ fresh: fetchCount }) };
  };
  const fakeRes = (payload) => ({ ok: true, headers: { get: () => null }, json: async () => payload });
  const driver = `
    (async () => {
      const out = {};
      window.__earlyFetch["/bootstrap"] = Promise.resolve(fakeRes({ boot: "early" }));
      out.first = await api("GET", "/bootstrap");
      out.fetchCountAfterFirst = fetchCount;
      out.entryDeleted = !Object.prototype.hasOwnProperty.call(window.__earlyFetch, "/bootstrap");
      out.second = await api("GET", "/bootstrap");
      out.fetchCountAfterSecond = fetchCount;
      out.third = await api("GET", "/other");
      out.fetchCountAfterThird = fetchCount;
      window.__earlyFetch["/thing"] = Promise.resolve(fakeRes({ posted: "early" }));
      out.post = await api("POST", "/thing", { a: 1 });
      out.postKeptEntry = Object.prototype.hasOwnProperty.call(window.__earlyFetch, "/thing");
      out.fetchCountAfterPost = fetchCount;
      return out;
    })()`;
  // Direct eval so api() and the driver share this scope's stubs.
  const out = await eval(apiSrc + "\n" + driver);
  return { out, getFetchCount: () => fetchCount };
}
try {
  const { out } = await runApiBehavior();
  check("D behavior: first GET /bootstrap consumes the early promise (payload served, no new fetch)",
    out.first && out.first.boot === "early" && out.fetchCountAfterFirst === 0, JSON.stringify(out));
  check("D behavior: consumed entry is deleted (one-shot)",
    out.entryDeleted === true);
  check("D behavior: repeat GET rides the existing GET cache (still no fetch)",
    out.second && out.second.boot === "early" && out.fetchCountAfterSecond === 0, JSON.stringify(out));
  check("D behavior: an unstashed GET fetches exactly as today",
    out.third && out.third.fresh === 1 && out.fetchCountAfterThird === 1, JSON.stringify(out));
  check("D behavior: a POST never consumes an early entry",
    out.post && out.post.fresh === 2 && out.postKeptEntry === true && out.fetchCountAfterPost === 2, JSON.stringify(out));
} catch (e) {
  check("D behavior: api() behavioral run completes", false, e && e.message);
}

// ---- E. Diff discipline vs the -340 base ----
const BASE = "7258fec";
function git(args) { return execSync(`git ${args}`, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }
try {
  const changed = git(`diff --name-only ${BASE}`).split("\n").filter(Boolean);
  const untracked = git("status --porcelain").split("\n").filter((l) => l.startsWith("??")).map((l) => l.slice(3).trim());
  const allowed = new Set([
    "public/index.html", "public/intro.css", "public/app.js",
    "netlify/functions/lib/build.js", "package.json",
    "scripts/verify-build341.mjs",
  ]);
  const allTouched = [...new Set([...changed, ...untracked])];
  check("E diff: production diff touches ONLY the allowed files",
    allTouched.every((f) => allowed.has(f)), allTouched.join(", "));
  const baseApp = git(`show ${BASE}:public/app.js`);
  const baseRouter = git(`show ${BASE}:netlify/functions/lib/router.js`);
  const routerNow = read("netlify/functions/lib/router.js");
  function extractFn(src, name) {
    const start = src.indexOf(`function ${name}(`);
    if (start < 0) return null;
    const alt = src.indexOf(`async function ${name}(`);
    const s = alt >= 0 && alt < start ? alt : start;
    let depth = 0;
    for (let i = src.indexOf("{", s); i < src.length; i += 1) {
      if (src[i] === "{") depth += 1;
      else if (src[i] === "}") { depth -= 1; if (depth === 0) return src.slice(s, i + 1); }
    }
    return null;
  }
  check("E diff: claim door render (renderClaimWelcome) byte-untouched in app.js",
    extractFn(appJs, "renderClaimWelcome") !== null &&
    extractFn(appJs, "renderClaimWelcome") === extractFn(baseApp, "renderClaimWelcome"));
  check("E diff: router.js (claimHookFor, checkedNeighborSet, founding-lock logic) byte-untouched",
    routerNow === baseRouter &&
    extractFn(routerNow, "claimHookFor") === extractFn(baseRouter, "claimHookFor") &&
    extractFn(routerNow, "computeCheckedNeighborSet") === extractFn(baseRouter, "computeCheckedNeighborSet"));
} catch (e) {
  check("E diff: git discipline checks complete", false, e && e.message);
}

console.log(`\nverify-build341: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
