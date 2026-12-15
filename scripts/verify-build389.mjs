// Build -386 verification: TWO-SWITCH NATIONAL ACTIVATION (dormant).
// Unit: gate matrix + Switch 1 predicate equivalence with
// national.raiserEligibility. API E2E in two phases against the
// real dev server: Phase OFF (no config:nationalActivation
// record) must match -385 behavior; then the suite writes the
// flag record into the test DB file, restarts the server, and
// Phase ON proves the Miami end-to-end. Test store only.
// Run: node scripts/verify-build389.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const require = createRequire(import.meta.url);
const PORT = 8946; const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com"; const ADMIN_PASSWORD = "AdminPass!386x";
const DB = path.join(os.tmpdir(), `signl-verify-build389-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB, "{}");
const store = require("../netlify/functions/lib/store.js");
const national = require("../netlify/functions/lib/national.js");
const activation = require("../netlify/functions/lib/national-activation.js");
let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); } }

// ---------- statics ----------
console.log("== static ==");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const natSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/national.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
check("stamp is 2026.12.15-398 (ship sweep)", buildSrc.includes("2026.12.15-398"));
check("router store.get( count unchanged at 610 occurrences on the merged tree (production -386/-387 added 2 between -385 and -388; this chain adds none)", (routerSrc.match(/store\.get\(/g) || []).length === 610, String((routerSrc.match(/store\.get\(/g) || []).length));
check("activation module owns the flag key", fs.readFileSync(path.join(ROOT, "netlify/functions/lib/national-activation.js"), "utf8").includes('config:nationalActivation'));
check("gate exposes activation state", natSrc.includes("released_by_activation") && natSrc.includes("activationOn"));
check("client card: exact approved line", appJs.includes("National brands and music campaigns: you're live"));
check("client card: exact finish line", appJs.includes("Finish your profile to get activated for national brands and music campaigns"));
check("client card: opening soon line, no counts, no pill, no insider words", (() => { const f = appJs.slice(appJs.indexOf("function activationCardHtml"), appJs.indexOf("function renderPending")); return f.includes("businesses: opening soon") && !/pill/.test(f) && !/scope|vertical/.test(f) && !/\d+ creators/.test(f) && f.includes("a.show"); })());
check("client card wired into pending + founding + live creator homes", (appJs.match(/activationCardHtml\(\)\}/g) || []).length >= 3, String((appJs.match(/activationCardHtml\(\)\}/g) || []).length));
check("music setting wired in profile save", routerSrc.includes("bz.musicSetting = b.musicSetting === true"));

// ---------- unit: gate matrix + predicate ----------
console.log("== unit ==");
{
  await store.set("config:markets", { flags: {} });
  await national.setNationalPublishGate(true, "unit", () => "2026-12-14T00:00:00.000Z");
  let g = await national.nationalPublishGateState({});
  check("gate: stored on + no live + activation absent = holding (=-385)", g.effectiveOn === true && g.activationOn === false && g.effectiveState === "holding", JSON.stringify(g));
  await activation.setNationalActivation(true, "unit", () => "2026-12-14T00:01:00.000Z");
  g = await national.nationalPublishGateState({});
  check("gate: activation ON releases the hold", g.effectiveOn === false && g.releasedByActivation === true && g.effectiveState === "released_by_activation", JSON.stringify(g));
  await national.setNationalPublishGate(false, "unit", () => "2026-12-14T00:02:00.000Z");
  g = await national.nationalPublishGateState({});
  check("gate: stored off + activation ON = off (not released_by_activation)", g.effectiveOn === false && g.effectiveState === "off", JSON.stringify(g));
  await national.setNationalPublishGate(true, "unit", () => "2026-12-14T00:03:00.000Z");
  await activation.setNationalActivation(false, "unit", () => "2026-12-14T00:04:00.000Z");
  g = await national.nationalPublishGateState({ anyMarketLiveByFlag: async () => true });
  check("gate: activation OFF + market live = released_by_launch (=-385)", g.effectiveOn === false && g.effectiveState === "released_by_launch", JSON.stringify(g));
  const deps = { profileCompleteOf: (u) => !!u._complete, isTester: (u) => !!u._tester };
  const cases = [
    { role: "creator", status: "approved", _complete: true, _tester: false },
    { role: "creator", status: "approved", _complete: false, _tester: false },
    { role: "creator", status: "pending", _complete: true, _tester: false },
    { role: "creator", status: "approved", _complete: true, _tester: true },
    { role: "business", status: "approved", _complete: true, _tester: false },
  ];
  check("predicate == raiserEligibility across the matrix (+ role fence)", cases.every((c) => activation.isNationallyActivated(c, deps) === (c.role === "creator" && national.raiserEligibility(c, null, deps).eligible)));
  const payloadOff = activation.activationPayloadForCreator(cases[0], deps, false);
  const payloadOn = activation.activationPayloadForCreator(cases[0], deps, true);
  check("payload: OFF show:false; ON show:true", payloadOff.show === false && payloadOn.show === true && payloadOn.activated === true);
  await store.del("config:nationalActivation"); await store.del("config:nationalPublishGate"); await store.del("config:markets");
}

// ---------- API ----------
function client() { const jar = new Map(); async function call(method, p, body) { const headers = {}; if (body) headers["Content-Type"] = "application/json"; const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined }); for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } } const text = await res.text(); let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; } return { status: res.status, data }; } return call; }
let server = null;
function startServer() { server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1" }, stdio: ["ignore", "pipe", "pipe"] }); server.stderr.on("data", (d) => process.stderr.write("[server] " + d)); }
async function stopServer() { if (server) { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 500)); server = null; } }
async function waitUp() { for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return true; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); } return false; }
const CAMPAIGN = { title: "Try our liquid vitamins, free", whatYouGet: "3 products of your choice, free", whatWeAsk: "Post 1 video and tag the brand", picksCount: 2, raiseByAt: "2999-01-01T00:00:00.000Z", details: "Ships within a week.", categories: [], focusMarkets: ["Miami"] };
try {
  execFileSync("node", ["scripts/qa-build389-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer(); check("dev server boots (phase OFF)", await waitUp());
  const brand = client(), cleo = client(), pending = client(), music = client(), local = client(), admin = client();
  check("sign-ins", (await brand("POST", "/api/auth/login", { email: "brand386@fixtures.dev", password: "FixturePass!386" })).status === 200
    && (await cleo("POST", "/api/auth/login", { email: "miami386@fixtures.dev", password: "FixturePass!386" })).status === 200
    && (await pending("POST", "/api/auth/login", { email: "pending386@fixtures.dev", password: "FixturePass!386" })).status === 200
    && (await music("POST", "/api/auth/login", { email: "music386@fixtures.dev", password: "FixturePass!386" })).status === 200
    && (await local("POST", "/api/auth/login", { email: "local386@fixtures.dev", password: "FixturePass!386" })).status === 200
    && (await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })).status === 200);
  console.log("== phase OFF (=-385) ==");
  const meOff = await cleo("GET", "/api/auth/me");
  check("OFF: creator me activation show:false", meOff.data.user.activation && meOff.data.user.activation.show === false, JSON.stringify(meOff.data.user.activation));
  const patchMusic = await music("PATCH", "/api/me/profile", { musicSetting: true });
  check("OFF: music setting saves on the business record (record-level only)", patchMusic.status === 200 && patchMusic.data.user.business.musicSetting === true, JSON.stringify(patchMusic.data).slice(0, 200));
  const musicCreateOff = await music("POST", "/api/national/campaigns", CAMPAIGN);
  check("OFF: music business still cannot create a national campaign", musicCreateOff.status === 403, String(musicCreateOff.status));
  const c1 = await brand("POST", "/api/national/campaigns", CAMPAIGN);
  check("OFF: national campaign created, vertical general", c1.status === 201 && c1.data.campaign.vertical === "general", JSON.stringify(c1.data).slice(0, 200));
  const p1 = await brand("POST", `/api/national/campaigns/${c1.data.campaign.id}/publish`, {});
  check("OFF: publish held as awaiting_release (gate stored on)", p1.status === 200 && p1.data.campaign.status === "awaiting_release" && p1.data.gate.effectiveState === "holding" && p1.data.gate.activationOn === false, JSON.stringify(p1.data).slice(0, 300));
  const feedOff = await cleo("GET", "/api/national/feed");
  check("OFF: held campaign invisible in creator feed", feedOff.status === 200 && !(feedOff.data.campaigns || []).some((c) => c.id === c1.data.campaign.id));
  const paidOff = await local("POST", "/api/bookings/paid", { creatorId: "creator-miami386" });
  check("OFF: Miami local paid booking refused, market not live", paidOff.status === 403 && /has not launched yet/.test(paidOff.data.error || ""), JSON.stringify(paidOff.data).slice(0, 200));

  console.log("== flip the flag in the TEST store only, restart ==");
  await stopServer();
  const dbObj = JSON.parse(fs.readFileSync(DB, "utf8"));
  dbObj["config:nationalActivation"] = { on: true, updatedAt: new Date().toISOString(), updatedBy: "verify-build389" };
  fs.writeFileSync(DB, JSON.stringify(dbObj));
  startServer(); check("dev server boots (phase ON)", await waitUp());
  // sessions live in the DB file, so the same clients stay signed in
  console.log("== phase ON ==");
  const meOn = await cleo("GET", "/api/auth/me");
  check("ON: Miami creator activation show:true, activated, homeMarket Miami", meOn.data.user.activation && meOn.data.user.activation.show === true && meOn.data.user.activation.activated === true && meOn.data.user.activation.homeMarket === "Miami", JSON.stringify(meOn.data.user.activation));
  const mePend = await pending("GET", "/api/auth/me");
  check("ON: pending creator show:true, not activated, homeMarket Miami", mePend.data.user.activation && mePend.data.user.activation.show === true && mePend.data.user.activation.activated === false && mePend.data.user.activation.homeMarket === "Miami", JSON.stringify(mePend.data.user.activation));
  const gateView = await admin("GET", "/api/admin/national");
  check("ON: admin gate reads released_by_activation, activationOn true", gateView.data.gate && gateView.data.gate.effectiveState === "released_by_activation" && gateView.data.gate.activationOn === true, JSON.stringify(gateView.data.gate));
  const c2 = await brand("POST", "/api/national/campaigns", { ...CAMPAIGN, title: "National launch campaign, free" });
  const p2 = await brand("POST", `/api/national/campaigns/${c2.data.campaign.id}/publish`, {});
  check("ON: national publish goes straight to open", p2.status === 200 && p2.data.campaign.status === "open" && p2.data.gate.effectiveState === "released_by_activation", JSON.stringify(p2.data).slice(0, 300));
  const feedOn = await cleo("GET", "/api/national/feed");
  check("ON: Miami creator sees the open national campaign in feed", (feedOn.data.campaigns || []).some((c) => c.id === c2.data.campaign.id));
  const raise = await cleo("POST", `/api/national/campaigns/${c2.data.campaign.id}/raise`, {});
  check("ON: Miami creator raises a hand end to end", raise.status === 200 && raise.data.hand.status === "raised", JSON.stringify(raise.data));
  const mc = await music("POST", "/api/national/campaigns", { ...CAMPAIGN, title: "New song launch, free" });
  check("ON: music business creates a national campaign, vertical music", mc.status === 201 && mc.data.campaign.vertical === "music", JSON.stringify(mc.data).slice(0, 250));
  const mp = await music("POST", `/api/national/campaigns/${mc.data.campaign.id}/publish`, {});
  check("ON: music campaign publishes to open", mp.status === 200 && mp.data.campaign.status === "open", JSON.stringify(mp.data).slice(0, 250));
  const disc = await music("GET", "/api/national/discover?market=Miami");
  check("ON: music campaign discovery targets Miami creators", disc.status === 200 && (disc.data.creators || []).some((c) => c.creatorId === "creator-miami386"), JSON.stringify(disc.data).slice(0, 250));
  const feedMusic = await cleo("GET", "/api/national/feed");
  check("ON: Miami creator sees the music campaign in feed", (feedMusic.data.campaigns || []).some((c) => c.id === mc.data.campaign.id));
  const localCreateOn = await local("POST", "/api/national/campaigns", CAMPAIGN);
  check("ON: plain Miami local business still cannot create a national campaign", localCreateOn.status === 403, String(localCreateOn.status));
  const paidOn = await local("POST", "/api/bookings/paid", { creatorId: "creator-miami386" });
  check("ON: Miami local paid booking still refused, market not live", paidOn.status === 403 && /has not launched yet/.test(paidOn.data.error || ""), JSON.stringify(paidOn.data).slice(0, 200));
  const dbEnd = JSON.parse(fs.readFileSync(DB, "utf8"));
  const flags = (dbEnd["config:markets"] && dbEnd["config:markets"].flags) || {};
  check("end: zero markets live in the test store", Object.values(flags).every((v) => !v), JSON.stringify(flags));
} catch (e) { check("suite completed without exception", false, String(e && e.stack || e)); }
finally { await stopServer(); }
console.log(`\nverify-build389: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
