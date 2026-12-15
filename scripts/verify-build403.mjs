#!/usr/bin/env node
// Build -403 verification (Jeff, 2026-12-15): Instagram connect
// goes live. Meta App Review approved both scopes
// (instagram_business_basic + instagram_business_manage_insights)
// on 2026-12-15 with zero required actions, so gate G4 is gone
// and the flip is credentials-only. This suite proves, against
// the module's own Meta stub seams (never real Meta):
//   - the gate states: no META_* env -> bootstrap meta.state
//     "approved", the Instagram row reads "enabling" (the honest
//     placeholder, no longer "in_review"), start bounces
//     ?ig=unavailable; with stub credentials -> meta.state
//     "live" and the row reads "available";
//   - the avatar: the stub /me returns profile_picture_url; it
//     lands on the connection record as accountAvatarUrl, rides
//     publicStates (display-only), survives a re-sync, and no
//     token string reaches any payload;
//   - the Getting Started walk: a dedicated "connect" step sits
//     after the audience step (6 creator steps, dest
//     cr-ob-connect), not done for a typed-only creator, done
//     once the Instagram connection lands;
//   - static locks: no creator-facing "in review with Meta"
//     string survives for Instagram in app.js / router.js /
//     platform-connect.js; the sigLinkGo case routes the step.
//
// Run: node scripts/verify-build403.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9133;
const PORTB = 9135;
const STUB = 9134;
const BASE = `http://127.0.0.1:${PORT}`;
const BASEB = `http://127.0.0.1:${PORTB}`;
const ADMIN_EMAIL = "admin@b403.dev";
const ADMIN_PASSWORD = ["fixture", "admin", "403"].join("-");
const AVATAR_URL = `http://127.0.0.1:${STUB}/avatar-a.png`;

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
}

// ---------- the Meta stub (build108's shape + an avatar) ----------
const stub = http.createServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${STUB}`);
  const send = (obj) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (u.pathname === "/oauth/access_token") {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      const code = new URLSearchParams(body).get("code") || "";
      const letter = code.replace("code-", "").toUpperCase();
      send({ access_token: `SHORT-TOKEN-${letter}`, user_id: `ig-${letter.toLowerCase()}`, permissions: ["instagram_business_basic", "instagram_business_manage_insights"] });
    });
    return;
  }
  if (u.pathname === "/access_token") {
    const short = u.searchParams.get("access_token") || "";
    return send({ access_token: short.replace("SHORT", "LONG"), token_type: "bearer", expires_in: 5184000 });
  }
  if (u.pathname === "/refresh_access_token") {
    return send({ access_token: u.searchParams.get("access_token") || "", token_type: "bearer", expires_in: 5184000 });
  }
  if (u.pathname === "/me") {
    if ((u.searchParams.get("access_token") || "") !== "LONG-TOKEN-A") { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: "bad token" })); }
    return send({ id: "ig-a", username: "avatarfixture", followers_count: 1200, profile_picture_url: AVATAR_URL });
  }
  if (/^\/ig-[a-z]\/insights$/.test(u.pathname)) {
    if (u.searchParams.get("metric") === "reach") {
      return send({ data: [{ name: "reach", period: "day", values: [{ value: 10, end_time: "2026-12-14T00:00:00+0000" }] }] });
    }
    return send({ data: [{ name: "follower_demographics", period: "lifetime", total_value: { breakdowns: [{ dimension_keys: ["timeframe", "city"], results: [{ dimension_values: ["this_month", "Nashville, Tennessee"], value: 744 }, { dimension_values: ["this_month", "Elsewhere, ZZ"], value: 456 }] }] } }] });
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "stub 404 " + u.pathname }));
});
await new Promise((r) => stub.listen(STUB, "127.0.0.1", r));

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("fixture-pass-403", salt, 64).toString("hex");
const D1 = "2026-09-01T00:00:00.000Z";
const data = {};
data["user:cr-403"] = {
  id: "cr-403", role: "creator", email: "cr-403@b403.dev", name: "Avatar Fixture", passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1,
  creator: { handle: "avatarfixture403", categories: ["Food & Drink"], localAudiencePct: 62, audienceStack: { instagram: 640 }, totalAudience: 640, followerCount: 640, tierBand: "Neighbors", publicPage: true, bio: "Fixture creator for the Instagram go-live.", neighborhood: "East Nashville", hasPhoto: true, audienceMarketsAsOf: "2026-12-12" },
};
data["email:cr-403@b403.dev"] = { userId: "cr-403" };

function bootServer(port, dbData, extraEnv) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `signl-build403-${port}-`));
  const dbPath = path.join(tmp, "db.json");
  fs.writeFileSync(dbPath, JSON.stringify(dbData));
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1", APP_URL: base, ADMIN_EMAIL, ADMIN_PASSWORD, ...extraEnv };
  for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "NOTIFY_EMAIL_FROM", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"]) delete env[k];
  const server = spawn("node", ["scripts/dev-server.mjs", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* already gone */ } });
  return { dbPath, base, server };
}
const A = bootServer(PORT, data, {
  META_APP_ID: "stub-app-403", META_APP_SECRET: "stub-secret-403",
  INSTAGRAM_AUTH_URL: `http://127.0.0.1:${STUB}/oauth/authorize`,
  INSTAGRAM_TOKEN_URL: `http://127.0.0.1:${STUB}/oauth/access_token`,
  INSTAGRAM_GRAPH_BASE: `http://127.0.0.1:${STUB}`,
});
const B = bootServer(PORTB, JSON.parse(JSON.stringify(data)), {});
for (const base of [BASE, BASEB]) {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
}
const dbA = () => JSON.parse(fs.readFileSync(A.dbPath, "utf8"));
async function loginAs(base, email, password = "fixture-pass-403") {
  const c = new Client(base);
  const r = await c.req("POST", "/api/auth/login", { email, password });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return c;
}

// ---------- gate states ----------
console.log("Gate states");
const bootB = await (await fetch(BASEB + "/api/bootstrap")).json();
check("no credentials: bootstrap meta.state is \"approved\" (review cleared, env landing)", bootB.platformConnect && bootB.platformConnect.meta && bootB.platformConnect.meta.state === "approved", JSON.stringify(bootB.platformConnect || {}));
check("no credentials: bootstrap instagram.oauthConfigured is false", bootB.platformConnect.instagram.oauthConfigured === false);
const plainB = await loginAs(BASEB, "cr-403@b403.dev");
const platsB = await plainB.req("GET", "/api/me/platforms");
const igB = (platsB.data.platforms || []).find((p) => p.platform === "instagram");
check("no credentials: the Instagram row reads enabling, never in_review", !!igB && igB.state === "enabling", JSON.stringify(igB || {}));
const startB = await plainB.raw("/api/me/platforms/instagram/start");
check("no credentials: start bounces ?ig=unavailable", startB.status === 302 && startB.location.includes("?ig=unavailable"), `${startB.status} ${startB.location}`);

const bootA = await (await fetch(BASE + "/api/bootstrap")).json();
check("stub credentials: bootstrap meta.state is \"live\"", bootA.platformConnect && bootA.platformConnect.meta && bootA.platformConnect.meta.state === "live", JSON.stringify(bootA.platformConnect || {}));
check("stub credentials: bootstrap instagram.oauthConfigured is true", bootA.platformConnect.instagram.oauthConfigured === true);

// ---------- the setup walk, before and after connecting ----------
console.log("Getting Started connect step");
const ava = await loginAs(BASE, "cr-403@b403.dev");
const meBefore = await ava.req("GET", "/api/auth/me");
const obBefore = meBefore.data.user.onboarding;
check("the walk has 6 creator steps in order, connect after audience", !!obBefore && obBefore.total === 6 && obBefore.steps.map((x) => x.id).join(",") === "photo,markets,audience,connect,rates,payout", JSON.stringify(obBefore && obBefore.steps && obBefore.steps.map((x) => x.id)));
const connStepBefore = obBefore && obBefore.steps.find((x) => x.id === "connect");
check("the connect step is labeled plainly and dests to cr-ob-connect", !!connStepBefore && connStepBefore.label === "Connect Instagram or TikTok so your counts verify themselves" && connStepBefore.dest === "cr-ob-connect", JSON.stringify(connStepBefore || {}));
check("typed counts alone do NOT complete the connect step", !!connStepBefore && connStepBefore.done === false);
const platsBefore = await ava.req("GET", "/api/me/platforms");
const igBefore = (platsBefore.data.platforms || []).find((p) => p.platform === "instagram");
check("with credentials the row reads available before connecting", !!igBefore && igBefore.state === "available" && igBefore.accountAvatarUrl === null, JSON.stringify(igBefore || {}));

// ---------- connect: avatar through the flow ----------
console.log("Connect flow + avatar");
const start = await ava.raw("/api/me/platforms/instagram/start");
check("start redirects to the stub authorize URL with both approved scopes", start.status === 302 && start.location.includes("instagram_business_basic") && start.location.includes("instagram_business_manage_insights"), start.location.slice(0, 200));
const state = new URL(start.location).searchParams.get("state");
check("the authorize URL carries the production-shaped redirect_uri", (new URL(start.location).searchParams.get("redirect_uri") || "").endsWith("/api/me/platforms/instagram/callback"), start.location.slice(0, 200));
const cb = await ava.raw(`/api/me/platforms/instagram/callback?code=code-a&state=${encodeURIComponent(state)}`);
check("the callback completes to ?ig=connected", cb.status === 302 && cb.location.includes("?ig=connected"), `${cb.status} ${cb.location}`);
const connRec = dbA()["platconn:cr-403:instagram"];
check("the connection record holds the long-lived token AND the avatar URL", !!connRec && connRec.accessToken === "LONG-TOKEN-A" && connRec.accountAvatarUrl === AVATAR_URL, JSON.stringify(connRec && { t: connRec.accessToken, a: connRec.accountAvatarUrl }));
const platsAfter = await ava.req("GET", "/api/me/platforms");
const igAfter = (platsAfter.data.platforms || []).find((p) => p.platform === "instagram");
check("publicStates shows connected as @avatarfixture WITH the avatar, no token anywhere", !!igAfter && igAfter.state === "connected" && igAfter.accountLabel === "@avatarfixture" && igAfter.accountAvatarUrl === AVATAR_URL && !JSON.stringify(platsAfter.data).includes("TOKEN"), JSON.stringify(igAfter || {}));
const meAfter = await ava.req("GET", "/api/auth/me");
check("the /me payload carries no token string", !JSON.stringify(meAfter.data).includes("TOKEN"));
const connStepAfter = meAfter.data.user.onboarding.steps.find((x) => x.id === "connect");
check("connecting completes the Getting Started connect step", !!connStepAfter && connStepAfter.done === true, JSON.stringify(connStepAfter || {}));
const resync = await ava.req("POST", "/api/me/platforms/instagram/sync");
const connRec2 = dbA()["platconn:cr-403:instagram"];
check("a re-sync keeps the avatar on the connection record", resync.status === 200 && !!connRec2 && connRec2.accountAvatarUrl === AVATAR_URL, JSON.stringify(connRec2 && { a: connRec2.accountAvatarUrl }));

// ---------- static locks ----------
console.log("Static locks");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const pcSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/platform-connect.js"), "utf8");
check("no creator-facing \"in review with Meta\" survives for Instagram", !appSrc.includes("Instagram connect is in review with Meta") && !appSrc.includes("Instagram verification is in review with Meta") && !appSrc.includes("Instagram connect is still in review"));
const sigdataSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
check("Maggie's canned answers carry no stale Meta-review claim (sigdata)", !sigdataSrc.includes("Instagram connect is still in review with Meta") && !sigdataSrc.includes("Instagram connect is in review with Meta") && !sigdataSrc.includes("covered by the same Meta review") && !sigdataSrc.includes("waits on the same Meta review") && sigdataSrc.includes("Instagram connect is being switched on, so it is not open yet") && sigdataSrc.includes("Facebook connect is in review with Meta under its own App Review"));
check("the Admin integrations board no longer says the review is pending", !routerSrc.includes("App Review not submitted yet") && !routerSrc.includes("stays dark until Meta approves the app") && routerSrc.includes("App Review approved Dec 15, 2026"));
check("the switched-on copy is in the client (hub + grid + notice)", appSrc.includes("Instagram connect is being switched on") && appSrc.includes("Instagram connect is being switched on; until it opens, this count stays typed by you"));
check("sigLinkGo routes cr-ob-connect to the Connected accounts panel", appSrc.includes('case "cr-ob-connect": go("dashboard", "Profile"); earnScrollWhenReady("connected-accounts");'));
check("the client renders the connected avatar from publicStates", appSrc.includes("p.accountAvatarUrl"));
check("the server no longer hardcodes the Meta gate as in_review", !routerSrc.includes('meta: { state: "in_review" }') && routerSrc.includes('instagramConfigured() ? "live" : "approved"'));
check("publicStates flips Instagram on credentials, not review", pcSrc.includes('state = instagramConfigured() ? "available" : "enabling"'));
check("build stamp is 2026.12.15-410 on both sides", fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8").includes("2026.12.15-410") && fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes("2026.12.15-410"));

stub.close();
try { A.server.kill("SIGTERM"); B.server.kill("SIGTERM"); } catch (e) { /* already gone */ }
console.log(`\nbuild403: ${passed} passed, ${failed} failed`);
if (fails.length) { console.log("FAILING: " + fails.join("; ")); }
process.exit(fails.length ? 1 : 0);
