#!/usr/bin/env node
// Build -389 verification: MAGPIE STREET TEAM DOOR, Phase 1.
// The front door (four cards, Jeff's order, Creator preselected),
// the music split, the three music signups on the SAME register
// and login system, role fencing (plain creator + plain business
// receive NO music payload or surface), the dual-hat flip, and
// the music-off business payload proving unchanged vs base.
// Music rides business.musicSetting (the activation build's
// field); this build adds no second flag and no store reads on
// the /auth/me path (router store.get count pinned at 610).
// Run: node scripts/verify-build391.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const require = createRequire(import.meta.url);
const PORT = 8951; const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com"; const ADMIN_PASSWORD = "AdminPass!389x";
const DB = path.join(os.tmpdir(), `signl-verify-build391-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); } }

// ---------- statics ----------
console.log("== static ==");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const stSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/streetteam.js"), "utf8");
check("stamp is 2026.12.15-401 (ship sweep)", fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8").includes("2026.12.15-401"));
check("LOADER RULE: router store.get( count unchanged at 610 (the -388 pin)", (routerSrc.match(/store\.get\(/g) || []).length === 610, String((routerSrc.match(/store\.get\(/g) || []).length));
check("streetteam module is pure: zero store reads", !/store\.|require\(\"\.\/store\"\)/.test(stSrc));
check("music fence reads business.musicSetting only (no second flag invented)", stSrc.includes("musicSetting === true") && !/musicEnabled|musicOn/.test(stSrc.replace(/musicSetting/g, "")));
check("register stamps the music setting via the streetteam door", routerSrc.includes('b.musicDoor === "streetteam"') && routerSrc.includes("user.business.musicSetting = true"));
check("PATCH /me/profile accepts musicSetting (activation-build field)", routerSrc.includes("bz.musicSetting = b.musicSetting === true"));
const doorSeg = appJs.slice(appJs.indexOf("function renderDoor()"), appJs.indexOf("function doorPickSet"));
const order = ["I'm a creator / influencer", "I'm a business", "I manage creators", "I want creators to promote my music"].map((t) => doorSeg.indexOf(t));
check("door: four cards in Jeff's order", order.every((v, i) => v > -1 && (i === 0 || v > order[i - 1])), JSON.stringify(order));
check("door: Creator preselected by default", doorSeg.includes('state.doorPick || "creator"') && doorSeg.includes("Magpie Street Team."));
check("door: exact door copy", doorSeg.includes("What brings you to Magpie?") && doorSeg.includes("Four doors, one login. Pick the one that sounds like you. You can add another later, on the same login."));
check("split: three ways with exact headings", appJs.includes("Just you, a roster, or shows?") && appJs.includes("Continue as an artist") && appJs.includes("Continue with a roster"));
check("signups: three kinds on the same register", ["doMusicSignup(event, 'label')", "doMusicSignup(event, 'promoter')", "doMusicSignup(event, 'artist')"].every((t) => appJs.includes(t)) && appJs.includes('api("POST", "/auth/register"'));
check("dashboards: three kinds render from the server music payload", appJs.includes("musicPayloadOf") && appJs.includes('m.kind === "label"') && appJs.includes('m.kind === "promoter"'));
check("menus: label/promoter/artist rows verbatim anchors", ["Dates across the roster", "Settlement &amp; closeout", "Your venues &amp; rooms", "Moments worth amplifying", "Your proof file"].every((t) => appJs.includes(t)));
check("dual-hat: music menu carries the switch-hat row riding switchSide180", appJs.includes("Switch hat: your creator side") && appJs.includes("return switchSide180()"));
console.log("== fix pass (review F1/F2/F3/F5/F6 + double logo) ==");
check("F5 desktop door: GET STARTED kicker + photo + two-column grid in renderDoor, no in-page logo", doorSeg.includes("Get started") && doorSeg.includes("/assets/streetteam-door.webp") && doorSeg.includes("st-doorgrid") && !doorSeg.includes("/assets/logo.png"));
check("F5 desktop door: photo asset exists on disk", fs.existsSync(path.join(ROOT, "public/assets/streetteam-door.webp")));
check("F1 artist signup: four date rows with design wording", appJs.includes("Two shows / a short tour") && appJs.includes("A few dates in a row. Add them together and they sit on your home as one tour.") && appJs.includes("&ldquo;Neon Weather,&rdquo; out Fri Feb 27. Pre-save starts the moment you add it."));
check("F2 label signup: Second team seat row restored and captured", appJs.includes("Second team seat") && appJs.includes('val("st-seat2")') && stSrc.includes("secondSeat"));
check("F3 terms checkbox matches the standing business signup verbatim", appJs.includes("I agree to the Terms of Service and Privacy Policy, and to account and marketing emails from Magpie. I also agree that booking a creator I met on Magpie off the platform breaks this agreement."));
check("F6 menus: Menu title + kick, card grouping, per-row icon chips, sign-out text row", appJs.includes('<div class="st-ptitle">Menu</div>') && appJs.includes("st-mcard") && appJs.includes("stMIcon(ST_MICONS") && appJs.includes('class="st-signout"'));
check("NO Will promote music switch anywhere in the client", !appJs.includes("Will promote music"));
check("no creator counts on music screens (no N creators strings in the Street Team block)", (() => { const blk = appJs.slice(appJs.indexOf("Magpie Street Team (music door)"), appJs.indexOf("function renderSignin()")); return !/\d[\d,]*\s+creators/.test(blk) && !/—/.test(blk); })());
check("terms on the music home payload: 97% / 90-day / first campaign free with clarifier", stSrc.includes("creatorKeepsPct: 97") && stSrc.includes("licenseDays: 90") && stSrc.includes("You still pay or comp the creator."));
check("ticket wording verbatim where used", !appJs.includes("Just tickets to your show") || appJs.includes("Just tickets to your show for them to post about."));

// ---------- unit ----------
console.log("== unit ==");
const st = require("../netlify/functions/lib/streetteam.js");
check("unit: fence off for plain business / creator / musicOpen-only business", st.musicSettingOf({ role: "business", business: {} }) === false && st.musicSettingOf({ role: "creator", business: { musicSetting: true } }) === false && st.musicSettingOf({ role: "business", business: { musicOpen: true } }) === false);
check("unit: payload null for non-music, shaped for music", st.musicPayloadFor({ role: "business", business: {} }) === null && st.musicPayloadFor({ role: "business", name: "June", business: { musicSetting: true, musicKind: "label", businessName: "Harborline", musicProfile: { roster: [{ name: "June Harbor" }] } } }).roster.length === 1);
check("unit: sanitizer drops junk rows and caps strings", st.sanitizeMusicProfile({ roster: [{ name: "" }, { name: "Ok" }], rooms: "nope" }, "label").roster.length === 1);

// ---------- API ----------
function client() { const jar = new Map(); async function call(method, p, body) { const headers = {}; if (body) headers["Content-Type"] = "application/json"; const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined }); for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } } const text = await res.text(); let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; } return { status: res.status, data }; } return call; }
let server = null;
function startServer() { server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1" }, stdio: ["ignore", "pipe", "pipe"] }); server.stderr.on("data", (d) => process.stderr.write("[server] " + d)); }
async function stopServer() { if (server) { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 500)); server = null; } }
async function waitUp() { for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return true; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); } return false; }
try {
  execFileSync("node", ["scripts/qa-build391-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer(); check("dev server boots", await waitUp());

  console.log("== fencing: seeded plain accounts ==");
  const pc = client(), pb = client(), hat = client();
  check("sign-ins", (await pc("POST", "/api/auth/login", { email: "plaincreator389@fixtures.dev", password: "FixturePass!389" })).status === 200
    && (await pb("POST", "/api/auth/login", { email: "plainbiz389@fixtures.dev", password: "FixturePass!389" })).status === 200
    && (await hat("POST", "/api/auth/login", { email: "hat389@fixtures.dev", password: "FixturePass!389" })).status === 200);
  const meCreator = await pc("GET", "/api/auth/me");
  check("plain creator /auth/me carries NO music key", meCreator.status === 200 && !("music" in meCreator.data.user), JSON.stringify(Object.keys(meCreator.data.user)));
  const meBiz = await pb("GET", "/api/auth/me");
  check("plain business /auth/me carries NO music key (music-off business unchanged)", meBiz.status === 200 && !("music" in meBiz.data.user) && meBiz.data.user.business.musicSetting === undefined);
  check("plain creator streetteam home refused 403", (await pc("GET", "/api/streetteam/home")).status === 403);
  check("plain business streetteam home refused 403", (await pb("GET", "/api/streetteam/home")).status === 403);
  check("plain business cannot add roster artists", (await pb("POST", "/api/streetteam/artists", { artist: { name: "Nope" } })).status === 403);

  console.log("== the three music signups, live through the real register ==");
  const mk = (kind, extra) => ({ role: "business", agreedTerms: true, market: "Nashville", password: "FixturePass!389", musicDoor: "streetteam", musicKind: kind, ...extra });
  const a = client();
  const ra = await a("POST", "/api/auth/register", mk("artist", { businessName: "June Harbor", name: "June Calloway", email: "artist389@fixtures.dev", city: "Nashville", musicProfile: { displayName: "June Harbor", contactName: "June Calloway", genre: "Americana", homeBase: "Nashville, TN", musicLinks: "Spotify" } }));
  check("artist signup creates a business account on the same login system (201 + session)", ra.status === 201 && ra.data.user.role === "business", JSON.stringify(ra.data).slice(0, 200));
  const mea = await a("GET", "/api/auth/me");
  check("artist: music payload kind artist, setting on, simple shape (no roster)", mea.data.user.music && mea.data.user.music.kind === "artist" && mea.data.user.music.roster.length === 0 && mea.data.user.business.musicSetting === true, JSON.stringify(mea.data.user.music).slice(0, 200));
  const homeA = await a("GET", "/api/streetteam/home");
  check("artist: streetteam home 200 with terms (97 / 90 / free-first clarifier)", homeA.status === 200 && homeA.data.music.terms.creatorKeepsPct === 97 && homeA.data.music.terms.licenseDays === 90 && /pay or comp/.test(homeA.data.music.terms.firstCampaignNote));
  const dAdd = await a("POST", "/api/streetteam/dates", { date: { title: "Neon Weather drops", kind: "release", date: "Fri Feb 27", city: "Nashville" } });
  check("artist: first date saves on the same record", dAdd.status === 200 && dAdd.data.music.dates.length === 1);

  const l = client();
  const rl = await l("POST", "/api/auth/register", mk("label", { businessName: "Harborline Records", name: "Alex Rowe", email: "label389@fixtures.dev", city: "Nashville", musicProfile: { displayName: "Harborline Records", contactName: "Alex Rowe", homeBase: "Nashville, TN", roster: [{ name: "June Harbor", genre: "Americana", homeBase: "Nashville" }, { name: "Marlowe", genre: "Soul", homeBase: "Memphis" }] } }));
  check("label signup 201", rl.status === 201, JSON.stringify(rl.data).slice(0, 160));
  const mel = await l("GET", "/api/auth/me");
  check("label: roster account under one login (2 artists ride the payload)", mel.data.user.music && mel.data.user.music.kind === "label" && mel.data.user.music.roster.length === 2, JSON.stringify(mel.data.user.music).slice(0, 220));
  const addA = await l("POST", "/api/streetteam/artists", { artist: { name: "The Wandering Sons", genre: "Indie folk", homeBase: "Asheville" } });
  check("label: add an artist post-signup (roster grows to 3)", addA.status === 200 && addA.data.music.roster.length === 3);
  check("artist account cannot add roster artists", (await a("POST", "/api/streetteam/artists", { artist: { name: "Nope" } })).status === 403);

  const pr = client();
  const rp = await pr("POST", "/api/auth/register", mk("promoter", { businessName: "Riverline Presents", name: "Dan Whitfield", email: "promoter389@fixtures.dev", city: "Nashville", musicProfile: { displayName: "Riverline Presents", contactName: "Dan Whitfield", homeBase: "Nashville, TN", rooms: [{ name: "The Foundry", capacity: 500 }, { name: "The Anchor Room", capacity: 250 }] } }));
  check("promoter signup 201", rp.status === 201, JSON.stringify(rp.data).slice(0, 160));
  const mep = await pr("GET", "/api/auth/me");
  check("promoter: rooms ride the payload (2 rooms, capacities kept)", mep.data.user.music && mep.data.user.music.kind === "promoter" && mep.data.user.music.rooms.length === 2 && mep.data.user.music.rooms[0].capacity === 500);
  const addR = await pr("POST", "/api/streetteam/rooms", { room: { name: "The Basement", capacity: 120 } });
  check("promoter: add a room post-signup", addR.status === 200 && addR.data.music.rooms.length === 3);

  console.log("== music-off via the standing profile save ==");
  const patchOff = await pb("PATCH", "/api/me/profile", { musicSetting: true, musicKind: "artist", musicProfile: { displayName: "Plain Nashville Shop", homeBase: "Nashville, TN" } });
  check("plain business can turn the music setting on via PATCH /me/profile (same field the activation build uses)", patchOff.status === 200 && patchOff.data.user.business.musicSetting === true, JSON.stringify(patchOff.data).slice(0, 200));
  const meBiz2 = await pb("GET", "/api/auth/me");
  check("after the save, the music payload appears (setting is the only gate)", !!meBiz2.data.user.music && meBiz2.data.user.music.kind === "artist");
  const patchBack = await pb("PATCH", "/api/me/profile", { musicSetting: false });
  const meBiz3 = await pb("GET", "/api/auth/me");
  check("setting off again: music payload gone, business otherwise intact", patchBack.status === 200 && !("music" in meBiz3.data.user) && meBiz3.data.user.business.businessName === "Plain Nashville Shop");

  console.log("== dual hat ==");
  const meHat = await hat("GET", "/api/auth/me");
  check("dual-hat: signed in on the creator side, linkedSide names the business side", meHat.data.user.role === "creator" && meHat.data.user.linkedSide && meHat.data.user.linkedSide.role === "business", JSON.stringify(meHat.data.user.linkedSide));
  check("dual-hat: creator side carries NO music payload", !("music" in meHat.data.user));
  const sw = await hat("POST", "/api/auth/switch-side", {});
  check("dual-hat: switch-side flips to the business side", sw.status === 200 && sw.data.user.role === "business", JSON.stringify(sw.data).slice(0, 160));
  const meHat2 = await hat("GET", "/api/auth/me");
  check("dual-hat: music side shows the music payload (artist, seeded date rides)", meHat2.data.user.music && meHat2.data.user.music.kind === "artist" && meHat2.data.user.music.dates.length === 1, JSON.stringify(meHat2.data.user.music).slice(0, 200));
  const sw2 = await hat("POST", "/api/auth/switch-side", {});
  check("dual-hat: flip back to the creator side", sw2.status === 200 && sw2.data.user.role === "creator");

  const dbEnd = JSON.parse(fs.readFileSync(DB, "utf8"));
  const flags = (dbEnd["config:markets"] && dbEnd["config:markets"].flags) || {};
  check("zero markets live at the end", Object.values(flags).every((v) => v === false));
} finally {
  await stopServer();
  try { fs.unlinkSync(DB); } catch (e) {}
}
console.log(`\nverify-build391: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("failures:", failures.join(" | ")); process.exit(1); }
