#!/usr/bin/env node
// Build -404: Facebook connect lane verification (merged
// 2026-12-15 from the Dec 12 lane suite). The live
// fetch stays gated on Meta App Review for the Pages
// permissions, so the whole lane is proven against a local Meta
// STUB through the platform module's own test seams
// (FACEBOOK_AUTH_URL / FACEBOOK_TOKEN_URL / FACEBOOK_GRAPH_BASE),
// never against real Meta. Instance A (9133) carries stub Meta
// credentials; instance B (9135) carries none (the gate state).
// Proves:
//   - the connect flow end to end (start -> stub OAuth -> code
//     exchange -> long-lived user token -> /me/accounts Page
//     list -> Page follower count + page_follows_city fetch)
//     with tokens ONLY in the platconn record: a scan of every
//     client-facing payload finds no token string;
//   - Page selection: a second granted Page can be picked, and
//     the sync then reads THAT Page's numbers;
//   - the ladder math through the shared audienceVerification
//     lane with source "facebook": Nashville stated 62 vs
//     Facebook 52.0 is exactly 10 points = Verified; Austin
//     stated 20 vs 9.5 is 10.5 = not verified; the stated
//     numbers never move; the public profile caption and badge
//     read "Verified from Facebook";
//   - under-100 and no-city-data land as the plain states;
//   - flag-off: no credentials -> start bounces ?fb=unavailable,
//     the row reads in_review, bootstrap says not configured;
//   - disconnect removes the connection, the platformSync
//     mirror AND the facebook-sourced verification record.
//
// Run: node scripts/verify-facebook-connect.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9233;
const PORTB = 9235;
const STUB = 9234;
const BASE = `http://127.0.0.1:${PORT}`;
const BASEB = `http://127.0.0.1:${PORTB}`;
const ADMIN_EMAIL = "admin@fbconn.dev";
const ADMIN_PASSWORD = ["fixture", "admin", "fb"].join("-");

let passed = 0;
let failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  cookieHeader() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(method, p, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookie) { const [pair] = sc.split(";"); const i = pair.indexOf("="); if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
    let data = null; try { data = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, data };
  }
  async raw(p) {
    const headers = {};
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { headers, redirect: "manual" });
    return { status: res.status, location: res.headers.get("location") || "", text: await res.text() };
  }
  async page(p) {
    const headers = {};
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { headers });
    return { status: res.status, text: await res.text() };
  }
}

// ---------- the Meta stub ----------
// Keyed by the long-lived USER token each flow ends with:
//   A: two Pages — page-a1 (1000 followers, cities Nashville
//      520 / Austin 95 / other 385) and page-a2 (2000
//      followers, cities Nashville 1500 / other 500)
//   B: page-b1, 80 followers (below the city-data floor)
//   C: page-c1, 5000 followers, insights return no rows
const STUB_PAGES = {
  "LONG-TOKEN-A": [
    { id: "page-a1", name: "Molly Fixture Page", access_token: "PAGE-TOKEN-A1", followers_count: 1000 },
    { id: "page-a2", name: "Molly Second Page", access_token: "PAGE-TOKEN-A2", followers_count: 2000 },
  ],
  "LONG-TOKEN-B": [
    { id: "page-b1", name: "Tiny Fixture Page", access_token: "PAGE-TOKEN-B1", followers_count: 80 },
  ],
  "LONG-TOKEN-C": [
    { id: "page-c1", name: "Nadia Fixture Page", access_token: "PAGE-TOKEN-C1", followers_count: 5000 },
  ],
};
const STUB_CITIES = {
  "page-a1": { "Nashville, Tennessee": 520, "Austin, Texas": 95, "Elsewhere, ZZ": 385 },
  "page-a2": { "Nashville, Tennessee": 1500, "Elsewhere, ZZ": 500 },
  "page-b1": {},
  "page-c1": {},
};
const stub = http.createServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${STUB}`);
  const send = (obj) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (u.pathname === "/oauth/access_token") {
    if (u.searchParams.get("grant_type") === "fb_exchange_token") {
      const short = u.searchParams.get("fb_exchange_token") || "";
      return send({ access_token: short.replace("SHORT", "LONG"), token_type: "bearer", expires_in: 5184000 });
    }
    const code = u.searchParams.get("code") || "";
    const letter = code.replace("code-", "").toUpperCase();
    return send({ access_token: `SHORT-TOKEN-${letter}`, token_type: "bearer", expires_in: 3600 });
  }
  if (u.pathname === "/me/accounts") {
    const pages = STUB_PAGES[u.searchParams.get("access_token") || ""];
    if (!pages) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: { message: "bad token" } })); }
    return send({ data: pages });
  }
  const insights = u.pathname.match(/^\/(page-[a-z]\d)\/insights$/);
  if (insights) {
    const cities = STUB_CITIES[insights[1]] || {};
    if (u.searchParams.get("metric") !== "page_follows_city") { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: { message: "bad metric" } })); }
    return send(Object.keys(cities).length ? { data: [{ name: "page_follows_city", period: "lifetime", values: [{ value: cities, end_time: "2026-12-11T00:00:00+0000" }] }] } : { data: [] });
  }
  const pageFetch = u.pathname.match(/^\/(page-[a-z]\d)$/);
  if (pageFetch) {
    for (const pages of Object.values(STUB_PAGES)) {
      const p = pages.find((x) => x.id === pageFetch[1]);
      if (p) return send({ id: p.id, name: p.name, followers_count: p.followers_count });
    }
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: { message: "stub 404 " + u.pathname } }));
});
await new Promise((r) => stub.listen(STUB, "127.0.0.1", r));

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("fixture-pass-fb", salt, 64).toString("hex");
const D1 = "2026-09-01T00:00:00.000Z";
const data = {};
function creator(id, handle, extra = {}, cextra = {}) {
  data[`user:${id}`] = {
    id, role: "creator", email: `${id}@fbconn.dev`, name: handle, passwordSalt: salt, passwordHash: hash,
    status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1,
    creator: { handle, categories: ["Food & Drink"], localAudiencePct: 62, audienceStack: { facebook: 640 }, totalAudience: 640, followerCount: 0, tierBand: "Neighbors", publicPage: true, bio: "Fixture creator.", neighborhood: "East Nashville", ...cextra },
    ...extra,
  };
  data[`email:${id}@fbconn.dev`] = { userId: id };
}
creator("cr-main", "mainmollyfb", {}, { audienceStack: { facebook: 640, tiktok: 300 }, totalAudience: 940, audienceMarkets: [{ market: "Austin", pct: 20 }] });
creator("cr-small", "tinytimfb", {}, { audienceStack: { facebook: 75 }, totalAudience: 75 });
creator("cr-nodata", "nadianodatafb", {}, { audienceStack: { facebook: 4200 }, totalAudience: 4200 });

function bootServer(port, dbData, extraEnv) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `signl-fbconn-${port}-`));
  const dbPath = path.join(tmp, "db.json");
  fs.writeFileSync(dbPath, JSON.stringify(dbData));
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1", APP_URL: base, ADMIN_EMAIL, ADMIN_PASSWORD, ...extraEnv };
  for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "NOTIFY_EMAIL_FROM", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"]) delete env[k];
  const server = spawn("node", ["scripts/dev-server.mjs", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* already gone */ } });
  return { dbPath, base };
}
const A = bootServer(PORT, data, {
  FACEBOOK_APP_ID: "stub-app-fb", FACEBOOK_APP_SECRET: "stub-secret-fb", META_APP_ID: "ig-app-decoy", META_APP_SECRET: "ig-secret-decoy",
  FACEBOOK_AUTH_URL: `http://127.0.0.1:${STUB}/dialog/oauth`,
  FACEBOOK_TOKEN_URL: `http://127.0.0.1:${STUB}/oauth/access_token`,
  FACEBOOK_GRAPH_BASE: `http://127.0.0.1:${STUB}`,
});
const B = bootServer(PORTB, JSON.parse(JSON.stringify(data)), {});
for (const base of [BASE, BASEB]) {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
}
const dbA = () => JSON.parse(fs.readFileSync(A.dbPath, "utf8"));
async function loginAs(base, email, password = "fixture-pass-fb") {
  const c = new Client(base);
  const r = await c.req("POST", "/api/auth/login", { email, password });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return c;
}
async function connectFlow(client, code) {
  const start = await client.raw("/api/me/platforms/facebook/start");
  if (start.status !== 302) throw new Error(`start: ${start.status}`);
  const state = new URL(start.location).searchParams.get("state");
  const cb = await client.raw(`/api/me/platforms/facebook/callback?code=${code}&state=${encodeURIComponent(state)}`);
  return { start, cb };
}

// ---------- gate-off instance: the lane is dark without Meta credentials ----------
console.log("Gate state (instance B, no Meta credentials)");
const bootB = await (await fetch(BASEB + "/api/bootstrap")).json();
check("bootstrap says Facebook is not configured", bootB.platformConnect && bootB.platformConnect.facebook && bootB.platformConnect.facebook.oauthConfigured === false, JSON.stringify(bootB.platformConnect || {}));
const mainB = await loginAs(BASEB, "cr-main@fbconn.dev");
const platsB = await mainB.req("GET", "/api/me/platforms");
const fbRowB = (platsB.data.platforms || []).find((p) => p.platform === "facebook");
check("without credentials the Facebook row reads in_review", !!fbRowB && fbRowB.state === "in_review", JSON.stringify(fbRowB || {}));
const startB = await mainB.raw("/api/me/platforms/facebook/start");
check("start bounces back ?fb=unavailable (no dead OAuth)", startB.status === 302 && startB.location.includes("?fb=unavailable"), `${startB.status} ${startB.location}`);

// ---------- the connect flow against the stub ----------
console.log("Connect flow (instance A, stub Meta)");
const molly = await loginAs(BASE, "cr-main@fbconn.dev");
const flow = await connectFlow(molly, "code-a");
check("start redirects to the Facebook authorize URL carrying the two granted Pages scopes and NOT read_insights (Build -431 addition 2: the portal has no read_insights for this app, and requesting it got the whole dialog rejected as Invalid Scopes)", flow.start.location.includes("/dialog/oauth") && flow.start.location.includes("pages_show_list") && flow.start.location.includes("pages_read_engagement") && !flow.start.location.includes("read_insights"), flow.start.location.slice(0, 240));
check("the authorize URL carries client_id from FACEBOOK_APP_ID (not the META_* Instagram decoy) and exactly the two granted scopes (Build -431 addition 2: read_insights dropped, see the pin above)", new URL(flow.start.location).searchParams.get("client_id") === "stub-app-fb" && (new URL(flow.start.location).searchParams.get("scope") || "") === "pages_show_list,pages_read_engagement", flow.start.location.slice(0, 240));
check("the callback completes to ?fb=connected", flow.cb.status === 302 && flow.cb.location.includes("?fb=connected"), `${flow.cb.status} ${flow.cb.location}`);
const connRec = dbA()["platconn:cr-main:facebook"];
check("the connection record holds the long-lived user token + Page token server-side", !!connRec && connRec.accessToken === "LONG-TOKEN-A" && connRec.pageAccessToken === "PAGE-TOKEN-A1" && connRec.accountLabel === "Molly Fixture Page", JSON.stringify(connRec && { t: connRec.accessToken, pt: connRec.pageAccessToken, l: connRec.accountLabel }));
check("both granted Pages are stored on the server-side record", !!connRec && Array.isArray(connRec.pages) && connRec.pages.length === 2, JSON.stringify(connRec && connRec.pages && connRec.pages.map((p) => p.id)));
const mollyRec = dbA()["user:cr-main"];
const av = mollyRec.creator.audienceVerification || {};
check("the verification record is written from the fetch, sourced facebook", av.source === "facebook" && av.status === "verified" && av.followerCountVerified === 1000 && !!av.verifiedAt, JSON.stringify(av).slice(0, 220));
check("tolerance edge: stated 62 vs Facebook 52.0 (exactly 10) is Verified", !!(av.perMarket && av.perMarket.Nashville && av.perMarket.Nashville.fbPct === 52 && av.perMarket.Nashville.selfPct === 62 && av.perMarket.Nashville.withinTolerance === true), JSON.stringify(av.perMarket || {}));
check("tolerance edge: stated 20 vs Facebook 9.5 (10.5) is NOT verified", !!(av.perMarket && av.perMarket.Austin && av.perMarket.Austin.fbPct === 9.5 && av.perMarket.Austin.withinTolerance === false), JSON.stringify((av.perMarket || {}).Austin || {}));
check("the stated shares never moved (62 home, 20 Austin still stored)", mollyRec.creator.localAudiencePct === 62 && (mollyRec.creator.audienceMarkets || [])[0].pct === 20, "");
check("the follower count synced: stack.facebook is the fetched 1000, marked Synced", mollyRec.creator.audienceStack.facebook === 1000 && mollyRec.creator.platformSync.facebook.verified === true, JSON.stringify(mollyRec.creator.audienceStack));
const plats = await molly.req("GET", "/api/me/platforms");
const fbRow = (plats.data.platforms || []).find((p) => p.platform === "facebook");
check("the platforms payload shows connected + both Pages (id/name only), with no token field", !!fbRow && fbRow.state === "connected" && fbRow.accountLabel === "Molly Fixture Page" && Array.isArray(fbRow.pages) && fbRow.pages.length === 2 && !JSON.stringify(plats.data).includes("TOKEN"), JSON.stringify(fbRow || {}).slice(0, 200));
const mePayload = await molly.req("GET", "/api/auth/me");
const pubPage = await molly.page("/c/mainmollyfb");
const bootText = await (await fetch(BASE + "/api/bootstrap")).text();
check("no token string reaches any client payload (me, profile page, bootstrap)", !JSON.stringify(mePayload.data).includes("TOKEN") && !pubPage.text.includes("TOKEN") && !bootText.includes("LONG-TOKEN"), "");
check("the server profile caption names Facebook as the verification source", pubPage.text.includes("Nashville verified from Facebook; the rest is self-reported by the creator."), pubPage.text.includes("Verified from Instagram") ? "still says Instagram" : "caption missing");
check("the top bar carries the Verified badge naming Facebook", pubPage.text.includes("Verified from Facebook"), "");

// ---------- Page selection ----------
console.log("Page selection");
const pick = await molly.req("POST", "/api/me/platforms/facebook/page", { pageId: "page-a2" });
const mollyRec2 = dbA()["user:cr-main"];
const connRec2 = dbA()["platconn:cr-main:facebook"];
check("picking the second Page re-syncs from THAT Page (2000 followers)", pick.status === 200 && pick.data.ok === true && connRec2.accountLabel === "Molly Second Page" && mollyRec2.creator.audienceStack.facebook === 2000, JSON.stringify({ label: connRec2 && connRec2.accountLabel, stack: mollyRec2.creator.audienceStack }));
const badPick = await molly.req("POST", "/api/me/platforms/facebook/page", { pageId: "page-zzz" });
check("picking a Page outside the grant is refused", badPick.status === 400, `status ${badPick.status}`);

// ---------- plain states: below 100, no city data, sync, disconnect ----------
console.log("Plain states");
const tim = await loginAs(BASE, "cr-small@fbconn.dev");
const timFlow = await connectFlow(tim, "code-b");
check("the under-100 connect still completes", timFlow.cb.status === 302 && timFlow.cb.location.includes("?fb=connected"), `${timFlow.cb.status} ${timFlow.cb.location}`);
const timRec = dbA()["user:cr-small"];
check("under 100: the count syncs (80) but verification lands as the below_100 state, sourced facebook", timRec.creator.audienceStack.facebook === 80 && timRec.creator.audienceVerification.status === "self_reported" && timRec.creator.audienceVerification.note === "below_100" && timRec.creator.audienceVerification.source === "facebook", JSON.stringify(timRec.creator.audienceVerification || {}));
const nadia = await loginAs(BASE, "cr-nodata@fbconn.dev");
await connectFlow(nadia, "code-c");
const nadiaRec = dbA()["user:cr-nodata"];
check("no city data yet: plain no_city_data state, count still synced (5000)", nadiaRec.creator.audienceVerification.note === "no_city_data" && nadiaRec.creator.audienceVerification.status === "self_reported" && nadiaRec.creator.audienceStack.facebook === 5000, JSON.stringify(nadiaRec.creator.audienceVerification || {}));
const resync = await molly.req("POST", "/api/me/platforms/facebook/sync");
check("Sync now re-runs the verification pass", resync.status === 200 && resync.data.ok === true, `status ${resync.status} ${JSON.stringify(resync.data || {}).slice(0, 120)}`);
const disc = await nadia.req("POST", "/api/me/platforms/facebook/disconnect");
const nadiaRec2 = dbA()["user:cr-nodata"];
check("disconnect removes the connection AND the facebook verification record (the label cannot outlive its backing)", disc.status === 200 && !dbA()["platconn:cr-nodata:facebook"] && !nadiaRec2.creator.audienceVerification && !nadiaRec2.creator.platformSync.facebook, "");

// ---------- client wiring ----------
console.log("Client wiring");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
check("client wires the FB connect, page picker, notice and disconnect", appSrc.includes("fbConnect") && appSrc.includes("fbSelectPage") && appSrc.includes("fbNoticeHtml") && appSrc.includes("fbDisconnect") && appSrc.includes("fbSyncNow"));
// ---------- Build -404 source pins ----------
console.log("Build -404 source pins");
const pcSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/platform-connect.js"), "utf8");
const fbSection = pcSrc.slice(pcSrc.indexOf("Facebook OAuth + Graph API"), pcSrc.indexOf("public per-platform state"));
check("the Facebook lane reads FACEBOOK_APP_ID / FACEBOOK_APP_SECRET and never the META_* pair", fbSection.includes("process.env.FACEBOOK_APP_ID") && fbSection.includes("process.env.FACEBOOK_APP_SECRET") && !fbSection.includes("META_APP_ID") && !fbSection.includes("META_APP_SECRET"));
check("the Facebook lane pins Graph v24.0", fbSection.includes("https://www.facebook.com/v24.0/dialog/oauth") && fbSection.includes("https://graph.facebook.com/v24.0"));
const routerSrc404 = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("LOADER RULE: router store.get( count is 619 (616 through -402 + 3 sanctioned from Build -404: the Facebook lane's point gets; single-record reads by primary key, no prefix scans)", (routerSrc404.match(/store\.get\(/g) || []).length === 619, String((routerSrc404.match(/store\.get\(/g) || []).length));
const sigSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
check("the false same-review copy is retired in sigdata and the client", !sigSrc.includes("same Meta review as Instagram") && !appSrc.includes("same Meta review as Instagram") && !appSrc.includes("covered by the same Meta review"));
check("the stamp is 2026.12.15-411", fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8").includes('exports.BUILD_ID = "2026.12.15-411"'));
stub.close();
console.log(`\nbuild404-facebook-connect: ${passed} passed, ${failed} failed`);
if (fails.length) { console.log("FAILING: " + fails.join("; ")); process.exit(1); }
process.exit(0);
