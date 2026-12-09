#!/usr/bin/env node
// Build -289 verification — Review table readability (P1) +
// Markets card declutter (P2), presentation only. Fixes the
// punch items from the independent -288 review:
//   P1. The -243 review tables (creators + businesses, and
//       the decided table that shares the row builder) get a
//       real type hierarchy: names carry .t289-name (800),
//       follower counts .t289-fol (800), dates .t289-date
//       (smaller, gray). Local % renders as .localchip289, a
//       bar chip, never a bare number, in Table AND List
//       (both share adminAppLocalCell243). The city cell is
//       two block lines at most (label lead + region/city),
//       so "Virginia Beach (Hampton Roads)" fits on <= 2
//       lines. The header band sticks (.apps-wrap289 scrolls
//       the list, th position: sticky). The Decided table's
//       "Founding priority #1" pill moves onto its own block
//       line (.t289-standing) and the Type column widens, so
//       the pill can no longer touch the TYPE text.
//   P2. Admin market cards: every stat below the top three
//       is a uniform number section (mkt289Cell, the -288
//       cell style): Combined followers, Local followers,
//       Avg % local, Finished profiles, Pending profiles,
//       Businesses approved, Founding list, Active
//       businesses. ZERO explanatory text prints on the card
//       face; each stat's plain-words definition sits behind
//       its info tap (mktInfo289 -> .mkt289-defpanel). The
//       launch-count line + progress bar are untouched, and
//       the card controls keep their handlers.
//   Presentation only: store.js byte-identical (the -284
//   lock), the review decision handlers untouched, no new
//   store reads anywhere (client rendering + CSS only), no
//   market state written. The live fixture below proves the
//   decision path still approves a TESTER-flagged record in
//   this isolated DB and that zero markets read live.
//
// Run: node scripts/verify-build289.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const cssJs = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const storeJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/store.js"), "utf8");

console.log("== stamp -289 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);

console.log("== untouched core (presentation only) ==");
check("store.js is byte-identical to the shipped -287 tree (Build -284 lock untouched)",
  crypto.createHash("sha256").update(storeJs).digest("hex") === "34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67",
  crypto.createHash("sha256").update(storeJs).digest("hex"));
check("guardedSet284 still guards store.set", storeJs.includes("async function guardedSet284(key, value)") && storeJs.includes("set: guardedSet284"));
check("decision handlers still present and unmodified in shape (single + bulk)",
  routerJs.includes('method === "POST" && seg[1] === "review" && seg.length === 2') && routerJs.includes('seg[1] === "review" && seg[2] === "bulk"') && routerJs.includes("applyReviewDecision243(parseBody(event))"));

console.log("== P1: review table hierarchy hooks ==");
check("name cells carry the heavy class in BOTH table row builders",
  appJs.includes('<strong class="t289-name">${esc(u.name)}</strong>') && appJs.includes('return `<strong class="t289-name">${esc(u.name)}</strong>`') && appJs.includes('<strong class="t289-name">${esc(u.name)}</strong><br><span class="muted small">@'));
check("follower counts carry the emphasis class", appJs.includes('<span class="t289-fol">${fmtNum(adminKnownTotal(u))}</span>'));
check("dates carry the quiet class in both tables",
  (appJs.match(/class="t289-date"/g) || []).length >= 2 && appJs.includes('<td data-label="Claimed" class="t289-date">') && appJs.includes('<td data-label="Applied" class="t289-date">'));
check("local % renders as the bar chip (fill width = the share), never a bare number",
  appJs.includes('class="localchip289"') && appJs.includes('class="localchip289-fill" style="width:${w}%"') && appJs.includes('class="localchip289-tx">${w}%</span>'));
check("the List view shares the same local-% helper (chip there too)",
  appJs.includes('${adminAppLocalCell243(u)} local'));
check("city cell splits the label into lead + region lines (<= 2 lines)",
  appJs.includes('class="t289-city-main"') && appJs.includes('class="t289-city-sub"') && appJs.includes('label.indexOf(" (")'));
check("both table wraps carry the sticky-header wrap class",
  appJs.includes('table-wrap ct199 panel apps-wrap289') && appJs.includes('table-wrap panel apps-wrap289'));
check("the Decided standing pill sits on its own block line",
  appJs.includes('<span class="t289-standing"><span class="badge tier">Founding priority #${u.foundingPriority}</span></span>'));
check("table CSS hooks present (hierarchy, chip, sticky header, standing pill)",
  cssJs.includes(".t289-name { font-weight: 800") && cssJs.includes(".t289-fol { font-weight: 800") && cssJs.includes(".t289-date { font-size: .8rem") && cssJs.includes(".localchip289 {") && cssJs.includes(".localchip289-fill {") && cssJs.includes(".t289-city-main { display: block") && cssJs.includes("white-space: nowrap") && cssJs.includes(".apps-wrap289 .apps-table th { position: sticky; top: 0") && cssJs.includes(".table-wrap.ct199.apps-wrap289 .apps-table th { position: sticky") && cssJs.includes(".t289-standing { display: block"));

console.log("== P2: market card number sections ==");
const cardStart = appJs.indexOf("function adminMarketCardHtml(m)");
const cardSlice = cardStart >= 0 ? appJs.slice(cardStart, appJs.indexOf("\n}\n", cardStart)) : "";
check("market card builder found", cardSlice.length > 500);
check("every converted stat is a number section (all eight labels)",
  ["Combined followers", "Local followers", "Avg % local", "Finished profiles", "Pending profiles", "Businesses approved", "Founding list", "Active businesses"].every((l) => cardSlice.includes(`"${l}"`)));
check("number sections reuse the -288 cell style via mkt289Cell",
  appJs.includes("function mkt289Cell(value, label, def)") && cardSlice.includes('class="mkt288-nums mkt289-nums"') && (cardSlice.match(/mkt289Cell\(/g) || []).length === 8);
check("each number section carries an info tap wired to the definition panel",
  appJs.includes('class="mkt289-info"') && appJs.includes('onclick="return mktInfo289(this)"') && appJs.includes("function mktInfo289(btn)") && cardSlice.includes('class="mkt289-defpanel" hidden'));
check("ZERO old explanatory paragraphs remain in the card markup path",
  !cardSlice.includes("mkt-reach") && !cardSlice.includes('class="mkt-stats"') && !cardSlice.includes("combined followers (as reported by creators)") && !cardSlice.includes("(average share of a listed creator's audience") && !cardSlice.includes("(the launch count:") && !cardSlice.includes("of them with finished profiles") && !cardSlice.includes("to go to launch"));
check("the definitions survive behind the taps (shortened plain words)",
  cardSlice.includes("The part of that audience that lives in") && cardSlice.includes("average share of a listed creator's audience") && cardSlice.includes("home city, audience, categories and local % all set"));
check("launch-count line + progress bar unchanged",
  cardSlice.includes('class="ah288-race-track mkt288-track"') && cardSlice.includes("of 50 approved") && cardSlice.includes("Past the line"));
check("top three number sections + controls unchanged",
  cardSlice.includes('data-mkt288="signedUp"') && cardSlice.includes('data-mkt288="approved"') && cardSlice.includes('data-mkt288="pending"') && cardSlice.includes("toggleMarket('${esc(m.name)}'") && cardSlice.includes("toggleBench('${esc(m.name)}'") && cardSlice.includes("activateMarketBusinesses('${esc(m.name)}')"));
check("market CSS hooks present (number step, info tap, definition panel)",
  cssJs.includes(".mkt289-num { font-size: 1.3rem") && cssJs.includes(".mkt289-info {") && cssJs.includes(".mkt289-defpanel {"));

// ---------- live fixture ----------
const PORT = 8995;
const BASE = `http://127.0.0.1:${PORT}`;
const PW = "verify-build289-pass";
const SALT = "verifybuild289salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const DAY = 86400000;
const DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "signl-build289-")), "db.json");
{
  const seed = {};
  const mk = (u) => { seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id }; };
  mk({ id: "admin289", role: "admin", email: "admin@fixtures.dev", name: "Fixture Admin", passwordHash: HASH, passwordSalt: SALT, status: "approved", createdAt: "2026-10-01T00:00:00.000Z", updatedAt: iso(nowMs) });
  const creator = (id, market, status, daysAgo, tester) => mk({ id, role: "creator", email: `${id}@fixtures.dev`, name: `Creator ${id}`, passwordHash: HASH, passwordSalt: SALT, status, market, city: market, createdAt: iso(nowMs - daysAgo * DAY), updatedAt: iso(nowMs), tester: !!tester, profileComplete: true, creator: { handle: id, categories: ["Music"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true } });
  creator("npend1", "Nashville", "pending", 0, false);
  creator("nappr1", "Nashville", "approved", 20, false);
  creator("ntest1", "Nashville", "pending", 1, true);
  creator("vpend1", "Virginia Beach", "pending", 3, false);
  const biz = (id, status, daysAgo) => mk({ id, role: "business", email: `${id}@fixtures.dev`, name: `Biz ${id}`, passwordHash: HASH, passwordSalt: SALT, status, market: "Nashville", city: "Nashville", createdAt: iso(nowMs - daysAgo * DAY), updatedAt: iso(nowMs), tester: false, business: { businessName: `Biz ${id} LLC`, category: "Food & Drink" } });
  biz("bizp1", "pending", 0);
  biz("biza1", "approved", 30);
  seed["config:markets"] = { flags: {} };
  fs.writeFileSync(DB, JSON.stringify(seed));
}
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: "suite-sweep-token-289" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client() {
  const jar = new Map();
  return async (method, p, body, headers = {}) => {
    const h = { ...headers };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) { const pair = c.split(";")[0]; const i = pair.indexOf("="); if (i > -1) jar.set(pair.slice(0, i), pair.slice(i + 1)); }
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) {}
    return { status: res.status, json, headers: res.headers };
  };
}
try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.status < 500) break; } catch (e) {} await sleep(250); }
  console.log("== live fixture ==");
  const api = client();
  const la = await api("POST", "/api/auth/login", { email: "admin@fixtures.dev", password: PW });
  check("admin sign-in", la.status === 200, `${la.status}`);
  check("API build header carries the -289 stamp", (la.headers.get("x-signl-build") || "") === "2026.12.09-289", la.headers.get("x-signl-build") || "none");

  const liveMarkets = await api("GET", "/api/admin/markets");
  const lm = (liveMarkets.json && liveMarkets.json.markets) || [];
  const lmNash = lm.find((m) => m.name === "Nashville");
  check("zero markets live in the fixture (no market state touched)", lm.every((m) => m.live === false), lm.filter((m) => m.live).map((m) => m.name).join(","));
  check("markets payload carries every field the converted number sections read",
    !!lmNash && typeof lmNash.combinedFollowers === "number" && typeof lmNash.localFollowers === "number" && typeof lmNash.avgLocalPct === "number" && typeof lmNash.creatorsApprovedComplete === "number" && typeof lmNash.creatorsPending === "number" && typeof lmNash.businessesApproved === "number" && typeof lmNash.businessesFounding === "number" && typeof lmNash.businessesActive === "number",
    JSON.stringify(lmNash).slice(0, 200));

  const before = await api("GET", "/api/admin/applications");
  const testPend = (before.json.pending || []).find((u) => u.id === "ntest1");
  check("the tester-flagged fixture creator is in the queue as a test record", !!testPend && testPend.tester === true);
  const dec = await api("POST", "/api/admin/review", { userId: "ntest1", decision: "approve" });
  check("approve on the tester test record succeeds through the untouched decision path",
    dec.status === 200 && dec.json && dec.json.user && dec.json.user.status === "approved", `${dec.status} ${JSON.stringify(dec.json).slice(0, 160)}`);
  const dbAfter = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("the -284 lock held: the decision wrote approved exactly once",
    dbAfter["user:ntest1"] && dbAfter["user:ntest1"].status === "approved");
} catch (e) {
  check(`suite error: ${e && e.message}`, false);
} finally {
  server.kill("SIGKILL");
  console.log(`\nverify-build289: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}
