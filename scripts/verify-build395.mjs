#!/usr/bin/env node
// Build -395 verification: THE FOUNDING LAUNCH BANNER. Every
// approved account whose world has not launched yet sees a premium
// banner at the top of its home (creator, business, music artist
// and label, manager): "Launching soon" + Jeff's thanks + the
// set-up-your-profile line. The gate keys off state the app already
// tracks: founding.marketLive (creator), businessPreLaunch (local
// business), and the two-switch activation payload (national,
// music, manager). Pending accounts never see it.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const PORT = 8955; const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com"; const ADMIN_PASSWORD = "AdminPass!395x";
const DB = path.join(os.tmpdir(), `signl-verify-build395-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); } }
console.log("== static ==");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const themeSrc = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
check("stamp is 2026.12.15-405 in build.js", buildSrc.includes('exports.BUILD_ID = "2026.12.15-405"'));
check("stamp is 2026.12.15-405 in the shell", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-405"') && (indexHtml.match(/2026\.12\.15-404/g) || []).length >= 5);
check("LOADER RULE: router store.get( count still 619 (610 at the -395 banner base + 2 sanctioned from the -395 page-signup merge: handlePageSignup's point get of the just-created user record and its fresh re-read before the welcome-outcome stamp; + 1 sanctioned from Build -399: the pageview beacon-rows snapshot point get of PAGE_VIEW_SNAPSHOT_KEY399; single-record reads by primary key, no prefix scans); + 3 sanctioned from Build -402: the bizapp converter's point gets (bizapp record, prior converted user, email index), keyed reads in the intake/admin conversion path only, no prefix scans; + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)", (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));
check("copy verbatim: headline, thanks body, profile line", [
  'const FLB395_HEAD = "Launching soon";',
  'const FLB395_BODY = "Thanks for signing up, and for being a founding member. We are launching in the coming weeks, and we will notify you as soon as we do.";',
  'const FLB395_NEXT = "In the meantime, go ahead and set up your profile so you are ready to go when we launch.";',
].every((x) => appJs.includes(x)));
const flbBlock = appJs.slice(appJs.indexOf("const FLB395_HEAD"), appJs.indexOf("function renderFoundingHome()"));
check("no em dashes in the banner block", !flbBlock.includes("—"));
check("gate: approval is the trigger", flbBlock.includes('if (!u || u.status !== "approved") return false;'));
check("gate: paused or closed accounts are excluded", flbBlock.includes('u.standing.state !== "good"'));
check("gate: creator keys off the founding summary", flbBlock.includes('if (u.role === "creator") return !!(u.founding && !u.founding.marketLive);'));
check("gate: manager keys off the activation payload", flbBlock.includes('if (u.role === "manager") return !(u.activation && u.activation.show);'));
check("gate: music and national business key off the activation payload", flbBlock.includes('if (world === "music" || musicPayloadOf(u) || (u.business && u.business.scope === "national")) return !(u.activation && u.activation.show);'));
check("gate: local business keys off businessPreLaunch", flbBlock.includes("return businessPreLaunch(u);"));
check("banner markup: one section, kicker, head, body, next line", ['<section class="flb395" data-founding-banner="395">', '<div class="flb395-kick">Founding member</div>', '<h2 class="flb395-head">${FLB395_HEAD}</h2>', '<p class="flb395-body">${FLB395_BODY}</p>', '<p class="flb395-next">${FLB395_NEXT}</p>'].every((x) => flbBlock.includes(x)));
check("inserted on the creator founding home, Dashboard only", appJs.includes('${tab === "Dashboard" ? foundingLaunchBannerHtml(u) : ""}'));
check("inserted on the business home, Home only", (() => { const seg = appJs.slice(appJs.indexOf("function renderBusinessDash()"), appJs.indexOf("function renderBusinessDash()") + 1400); return seg.includes('${tab === "Home" ? foundingLaunchBannerHtml(u) : ""}'); })());
check("inserted on the national business home, Home only", (() => { const seg = appJs.slice(appJs.indexOf("function renderNationalBusinessDash()"), appJs.indexOf("function renderNationalBusinessDash()") + 2400); return seg.includes('${tab === "Home" ? foundingLaunchBannerHtml(u) : ""}'); })());
check("inserted on the manager home, Home only", (() => { const seg = appJs.slice(appJs.indexOf("function renderManagerDash()"), appJs.indexOf("function renderManagerDash()") + 700); return seg.includes('${tab === "Home" ? foundingLaunchBannerHtml(u) : ""}'); })());
check("inserted on the music home, under the head, music world", appJs.includes('${foundingLaunchBannerHtml(state.user, "music")}'));
check("premium CSS: deep blue ink gradient band with the blue-to-green hairline", themeSrc.includes(".flb395 {") && themeSrc.includes("linear-gradient(165deg, #0E4066 0%, #0A2E4A 52%, #062137 100%)") && themeSrc.includes(".flb395:before") && themeSrc.includes("linear-gradient(92deg, #0A9BDB 0%, #00C2A8 55%, #35D465 100%)"));
check("premium CSS: kicker, big head, body and next-line styles present", [".flb395-kick {", ".flb395-head {", ".flb395-body {", ".flb395-next {"].every((x) => themeSrc.includes(x)));
check("server: /auth/me sends the activation flag to business and manager too", routerSrc.includes('user.role === "creator" || user.role === "business" || user.role === "manager"') && routerSrc.includes(': { show: !!actOn };'));
check("server: the creator keeps its fuller activation payload", routerSrc.includes("nationalActivation.activationPayloadForCreator(user, { profileCompleteOf, isTester }, actOn)"));
function client() { const jar = new Map(); async function call(method, p, body, raw) { const headers = {}; if (body) headers["Content-Type"] = "application/json"; const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" }); for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } } const text = await res.text(); if (raw) return { status: res.status, headers: res.headers, text }; let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; } return { status: res.status, data, headers: res.headers }; } return call; }
let server = null;
function startServer() { server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1", SIGNL_TOKEN_ENC_KEY: "verify-395-key", SIGNL_SWEEP_TOKEN: "sweep-395" }, stdio: ["ignore", "pipe", "pipe"] }); server.stderr.on("data", (d) => process.stderr.write("[server] " + d)); }
async function waitUp() { for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return r; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); } return null; }
const PW = "FixturePass!395";
async function meAs(email) { const c = client(); const login = await c("POST", "/api/auth/login", { email, password: PW }); if (login.status !== 200) return { c, user: null, login }; const me = await c("GET", "/api/auth/me"); return { c, user: (me.data && me.data.user) || null, login }; }
try {
  execFileSync("node", ["scripts/qa-build395-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer(); const bootRes = await waitUp(); check("dev server boots", !!bootRes);
  check("bootstrap carries the -395 stamp", !!bootRes && bootRes.headers.get("x-signl-build") === "2026.12.15-405", bootRes && String(bootRes.headers.get("x-signl-build")));
  const boot0 = await (await fetch(BASE + "/api/bootstrap")).json();
  check("zero markets live at the start", !!boot0.launch && Object.values(boot0.launch.marketLive).every((v) => v === false));

  const cr = await meAs("approved395@fixtures.dev");
  check("approved creator: /auth/me carries founding with marketLive false", !!cr.user && !!cr.user.founding && cr.user.founding.marketLive === false, JSON.stringify(cr.user && cr.user.founding).slice(0, 160));
  check("approved creator: activation payload present, flag off", !!cr.user && !!cr.user.activation && cr.user.activation.show === false);
  const pd = await meAs("pending395@fixtures.dev");
  check("pending creator: status is pending (the banner gate stays shut)", !!pd.user && pd.user.status === "pending", JSON.stringify(pd.user && pd.user.status));
  const bz = await meAs("foundingbiz395@fixtures.dev");
  check("founding business: activation payload present, flag off", !!bz.user && !!bz.user.activation && bz.user.activation.show === false, JSON.stringify(bz.user && bz.user.activation));
  const ar = await meAs("artist395@fixtures.dev");
  check("music artist: music payload present, activation flag off", !!ar.user && !!ar.user.music && !!ar.user.activation && ar.user.activation.show === false, JSON.stringify(ar.user && { music: !!ar.user.music, activation: ar.user.activation }));
  const lb = await meAs("label395@fixtures.dev");
  check("music label: music payload present, activation flag off", !!lb.user && !!lb.user.music && !!lb.user.activation && lb.user.activation.show === false);
  const mg = await meAs("manager395@fixtures.dev");
  check("manager: activation payload present, flag off", !!mg.user && !!mg.user.activation && mg.user.activation.show === false, JSON.stringify(mg.user && mg.user.activation));

  // The state tie, proven live: flip the master activation flag on
  // and every national/music/manager payload must report show:true
  // (the banner gate closes); flip the Nashville market live and
  // the creator's founding summary must report marketLive true.
  const admin = client();
  const alogin = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin login works", alogin.status === 200, String(alogin.status));
  const mOn = await admin("POST", "/api/admin/activation/master", { on: true });
  check("admin flips the activation flag on", mOn.status === 200 && !!mOn.data.activation && mOn.data.activation.on === true, JSON.stringify(mOn.data).slice(0, 160));
  const bz2 = await meAs("foundingbiz395@fixtures.dev");
  check("flag on: business payload reports show true (banner would stop)", !!bz2.user && !!bz2.user.activation && bz2.user.activation.show === true);
  const mg2 = await meAs("manager395@fixtures.dev");
  check("flag on: manager payload reports show true (banner would stop)", !!mg2.user && !!mg2.user.activation && mg2.user.activation.show === true);
  const mOff = await admin("POST", "/api/admin/activation/master", { on: false });
  check("admin flips the activation flag back off", mOff.status === 200 && !!mOff.data.activation && mOff.data.activation.on === false);
  const tg = await admin("POST", "/api/admin/markets/toggle", { market: "Nashville", live: true });
  check("admin flips Nashville live in the fixture", tg.status === 200, String(tg.status) + " " + JSON.stringify(tg.data).slice(0, 120));
  const cr2 = await meAs("approved395@fixtures.dev");
  check("market live: creator founding summary reports marketLive true (banner would stop)", !!cr2.user && !!cr2.user.founding && cr2.user.founding.marketLive === true, JSON.stringify(cr2.user && cr2.user.founding).slice(0, 160));
  await admin("POST", "/api/admin/markets/toggle", { market: "Nashville", live: false });
  const bootEnd = await (await fetch(BASE + "/api/bootstrap")).json();
  check("zero markets live at the end", !!bootEnd.launch && Object.values(bootEnd.launch.marketLive).every((v) => v === false));
} catch (e) { check("suite completed without exception", false, String(e && e.stack || e)); }
finally { if (server) { server.kill("SIGTERM"); } }
console.log(`\nverify-build395: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
