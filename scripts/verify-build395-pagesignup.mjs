#!/usr/bin/env node
// verify-build395-pagesignup.mjs — Build -395 (page signup): personalized page signup
// wiring (Jeff, 2026-12-14). The signup form on a personalized
// biz-/music- page POSTs to /api/page-signup, which creates the
// REAL business account through handleRegister (the front
// door's own register): same record, same founding state, same
// fan-out. The page slug is the attribution (signupSource +
// pageSignup stamp), and the owner gets a set-password welcome
// because the form collects no password.
//
// Proven here:
//   A. Source pins — the stamp, the endpoint + slug gate +
//      register reuse + stamps + welcome builder, the route,
//      and the site/template form wiring (done only behind a
//      confirmed POST; no ?done=1 shortcut anywhere).
//   B. Behavioral — against a fixture store: a biz page signup
//      creates a real approved+active Nashville business with
//      the slug as its source and the phone on the record; a
//      set-password token is issued; a music page signup
//      creates the musicSetting label record; a duplicate email
//      409s and creates nothing new; bad slug, bad market,
//      missing fields and a bad music kind are refused; a
//      filled honeypot answers 200 and stores nothing.
// Run: node scripts/verify-build395-pagesignup.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build395-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!395";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("BUILD_ID is 2026.12.15-409", buildJs.includes('exports.BUILD_ID = "2026.12.15-409"'));
check("shell stamp matches, no stale -394 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-409"')
  && (indexHtml.match(/2026\.12\.15-409/g) || []).length >= 5
  && !indexHtml.includes("2026.12.14-394") && !buildJs.includes("2026.12.14-394"));
check("server: endpoint + slug gate + handler exist",
  routerSrc.includes("async function handlePageSignup(event)")
  && routerSrc.includes("const PAGE_SIGNUP_SLUG395 = /^(biz|music)-[a-z0-9][a-z0-9-]*-[a-z0-9]{12}$/;")
  && routerSrc.includes('seg[0] === "page-signup" && seg.length === 1')
  && routerSrc.includes('if (method === "POST") return handlePageSignup(event);'));
check("server: signup is created through the ONE register",
  routerSrc.includes("const regRes = await handleRegister(regEvent);")
  && routerSrc.includes('signupSource: slug,')
  && routerSrc.includes("agreedTerms: true,")
  && routerSrc.includes('regBody.musicDoor = "streetteam";'));
check("server: attribution stamps land on the record",
  routerSrc.includes("user.pageSignup = { slug, at: ts, welcomeEmailSent: false };")
  && routerSrc.includes("if (user.signupSource !== slug) user.signupSource = slug;")
  && routerSrc.includes("user.business.phone = phone"));
check("server: set-password welcome rides the reset-token machinery",
  routerSrc.includes("function pageSignupWelcomeEmail395(user, link, opts)")
  && routerSrc.includes("const token = await issuePasswordResetToken(user);")
  && routerSrc.includes('deliverEmail("page_signup_welcome", user, mail.subject, mail.text, null, { html: mail.html })'));
check("server: honeypot + throttle + duplicate honesty",
  routerSrc.includes('if (typeof b["bot-field"] === "string" && b["bot-field"].trim() !== "")')
  && routerSrc.includes("function pageSignupThrottled395(email, event)")
  && routerSrc.includes('code: regStatus === 409 ? "exists" : "rejected"'));
check("server: no session cookie or password material leaves the endpoint",
  !routerSrc.slice(routerSrc.indexOf("async function handlePageSignup(event)"), routerSrc.indexOf("async function handlePageSignup(event)") + 6000).includes("Set-Cookie"));
check("server: no em dashes in the -395 router copy",
  !routerSrc.slice(routerSrc.indexOf("Personalized page signup (Build -395)"), routerSrc.indexOf("async function handlePageView(event)")).includes("—"));
check("LOADER RULE: router store.get( count is 619 (610 at -394 + 2 sanctioned from Build -395: handlePageSignup's point get of the just-created user record, and its fresh re-read before the welcome-outcome stamp, the deliverEmail pattern; + 1 sanctioned from Build -399: the pageview beacon-rows snapshot point get of PAGE_VIEW_SNAPSHOT_KEY399; single-record reads by primary key, no prefix scans); + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619,
  String((routerSrc.match(/store\.get\(/g) || []).length));

// Site + template wiring pins (the site repo sits beside the
// feature-builds tree in the workspace).
const siteDir = path.join(root, "../../../build-partner-gfr/site");
const tplPath = path.join(root, "../../../roster-preview-2026-12-14/personalized-page.html");
const siteFiles = [
  ["live Cafe Babu page", path.join(siteDir, "for/biz-cafe-babu-9z6bxn953236.html")],
  ["live Black River page", path.join(siteDir, "for/music-black-river-p9zqxoyoe03f.html")],
  ["generation template", tplPath],
];
for (const [label, fp] of siteFiles) {
  if (!fs.existsSync(fp)) { check(`${label}: file present`, false, fp); continue; }
  const src = fs.readFileSync(fp, "utf8");
  check(`${label}: form posts to the real endpoint`,
    src.includes("https://app.magpielocal.com/api/page-signup") && src.includes("pageSlug: slug"));
  check(`${label}: done shows only behind a confirmed signup`,
    src.includes("if (res.status === 200 && res.d && res.d.ok){ showDone(); return; }")
    && !src.includes("get('done') === '1'")
    && !src.includes("e.preventDefault(); showDone();"));
  check(`${label}: duplicate-email copy + error box present`,
    src.includes('res.d.code === \'exists\'') && src.includes('id="formerr"'));
}
const babuSrc = fs.existsSync(siteFiles[0][1]) ? fs.readFileSync(siteFiles[0][1], "utf8") : "";
check("live Cafe Babu page: per-page config rides the form",
  babuSrc.includes('data-market="Nashville"') && babuSrc.includes('data-neighborhood="Wedgewood-Houston"'));
const brSrc = fs.existsSync(siteFiles[1][1]) ? fs.readFileSync(siteFiles[1][1], "utf8") : "";
check("live Black River page: music config rides the form",
  brSrc.includes('data-market="Nashville"') && brSrc.includes('data-musickind="label"'));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body, extraHeaders) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, headers: res.headers || {} };
  };
}
const SITE = { Origin: "https://magpielocal.com", "User-Agent": "VerifyBrowser/1.0 (build395)" };
const pub = makeClient();
const pageSignup = (body) => pub("POST", "/api/page-signup", body, SITE);
const userCount = async () => (await store.listKeys("user:")).length;

const BIZ_SLUG = "biz-cafe-babu-verify395abc";
const MUS_SLUG = "music-black-river-verify395abc";

// B1: the business page signup creates a real account.
const r1 = await pageSignup({
  pageSlug: BIZ_SLUG, businessName: "Verify Cafe", contactName: "Vera Owner",
  email: "vera@fixtures.dev", phone: "(615) 555-0100", market: "Nashville",
  category: "Coffee & Bakeries", neighborhood: "Wedgewood-Houston", "bot-field": "",
});
check("biz page signup answers 200 ok with the slug as source",
  r1.status === 200 && r1.data && r1.data.ok === true && r1.data.signupSource === BIZ_SLUG && r1.data.pageSlug === BIZ_SLUG,
  JSON.stringify(r1.data).slice(0, 200));
check("biz page signup sets no session cookie",
  !(r1.headers && (r1.headers["Set-Cookie"] || r1.headers["set-cookie"])));
const idx1 = await store.get("email:vera@fixtures.dev");
check("email index points at the new record", !!idx1 && idx1.userId === r1.data.id);
const u1 = idx1 ? await store.get(`user:${idx1.userId}`) : null;
check("record is a real business user, born approved + active (front-door shape)",
  !!u1 && u1.role === "business" && u1.status === "approved" && !!u1.business
  && u1.business.accessState === "active" && u1.business.businessName === "Verify Cafe",
  JSON.stringify(u1 && u1.business).slice(0, 200));
check("record carries the founding shape: no plan, free first campaign available",
  !!u1 && u1.business.plan === null && !!u1.business.freeFirstCampaign && u1.business.freeFirstCampaign.state === "available"
  && !!u1.business.freeCampaignEntitlement && u1.business.freeCampaignEntitlement.state === "available");
check("attribution: signupSource is the page slug and the pageSignup stamp matches",
  !!u1 && u1.signupSource === BIZ_SLUG && !!u1.pageSignup && u1.pageSignup.slug === BIZ_SLUG && !!u1.pageSignup.at);
check("phone + category + neighborhood landed on the record",
  !!u1 && u1.business.phone === "(615) 555-0100" && u1.business.category === "Coffee & Bakeries" && u1.business.neighborhood === "Wedgewood-Houston",
  JSON.stringify(u1 && u1.business).slice(0, 200));
check("market is Nashville and the welcome outcome rides the stamp",
  !!u1 && u1.market === "Nashville" && u1.pageSignup.welcomeEmailSent === true);
const resetIdx = u1 ? await store.get(`pwreset-user:${u1.id}`) : null;
check("a set-password token was issued for the owner", !!resetIdx && !!resetIdx.tokenHash);
const fanoutKeys = (await store.listKeys("signupfanout:")).filter((k) => u1 && k === `signupfanout:${u1.id}`);
check("the register's signup fan-out job exists (same flow as the front door)", fanoutKeys.length === 1);

// B2: the music page signup creates the Street Team record.
const r2 = await pageSignup({
  pageSlug: MUS_SLUG, businessName: "Verify Records", contactName: "Mel Label",
  email: "mel@fixtures.dev", phone: "", market: "Nashville", category: "Music", musicKind: "label", "bot-field": "",
});
check("music page signup answers 200 ok", r2.status === 200 && r2.data && r2.data.ok === true, JSON.stringify(r2.data).slice(0, 200));
const idx2 = await store.get("email:mel@fixtures.dev");
const u2 = idx2 ? await store.get(`user:${idx2.userId}`) : null;
check("music record: business with the music setting on, kind label",
  !!u2 && u2.role === "business" && !!u2.business && u2.business.musicSetting === true && u2.business.musicKind === "label",
  JSON.stringify(u2 && u2.business).slice(0, 200));
check("music record carries the slug attribution",
  !!u2 && u2.signupSource === MUS_SLUG && !!u2.pageSignup && u2.pageSignup.slug === MUS_SLUG);

// B3: a duplicate email is refused honestly and creates nothing.
const before3 = await userCount();
const r3 = await pageSignup({
  pageSlug: BIZ_SLUG, businessName: "Verify Cafe Again", contactName: "Vera Owner",
  email: "vera@fixtures.dev", phone: "", market: "Nashville", category: "Coffee & Bakeries", "bot-field": "",
});
check("duplicate email answers 409 with code exists",
  r3.status === 409 && r3.data && r3.data.code === "exists", JSON.stringify(r3.data).slice(0, 200));
check("duplicate created no new record", (await userCount()) === before3);

// B4: refusals.
const rBadSlug = await pageSignup({ pageSlug: "gannett", businessName: "X Co", contactName: "X", email: "x1@fixtures.dev", market: "Nashville" });
check("partner slug refused (personalized pages only)", rBadSlug.status === 400, String(rBadSlug.status));
const rShortToken = await pageSignup({ pageSlug: "biz-cafe-babu-abc", businessName: "X Co", contactName: "X", email: "x2@fixtures.dev", market: "Nashville" });
check("short-token slug refused", rShortToken.status === 400, String(rShortToken.status));
const rBadMarket = await pageSignup({ pageSlug: BIZ_SLUG, businessName: "X Co", contactName: "X", email: "x3@fixtures.dev", market: "Atlantis" });
check("unknown market refused", rBadMarket.status === 400, String(rBadMarket.status));
const rNoEmail = await pageSignup({ pageSlug: BIZ_SLUG, businessName: "X Co", contactName: "X", email: "not-an-email", market: "Nashville" });
check("invalid email refused", rNoEmail.status === 400, String(rNoEmail.status));
const rNoName = await pageSignup({ pageSlug: BIZ_SLUG, businessName: "X Co", contactName: "", email: "x4@fixtures.dev", market: "Nashville" });
check("missing contact name refused", rNoName.status === 400, String(rNoName.status));
const rBadKind = await pageSignup({ pageSlug: MUS_SLUG, businessName: "X Co", contactName: "X", email: "x5@fixtures.dev", market: "Nashville", musicKind: "dj" });
check("bad music kind refused", rBadKind.status === 400, String(rBadKind.status));
check("refusals created no records", (await userCount()) === before3);

// B5: the honeypot answers success and stores nothing.
const rBot = await pageSignup({
  pageSlug: BIZ_SLUG, businessName: "Bot Cafe", contactName: "Bot",
  email: "bot@fixtures.dev", market: "Nashville", "bot-field": "http://spam.example",
});
check("honeypot answers 200 ok", rBot.status === 200 && rBot.data && rBot.data.ok === true, JSON.stringify(rBot.data).slice(0, 120));
check("honeypot stored nothing", !(await store.get("email:bot@fixtures.dev")) && (await userCount()) === before3);

// B7: a long page slug (over the register's 40-char signupSource
// cap) keeps its FULL attribution on the record, so the signup
// still joins to its page's opens on the one string.
const LONG_SLUG = "biz-a-very-long-business-name-here-abc123def456";
check("long slug fixture really is over 40 chars", LONG_SLUG.length > 40, String(LONG_SLUG.length));
const r7 = await pageSignup({
  pageSlug: LONG_SLUG, businessName: "A Very Long Business Name Here", contactName: "Lena Long",
  email: "lena@fixtures.dev", phone: "", market: "Nashville", category: "Restaurants", "bot-field": "",
});
check("long-slug page signup answers 200 with the full slug",
  r7.status === 200 && r7.data && r7.data.ok === true && r7.data.signupSource === LONG_SLUG,
  JSON.stringify(r7.data).slice(0, 200));
const idx7 = await store.get("email:lena@fixtures.dev");
const u7 = idx7 ? await store.get(`user:${idx7.userId}`) : null;
check("long-slug record carries the FULL slug as signupSource (no 40-char truncation)",
  !!u7 && u7.signupSource === LONG_SLUG && !!u7.pageSignup && u7.pageSignup.slug === LONG_SLUG,
  u7 && u7.signupSource);

// B6: the welcome builder reads as a welcome, never a reset.
const { __buildersForTest395 } = require("../netlify/functions/lib/router.js");
if (u1 && u2) {
  const mail = __buildersForTest395.pageSignupWelcomeEmail395(u1, "https://app.magpielocal.com/?reset=tokentest", { music: false });
  check("welcome email carries the set-password link and no reset wording in the subject",
    mail.text.includes("https://app.magpielocal.com/?reset=tokentest") && !/reset/i.test(mail.subject), mail.subject);
  const mailM = __buildersForTest395.pageSignupWelcomeEmail395(u2, "https://app.magpielocal.com/?reset=tokentest", { music: true });
  check("music welcome names Street Team", /Street Team/.test(mailM.subject) && /Street Team/.test(mailM.text), mailM.subject);
} else {
  check("welcome builder checks have their records", false, "u1/u2 missing");
}

console.log(`\nverify-build395-pagesignup: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
