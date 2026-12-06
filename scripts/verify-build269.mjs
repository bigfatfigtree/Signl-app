#!/usr/bin/env node
// Build -269 fixture suite: multi-account + custom platform
// audience stacks (Jeff, 2026-12-04). A creator's local and
// total counts include ALL of their accounts: several accounts
// on the same platform, and platforms Magpie does not list
// (free-text name + handle + count), counted exactly like the
// listed ones. The stored totals map keeps its number-per-key
// shape (extended with "custom:<slug>" keys) so every total,
// market count and recount downstream reads as before; the
// account detail rides creator.audienceAccounts and is
// reconciled against the totals on read.
//
// Pins: the -269 stamp; normalization of every new shape
// (accounts array, entry-form map values, custom by label /
// by name / by key); totals and legacy compatibility (every
// pre--269 record shape totals byte-identically); the abuse
// caps and dedupe; label/handle sanitization; the read
// reconciliation; audienceView's account listing; the admin
// correction plan's new shapes; and a live fixture run:
// register with accounts -> profile PATCH with accounts ->
// admin repairs dryRun + apply -> platform totals agree with
// hand math throughout. No record deletions anywhere.
//
// Run: node scripts/verify-build269.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -269 ==");
check("BUILD_ID is 2026.12.06-276", buildJs.includes('exports.BUILD_ID = "2026.12.06-276"'));
check("shell stamp is 2026.12.06-276 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.06-276"') && (indexHtml.match(/2026\.12\.06-276/g) || []).length >= 5);
check("app.js stamp is 2026.12.06-276", indexHtml.includes("/app.js?v=2026.12.06-276"));

const R = require(path.join(ROOT, "netlify/functions/lib/router.js"));
const { normalizeAudienceAccounts, normalizeAudienceStack, audienceStackOf, audienceTotalOf, audienceAccountsOf, audienceView, audienceCorrectionPlan, customPlatformKey, sanitizeCustomPlatformLabel } = R;

console.log("== normalization: the new shapes ==");
check("helpers exported", [normalizeAudienceAccounts, audienceStackOf, audienceTotalOf, audienceAccountsOf, audienceView, customPlatformKey].every((f) => typeof f === "function"));
const two = normalizeAudienceAccounts([
  { platform: "instagram", handle: "@main", count: 20000 },
  { platform: "instagram", handle: "@second", count: "12.6k" },
  { platform: "tiktok", handle: "@tt", count: 3000 },
]);
check("two Instagram accounts sum into the platform total", two.stack.instagram === 32600, JSON.stringify(two.stack));
check("accounts array keeps both Instagram entries", two.accounts.filter((a) => a.platform === "instagram").length === 2);
check("total across platforms stacks", Object.values(two.stack).reduce((s, n) => s + n, 0) === 35600);
const byLabel = normalizeAudienceAccounts([{ platform: "custom", label: "Weibo", handle: "@wb", count: "1.2k" }]);
check("custom by label keys custom:weibo and stacks", byLabel.stack["custom:weibo"] === 1200 && byLabel.accounts[0].label === "Weibo");
const byName = normalizeAudienceAccounts([{ platform: "Naver TV", count: 700 }]);
check("custom by typed platform name keys and labels", byName.stack["custom:naver-tv"] === 700 && byName.accounts[0].label === "Naver TV");
const byKey = normalizeAudienceAccounts([{ platform: "custom:weibo", label: "Weibo", count: 500 }]);
check("custom by key stacks", byKey.stack["custom:weibo"] === 500);
const mapForm = normalizeAudienceStack({ instagram: [{ handle: "a", count: 100 }, { handle: "b", count: 50 }], "custom:weibo": 700, custom: [{ label: "Naver TV", count: 300 }] });
check("map form: entry arrays sum, custom key + custom list land", mapForm.instagram === 150 && mapForm["custom:weibo"] === 700 && mapForm["custom:naver-tv"] === 300, JSON.stringify(mapForm));
check("map form: unknown bare keys still drop (legacy strictness)", Object.keys(normalizeAudienceStack({ myspace: 100 })).length === 0);
check("garbage counts drop, never shrink", normalizeAudienceAccounts([{ platform: "instagram", count: "lots" }]).accounts.length === 0);
check("human counts parse in entries ('32.6k' -> 32600)", normalizeAudienceAccounts([{ platform: "instagram", count: "32.6k" }]).stack.instagram === 32600);

console.log("== caps, dedupe, sanitization ==");
const manyPlat = normalizeAudienceAccounts(Array.from({ length: 12 }, (_, i) => ({ platform: "tiktok", handle: "h" + i, count: 10 })));
check("cap: 10 accounts per platform", manyPlat.accounts.length === 10 && manyPlat.stack.tiktok === 100);
const manyCustom = normalizeAudienceAccounts(Array.from({ length: 12 }, (_, i) => ({ platform: "custom", label: "Plat " + i, count: 10 })));
check("cap: 10 custom platforms", manyCustom.accounts.length === 10);
const huge = normalizeAudienceAccounts([{ platform: "instagram", count: 5e9 }]);
check("cap: per-account count capped at 100,000,000", huge.stack.instagram === 100000000);
const dupe = normalizeAudienceAccounts([
  { platform: "instagram", handle: "@Main", count: 100 },
  { platform: "instagram", handle: "@main", count: 250 },
  { platform: "instagram", handle: "@other", count: 100 },
]);
check("dedupe: same platform+handle keeps the larger count once", dupe.accounts.length === 2 && dupe.stack.instagram === 350, JSON.stringify(dupe.accounts));
const dupeEmpty = normalizeAudienceAccounts([{ platform: "instagram", count: 100 }, { platform: "instagram", count: 300 }]);
check("dedupe: handle-less duplicates merge", dupeEmpty.accounts.length === 1 && dupeEmpty.stack.instagram === 300);
check("label sanitized: whitespace collapsed + 40-char cap", sanitizeCustomPlatformLabel("  My   Very Long Platform Name That Goes On Forever  ").length === 40 && !sanitizeCustomPlatformLabel("a  b").includes("  "));
check("custom key slugs the label", customPlatformKey("Naver TV!") === "custom:naver-tv");
check("custom key refuses an unsluggable label", customPlatformKey("!!!") === null);
const longHandle = normalizeAudienceAccounts([{ platform: "instagram", handle: "@" + "x".repeat(200), count: 10 }]);
check("handle capped at 80 chars", (longHandle.accounts[0].handle || "").length === 80);

console.log("== legacy compatibility: totals byte-identical ==");
const legacyCases = [
  [{ followerCount: 8400 }, 8400],
  [{ followerCount: 8400, audienceStack: {} }, 8400],
  [{ followerCount: 12000, audienceStack: { instagram: 12000, tiktok: 3000 } }, 15000],
  [{ followerCount: 32, audienceStack: { instagram: 32, tiktok: 134 } }, 166],
  [{ audienceStack: { instagram: "32.6k", youtube: 1200 } }, 33800],
  [{}, 0],
];
for (const [rec, want] of legacyCases) check(`legacy total ${JSON.stringify(rec)} -> ${want}`, audienceTotalOf(rec) === want, String(audienceTotalOf(rec)));
check("legacy stack reads identically", JSON.stringify(audienceStackOf({ followerCount: 4000, audienceStack: {} })) === JSON.stringify({ instagram: 4000 }));
check("legacy record synthesizes one account from its link handle", (() => { const a = audienceAccountsOf({ followerCount: 5000, audienceStack: { instagram: 5000 }, handle: "mainact", primaryPlatform: "instagram" }); return a.length === 1 && a[0].count === 5000 && a[0].handle === "mainact"; })());

console.log("== read reconciliation ==");
const stored = { audienceStack: { instagram: 150 }, audienceAccounts: [{ platform: "instagram", handle: "a", count: 100 }, { platform: "instagram", handle: "b", count: 50 }], followerCount: 150, handle: "mainact", primaryPlatform: "instagram" };
check("stored detail stands when sums match the totals", audienceAccountsOf(stored).length === 2);
const moved = { ...stored, audienceStack: { instagram: 999 }, followerCount: 999 };
const movedAccts = audienceAccountsOf(moved);
check("a moved total collapses the detail to the total (numbers never disagree)", movedAccts.length === 1 && movedAccts[0].count === 999 && movedAccts[0].handle === "a");

console.log("== audienceView ==");
const view = audienceView({ audienceStack: { instagram: 150, "custom:weibo": 1200 }, audienceAccounts: [{ platform: "instagram", handle: "a", count: 100 }, { platform: "instagram", handle: "b", count: 50 }, { platform: "custom:weibo", label: "Weibo", handle: "wb", count: 1200 }], followerCount: 150, handle: "mainact", primaryPlatform: "instagram" });
check("view total includes custom platforms", view.total === 1350, String(view.total));
const igView = view.platforms.find((p) => p.platform === "instagram");
check("view lists both Instagram accounts", !!igView && Array.isArray(igView.accounts) && igView.accounts.length === 2 && igView.count === 150);
const wbView = view.platforms.find((p) => p.platform === "custom:weibo");
check("view shows the custom platform under its typed name", !!wbView && wbView.label === "Weibo" && wbView.custom === true && wbView.count === 1200);

console.log("== correction plan: new shapes ==");
const base = { followerCount: 1000, audienceStack: { instagram: 1000 }, handle: "mainact", primaryPlatform: "instagram" };
const planA = audienceCorrectionPlan(base, { audienceAccounts: [{ platform: "instagram", handle: "a", count: "10k" }, { platform: "instagram", handle: "b", count: 500 }, { platform: "custom", label: "Weibo", count: "2k" }] });
check("plan: accounts patch replaces detail and totals follow", !planA.error && planA.stack.instagram === 10500 && planA.stack["custom:weibo"] === 2000 && planA.totalAudience === 12500 && planA.accounts.length === 3, JSON.stringify(planA));
const planB = audienceCorrectionPlan(base, { followerCount: "12k" });
check("plan: followerCount sets the Instagram total, detail collapses to it", !planB.error && planB.stack.instagram === 12000 && planB.accounts.filter((a) => a.platform === "instagram").length === 1);
const planC = audienceCorrectionPlan(base, { audienceStack: { instagram: [{ handle: "a", count: 700 }, { handle: "b", count: 300 }] } });
check("plan: entry-form stack value lands as accounts", !planC.error && planC.stack.instagram === 1000 && planC.accounts.length === 2);
check("plan: unknown bare platform still refused", !!audienceCorrectionPlan(base, { audienceStack: { myspace: 100 } }).error);

console.log("== channels (public page + payloads) ==");
const chans = R.channelsFor226({ handle: "qa269", primaryPlatform: "instagram", followerCount: 20000, audienceStack: { instagram: 22500, tiktok: 3000, "custom:weibo": 1200 }, audienceAccounts: [{ platform: "instagram", handle: "qa269", count: 20000 }, { platform: "instagram", handle: "secondact", count: 2500 }, { platform: "custom:weibo", label: "Weibo", handle: "wb269", count: 1200 }], localAudiencePct: 50 });
check("channels list every account as its own row", chans.filter((x) => x.platform === "instagram").length === 2 && chans.some((x) => x.handle === "secondact" && x.followers === 2500), JSON.stringify(chans));
check("channels carry the custom platform under its typed name + handle", chans.some((x) => x.label === "Weibo" && x.handle === "wb269" && x.followers === 1200));
check("channel local math sums to the pre-split figure (22,500 x 50%)", Math.round(chans.reduce((s, x) => s + (x.followers != null && x.localPct != null ? (x.followers * x.localPct) / 100 : 0), 0)) === 11250);
check("channel followers still sum to the total", chans.reduce((s, x) => s + (x.followers || 0), 0) === 26700);

console.log("== client + route wiring (static) ==");
check("client carries the accounts editor", appJs.includes('id="p-accounts"') && appJs.includes("pfAddAccount") && appJs.includes("collectProfileAccounts"));
check("client save sends audienceAccounts", appJs.includes("audienceAccounts: collectProfileAccounts()"));
check("client totals include account rows", appJs.includes("#p-accounts .acct-count"));
check("repairs route stores plan accounts", routerJs.includes("c.audienceAccounts = plan.accounts"));
check("profile PATCH accepts audienceAccounts", routerJs.includes("b.audienceAccounts !== undefined"));
check("handle gate strips account handles", routerJs.includes("accounts: e.accounts.map((a) => ({ ...a, handle: undefined }))"));
check("no payments flag touched by this build's server diff markers", !routerJs.includes("PAYMENTS_LIVE = true") && !routerJs.includes("paymentsLive: true"));

// ---------- live fixture run ----------
console.log("== fixture E2E: register -> PATCH -> repairs -> totals ==");
const PORT = 8979;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "b269@signl.test";
const ADMIN_PW = "verify-269-admin-pass";
const PW = "fixture-pass-269";
const DAY = 86400000;
const now0 = Date.now();
const iso = (t) => new Date(t).toISOString();

function makeClient(base) {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const piece of setCookie.split(/,(?=[^;]+=)/)) {
      const m = piece.trim().match(/^([^=]+)=([^;]*)/);
      if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); }
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* html */ }
    return { status: res.status, data, text };
  };
}

async function runFixture() {
  const salt = "b269fixturesalt";
  const hash = crypto.scryptSync(PW, salt, 64).toString("hex");
  const seed = {
    id: "b269-seed", role: "creator", email: "seed@b269.dev", name: "Seed Legacy", passwordSalt: salt, passwordHash: hash,
    status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(now0 - 9 * DAY), updatedAt: iso(now0 - 9 * DAY), reviewedAt: iso(now0 - 9 * DAY),
    creator: { handle: "seedlegacy", primaryPlatform: "instagram", followerCount: 15000, totalAudience: 15000, audienceStack: { instagram: 12000, tiktok: 3000 }, categories: ["Food & Drink"], localAudiencePct: 55, tierBand: "Locals", profileComplete: true, publicPage: true, hasPhoto: false, bio: "" },
  };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-269-"));
  const dbFile = path.join(tmp, "db.json");
  fs.writeFileSync(dbFile, JSON.stringify({ [`user:${seed.id}`]: seed, [`email:${seed.email}`]: { userId: seed.id } }));
  const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD: ADMIN_PW },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      try { const r = await fetch(`${BASE}/api/bootstrap`); up = r.ok; } catch (e) { /* not up */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    if (!up) throw new Error("dev server did not come up");

    const admin = makeClient(BASE);
    const login = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PW });
    check("fixture admin login", login.status === 200, String(login.status));
    const totals0 = await admin("GET", "/api/admin/platform-totals");
    check("seed totals: platform followers = 15,000 (legacy record unchanged)", totals0.status === 200 && totals0.data.totalFollowers === 15000, JSON.stringify(totals0.data && totals0.data.totalFollowers));

    // Register a creator carrying the new shape end to end.
    const reg = makeClient(BASE);
    const regR = await reg("POST", "/api/auth/register", {
      role: "creator", email: "multi@b269.dev", password: "fixture-pass-269", name: "Multi Account",
      market: "Nashville", city: "Nashville", handle: "multiacct", primaryPlatform: "instagram",
      followerCount: "20k", categories: ["Food & Drink"], localAudiencePct: 50,
      agreedTerms: true, agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true,
      audienceAccounts: [
        { platform: "instagram", handle: "@multiacct", count: "20k" },
        { platform: "instagram", handle: "@multiacct2", count: 2500 },
        { platform: "custom", label: "Weibo", handle: "@wb", count: "1.2k" },
      ],
    });
    check("register with audienceAccounts accepted", regR.status === 200 || regR.status === 201, `${regR.status} ${regR.text.slice(0, 200)}`);
    const me1 = await reg("GET", "/api/auth/me");
    const c1 = me1.data && me1.data.user ? me1.data.user.creator : (me1.data && me1.data.creator);
    check("registered stack: instagram total sums both accounts", !!c1 && c1.audienceStack.instagram === 22500, JSON.stringify(c1 && c1.audienceStack));
    check("registered stack: custom platform counted", !!c1 && c1.audienceStack["custom:weibo"] === 1200);
    check("registered totalAudience stacks everything", !!c1 && c1.totalAudience === 23700, String(c1 && c1.totalAudience));
    check("registered detail keeps all three accounts", !!c1 && Array.isArray(c1.audienceAccounts) && c1.audienceAccounts.length === 3);

    // Profile PATCH with a changed account set.
    const patchR = await reg("PATCH", "/api/me/profile", {
      audienceAccounts: [
        { platform: "instagram", handle: "@multiacct", count: 20000 },
        { platform: "instagram", handle: "@multiacct2", count: 2500 },
        { platform: "instagram", handle: "@multiacct3", count: "1k" },
        { platform: "custom", label: "Weibo", handle: "@wb", count: 1200 },
        { platform: "tiktok", handle: "@tt", count: 300 },
      ],
    });
    check("profile PATCH with audienceAccounts accepted", patchR.status === 200, `${patchR.status} ${patchR.text.slice(0, 200)}`);
    const me2 = await reg("GET", "/api/auth/me");
    const c2 = me2.data && me2.data.user ? me2.data.user.creator : (me2.data && me2.data.creator);
    check("patched total = 20,000+2,500+1,000+1,200+300 = 25,000", !!c2 && c2.totalAudience === 25000, String(c2 && c2.totalAudience));
    check("patched detail keeps five accounts", !!c2 && Array.isArray(c2.audienceAccounts) && c2.audienceAccounts.length === 5);

    // Admin repairs: dryRun first (no write), then apply.
    const uid = me2.data && me2.data.user ? me2.data.user.id : (me2.data && me2.data.id);
    const dry = await admin("POST", "/api/admin/repairs/audience", { userId: uid, dryRun: true, audienceStack: { "custom:weibo": "3k" } });
    check("repairs dryRun plans the custom correction", dry.status === 200 && dry.data.dryRun === true && dry.data.after.totalAudience === 26800, JSON.stringify(dry.data && dry.data.after));
    const meDry = await reg("GET", "/api/auth/me");
    const cDry = meDry.data && meDry.data.user ? meDry.data.user.creator : (meDry.data && meDry.data.creator);
    check("dryRun wrote nothing", !!cDry && cDry.totalAudience === 25000);
    const applied = await admin("POST", "/api/admin/repairs/audience", { userId: uid, audienceStack: { "custom:weibo": "3k" } });
    check("repairs apply lands and reads back", applied.status === 200 && applied.data.readBack.totalAudience === 26800 && applied.data.readBack.audienceStack["custom:weibo"] === 3000, JSON.stringify(applied.data && applied.data.readBack));

    // Platform totals agree with hand math: seed 15,000 + multi 26,800.
    const totals1 = await admin("GET", "/api/admin/platform-totals");
    check("platform totals agree (15,000 + 26,800 = 41,800)", totals1.status === 200 && totals1.data.totalFollowers === 41800, JSON.stringify(totals1.data && totals1.data.totalFollowers));
  } finally {
    server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 400));
  }
}

try {
  await runFixture();
} catch (e) {
  fail++;
  console.log("  FAIL  harness: " + e.message);
}
console.log(`\nverify-build269: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
