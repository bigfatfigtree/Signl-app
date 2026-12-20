#!/usr/bin/env node
// Build -383 fixture suite: the Notifications section for every
// role (bell in the bar's fourth slot + header, the grouped
// list, actor photos), the getting-started list living at the
// top of it, the two orphan warnings (post clock, licence
// ending) writing in-app notes, manager roster notes and
// partner market notes.
// Run: node scripts/verify-build383.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const notifyJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/notify.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");

console.log("== stamp ==");
check("BUILD_ID is 2026.12.13-383", buildJs.includes('exports.BUILD_ID = "2026.12.13-383"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-383"'));
check("asset cache-busts match", indexHtml.includes("/app.js?v=2026.12.13-383") && indexHtml.includes("/theme-v3.css?v=2026.12.13-383"));

console.log("== server statics ==");
check("router store.get( count is still 608 (no new point gets; getMany/list only) + 1 sanctioned from the no-self-matching build (2026-12-14): the deal-respond accept path's single bounded point get of the deal's business record for the self-pair check (the apply/accept/feed/board pair checks ride getMany and add no store.get() occurrences) + 1 sanctioned from the local affiliate lane ship (2026-12-14): the affiliate accept route's single bounded get of the offer's business record (tracked link + notification; the self-match addendum's pair check rides that same get and the board filter rides getMany)", (routerJs.match(/store\.get\(/g) || []).length === 608, String((routerJs.match(/store\.get\(/g) || []).length));
check("post clock sweep returns firedNotes", notifyJs.includes("firedNotes: []") && notifyJs.includes("summary.firedNotes.push("));
check("sweep endpoint writes the post_clock_12h in-app note", routerJs.includes('await notifyUser(fn.creatorId, "post_clock_12h"'));
check("licence sweep writes the licence_expiring in-app note beside the rail send", routerJs.includes('await notifyUser(biz.id, "licence_expiring"'));
check("manager mirror helper present", routerJs.includes("async function notifyCreatorManager383(creatorUser, kind, text, data = {})"));
check("manager mirrors wired: invite x3 shapes, picked, review, seat, live, page done", ["roster_invite", "roster_picked", "roster_offer_review", "roster_seat_claimed", "roster_creator_live", "roster_page_done"].every((k) => routerJs.includes(`"${k}"`)));
check("partner market helper + signup note present", routerJs.includes("async function notifyMarketPartners383(") && routerJs.includes("async function partnerSignupNote383(") && routerJs.includes("notif383:signup:"));
check("signup fanout calls the partner signup note", routerJs.includes("await partnerSignupNote383(user)"));
check("partner note kinds present", routerJs.includes('"partner_creator_joined"') && routerJs.includes('"partner_business_joined"'));
check("actor enrichment is batched (getMany per record type)", routerJs.includes("async function enrichNoteActors383(") && routerJs.includes("store.getMany(arr.map((id) => `${prefix}:${id}`))"));
check("GET /notifications: ?full=1 bypasses memo and adds gettingStarted", routerJs.includes('const full383 = (event.queryStringParameters || {}).full === "1"') && routerJs.includes("gettingStarted: await gettingStarted383(user)"));
check("notifications block sits ABOVE the approved-account gate (pending accounts can read their steps)", routerJs.indexOf('if (seg[0] === "notifications")') < routerJs.indexOf("// Everything below requires an approved account."));
check("gettingStarted383: creator steps are the 8 readiness items with editor dests", ["cr-ob-photo", "cr-ob-handles", "cr-ob-languages", "cr-ob-topics", "cr-ob-rates", "cr-ob-about", "cr-ob-neighborhood", "cr-ob-avgviews"].every((d) => routerJs.includes(`"${d}"`)) && routerJs.includes("mgrReadiness379(user).map("));
check("gettingStarted383: no status gate (pending accounts get steps)", (() => { const s = routerJs.indexOf("async function gettingStarted383"); const body = s >= 0 ? routerJs.slice(s, s + 2600) : ""; return s >= 0 && !body.includes('status !== "approved"') && !body.includes('status === "approved" ?') ; })());
check("gettingStarted383: business steps ride onboardingStepsFor", routerJs.includes("onboardingStepsFor(user, { offers: await allOffers(), record: rec || {} })"));
console.log("== review-fix checks (S1/S3/S4/S5 + Back flush) ==");
check("S3: full read never serves the memo (no memo-hit full branch)", !routerJs.includes("hitNotes") && !routerJs.includes("ntMemoHit !== undefined && full383"));
check("S4: post-clock note is written by the sweep through onFiredNote", notifyJs.includes("opts.onFiredNote(summary.firedNotes[summary.firedNotes.length - 1])") && routerJs.includes("opts.onFiredNote = async (fn)"));
check("S1: recording a partner payout writes the share-landed note", routerJs.includes('notifyUser(partnerUser.id, "partner_share_landed"') && routerJs.includes("partner_payout_recorded"));
check("S5: backfill acceptance mirrors to the creator's manager", (() => { const i = routerJs.indexOf('notifyUser(offer.businessId, "backfill_filled"'); const s = i >= 0 ? routerJs.slice(i, i + 700) : ""; return s.includes("notifyCreatorManager383") && s.includes('"roster_picked"'); })());
check("Back from the pending standalone list flushes the read", appJs.includes("function ntfStandaloneBack383()") && appJs.slice(appJs.indexOf("function ntfStandaloneBack383()"), appJs.indexOf("function ntfStandaloneBack383()") + 400).includes('api("POST", "/notifications/read", {})'));
check("client: share-landed kind style + action", appJs.includes('partner_share_landed: { icon: "banknote"') && appJs.includes('case "partner_share_landed": return tab("See earnings", "Earnings")'));
console.log("== desktop bell for non-admin shells (rendered-QA find) ==");
check("desktop bell also lives in the topbar2 strip (rail top row is admin-only)", appJs.includes('class="tb2-btn ntf-topbell383"') && appJs.includes('u.role !== "admin" && !state.preview'));
check("topbar2 bell is phone-hidden in the v3 shell, shown at desktop widths", themeCss.includes("body.v3-on .ntf-topbell383 { display: none; }") && themeCss.includes("body.v3-on .ntf-topbell383 { display: inline-flex; pointer-events: auto; }"));
check("test exports present", routerJs.includes("__notifForTest383"));
check("no em dashes in the new note copy", ["claimed their seat and set up their sign-in", "About 12 hours left to post your", "Your license for", "is approved and live on Magpie", "finished setting up their page", "joined Magpie in", "signed up in"].every((t) => routerJs.includes(t)) && !routerJs.includes("roster now. —") && !routerJs.includes("— They are on your roster"));

console.log("== client statics ==");
check("bell glyph in bnIcon", appJs.includes('bell: `<path d="M6 16.5v-5a6 6 0 0 1 12 0v5l1.3 2.7'));
check("bar swap: creator fourth slot is the bell", appJs.includes('creator: ["Dashboard", "Find Offers", "Sig", "Notifications", "__menu137"]'));
check("bar swap: business fourth slot is the bell", appJs.includes('business: ["Home", "Discover", "Sig", "Notifications", "__menu137"]'));
check("bar swap: manager fourth slot is the bell", appJs.includes('manager: ["Home", "Roster", "Offers", "Notifications", "__menu137"]'));
check("bar swap: partner fourth slot is the bell", appJs.includes('partner: ["Home", "Earnings", "Sig", "Notifications", "__menu137"]'));
check("bar swap: national fourth slot is the bell", appJs.includes('return ["Home", "NatCampaigns", "Sig", "Notifications", "NatDiscover"]'));
check("bar swap: pilot gains the bell as fifth stop", appJs.includes('pilot: ["Overview", "Businesses", "Results", "Report", "Notifications"]'));
check("yielded destinations survive in tabItemsFor (Offers, Money, Links row, NatBrand)", appJs.includes('{ icon: "deck", label: "My offers", tab: "Offers"') && appJs.includes('{ icon: "banknote", label: "Money", tab: "Money"') && appJs.includes('...pick300("Links")') && appJs.includes('{ icon: "building", label: "Brand profile", tab: "NatBrand"'));
check("tabItemsFor bell items with the unread total badge (6 role lists)", (appJs.match(/icon: "bell", label: "Notifications", tab: "Notifications", on: t === "Notifications", badge: b\.total \|\| 0/g) || []).length === 6, String((appJs.match(/icon: "bell"/g) || []).length));
check("hamburger menu carries the bell row per role", (appJs.match(/R\("bell", "Notifications"/g) || []).length >= 6, String((appJs.match(/R\("bell", "Notifications"/g) || []).length));
check("admin rail carries the bell with badge", appJs.includes('add("a", "bell", "Notifications", "return go(\'dashboard\',\'Notifications\')"'));
check("header bell first in the right cluster, with badge", (() => { const s = appJs.indexOf("function renderTopRow()"); const body = s >= 0 ? appJs.slice(s, s + 2400) : ""; return body.includes('class="tr-bell383" onclick="return ntfBellTap383()"') && body.indexOf("tr-bell383") < body.indexOf("Your numbers") && body.includes("tr-bell-badge383"); })());
check("refreshBadges repaints the header bell", appJs.includes("renderBottomNav();\n    // Build -383: the header bell carries the same count."));
check("Home previews no longer mark notes read", (() => { const s = appJs.indexOf("async function loadNotificationsInto"); const body = s >= 0 ? appJs.slice(s, s + 1500) : ""; return s >= 0 && !body.includes("state.notesReadPending = true"); })() && !appJs.includes("if (nd.unreadCount) state.notesReadPending = true;"));
check("the notifications page marks read on sight (go flush)", (() => { const s = appJs.indexOf("async function loadNotificationsPage"); const body = s >= 0 ? appJs.slice(s, s + 900) : ""; return s >= 0 && body.includes("if (data.unreadCount) state.notesReadPending = true;"); })());
check("page + panel + groups + steps renderers present", ["function notifPageHtml383()", "function loadNotificationsPage()", "function ntfGroupsHtml383(data)", "function ntfRow383(n)", "function ntfStepRow383(s)", "function ntfBellTap383()", "function closeNtfPanel383()", "function ntfMarkAllRead383()", "function mountNotifications383()"].every((f) => appJs.includes(f)));
check("page reads the full payload", appJs.includes('api("GET", "/notifications?full=1")'));
check("panel closes flush the read immediately", appJs.includes('api("POST", "/notifications/read").then(() => refreshBadges())'));
check("whitelists carry Notifications (creator live + founding, business, partner, manager, pilot)", ['"Manager", "Notifications"]', '"Sig", "Notifications"]', '"Marketing", "Notifications"]', '"Search", "Notifications"]', '"Help", "Notifications"]'].every((s) => appJs.includes(s)));
check("dispatch branches present (business, partner, manager, national, pilot, admin)", ['if (tab === "Notifications") mountNotifications383();', 'if (tab === "Notifications") { el.innerHTML = notifPageHtml383(); loadNotificationsPage(); }', 'if (tab === "Notifications") { el.innerHTML = head + notifPageHtml383(); loadNotificationsPage(); }'].every((s) => appJs.includes(s)));
check("pending shells carry the bell header + count fetch", appJs.includes("function ntfPendingBellHtml383()") && appJs.includes("function ntfPendingCount383()") && (appJs.match(/ntfPendingBellHtml383\(\)/g) || []).length >= 4 && (appJs.match(/ntfPendingCount383\(\);/g) || []).length >= 3);
check("pending badge counts unread notifications ONLY (Build -453 supersedes the -383 plus-steps rule: the badge read as waiting messages when there were none; the checklist keeps its own count on its own screen)", appJs.includes("const count = (state.badges || {}).total || 0;") && appJs.includes("state.ntfPendingSteps = data.gettingStarted ? data.gettingStarted.remaining || 0 : 0"));
check("standalone pending page with a way back", appJs.includes("function ntfStandalone383()") && appJs.includes("function ntfStandaloneBack383()") && appJs.includes("ntfStandaloneBack383()\">‹ Back</button>"));
check("step dests land on the exact editor fields", ['case "cr-ob-handles": go("dashboard", "Profile"); earnFocusWhenReady(["p-handle", "p-tiktok"]', 'case "cr-ob-languages": go("dashboard", "Profile"); earnScrollWhenReady("p-langpick")', 'case "cr-ob-topics": go("dashboard", "Profile"); earnScrollWhenReady("p-cat-all")', 'case "cr-ob-about": go("dashboard", "Profile"); earnFocusWhenReady(["p-bio"]', 'case "cr-ob-neighborhood": go("dashboard", "Profile"); earnFocusWhenReady(["p-neighborhood"]', 'case "cr-ob-avgviews": go("dashboard", "Profile"); earnFocusWhenReady(["p-avgviews"]'].every((s) => appJs.includes(s)));
check("CSS: list, rows, unread tint, badge, panel, steps", [".ntf-group383", ".ntf-row383.unread", ".ntf-ava383", ".ntf-badge383", ".ntf-act383.solid", ".ntf-check383.on", ".ntf-panel383", ".tr-bell-badge383", "background: #E8384F"].every((s) => themeCss.includes(s)));

// ---------- direct helper tests (in-process, own local DB) ----------
const tmpDirA = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build383-a-"));
const DBA = path.join(tmpDirA, "db.json");
{
  const seed = {};
  const mk = (id, over) => { const u = Object.assign({ id, email: `${id.toLowerCase()}@fixtures.dev`, name: id, status: "approved", market: "Nashville", tester: false }, over); seed[`user:${id}`] = u; seed[`email:${u.email}`] = { userId: id }; return u; };
  mk("ptn383", { role: "partner", partner: { markets: ["Nashville"], code: "ptn383" } });
  mk("ptnAustin383", { role: "partner", market: "Austin", partner: { markets: ["Austin"], code: "ptna383" } });
  mk("mgr383", { role: "manager", manager: { agencyName: "Agency 383" } });
  mk("biz383", { role: "business", business: { businessName: "Casa 383", photoCount: 1 } });
  mk("aaa383", { role: "business", business: { businessName: "Alpha 383", photoCount: 1 } });
  seed["offer:off383"] = { id: "off383", businessId: "biz383", creatorId: null, title: "Taco Tuesday", status: "open" };
  fs.writeFileSync(DBA, JSON.stringify(seed));
}
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DBA;
process.env.SIGNL_MAIL_STUB = "1";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete process.env[k];
const require383 = createRequire(import.meta.url);
let T = null;
try { T = require383("../netlify/functions/lib/router.js").__notifForTest383; } catch (e) { console.log("  (router require failed: " + e.message + ")"); }
console.log("== direct helper tests ==");
check("__notifForTest383 exported", !!T && !!T.notifyMarketPartners383 && !!T.partnerSignupNote383 && !!T.enrichNoteActors383);
if (T) {
  check("partnerMarkets383: stamped list wins", JSON.stringify(T.partnerMarkets383({ market: "Austin", partner: { markets: ["Nashville", "Virginia Beach"] } })) === JSON.stringify(["nashville", "virginia beach"]) || T.partnerMarkets383({ market: "Austin", partner: { markets: ["Nashville", "Virginia Beach"] } }).length === 2);
  check("partnerMarkets383: falls back to home market", T.partnerMarkets383({ market: "Nashville", partner: {} }).length === 1);
  const creatorUser = { id: "newc383", role: "creator", name: "New Creator 383", market: "Nashville" };
  await T.partnerSignupNote383(creatorUser);
  let dbA = JSON.parse(fs.readFileSync(DBA, "utf8"));
  const ptnNotes = Object.values(dbA).filter((v) => v && v.userId === "ptn383" && v.kind === "partner_creator_joined");
  check("signup note: Nashville partner got the creator-joined note", ptnNotes.length === 1 && /joined Magpie in Nashville/.test(ptnNotes[0].text), JSON.stringify(ptnNotes.map((n) => n.text)));
  check("signup note: Austin partner got nothing", Object.values(dbA).filter((v) => v && v.kind && v.userId === "ptnAustin383").length === 0);
  await T.partnerSignupNote383(creatorUser);
  dbA = JSON.parse(fs.readFileSync(DBA, "utf8"));
  check("signup note: stamped, never twice", Object.values(dbA).filter((v) => v && v.userId === "ptn383" && v.kind === "partner_creator_joined").length === 1 && !!dbA["notif383:signup:newc383"]);
  await T.partnerSignupNote383({ id: "newb383", role: "business", name: "Owner", market: "Nashville", business: { businessName: "Bakery 383" } });
  dbA = JSON.parse(fs.readFileSync(DBA, "utf8"));
  check("signup note: business signup noted with its name", Object.values(dbA).some((v) => v && v.userId === "ptn383" && v.kind === "partner_business_joined" && /Bakery 383 signed up in Nashville/.test(v.text)));
  await T.notifyCreatorManager383({ id: "rc383", creator: { managerId: "mgr383" } }, "roster_invite", "Test invite.", { creatorId: "rc383" });
  dbA = JSON.parse(fs.readFileSync(DBA, "utf8"));
  check("manager mirror lands for the manager", Object.values(dbA).some((v) => v && v.userId === "mgr383" && v.kind === "roster_invite"));
  await T.notifyCreatorManager383({ id: "solo383", creator: {} }, "roster_invite", "No manager.", {});
  const enriched = await T.enrichNoteActors383([{ id: "n1", userId: "newc383", kind: "offer_received", text: "x", data: { offerId: "off383" }, createdAt: new Date().toISOString(), readAt: null }], { id: "newc383", role: "creator" });
  check("actor enrichment resolves the business from the offer", !!enriched[0].actor && enriched[0].actor.name === "Casa 383" && enriched[0].actor.photoUrl === "/api/users/biz383/photo", JSON.stringify(enriched[0].actor || null));
  // getMany returns rows sorted by key with missing keys omitted:
  // enrichment must match rows back by key, never by position.
  // Insertion order here (biz383, aaa383, ghost383) differs from
  // key order (aaa383, biz383), and ghost383 does not exist.
  const enriched2 = await T.enrichNoteActors383([
    { id: "m1", userId: "newc383", kind: "rating_received", text: "x", data: { businessId: "biz383" }, createdAt: new Date().toISOString(), readAt: null },
    { id: "m2", userId: "newc383", kind: "rating_received", text: "x", data: { businessId: "aaa383" }, createdAt: new Date().toISOString(), readAt: null },
    { id: "m3", userId: "newc383", kind: "rating_received", text: "x", data: { businessId: "ghost383" }, createdAt: new Date().toISOString(), readAt: null },
    { id: "m4", userId: "newc383", kind: "message_received", text: "x", data: { fromId: "signl-team" }, createdAt: new Date().toISOString(), readAt: null },
  ], { id: "newc383", role: "creator" });
  check("actor enrichment matches getMany rows by key (sorted, sparse)", !!enriched2[0].actor && enriched2[0].actor.name === "Casa 383" && !!enriched2[1].actor && enriched2[1].actor.name === "Alpha 383" && !enriched2[2].actor && !enriched2[3].actor, JSON.stringify(enriched2.map((n) => n.actor || null)));
}

// ---------- live fixture server ----------
const DBB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "signl-build383-b-")), "db.json");
const PW = "verify-build383-pass";
const SALT = "verifybuild383salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
{
  const seed = {};
  const mkUser = (id, over) => {
    const u = Object.assign({ id, email: `${id.toLowerCase()}@fixtures.dev`, name: id, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs - 86400000), tester: false }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
    return u;
  };
  // A brand-new PENDING creator: a TikTok count with no handle
  // anywhere (the one readiness shape that leaves every one of
  // the 8 steps open, per the -379 item rules).
  mkUser("newcreator383", { role: "creator", status: "pending", creator: { handle: "", audienceStack: { tiktok: 5000 } } });
  // A finished creator: every one of the 8 steps done.
  mkUser("donecreator383", { role: "creator", status: "approved", creator: { handle: "donecreator383", hasPhoto: true, audienceStack: { instagram: 5000 }, languages: ["English"], categories: ["Food & Drink"], paidRate: 150, bio: "A bio that is comfortably over forty characters for the readiness check.", neighborhood: "East Nashville", avgViews: 1200, localAudiencePct: 40, audienceMarkets: [{ market: "Austin", pct: 12 }] } });
  // A business with photo, details and one offer out.
  mkUser("biz383", { role: "business", status: "approved", business: { businessName: "Casa 383", category: "Mexican", about: "Tacos and more.", photoCount: 1 } });
  seed["offer:off383"] = { id: "off383", businessId: "biz383", creatorId: null, title: "Taco Tuesday", status: "open", market: "Nashville" };
  // A note for the finished creator, from the business's offer.
  seed["note:donecreator383:note383a"] = { id: "note383a", userId: "donecreator383", kind: "offer_received", text: "Casa 383 sent you an offer: \"Taco Tuesday\". It is under your Offers.", data: { offerId: "off383" }, createdAt: iso(nowMs - 3600000), readAt: null };
  // Manager + a pending roster creator (no invites sent yet).
  mkUser("mgr383", { role: "manager", status: "approved", manager: { agencyName: "Agency 383" } });
  mkUser("rost383", { role: "creator", status: "pending", creator: { handle: "rost383", managerId: "mgr383", seatState: "claimed", audienceStack: {} } });
  // Partner covering Nashville, no brand, no signups yet.
  mkUser("ptn383", { role: "partner", status: "approved", partner: { markets: ["Nashville"], code: "ptn383" } });
  // Post-clock fixture: a redeemed booking, deadline 6h out, no post.
  seed["booking:book383"] = { id: "book383", creatorId: "donecreator383", businessId: "biz383", businessName: "Casa 383", title: "Taco Tuesday visit", status: "redeemed", redeemedAt: iso(nowMs - 3600000), postDeadline: iso(nowMs + 6 * 3600000) };
  // Licence fixture: a granted licence ending in 5 days. Its
  // post hangs off a DIFFERENT booking id, so the post-clock
  // fixture above still counts as unposted.
  seed["post:post383"] = { id: "post383", bookingId: "book383lic", creatorId: "donecreator383" };
  seed["license:lic383"] = { id: "lic383", businessId: "biz383", creatorId: "donecreator383", postId: "post383", status: "granted", windowEndsAt: iso(nowMs + 5 * 86400000), creatorHandle: "donecreator383" };
  fs.writeFileSync(DBB, JSON.stringify(seed));
}
const PORT = 9938;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DBB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin383@fixtures.dev", ADMIN_PASSWORD: "admin383-pass" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN", "SIGNL_SWEEP_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(method, p, { cookie, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch (e) {}
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, text, data, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
}
const login = async (email, pw) => call("POST", "/api/auth/login", { body: { email, password: pw || PW } });
const readDbB = () => JSON.parse(fs.readFileSync(DBB, "utf8"));

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== HTTP: getting started ==");
  const newLogin = await login("newcreator383@fixtures.dev");
  check("pending creator can sign in", newLogin.status === 200 && !!newLogin.cookie, `${newLogin.status}`);
  const newFull = await call("GET", "/api/notifications?full=1", { cookie: newLogin.cookie });
  const gsNew = newFull.data && newFull.data.gettingStarted;
  check("pending creator gets the getting-started list", !!gsNew && gsNew.role === "creator" && gsNew.total === 9, JSON.stringify(gsNew && { total: gsNew.total, remaining: gsNew.remaining }));
  check("all 9 steps present, in order, none done (the 9th is Build -461's audience-cities step); a PENDING creator's steps are locked with no dest (Build -453 supersedes the -383 dest expectation: pending taps dead-ended on the status page; approved accounts keep their dests)", !!gsNew && gsNew.remaining === 9 && JSON.stringify(gsNew.steps.map((s) => s.key)) === JSON.stringify(["photo", "handles", "languages", "topics", "rates", "about", "neighborhood", "avgviews", "audiencecities"]) && gsNew.steps.every((s) => s.done === false && s.dest === null && s.locked === true) && gsNew.accountPending === true, JSON.stringify(gsNew && gsNew.steps));
  const plain = await call("GET", "/api/notifications", { cookie: newLogin.cookie });
  check("badge read keeps the old shape (no gettingStarted)", plain.status === 200 && plain.data && !("gettingStarted" in plain.data) && !!plain.data.badges);

  const doneLogin = await login("donecreator383@fixtures.dev");
  const doneFull = await call("GET", "/api/notifications?full=1", { cookie: doneLogin.cookie });
  const gsDone = doneFull.data && doneFull.data.gettingStarted;
  check("finished creator: every step done, group leaves", !!gsDone && gsDone.remaining === 0 && gsDone.steps.every((s) => s.done), JSON.stringify(gsDone && gsDone.steps.map((s) => [s.key, s.done])));
  const noteA = doneFull.data && (doneFull.data.notifications || []).find((n) => n.id === "note383a");
  check("note carries the business actor (name + photo)", !!noteA && !!noteA.actor && noteA.actor.name === "Casa 383" && noteA.actor.photoUrl === "/api/users/biz383/photo", JSON.stringify(noteA && noteA.actor));
  check("unread count rides the payload", doneFull.data && doneFull.data.unreadCount >= 1 && doneFull.data.badges.total === doneFull.data.unreadCount && (doneFull.data.notifications || []).some((n) => n.id === "note383a" && !n.readAt), JSON.stringify(doneFull.data && doneFull.data.badges));
  const readRes = await call("POST", "/api/notifications/read", { cookie: doneLogin.cookie });
  const afterRead = await call("GET", "/api/notifications?full=1", { cookie: doneLogin.cookie });
  check("mark read clears the unread count", readRes.status === 200 && afterRead.data && afterRead.data.unreadCount === 0);

  const bizLogin = await login("biz383@fixtures.dev");
  const bizFull = await call("GET", "/api/notifications?full=1", { cookie: bizLogin.cookie });
  const gsBiz = bizFull.data && bizFull.data.gettingStarted;
  check("business steps: details + offer done, matches open", !!gsBiz && gsBiz.role === "business" && gsBiz.steps.find((s) => s.key === "details")?.done === true && gsBiz.steps.find((s) => s.key === "offer")?.done === true && gsBiz.steps.find((s) => s.key === "matches")?.done === false && gsBiz.remaining === 1, JSON.stringify(gsBiz && gsBiz.steps));

  const mgrLogin = await login("mgr383@fixtures.dev");
  const mgrFull = await call("GET", "/api/notifications?full=1", { cookie: mgrLogin.cookie });
  const gsMgr = mgrFull.data && mgrFull.data.gettingStarted;
  check("manager steps: profile + invite done (roster exists), live step open", !!gsMgr && gsMgr.role === "manager" && gsMgr.steps.find((s) => s.key === "profile")?.done === true && gsMgr.steps.find((s) => s.key === "invite")?.done === true && gsMgr.steps.find((s) => s.key === "roster")?.done === false, JSON.stringify(gsMgr && gsMgr.steps));

  const ptnLogin = await login("ptn383@fixtures.dev");
  const ptnFull = await call("GET", "/api/notifications?full=1", { cookie: ptnLogin.cookie });
  const gsPtn = ptnFull.data && ptnFull.data.gettingStarted;
  check("partner steps: brand + first signup both open", !!gsPtn && gsPtn.role === "partner" && gsPtn.remaining === 2 && gsPtn.steps.every((s) => s.done === false && s.dest.indexOf("tab:") === 0), JSON.stringify(gsPtn && gsPtn.steps));

  console.log("== HTTP: the orphan warnings write notes ==");
  const adminLogin = await call("POST", "/api/auth/login", { body: { email: "admin383@fixtures.dev", password: "admin383-pass" } });
  check("admin can sign in", adminLogin.status === 200 && !!adminLogin.cookie, `${adminLogin.status} ${adminLogin.text.slice(0, 120)}`);
  const sweep1 = await call("POST", "/api/admin/notify/sweep", { cookie: adminLogin.cookie, body: {} });
  check("sweep runs", sweep1.status === 200, `${sweep1.status} ${sweep1.text.slice(0, 200)}`);
  let dbB = readDbB();
  const clockNotes = Object.values(dbB).filter((v) => v && v.userId === "donecreator383" && v.kind === "post_clock_12h");
  check("post clock wrote ONE in-app note to the creator", clockNotes.length === 1 && /About 12 hours left to post your Casa 383 visit/.test(clockNotes[0].text) && clockNotes[0].data && clockNotes[0].data.bookingId === "book383", JSON.stringify(clockNotes.map((n) => n.text)));
  const licNotes = Object.values(dbB).filter((v) => v && v.userId === "biz383" && v.kind === "licence_expiring");
  check("licence warning wrote ONE in-app note to the business", licNotes.length === 1 && /Your license for/.test(licNotes[0].text) && licNotes[0].data && licNotes[0].data.creatorId === "donecreator383", JSON.stringify(licNotes.map((n) => n.text)));
  const sweep2 = await call("POST", "/api/admin/notify/sweep", { cookie: adminLogin.cookie, body: {} });
  dbB = readDbB();
  check("second sweep writes no duplicates (stamps hold)", sweep2.status === 200 && Object.values(dbB).filter((v) => v && v.userId === "donecreator383" && v.kind === "post_clock_12h").length === 1 && Object.values(dbB).filter((v) => v && v.userId === "biz383" && v.kind === "licence_expiring").length === 1);
  const creatorAfter = await call("GET", "/api/notifications?full=1", { cookie: doneLogin.cookie });
  check("S3: the post-sweep full read is fresh (not the memo warmed before the sweep) and shows the post-clock note with the business actor", !!creatorAfter.data && (creatorAfter.data.notifications || []).some((n) => n.kind === "post_clock_12h" && n.actor && n.actor.id === "biz383"), JSON.stringify(creatorAfter.data && (creatorAfter.data.notifications || []).map((n) => n.kind)));
  const payout = await call("POST", "/api/admin/command/partners/payouts", { cookie: adminLogin.cookie, body: { partnerId: "ptn383", amount: 120, period: "2026-11" } });
  dbB = readDbB();
  const shareNotes = Object.values(dbB).filter((v) => v && v.userId === "ptn383" && v.kind === "partner_share_landed");
  check("S1: recording a partner payout writes ONE share-landed note", payout.status === 201 && shareNotes.length === 1 && /November 2026 partner share landed: USD 120/.test(shareNotes[0].text), `${payout.status} ${payout.text.slice(0, 160)} ${JSON.stringify(shareNotes.map((n) => n.text))}`);
} finally {
  try { server.kill(); } catch (e) {}
}

console.log(`\nverify-build383: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
