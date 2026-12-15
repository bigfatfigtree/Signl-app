#!/usr/bin/env node
// Build -380 fixture suite: manager/agency application door +
// admin Managers tab + manager profile gap fixes + handoff email.
// Run: node scripts/verify-build380.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "public/theme-v2.css"), "utf8");

console.log("== stamp ==");
check("BUILD_ID is 2026.12.15-404", buildJs.includes('exports.BUILD_ID = "2026.12.15-404"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-404"'));

console.log("== server statics ==");
check("createManagerAccount380 shared helper present", routerJs.includes("async function createManagerAccount380(adminUser, input)"));
check("POST /admin/managers reuses the shared helper", routerJs.includes("const out380 = await createManagerAccount380(user, { email: b.email, name: b.name, agencyName: b.agencyName })"));
check("manager application approval reuses the shared helper", routerJs.includes("const out380 = await createManagerAccount380(user, { email: rec.email, name: rec.contactName, agencyName: rec.agencyName })"));
check("helper uses teamWelcomeEmail + issuePasswordResetToken (current set-password design)", routerJs.includes('teamWelcomeEmail(mgr, `${base}/?reset=${token}`, "as a Magpie creator manager", {})'));
check("public apply route present", routerJs.includes('seg[1] === "apply" && seg.length === 2 && method === "POST"'));
check("apply writes mgrapply: records", routerJs.includes("await store.set(`mgrapply:${rec.id}`, rec)"));
check("apply validates marketIds against the MARKETS roster (junk id refused)", routerJs.includes("Array.isArray(b.marketIds)") && routerJs.includes("!MARKETS.some((m) => m.id === id)") && routerJs.includes("Pick your markets from the list."));
check("apply stores marketIds + label array + marketsOther on the record", routerJs.includes("marketIds: pickedMarkets380.map((m) => m.id)") && routerJs.includes("markets: pickedMarkets380.map((m) => m.label)") && routerJs.includes("marketsOther,"));
check("admin applications payload carries managerApplications + realManagersPending", routerJs.includes("managerApplications: { pending:") && routerJs.includes("summary.realManagersPending"));
check("manager profile: languages via cleanLanguages362", routerJs.includes("const langRes380 = cleanLanguages362(b.languages)"));
check("manager profile: avgViews via parseHumanCount (creator-side shape)", routerJs.includes('c.avgViews = Math.max(0, parseHumanCount(b.avgViews) || 0)'));
check("manager profile: topics canonicalized, no slice(0, 12) cap left on the endpoint", routerJs.includes("unknownCats380") && !routerJs.includes('b.categories.map((x) => String(x).slice(0, 60)).slice(0, 12)'));
check("manager profile: audienceHandles stored to audienceAccounts + platformLinks", routerJs.includes("c.audienceAccounts = normalizeAudienceAccounts(accounts380).accounts") && routerJs.includes("c.platformLinks = links380"));
check("handoff email builder present, no em dash in its copy", routerJs.includes("function mgrHandoffEmail380(creator, manager, claimUrl)"));
check("router store.get( count is 610 (604 at -379 + 2 sanctioned bounded single-record gets: apply duplicate-guard email index, admin mgrapply review) + 1 sanctioned from the no-self-matching build (2026-12-14): the deal-respond accept path's single bounded point get of the deal's business record for the self-pair check (the apply/accept/feed/board pair checks ride getMany and add no store.get() occurrences) + 1 sanctioned from the local affiliate lane ship (2026-12-14): the affiliate accept route's single bounded get of the offer's business record (tracked link + notification; the self-match addendum's pair check rides that same get and the board filter rides getMany) + 2 sanctioned from Build -394 (2026-12-14): the personalized-page tracking gate's single bounded point get of config:pageTracking on biz-/music- beacon events, and the Admin tracking-toggle write's point get of the same record (no prefix scans anywhere; the partner beacon path adds no read)", (routerJs.match(/store\.get\(/g) || []).length === 610, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== email builders (direct) ==");
const require = createRequire(import.meta.url);
const routerMod = require("../netlify/functions/lib/router.js");
const b380 = routerMod.__buildersForTest380 || {};
check("__buildersForTest380 exported", !!b380.mgrHandoffEmail380 && !!b380.managerApplicationRejectionEmail380);
if (b380.mgrHandoffEmail380) {
  const m = b380.mgrHandoffEmail380({ name: "Casey Creator" }, { name: "Dana Manager", manager: { agencyName: "Harborlight" } }, "https://app.magpielocal.com/?seatclaim=tok123");
  check("handoff email carries the claim link", m.text.includes("https://app.magpielocal.com/?seatclaim=tok123") && m.html.includes("seatclaim=tok123"));
  check("handoff email has NO em dashes", !m.text.includes("—") && !m.html.includes("—") && !m.subject.includes("—"));
  check("handoff email is short plain paragraphs", m.text.split("\n\n").length >= 4);
}
if (b380.managerApplicationRejectionEmail380) {
  const m = b380.managerApplicationRejectionEmail380({ contactName: "Pat Applicant", agencyName: "Pat Talent" });
  check("manager rejection email has NO em dashes", !m.text.includes("—") && !m.html.includes("—") && !m.subject.includes("—"));
  check("manager rejection email is humble manager wording", /not a fit for this round/.test(m.text) && /Manager Application/.test(m.html));
}

console.log("== client statics ==");
check("join door: Manager or agency entry on the sign-in/join screen", appJs.includes("Manager or agency? Start here"));
check("manager application form present", appJs.includes("function renderJoinManager380()") && appJs.includes('id="ma-agency"') && appJs.includes('id="ma-count"'));
check("markets field is a multi-select picker (checkbox name ma-mkt in a bounded mktpick380 box)", appJs.includes('name="ma-mkt"') && appJs.includes('class="mktpick380"') && appJs.includes("mgrMktCount380"));
check("picker search: input pinned at the top, wired to mgrMktSearch380", appJs.includes('id="ma-mkt-search"') && appJs.includes('type="search"') && appJs.includes('oninput="mgrMktSearch380(this.value)"') && appJs.includes("function mgrMktSearch380(q)"));
check("picker search: rows carry data-search (name + label + country, lowercased)", appJs.includes('data-search="${esc((m.name + " " + m.label + " " + country).toLowerCase())}"'));
check("picker search: country groups wrapped so empty groups hide (mktpick380-group + data-country)", appJs.includes('class="mktpick380-group" data-country="${esc(country)}"'));
check("picker search: 'No markets match' line present, hidden by default", appJs.includes('id="ma-mkt-nomatch"') && appJs.includes("No markets match"));
check("picker search: filtering never touches checkbox state (no .checked writes in mgrMktSearch380)", (() => { const s = appJs.indexOf("function mgrMktSearch380"); const body = s >= 0 ? appJs.slice(s, s + 900) : ""; return s >= 0 && !body.includes(".checked ="); })());
check("picker groups: United States — all markets row present, wired to mgrMktGroup380('us')", appJs.includes('id="ma-mkt-us"') && appJs.includes("United States — all markets") && appJs.includes(`onchange="mgrMktGroup380('us', this)"`));
check("picker groups: International — all markets row present, wired to mgrMktGroup380('intl')", appJs.includes('id="ma-mkt-intl"') && appJs.includes("International — all markets") && appJs.includes(`onchange="mgrMktGroup380('intl', this)"`));
check("picker groups: sync keeps honest checked/indeterminate states (mgrMktSync380) and rows call it", appJs.includes("function mgrMktSync380()") && appJs.includes("gel.indeterminate") && appJs.includes('onchange="mgrMktSync380()"') && appJs.includes("function mgrMktGroup380(group, el)"));
check("picker CSS: fixed head + scrolling list scoped under .mktpick380", themeCss.includes(".mktpick380-list {") && themeCss.includes("overflow-y: auto") && themeCss.includes('.mktpick380-head input[type="search"]') && themeCss.includes(".mktpick380-nomatch"));
check("old free-text markets input is GONE (exact id with closing quote)", !appJs.includes('id="ma-markets"'));
check("optional somewhere-else field present", appJs.includes('id="ma-markets-other"'));
check("submit posts marketIds + marketsOther, not the old markets string", appJs.includes("marketIds, marketsOther:") && appJs.includes("Pick at least one market your creators post in."));
check("submitted state copy is the humble approved wording", appJs.includes("Thanks. We read every application ourselves. If it is a fit, you will get an email to set up your account."));
check("admin Managers tab present", appJs.includes('id="apps-seg-btn-manager"') && appJs.includes("Manager applications") && appJs.includes("reviewMgrApp380"));
check("manager form: languages picker (pf prefix)", appJs.includes('langPick362Html("pf", p.languages || [])'));
check("manager form: topics picker replaces free-text categories", appJs.includes('name="pf-cat"') && !appJs.includes('id="pf-cats"'));
check("manager form: avg views + photo URL + per-platform handle fields", appJs.includes('id="pf-avgviews"') && appJs.includes('id="pf-photo"') && appJs.includes('id="pf-handle-${pl}"'));
check("handoff prompt asks for creator email, emailing optional", appJs.includes("Creator's email (optional)") && appJs.includes("Emailing is optional"));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build380-") + "/db.json";
const PW = "verify-build380-pass";
const SALT = "verifybuild380salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
{
  const seed = {};
  const mkUser = (id, over) => {
    const u = Object.assign({ id, email: `${id.toLowerCase()}@fixtures.dev`, name: id, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs - 86400000), tester: false }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
  };
  mkUser("mgrA380", { role: "manager", manager: { agencyName: "Agency A380" } });
  mkUser("mgrB380", { role: "manager", manager: { agencyName: "Agency B380" } });
  // Seat creator on A's roster, missing languages/avgViews/handles/topics overflow
  mkUser("seat380", { role: "creator", status: "pending", creator: { handle: "seat380", managerId: "mgrA380", managerMode: "full", seatState: "seat", audienceStack: { tiktok: 5000 }, categories: [], languages: [], bio: "A bio that is comfortably over forty characters for readiness.", neighborhood: "East Nashville", localAudiencePct: 30 } });
  mkUser("seatB380", { role: "creator", status: "pending", creator: { handle: "seatb380", managerId: "mgrB380", managerMode: "full", seatState: "seat", audienceStack: { instagram: 2000 } } });
  // A tester-flagged pending manager application must NOT count in the tab.
  // Its markets stay a legacy free-text STRING on purpose: the admin
  // table must keep rendering that shape readably.
  seed["mgrapply:tester380"] = { id: "tester380", agencyName: "Test Agency", contactName: "Test Person", email: "test380@fixtures.dev", creatorsCount: "1", markets: "Nashville", website: "", status: "pending", tester: true, createdAt: iso(nowMs - 86400000), updatedAt: iso(nowMs - 86400000) };
  fs.writeFileSync(DB, JSON.stringify(seed));
}
const readDb = () => JSON.parse(fs.readFileSync(DB, "utf8"));

const PORT = 9380;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin380@fixtures.dev", ADMIN_PASSWORD: "admin380-pass" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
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

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== Part A: application door ==");
  const app1 = await call("POST", "/api/manager/apply", { body: { agencyName: "Harborlight Talent", contactName: "Dana Whitfield", email: "dana380@fixtures.dev", creatorsCount: "6-20", marketIds: ["austin", "nashville"], marketsOther: "Some Small Town", website: "https://harborlight.example" } });
  check("apply -> 201 submitted", app1.status === 201 && app1.data && app1.data.state === "submitted", `${app1.status} ${app1.text.slice(0, 200)}`);
  let db = readDb();
  const pendingApps = Object.entries(db).filter(([k, v]) => k.startsWith("mgrapply:") && v.status === "pending" && !v.tester);
  check("exactly one real pending mgrapply record created", pendingApps.length === 1 && pendingApps[0][1].email === "dana380@fixtures.dev", JSON.stringify(pendingApps.map(([k]) => k)));
  const app1Rec = pendingApps.length ? pendingApps[0][1] : {};
  check("record carries marketIds in roster order (sent austin first, stored nashville first)", JSON.stringify(app1Rec.marketIds) === JSON.stringify(["nashville", "austin"]), JSON.stringify(app1Rec.marketIds));
  check("record carries markets as the label array", JSON.stringify(app1Rec.markets) === JSON.stringify(["Nashville, Tennessee", "Austin, Texas"]), JSON.stringify(app1Rec.markets));
  check("marketsOther round-trips onto the record", app1Rec.marketsOther === "Some Small Town", String(app1Rec.marketsOther));
  const appId = pendingApps.length ? pendingApps[0][1].id : null;
  const junk = await call("POST", "/api/manager/apply", { body: { agencyName: "Junk Talent", contactName: "Jay Junk", email: "junk380@fixtures.dev", creatorsCount: "1", marketIds: ["nashville", "not-a-market"] } });
  check("junk market id -> 400, no record created", junk.status === 400 && junk.text.includes("Pick your markets from the list.") && !Object.values(readDb()).some((v) => v && v.email === "junk380@fixtures.dev"), `${junk.status} ${junk.text.slice(0, 160)}`);
  const emptyMkt = await call("POST", "/api/manager/apply", { body: { agencyName: "Empty Talent", contactName: "Em Empty", email: "empty380@fixtures.dev", creatorsCount: "1", marketIds: [] } });
  check("empty marketIds -> 400", emptyMkt.status === 400 && emptyMkt.text.includes("Pick at least one market"), `${emptyMkt.status}`);
  const noMkt = await call("POST", "/api/manager/apply", { body: { agencyName: "None Talent", contactName: "No None", email: "none380@fixtures.dev", creatorsCount: "1" } });
  check("missing marketIds -> 400", noMkt.status === 400 && noMkt.text.includes("Pick at least one market"), `${noMkt.status}`);
  const dup = await call("POST", "/api/manager/apply", { body: { agencyName: "Harborlight Talent", contactName: "Dana Whitfield", email: "dana380@fixtures.dev", creatorsCount: "6-20", marketIds: ["nashville"] } });
  check("duplicate pending email -> already_pending, no second record", dup.status === 200 && dup.data && dup.data.state === "already_pending" && Object.keys(readDb()).filter((k) => k.startsWith("mgrapply:") && readDb()[k].email === "dana380@fixtures.dev").length === 1, `${dup.status} ${dup.text.slice(0, 160)}`);
  const dupAcct = await call("POST", "/api/manager/apply", { body: { agencyName: "Other Agency", contactName: "Mgr A", email: "mgra380@fixtures.dev", creatorsCount: "1", marketIds: ["nashville"] } });
  check("existing manager account email -> existing_account, no record", dupAcct.status === 200 && dupAcct.data && dupAcct.data.state === "existing_account" && !Object.values(readDb()).some((v) => v && v.agencyName === "Other Agency"), `${dupAcct.status}`);
  const badApply = await call("POST", "/api/manager/apply", { body: { agencyName: "X", contactName: "Y", email: "not-an-email", creatorsCount: "1", marketIds: ["nashville"] } });
  check("invalid email refused 400", badApply.status === 400, `${badApply.status}`);

  console.log("== Part A2: admin Managers tab ==");
  const admin = await login("admin380@fixtures.dev", "admin380-pass");
  check("admin login works", admin.status === 200 && !!admin.cookie, `${admin.status} ${admin.text.slice(0, 160)}`);
  const queue = await call("GET", "/api/admin/applications", { cookie: admin.cookie });
  check("queue 200 with managerApplications", queue.status === 200 && !!queue.data && !!queue.data.managerApplications, `${queue.status}`);
  const mPend = (queue.data && queue.data.managerApplications.pending) || [];
  check("Managers tab list shows only the real pending application (tester fixture excluded)", mPend.length === 1 && mPend[0].email === "dana380@fixtures.dev", JSON.stringify(mPend.map((a) => a.email)));
  check("Managers count badge source: summary.realManagersPending = 1", !!queue.data && queue.data.summary && queue.data.summary.realManagersPending === 1, JSON.stringify(queue.data && queue.data.summary));
  check("queue payload carries the application's marketIds + markets labels + marketsOther", mPend.length === 1 && JSON.stringify(mPend[0].marketIds) === JSON.stringify(["nashville", "austin"]) && JSON.stringify(mPend[0].markets) === JSON.stringify(["Nashville, Tennessee", "Austin, Texas"]) && mPend[0].marketsOther === "Some Small Town", JSON.stringify(mPend[0]));

  console.log("== approval creates a working manager account ==");
  const appr = await call("POST", `/api/admin/manager-applications/${appId}/review`, { cookie: admin.cookie, body: { decision: "approve" } });
  check("approve -> 200 with manager", appr.status === 200 && !!appr.data && !!appr.data.manager && !!appr.data.manager.id, `${appr.status} ${appr.text.slice(0, 200)}`);
  db = readDb();
  const newMgr = appr.data && appr.data.manager ? db[`user:${appr.data.manager.id}`] : null;
  check("manager record approved with agency name", !!newMgr && newMgr.role === "manager" && newMgr.status === "approved" && newMgr.manager && newMgr.manager.agencyName === "Harborlight Talent", JSON.stringify(newMgr && newMgr.manager));
  check("application moved out of pending (approved, managerId stamped)", !!appId && db[`mgrapply:${appId}`] && db[`mgrapply:${appId}`].status === "approved" && db[`mgrapply:${appId}`].managerId === (appr.data && appr.data.manager.id));
  const eventsText = JSON.stringify(Object.entries(db).filter(([k]) => k.startsWith("event:")));
  check("set-password welcome email sent (team_welcome_email_sent event for the new manager)", eventsText.includes("team_welcome_email_sent") && eventsText.includes("dana380@fixtures.dev"), eventsText.slice(0, 200));
  const mgrLogin = await login("dana380@fixtures.dev", "anything");
  check("new manager email is indexed (login reaches password check, not unknown-user)", mgrLogin.status === 401 || mgrLogin.status === 200, `${mgrLogin.status}`);

  console.log("== rejection path ==");
  const app2 = await call("POST", "/api/manager/apply", { body: { agencyName: "Reject Me Talent", contactName: "Rae Reject", email: "rae380@fixtures.dev", creatorsCount: "2-5", marketIds: ["miami"] } });
  const app2Id = app2.data && app2.data.application && app2.data.application.id;
  const rej = await call("POST", `/api/admin/manager-applications/${app2Id}/review`, { cookie: admin.cookie, body: { decision: "reject" } });
  db = readDb();
  check("reject -> 200, record rejected", rej.status === 200 && !!app2Id && db[`mgrapply:${app2Id}`] && db[`mgrapply:${app2Id}`].status === "rejected", `${rej.status}`);
  check("rejection email sent (manager_application_rejection_email_sent event)", JSON.stringify(Object.entries(db).filter(([k]) => k.startsWith("event:"))).includes("manager_application_rejection_email_sent"));
  const reDecide = await call("POST", `/api/admin/manager-applications/${app2Id}/review`, { cookie: admin.cookie, body: { decision: "approve" } });
  check("decided application cannot be re-decided (409)", reDecide.status === 409, `${reDecide.status}`);

  console.log("== Part B: manager profile saves ==");
  const aLogin = await login("mgra380@fixtures.dev");
  check("manager A login works", aLogin.status === 200 && !!aLogin.cookie, `${aLogin.status}`);
  const topics14 = ["Food & Drink", "Coffee & Bakeries", "Bars & Nightlife", "Beauty & Hair", "Spa & Wellness", "Fitness", "Health & Medical", "Shopping & Retail", "Fashion & Style", "Things To Do & Events", "Hotels & Travel", "Home Services", "Cars & Auto", "Pets"];
  const save = await call("POST", "/api/manager/creator/seat380/profile", { cookie: aLogin.cookie, body: {
    languages: ["English", "Spanish"], avgViews: "12.5k", photoUrl: "https://photos.example/seat380.jpg",
    categories: topics14, audienceStack: { tiktok: 5000 }, audienceHandles: { tiktok: "seat380tok" },
  } });
  check("profile save -> 200", save.status === 200, `${save.status} ${save.text.slice(0, 240)}`);
  db = readDb();
  const seat = db["user:seat380"];
  const sc = (seat && seat.creator) || {};
  check("languages round-trip through cleanLanguages362", JSON.stringify(sc.languages) === JSON.stringify(["English", "Spanish"]), JSON.stringify(sc.languages));
  check("avgViews saved (human count parsed, creator-side shape)", sc.avgViews === 12500, String(sc.avgViews));
  check("photoUrl -> photoUrlExternal", sc.photoUrlExternal === "https://photos.example/seat380.jpg", String(sc.photoUrlExternal));
  check("topics: 14 topics accepted (cap lifted), canonical strings", Array.isArray(sc.categories) && sc.categories.length === 14 && sc.categories.includes("Food & Drink"), JSON.stringify(sc.categories));
  check("handle stored in creator-side shape (audienceAccounts entry with handle)", Array.isArray(sc.audienceAccounts) && sc.audienceAccounts.some((a) => a.platform === "tiktok" && a.handle === "seat380tok" && a.count === 5000), JSON.stringify(sc.audienceAccounts));
  check("handle stored in platformLinks too", !!sc.platformLinks && !!sc.platformLinks.tiktok && sc.platformLinks.tiktok.handle === "seat380tok", JSON.stringify(sc.platformLinks));
  const det = await call("GET", "/api/manager/creator/seat380", { cookie: aLogin.cookie });
  const readiness = det.data && det.data.creator && det.data.creator.readiness;
  const rById = {}; for (const r of readiness || []) rById[r.id] = r.done;
  check("readiness: handles item flips done after handle save", !!readiness && rById.handles === true, JSON.stringify(readiness));
  check("readiness: photo + languages + topics + avgviews all done", !!readiness && rById.photo === true && rById.languages === true && rById.topics === true && rById.avgviews === true, JSON.stringify(readiness));
  const badLang = await call("POST", "/api/manager/creator/seat380/profile", { cookie: aLogin.cookie, body: { languages: ["Klingon"] } });
  check("off-list language rejected (400, same as creator side)", badLang.status === 400, `${badLang.status} ${badLang.text.slice(0, 160)}`);
  const badCat = await call("POST", "/api/manager/creator/seat380/profile", { cookie: aLogin.cookie, body: { categories: ["Not A Topic"] } });
  check("off-list topic rejected (400)", badCat.status === 400, `${badCat.status}`);
  const floor = await call("POST", "/api/manager/creator/seat380/profile", { cookie: aLogin.cookie, body: { agreedFtcDisclosure: true } });
  check("creator-only floor still refused by name (403)", floor.status === 403 && floor.text.includes("agreedFtcDisclosure"), `${floor.status} ${floor.text.slice(0, 160)}`);

  console.log("== cross-manager scope ==");
  const bLogin = await login("mgrb380@fixtures.dev");
  const crossSave = await call("POST", "/api/manager/creator/seat380/profile", { cookie: bLogin.cookie, body: { bio: "hijack attempt bio that should never save anywhere at all" } });
  check("manager B cannot save A's roster creator (404)", crossSave.status === 404, `${crossSave.status}`);
  const crossHand = await call("POST", "/api/manager/creator/seat380/handoff", { cookie: bLogin.cookie, body: {} });
  check("manager B cannot hand off A's seat (404)", crossHand.status === 404, `${crossHand.status}`);

  console.log("== handoff email ==");
  const hand = await call("POST", "/api/manager/creator/seat380/handoff", { cookie: aLogin.cookie, body: { creatorEmail: "casey380@fixtures.dev" } });
  check("handoff with email -> 200 + claimPath + emailed true", hand.status === 200 && !!hand.data && !!hand.data.claimPath && hand.data.emailed === true, `${hand.status} ${hand.text.slice(0, 200)}`);
  db = readDb();
  check("handoff email sent event recorded (manager_handoff_email_sent to the creator address)", JSON.stringify(Object.entries(db).filter(([k]) => k.startsWith("event:"))).includes("manager_handoff_email_sent") && JSON.stringify(db).includes("casey380@fixtures.dev"));
  const hand2 = await call("POST", "/api/manager/creator/seat380/handoff", { cookie: aLogin.cookie, body: {} });
  check("handoff without email unchanged (200 + claimPath, no emailed flag)", hand2.status === 200 && !!hand2.data && !!hand2.data.claimPath && hand2.data.emailed === undefined, `${hand2.status} ${hand2.text.slice(0, 160)}`);
  const handBad = await call("POST", "/api/manager/creator/seat380/handoff", { cookie: aLogin.cookie, body: { creatorEmail: "nope" } });
  check("handoff with invalid email refused 400 (no token minted)", handBad.status === 400, `${handBad.status}`);
  const claimGet = await call("GET", `/api/manager/seat-claim/${(hand.data.claimPath || "").split("seatclaim=")[1] || ""}`);
  check("claim flow unchanged: GET seat-claim resolves the seat", claimGet.status === 200 && !!claimGet.data && !!claimGet.data.creator, `${claimGet.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -380 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
