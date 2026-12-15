// End-to-end verification of the TikTok connect lane (2026-12-12):
// a creator connects TikTok once (Login Kit) and the follower
// count then syncs from the Display API, overwrites the typed
// number, recomputes the total, and shows businesses a Synced
// mark — while the lane writes NO audience geography and NO
// audienceVerification record (TikTok's Display API has none to
// give), and with the TikTok credentials absent the row stays
// in its honest "planned" state with start bouncing
// ?tt=unavailable.
//
// TikTok is impersonated by a local stub (the module's test
// seams: TIKTOK_AUTH_URL / TIKTOK_TOKEN_URL / TIKTOK_API_BASE_URL),
// so the full OAuth exchange, refresh, manual sync, the daily
// sync walk, the profile-save guard and disconnect semantics all
// run for real against the dev server on a throwaway database.
// Fixture accounts only.
// Run: node scripts/verify-tiktokconnect.mjs
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Pure-function coverage first (no server needed): the parser
// and the auth URL builder, with the module's env set locally.
process.env.TIKTOK_CLIENT_KEY = "stub-client-key";
process.env.TIKTOK_CLIENT_SECRET = "stub-client-secret";
const pc = require("../netlify/functions/lib/platform-connect.js");
const { tierForFollowers } = require("../netlify/functions/lib/markets.js");

const PORT = 8973;
const STUB_PORT = 8974;
const PORT2 = 8975;
const BASE = `http://localhost:${PORT}`;
const STUB = `http://localhost:${STUB_PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = ["verify", "admin", "pass", "123"].join("-");
const SWEEP_TOKEN = ["verify", "sweep", "token", "123"].join("-");
const DB = path.join(os.tmpdir(), `signl-verify-tiktokconnect-${Date.now()}.json`);
const DB2 = path.join(os.tmpdir(), `signl-verify-tiktokconnect-b-${Date.now()}.json`);

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}

// ---------- pure functions ----------
const parsed = pc.parseTikTokUserInfo({ data: { user: { open_id: "oid-1", union_id: "uid-1", display_name: "Stub Creator", username: "stubcreator", avatar_url: "https://x/y.jpg", profile_deep_link: "https://www.tiktok.com/@stubcreator", is_verified: true, follower_count: 7777, following_count: 10, likes_count: 999, video_count: 12 } }, error: { code: "ok" } });
check("parseTikTokUserInfo maps the Display API user object", !!parsed && parsed.openId === "oid-1" && parsed.username === "stubcreator" && parsed.followerCount === 7777 && parsed.likesCount === 999 && parsed.videoCount === 12 && parsed.isVerified === true, JSON.stringify(parsed));
check("parseTikTokUserInfo returns null on an empty payload", pc.parseTikTokUserInfo(null) === null && pc.parseTikTokUserInfo({ data: {} }) === null);
check("parseTikTokUserInfo exposes NO geography/demographic fields", !!parsed && !("audienceCities" in parsed) && !("audienceCountries" in parsed) && !("cities" in parsed) && !("demographics" in parsed), JSON.stringify(Object.keys(parsed || {})));
check("requested scopes are exactly the three user.info scopes (no video.list, no research, no insights)", pc.TIKTOK_SCOPES === "user.info.basic,user.info.profile,user.info.stats", pc.TIKTOK_SCOPES);
const authUrlBuilt = pc.buildTikTokAuthUrl("state123");
check("auth URL uses client_key (not client_id) and response_type=code", authUrlBuilt.includes("client_key=stub-client-key") && !authUrlBuilt.includes("client_id=") && authUrlBuilt.includes("response_type=code"), authUrlBuilt);
check("auth URL redirect_uri is the tiktok callback route", decodeURIComponent(authUrlBuilt).includes("/api/me/platforms/tiktok/callback"), authUrlBuilt);
check("tiktokConfigured() is true with both env credentials present", pc.tiktokConfigured() === true);

function client() {
  const jar = new Map();
  return async function call(method, p, body, base) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch((base || BASE) + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) {
        const k = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        if (v) jar.set(k, v); else jar.delete(k);
      }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, headers: res.headers, data };
  };
}

async function rawNoRedirect(cookieHeader, p, base) {
  const res = await fetch((base || BASE) + p, { method: "GET", headers: cookieHeader ? { Cookie: cookieHeader } : {}, redirect: "manual" });
  return { status: res.status, location: res.headers.get("location") || "" };
}
function cookieHeaderFrom(setCookieList) {
  return (setCookieList || []).map((sc) => sc.split(";")[0]).join("; ");
}

// ---------- TikTok stub ----------
const stubState = { count: 7777 };
const stub = http.createServer((req, res) => {
  const url = new URL(req.url, STUB);
  if (req.method === "POST" && url.pathname === "/token") {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      const fields = new URLSearchParams(body);
      if (fields.get("client_key") !== "stub-client-key" || fields.get("client_secret") !== "stub-client-secret") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_client", error_description: "stub rejects bad credentials" }));
        return;
      }
      const grant = fields.get("grant_type");
      const payload = grant === "refresh_token"
        ? { access_token: "stub-tt-access-2", refresh_token: "stub-tt-refresh-2", expires_in: 86400, refresh_expires_in: 31536000, open_id: "stub-open-id", scope: "user.info.basic,user.info.profile,user.info.stats", token_type: "Bearer" }
        : { access_token: "stub-tt-access-1", refresh_token: "stub-tt-refresh-1", expires_in: 86400, refresh_expires_in: 31536000, open_id: "stub-open-id", scope: "user.info.basic,user.info.profile,user.info.stats", token_type: "Bearer" };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/v2/user/info/") {
    const authz = req.headers.authorization || "";
    if (!authz.startsWith("Bearer stub-tt-access")) { res.writeHead(401); res.end(JSON.stringify({ error: { code: "access_token_invalid" } })); return; }
    if (!(url.searchParams.get("fields") || "").includes("follower_count")) { res.writeHead(400); res.end("{}"); return; }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      data: { user: { open_id: "stub-open-id", union_id: "stub-union-id", avatar_url: "https://stub.invalid/a.jpg", display_name: "Stub Creator", username: "stubcreator", bio_description: "fixture", profile_deep_link: "https://www.tiktok.com/@stubcreator", is_verified: false, follower_count: stubState.count, following_count: 10, likes_count: 999, video_count: 12 } },
      error: { code: "ok", message: "" },
    }));
    return;
  }
  if (req.method === "GET" && url.pathname === "/auth") { res.writeHead(200); res.end("stub consent"); return; }
  res.writeHead(404); res.end("{}");
});

const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };

function startServer(db, extraEnv) {
  return spawn("node", ["scripts/dev-server.mjs", String(extraEnv.PORT || PORT)], {
    cwd: path.join(path.dirname(new URL(import.meta.url).pathname), ".."),
    env: {
      ...process.env,
      SIGNL_LOCAL: "1",
      SIGNL_LOCAL_DB: db,
      ADMIN_EMAIL,
      ADMIN_PASSWORD,
      APP_URL: extraEnv.APP_URL || BASE,
      SIGNL_TEST_ALLOW_BUSINESS: "1",
      SIGNL_SWEEP_TOKEN: SWEEP_TOKEN,
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
}
async function waitFor(base) {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(base + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

await new Promise((r) => stub.listen(STUB_PORT, r));

const server = startServer(DB, {
  TIKTOK_CLIENT_KEY: "stub-client-key",
  TIKTOK_CLIENT_SECRET: "stub-client-secret",
  TIKTOK_AUTH_URL: `${STUB}/auth`,
  TIKTOK_TOKEN_URL: `${STUB}/token`,
  TIKTOK_API_BASE_URL: STUB,
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

try {
  check("dev server boots and /api/bootstrap responds", await waitFor(BASE));

  const bootRes = await fetch(BASE + "/api/bootstrap");
  const boot = await bootRes.json();
  check("bootstrap flags TikTok OAuth as configured (stub env)", boot.platformConnect && boot.platformConnect.tiktok && boot.platformConnect.tiktok.oauthConfigured === true, JSON.stringify(boot.platformConnect));

  const anon = await client()("GET", "/api/me/platforms");
  check("signed-out /api/me/platforms is 401", anon.status === 401, String(anon.status));

  const admin = client();
  await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  async function makeCreator(email, handle, base, adminClient) {
    const c = client();
    const reg = await c("POST", "/api/auth/register", {
      role: "creator", name: "TikTok Connect Creator", email, password: "creator-pass-123", market: "Richmond", city: "Richmond",
      handle, followerCount: 1000, localAudiencePct: 62, categories: ["Food & Drink"], ...AGREE,
    }, base);
    if (reg.status !== 201) throw new Error(`creator ${handle} failed: ${JSON.stringify(reg.data)}`);
    await adminClient("POST", "/api/admin/review", { userId: reg.data.user.id, decision: "approve" }, base);
    return { client: c, id: reg.data.user.id };
  }

  const c1 = await makeCreator("ttconnect1@fixtures.dev", "ttconnectone", BASE, admin);

  const states = await c1.client("GET", "/api/me/platforms");
  const st = Object.fromEntries((states.data.platforms || []).map((p) => [p.platform, p.state]));
  check("platform states: tiktok available with credentials present, youtube enabling, instagram enabling, facebook in review",
    st.tiktok === "available" && st.youtube === "enabling" && st.instagram === "enabling" && st.facebook === "in_review",
    JSON.stringify(st));
  check("/me/platforms reports tiktokConfigured true", states.data.tiktokConfigured === true, JSON.stringify(Object.keys(states.data)));

  // ---------- OAuth legs ----------
  const loginRes = await fetch(BASE + "/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "ttconnect1@fixtures.dev", password: "creator-pass-123" }), redirect: "manual",
  });
  const cookie = cookieHeaderFrom(loginRes.headers.getSetCookie ? loginRes.headers.getSetCookie() : []);
  check("creator login issues a session cookie for the OAuth legs", cookie.includes("signl_session="), cookie.slice(0, 40));

  const start = await rawNoRedirect(cookie, "/api/me/platforms/tiktok/start");
  check("OAuth start answers 302", start.status === 302, String(start.status));
  const authUrl = new URL(start.location);
  check("OAuth start points at the TikTok auth endpoint with client_key",
    start.location.startsWith(`${STUB}/auth`) && authUrl.searchParams.get("client_key") === "stub-client-key" && !authUrl.searchParams.has("client_id"), start.location);
  check("OAuth start requests exactly the three user.info scopes",
    authUrl.searchParams.get("scope") === "user.info.basic,user.info.profile,user.info.stats", authUrl.searchParams.get("scope"));
  check("OAuth start carries the app callback as redirect_uri",
    (authUrl.searchParams.get("redirect_uri") || "").endsWith("/api/me/platforms/tiktok/callback"), authUrl.searchParams.get("redirect_uri"));
  const oauthState = authUrl.searchParams.get("state");
  check("OAuth start carries a state token", !!oauthState);

  const badCb = await rawNoRedirect(cookie, "/api/me/platforms/tiktok/callback?code=x&state=deadbeef");
  check("callback with a forged state bounces to ?tt=error", badCb.status === 302 && badCb.location.endsWith("/?tt=error"), badCb.location);

  const cb = await rawNoRedirect(cookie, `/api/me/platforms/tiktok/callback?code=stub-code&state=${oauthState}`);
  check("callback with the real state lands on ?tt=connected", cb.status === 302 && cb.location.endsWith("/?tt=connected"), cb.location);

  const reuse = await rawNoRedirect(cookie, `/api/me/platforms/tiktok/callback?code=stub-code&state=${oauthState}`);
  check("OAuth state is single-use (replay bounces to ?tt=error)", reuse.status === 302 && reuse.location.endsWith("/?tt=error"), reuse.location);

  // ---------- state after connect ----------
  const dbAfter = JSON.parse(fs.readFileSync(DB, "utf8"));
  const connKey = `platconn:${c1.id}:tiktok`;
  check("connection record stored server-side in platconn: with tokens", !!(dbAfter[connKey] && dbAfter[connKey].accessToken === "stub-tt-access-1" && dbAfter[connKey].refreshToken === "stub-tt-refresh-1"), JSON.stringify(Object.keys(dbAfter).filter((k) => k.startsWith("platconn:"))));
  const meAfter = await c1.client("GET", "/api/auth/me");
  const crAfter = meAfter.data.user.creator || {};
  check("payload carries NO token material", !JSON.stringify(meAfter.data).includes("stub-tt-access") && !JSON.stringify(meAfter.data).includes("stub-tt-refresh"));
  check("platformSync mirror is verified with the synced count", !!(crAfter.platformSync && crAfter.platformSync.tiktok && crAfter.platformSync.tiktok.verified === true && crAfter.platformSync.tiktok.lastCount === 7777), JSON.stringify(crAfter.platformSync));
  check("synced count overwrote the TikTok stack row", crAfter.audienceStack && crAfter.audienceStack.tiktok === 7777, JSON.stringify(crAfter.audienceStack));
  check("total recomputed from the blend (1000 IG + 7777 TT)", crAfter.totalAudience === 8777, String(crAfter.totalAudience));
  check("tier band follows the new total automatically", crAfter.tierBand === tierForFollowers(8777), `${crAfter.tierBand} vs ${tierForFollowers(8777)}`);
  check("HONESTY: the TikTok sync wrote NO audienceVerification record", !crAfter.audienceVerification, JSON.stringify(crAfter.audienceVerification));

  const statesAfter = await c1.client("GET", "/api/me/platforms");
  const ttState = (statesAfter.data.platforms || []).find((p) => p.platform === "tiktok");
  check("/me/platforms reports tiktok connected with account + count, no tokens",
    ttState && ttState.state === "connected" && ttState.accountLabel === "@stubcreator" && ttState.lastCount === 7777 && !JSON.stringify(statesAfter.data).includes("stub-tt-access"),
    JSON.stringify(ttState));

  // ---------- business-facing Synced mark ----------
  const biz = client();
  const bizReg = await biz("POST", "/api/auth/register", {
    role: "business", name: "Biz Owner", businessName: "TikTok Connect Kitchen", email: "ttconnectbiz@fixtures.dev",
    password: "business-pass-123", market: "Richmond", city: "Richmond", category: "Restaurant", planId: "growth",
    neighborhood: "Carytown", about: "Counter service.", agreedTerms: true, agreedPostCompliance: true,
  });
  await admin("POST", "/api/admin/review", { userId: bizReg.data.user.id, decision: "approve" });
  await admin("POST", "/api/admin/businesses/activate", { userId: bizReg.data.user.id });
  const disco = await biz("GET", "/api/discover?market=Richmond");
  const card = (disco.data.creators || []).find((c) => c.userId === c1.id);
  check("activated business sees the creator in Discover", !!card, JSON.stringify((disco.data.creators || []).map((c) => c.userId)));
  const ttEntry = card && (card.audienceStack || []).find((p) => p.platform === "tiktok");
  const igEntry = card && (card.audienceStack || []).find((p) => p.platform === "instagram");
  check("business payload marks TikTok synced", !!(ttEntry && ttEntry.count === 7777 && ttEntry.synced === true && ttEntry.syncedAt), JSON.stringify(ttEntry));
  check("business payload leaves Instagram unmarked (Self-reported)", !!(igEntry && igEntry.synced === undefined), JSON.stringify(igEntry));

  // ---------- manual sync ----------
  stubState.count = 8000;
  const syncRes = await c1.client("POST", "/api/me/platforms/tiktok/sync");
  check("manual Sync now succeeds", syncRes.status === 200 && syncRes.data.ok === true, JSON.stringify(syncRes.data).slice(0, 200));
  check("manual sync moved the count to 8000 everywhere", syncRes.data.user.creator.audienceStack.tiktok === 8000 && syncRes.data.user.creator.totalAudience === 9000, JSON.stringify(syncRes.data.user.creator.audienceStack));

  // ---------- the daily walk (metrics sync route) ----------
  stubState.count = 9000;
  const walkRes = await fetch(BASE + "/api/admin/metrics/sync", {
    method: "POST", headers: { "Content-Type": "application/json", "x-signl-sweep-token": SWEEP_TOKEN }, body: "{}",
  });
  const walk = await walkRes.json();
  check("metrics sync ran the audience walk and synced the TikTok connection", !!(walk.audience && walk.audience.synced >= 1 && walk.audience.failed === 0 && (walk.audience.providers || []).includes("tiktok")), JSON.stringify(walk.audience));
  const meWalk = await c1.client("GET", "/api/auth/me");
  check("the daily walk moved the stack count to 9000", meWalk.data.user.creator.audienceStack.tiktok === 9000, JSON.stringify(meWalk.data.user.creator.audienceStack));

  // ---------- profile-save guard ----------
  const guard = await c1.client("PATCH", "/api/me/profile", { audienceStack: { instagram: 1000, tiktok: 1 } });
  check("a stale profile save cannot overwrite the synced count", guard.status === 200 && guard.data.user.creator.audienceStack.tiktok === 9000, JSON.stringify(guard.data.user && guard.data.user.creator && guard.data.user.creator.audienceStack));

  // ---------- disconnect ----------
  const disc = await c1.client("POST", "/api/me/platforms/tiktok/disconnect");
  check("disconnect succeeds", disc.status === 200 && disc.data.ok === true, JSON.stringify(disc.data).slice(0, 160));
  const dbDisc = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("disconnect deletes the connection record (tokens gone)", !dbDisc[connKey]);
  const meDisc = await c1.client("GET", "/api/auth/me");
  check("disconnect removes the Synced mirror", !(meDisc.data.user.creator.platformSync && meDisc.data.user.creator.platformSync.tiktok), JSON.stringify(meDisc.data.user.creator.platformSync));
  check("disconnect keeps the last synced count as the editable number", meDisc.data.user.creator.audienceStack.tiktok === 9000, JSON.stringify(meDisc.data.user.creator.audienceStack));
  const statesDisc = await c1.client("GET", "/api/me/platforms");
  const ttDisc = (statesDisc.data.platforms || []).find((p) => p.platform === "tiktok");
  check("after disconnect the row is back to available", ttDisc && ttDisc.state === "available", JSON.stringify(ttDisc));

  // ---------- unconfigured environment renders the honest state ----------
  const server2 = startServer(DB2, { PORT: PORT2, APP_URL: `http://localhost:${PORT2}`, TIKTOK_CLIENT_KEY: "", TIKTOK_CLIENT_SECRET: "", TIKTOK_AUTH_URL: "", TIKTOK_TOKEN_URL: "", TIKTOK_API_BASE_URL: "" });
  server2.stderr.on("data", (d) => process.stderr.write("[server2] " + d));
  try {
    check("second server boots without TikTok env", await waitFor(`http://localhost:${PORT2}`));
    const boot2Res = await fetch(`http://localhost:${PORT2}/api/bootstrap`);
    const boot2Data = await boot2Res.json();
    check("bootstrap flags TikTok OAuth as NOT configured without env", boot2Data.platformConnect && boot2Data.platformConnect.tiktok && boot2Data.platformConnect.tiktok.oauthConfigured === false, JSON.stringify(boot2Data.platformConnect));
    const admin2 = client();
    await admin2("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, `http://localhost:${PORT2}`);
    const c2 = await makeCreator("ttconnect2@fixtures.dev", "ttconnecttwo", `http://localhost:${PORT2}`, admin2);
    const states2 = await c2.client("GET", "/api/me/platforms", undefined, `http://localhost:${PORT2}`);
    const st2 = Object.fromEntries((states2.data.platforms || []).map((p) => [p.platform, p.state]));
    check("without credentials the TikTok row stays in the honest planned state", st2.tiktok === "planned", JSON.stringify(st2));
    const login2 = await fetch(`http://localhost:${PORT2}/api/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ttconnect2@fixtures.dev", password: "creator-pass-123" }), redirect: "manual",
    });
    const cookie2 = cookieHeaderFrom(login2.headers.getSetCookie ? login2.headers.getSetCookie() : []);
    const start2 = await rawNoRedirect(cookie2, "/api/me/platforms/tiktok/start", `http://localhost:${PORT2}`);
    check("unconfigured start bounces to ?tt=unavailable (no dead OAuth link)", start2.status === 302 && start2.location.endsWith("/?tt=unavailable"), start2.location);
  } finally {
    server2.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 350));
  }
} finally {
  server.kill("SIGTERM");
  stub.close();
  await new Promise((r) => setTimeout(r, 350));
}

console.log(`\nverify-tiktokconnect: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
