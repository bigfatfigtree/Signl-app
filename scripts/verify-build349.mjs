// verify-build349.mjs — Build -349 (sign-in video panel).
//
// Build -349 is the video-panel revision of the -348 sign-in
// bundle: Jeff hates the Option K photo, so the desktop brand
// panel is now a muted looping VIDEO (Option B, Pexels
// 7234060: a creator filming herself on a phone tripod on a
// city sidewalk; /assets/signin-panel.webm + .mp4, poster
// frame for reduced motion / slow loads). The panel logo is
// the BARE white wordmark (/assets/logo-white.png, the logo's
// own alpha shape filled white) — Jeff banned backing plates
// behind the logo on every surface, so the -348 white chip is
// gone. Everything else is the -348 bundle unchanged, and
// this battery carries its full matrix (sign-in surface,
// self-service email change, Google linking, business role,
// email wording) with the panel pins updated.
//
// Client-surface pins are static (the rendered QA lives in the
// build's Playwright pass); the email-change matrix runs against
// the real handler in-process with the mail stub on, following
// the verify-build123 / verify-passwordreset patterns. A compact
// mock Google (real RS256 ID tokens, throwaway key) proves the
// Google-linked account path: the change completes via the
// confirmation link alone and the google:<sub> index survives.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log("  PASS  " + name); }
  else { failed++; failures.push(name); console.log("  FAIL  " + name + (extra ? " :: " + String(extra).slice(0, 240) : "")); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- static: stamp + sign-in surface ----------
console.log("== Build -349: stamp + sign-in surface ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const introCss = fs.readFileSync(path.join(root, "public/intro.css"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("stamp: BUILD_ID is 2026.12.13-358 (lib + shell)", buildJs.includes('exports.BUILD_ID = "2026.12.13-358";') && indexHtml.includes("2026.12.13-358") && !indexHtml.includes("2026.12.12-352"));

const seg = (src, a, b) => { const i = src.indexOf(a); const j = src.indexOf(b, i); return i < 0 || j < 0 ? "" : src.slice(i, j); };
const signinSeg = seg(appJs, "function renderSignin()", "async function doSignin");
check("signin: Google button renders at the TOP of the card, above the email field", signinSeg.indexOf('googleButtonHtml("signin")') > -1 && signinSeg.indexOf('googleButtonHtml("signin")') < signinSeg.indexOf('id="si-email"'));
check("signin: 'or' divider under the Google button", signinSeg.includes("signin-divider") && signinSeg.includes("<span>or</span>"));
check("signin: brand panel markup (video panel, white logo, the one-liner, NO pop art on the panel)", signinSeg.includes("signin-brand") && signinSeg.includes("signin-brand-video") && signinSeg.includes("signin-brand-logo") && signinSeg.includes("/assets/logo-white.png") && signinSeg.includes("Local creators. Local businesses. One place to meet.") && !signinSeg.includes("signin-brand-bird") && !signinSeg.includes("Magpie is where local businesses book local creators."));
check("signin: panel video carries the full attribute set (autoplay muted loop playsinline, metadata preload, poster)", signinSeg.includes('<video class="signin-brand-video" autoplay muted loop playsinline preload="metadata" poster="/assets/signin-panel-poster.jpg"'));
check("signin: video sources are WebM first, MP4 second", signinSeg.indexOf('/assets/signin-panel.webm') > -1 && signinSeg.indexOf('/assets/signin-panel.webm') < signinSeg.indexOf('/assets/signin-panel.mp4') && signinSeg.includes('type="video/webm"') && signinSeg.includes('type="video/mp4"'));
check("signin: Option K is GONE from the panel (no signin-hero.jpg, no photo element)", !signinSeg.includes("signin-hero.jpg") && !signinSeg.includes("signin-brand-photo") && !appJs.includes("signin-hero.jpg") && !introCss.includes("signin-brand-photo"));
check("signin: video assets exist on disk, lean (pre-build asset check)", fs.existsSync(path.join(root, "public/assets/signin-panel.mp4")) && fs.statSync(path.join(root, "public/assets/signin-panel.mp4")).size <= 921600 && fs.existsSync(path.join(root, "public/assets/signin-panel.webm")) && fs.statSync(path.join(root, "public/assets/signin-panel.webm")).size < fs.statSync(path.join(root, "public/assets/signin-panel.mp4")).size);
check("signin: poster + white-logo assets exist on disk; the retired hero photo file is removed", fs.existsSync(path.join(root, "public/assets/signin-panel-poster.jpg")) && fs.existsSync(path.join(root, "public/assets/logo-white.png")) && !fs.existsSync(path.join(root, "public/assets/signin-hero.jpg")));
check("signin: brand panel is a full-bleed video (cover fit, position tuned for this footage); the Sign in pill keeps its gradient", introCss.includes(".signin-brand-video") && introCss.includes("object-fit: cover") && introCss.includes("object-position: 35% 20%") && signinSeg.includes("entry-signin-btn"));
check("signin: panel logo has NO backing plate (no background, radius or padding on .signin-brand-logo)", (() => { const m = introCss.match(/\.signin-brand-logo \{([^}]*)\}/); return !!m && !/background\s*:/.test(m[1]) && !/border-radius\s*:/.test(m[1]) && !/padding\s*:/.test(m[1]) && m[1].includes("width: 230px"); })());
check("signin: the panel logo is the sign-in surface's only logo-white use; the card logo keeps /assets/logo.png", (signinSeg.match(/src="\/assets\/logo-white\.png"/g) || []).length === 1 && signinSeg.includes('class="entry-logo signin-card-logo" src="/assets/logo.png"'));
check("signin: prefers-reduced-motion stops the panel autoplay (poster stands in)", signinSeg.includes('matchMedia("(prefers-reduced-motion: reduce)")') && signinSeg.includes('removeAttribute("autoplay")'));
check("signin: password toggle present with aria state, wired to the sign-in field", signinSeg.includes("togglePasswordVisibility('si-password', this)") && signinSeg.includes('aria-pressed="false"') && signinSeg.includes('aria-label="Show password"'));
check("signin: reset screen carries the toggle too", appJs.includes("togglePasswordVisibility('rs-password', this)"));
check("signin: NO flying-birds layer anywhere on the surface", !appJs.includes("entry-birds") && !appJs.includes("entryBirdsStart") && !introCss.includes(".entry-birds"));
check("signin: sign-in link is one quiet expanding link, not a second full form", signinSeg.includes('id="sl-panel" hidden') && signinSeg.includes("toggleSigninLink(this)") && signinSeg.includes("No password handy? Email me a sign-in link") && signinSeg.includes('onsubmit="return doSigninLink(event)"'));
check("signin: forgot + 30-day stay note kept", signinSeg.includes("Forgot password?") && signinSeg.includes("You will stay signed in on this device for 30 days."));
check("signin: join lines above the staff redeem line, app block reachable", signinSeg.indexOf("Join as a creator") > -1 && signinSeg.indexOf("Join as a creator") < signinSeg.indexOf("Redeem a creator visit") && signinSeg.includes("getAppBlockHtml260()") && signinSeg.includes("See how Magpie works"));
// Revision (Jeff, 2026-12-12): distinct Sign in / Join sections,
// real Google G. These pins replace the old bottom-text-links
// structure deliberately. Revision 2 (Build -348): the fade pin
// below is replaced by the hard-edge + bottom-scrim pins — Jeff
// rejected the fade and picked the photo panel.
check("signin: distinct section blocks present (Sign in section + Join section)", signinSeg.includes('class="signin-section"') && signinSeg.includes('class="signin-join"') && signinSeg.includes("signin-section-title") && signinSeg.includes(">Sign in</h2>"));
check("signin: Sign in section groups Google, form, forgot and the quiet sign-in link", seg(signinSeg, 'class="signin-section"', 'class="signin-join"').includes("signin-google") && seg(signinSeg, 'class="signin-section"', 'class="signin-join"').includes('id="si-email"') && seg(signinSeg, 'class="signin-section"', 'class="signin-join"').includes("Forgot password?") && seg(signinSeg, 'class="signin-section"', 'class="signin-join"').includes("toggleSigninLink(this)"));
check("signin: Join section has its own heading and button-style options with the original destinations", signinSeg.includes("New to Magpie?") && signinSeg.includes('class="signin-join-btn"') && signinSeg.includes(`onclick="return go('join-creator')">Join as a creator</a>`) && signinSeg.includes(`onclick="return go('for-businesses')">Join as a business</a>`) && !signinSeg.includes('class="entry-join"'));
check("signin: brand panel right edge is a clean hard edge (the fade overlay is REMOVED)", !introCss.includes(".signin-brand::after") && !introCss.includes("linear-gradient(to right, rgba(255,255,255,0) 0%"));
check("signin: one-liner legibility comes from a BOTTOM scrim only", introCss.includes(".signin-brand::before") && introCss.includes("linear-gradient(to top, rgba(5, 14, 11, 0.62)"));
check("signin: photo panel pins to the viewport (sticky, 100vh) so logo + line stay in view while the form scrolls", introCss.includes("position: sticky") && introCss.includes("height: 100vh"));
const googleSeg = seg(appJs, "function googleButtonHtml", "function storedGoogleLink");
check("signin: Google button carries the inline multicolor Google G SVG (four brand colors)", googleSeg.includes('class="google-g-icon"') && googleSeg.includes("<svg") && googleSeg.includes('fill="#4285F4"') && googleSeg.includes('fill="#EA4335"') && googleSeg.includes('fill="#FBBC05"') && googleSeg.includes('fill="#34A853"') && googleSeg.includes("Continue with Google"));
check("signin: Google button no longer renders the plain text G letter in signin mode", seg(googleSeg, 'if (mode === "signin")', 'return `<a class="btn ghost"').includes("google-g-icon") && !seg(googleSeg, 'if (mode === "signin")', 'return `<a class="btn ghost"').includes("<strong"));
check("signin: F2-lock comment records Jeff's 2026-12-12 supersede order", signinSeg.includes("SUPERSEDES the") && signinSeg.includes("2026-12-12"));
check("settings: email change sits in the account surface beside password change", seg(appJs, "function accountHtml(u)", "function deleteAccountHtml").includes("emailChangeHtml(u)") && appJs.includes("doRequestEmailChange") && appJs.includes("doCancelEmailChange") && appJs.includes("Email change pending:"));
check("router: self_email_change event + routes wired", routerJs.includes('"self_email_change"') && routerJs.includes('seg[1] === "email-change"'));
check("router: admin correct-email path untouched", routerJs.includes("admin_corrected_account_email") && appJs.includes("correctEmailEditorHtml"));

// ---------- mock Google ----------
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = publicKey.export({ format: "jwk" });
jwk.kid = "b343-test-key"; jwk.alg = "RS256"; jwk.use = "sig";
const CLIENT_ID = "b343-google-client-id";
const mockGoogle = { sub: "google-sub-343", email: "", name: "Gina Google", emailVerified: true, nonce: "", aud: CLIENT_ID, iss: "https://accounts.google.com", expired: false, lastTokenBody: null };
function b64url(buf) { return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function mintIdToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", kid: "b343-test-key", typ: "JWT" };
  const payload = { iss: mockGoogle.iss, aud: mockGoogle.aud, sub: mockGoogle.sub, email: mockGoogle.email, email_verified: mockGoogle.emailVerified, name: mockGoogle.name, nonce: mockGoogle.nonce, iat: now - 10, exp: mockGoogle.expired ? now - 60 : now + 600 };
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = crypto.createSign("RSA-SHA256").update(data).sign(privateKey);
  return `${data}.${b64url(sig)}`;
}
const mockServer = http.createServer((req, res) => {
  const u = new URL(req.url, "http://127.0.0.1");
  const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (u.pathname === "/certs") return send(200, { keys: [jwk] });
  if (u.pathname === "/token") {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => { mockGoogle.lastTokenBody = Object.fromEntries(new URLSearchParams(body)); send(200, { access_token: "mock-access", id_token: mintIdToken(), token_type: "Bearer", expires_in: 3600 }); });
    return;
  }
  send(404, { error: "not_found" });
});
await new Promise((r) => mockServer.listen(0, "127.0.0.1", r));
const MOCK = `http://127.0.0.1:${mockServer.address().port}`;

// ---------- env (before the handler loads) ----------
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "signl-b343-"));
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = path.join(dataDir, "db.json");
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_EMAILCHANGE_TTL_MS = "6000";
process.env.ADMIN_EMAIL = "admin@b343.dev";
process.env.ADMIN_PASSWORD = "<MASKED_SECRET_003>";
process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
process.env.GOOGLE_CLIENT_SECRET = "<MASKED_SECRET_004>";
process.env.GOOGLE_SIGNIN_AUTH_URL = `${MOCK}/auth`;
process.env.GOOGLE_SIGNIN_TOKEN_URL = `${MOCK}/token`;
process.env.GOOGLE_SIGNIN_JWKS_URL = `${MOCK}/certs`;
process.env.GOOGLE_AUTH_URL = `${MOCK}/auth`;
process.env.GOOGLE_TOKEN_URL = `${MOCK}/token`;

const { handler } = require("./netlify/functions/api.js");

async function invoke(method, p, { body, cookie } = {}) {
  const headers = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  const u = new URL(p, "http://x");
  const res = await handler({ httpMethod: method, path: u.pathname, headers, queryStringParameters: Object.fromEntries(u.searchParams), body: body ? JSON.stringify(body) : null, isBase64Encoded: false }, {});
  let json = null;
  try { json = JSON.parse(res.body); } catch { /* redirects */ }
  const setCookie = (res.headers && (res.headers["set-cookie"] || res.headers["Set-Cookie"])) || "";
  const cookiePair = (Array.isArray(setCookie) ? setCookie.join(";") : String(setCookie)).split(";")[0];
  const normHeaders = Object.fromEntries(Object.entries(res.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  return { status: res.statusCode, json, headers: normHeaders, cookie: cookiePair.includes("=") ? cookiePair : null, raw: res.body || "" };
}
const qs = (p) => Object.fromEntries(new URL(p, "http://x").searchParams);
async function googleTrip(mode, { cookie, profile } = {}) {
  const start = await invoke("GET", `/api/auth/google/start?mode=${mode}`, { cookie });
  if (start.status !== 302) throw new Error(`google start ${mode} -> ${start.status}`);
  const loc = start.headers.location || "";
  const q = qs(loc);
  if (profile) Object.assign(mockGoogle, profile);
  mockGoogle.nonce = q.nonce || "";
  const cb = await invoke("GET", `/api/auth/google/callback?code=mock-code&state=${encodeURIComponent(q.state || "")}`, { cookie });
  return { start, loc, q, cb };
}

const adminLogin = await invoke("POST", "/api/auth/login", { body: { email: "admin@b343.dev", password: "<MASKED_SECRET_003>" } });
const adminCookie = adminLogin.cookie;
async function eventsOf(type) {
  const r = await invoke("GET", `/api/admin/events?type=${encodeURIComponent(type)}&limit=500`, { cookie: adminCookie });
  return (r.json && r.json.events) || [];
}

async function registerCreator(email, password, handle) {
  const r = await invoke("POST", "/api/auth/register", { body: { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password, market: "Hampton Roads", handle, primaryPlatform: "instagram", agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true } });
  if (r.status !== 200 && r.status !== 201) throw new Error(`register ${email} -> ${r.status}: ${r.raw.slice(0, 200)}`);
  return r;
}
const login = (email, password) => invoke("POST", "/api/auth/login", { body: { email, password } });
const confirmLink = (token, cookie) => invoke("GET", `/api/auth/email-change/confirm?token=${encodeURIComponent(token)}`, { cookie });

// ---------- the email-change matrix ----------
console.log("== Build -349: self-service email change ==");
const regA = await registerCreator("ec-a@b343.dev", "ecpassword-a1", "ecab343");
const aId = regA.json.user.id;
const loginA = await login("ec-a@b343.dev", "ecpassword-a1");
const aCookie = loginA.cookie;
check("fixture: creator A registered + signed in", !!aCookie, JSON.stringify(loginA.json));

const anonReq = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-x@b343.dev" } });
check("unauthenticated request refused 401", anonReq.status === 401, JSON.stringify(anonReq.json));

const badFmt = await invoke("POST", "/api/auth/email-change", { body: { email: "not-an-email" }, cookie: aCookie });
check("invalid format refused 400 in plain words", badFmt.status === 400 && /valid email/.test(badFmt.json.error || ""), JSON.stringify(badFmt.json));

const same = await invoke("POST", "/api/auth/email-change", { body: { email: " EC-A@b343.dev " }, cookie: aCookie });
check("same email is a friendly no-op (200 unchanged)", same.status === 200 && same.json.unchanged === true, JSON.stringify(same.json));
check("no-op sends nothing", !(await eventsOf("email_change_confirm_email_queued")).some((e) => e.data && e.data.to === "ec-a@b343.dev"));

await registerCreator("ec-b@b343.dev", "ecpassword-b1", "ecbb343");
const taken = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-b@b343.dev" }, cookie: aCookie });
check("email taken by a DIFFERENT account rejected 409 immediately", taken.status === 409 && /another account/.test(taken.json.error || ""), JSON.stringify(taken.json));

const req1 = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-a-new@b343.dev" }, cookie: aCookie });
check("valid request answers ok + pending state rides the user payload", req1.status === 200 && req1.json.ok === true && req1.json.user.pendingEmailChange && req1.json.user.pendingEmailChange.newEmail === "ec-a-new@b343.dev", JSON.stringify(req1.json));
check("test mode echoes the token for the suite", !!req1.json.devEmailChangeToken);
const confirmQueued = await eventsOf("email_change_confirm_email_queued");
check("confirmation email queued to the NEW address", confirmQueued.some((e) => e.data && e.data.to === "ec-a-new@b343.dev"), JSON.stringify(confirmQueued.map((e) => e.data && e.data.to)));
const noticeQueued = await eventsOf("email_change_notice_email_queued");
check("notice email queued to the OLD address", noticeQueued.some((e) => e.data && e.data.to === "ec-a@b343.dev"), JSON.stringify(noticeQueued.map((e) => e.data && e.data.to)));
const oldStillWorks = await login("ec-a@b343.dev", "ecpassword-a1");
check("before confirm: OLD email still signs in", oldStillWorks.status === 200, JSON.stringify(oldStillWorks.json));
const newNotYet = await login("ec-a-new@b343.dev", "ecpassword-a1");
check("before confirm: NEW email does not sign in yet", newNotYet.status === 401, JSON.stringify(newNotYet.json));

// newest-wins: a second request kills the first link
const req2 = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-a-newer@b343.dev" }, cookie: aCookie });
const staleConfirm = await confirmLink(req1.json.devEmailChangeToken);
check("second request invalidates the first link", staleConfirm.status === 302 && (staleConfirm.headers.location || "").includes("emailchange=invalid"), staleConfirm.headers.location);

// cancel clears the pending change and kills its link
const cancel = await invoke("POST", "/api/auth/email-change/cancel", { body: {}, cookie: aCookie });
check("cancel clears the pending state", cancel.status === 200 && !(cancel.json.user && cancel.json.user.pendingEmailChange), JSON.stringify(cancel.json));
const cancelledConfirm = await confirmLink(req2.json.devEmailChangeToken);
check("cancelled link no longer works", cancelledConfirm.status === 302 && (cancelledConfirm.headers.location || "").includes("emailchange=invalid"), cancelledConfirm.headers.location);

// happy path: request, confirm with NO session (the link alone)
const req3 = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-a-final@b343.dev" }, cookie: aCookie });
const done = await confirmLink(req3.json.devEmailChangeToken);
check("confirm 302s back into the app with a session", done.status === 302 && (done.headers.location || "").includes("emailchange=done") && !!done.cookie, `${done.status} ${done.headers.location}`);
const meAfter = await invoke("GET", "/api/auth/me", { cookie: done.cookie });
check("after confirm: the account carries the NEW email, same user id", meAfter.json && meAfter.json.user && meAfter.json.user.email === "ec-a-final@b343.dev" && meAfter.json.user.id === aId, JSON.stringify(meAfter.json && meAfter.json.user));
check("after confirm: pending state cleared", !(meAfter.json.user && meAfter.json.user.pendingEmailChange));
const oldLogin = await login("ec-a@b343.dev", "ecpassword-a1");
check("after confirm: OLD email can no longer sign in", oldLogin.status === 401, JSON.stringify(oldLogin.json));
const newLogin = await login("ec-a-final@b343.dev", "ecpassword-a1");
check("after confirm: NEW email signs in with the same password", newLogin.status === 200, JSON.stringify(newLogin.json));
const meOldSession = await invoke("GET", "/api/auth/me", { cookie: aCookie });
check("the pre-change session stays valid (same user)", meOldSession.status === 200 && meOldSession.json.user.id === aId, JSON.stringify(meOldSession.json));
const changeEvents = await eventsOf("self_email_change");
check("self_email_change event logged with the user as their own actor", changeEvents.some((e) => e.actorId === aId && e.subjectId === aId && e.data && e.data.oldEmail === "ec-a@b343.dev" && e.data.newEmail === "ec-a-final@b343.dev"), JSON.stringify(changeEvents.map((e) => [e.actorId, e.data])));
const doneQueued = await eventsOf("email_change_done_email_queued");
check("completion notice queued to the OLD address", doneQueued.some((e) => e.data && e.data.to === "ec-a@b343.dev"), JSON.stringify(doneQueued.map((e) => e.data && e.data.to)));
const reuse = await confirmLink(req3.json.devEmailChangeToken);
check("reused link refused", reuse.status === 302 && (reuse.headers.location || "").includes("emailchange=invalid"), reuse.headers.location);

// expiry
const aCookie2 = (await login("ec-a-final@b343.dev", "ecpassword-a1")).cookie;
const reqExp = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-a-exp@b343.dev" }, cookie: aCookie2 });
await sleep(6400);
const expired = await confirmLink(reqExp.json.devEmailChangeToken);
check("expired link refused with the expired outcome", expired.status === 302 && (expired.headers.location || "").includes("emailchange=expired"), expired.headers.location);
const meExp = await invoke("GET", "/api/auth/me", { cookie: aCookie2 });
check("expired link changes nothing and clears the pending state", meExp.json.user.email === "ec-a-final@b343.dev" && !meExp.json.user.pendingEmailChange, JSON.stringify(meExp.json.user));

// ---------- Google-linked account: link alone + sub index intact ----------
console.log("== Build -349: Google-linked account ==");
const regG = await registerCreator("ec-g@b343.dev", "ecpassword-g1", "ecgb343");
const gId = regG.json.user.id;
const trip1 = await googleTrip("signin", { profile: { sub: "google-sub-343", email: "ec-g@b343.dev" } });
check("Google sign-in links by verified email match", trip1.cb.status === 302 && (trip1.cb.headers.location || "").includes("google=signedin") && !!trip1.cb.cookie, `${trip1.cb.status} ${trip1.cb.headers.location}`);
const gLogin = await login("ec-g@b343.dev", "ecpassword-g1");
const reqG = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-g-new@b343.dev" }, cookie: gLogin.cookie });
check("Google-linked account can request the change", reqG.status === 200 && !!reqG.json.devEmailChangeToken, JSON.stringify(reqG.json));
const doneG = await confirmLink(reqG.json.devEmailChangeToken); // no cookie: the link alone
check("Google-linked account completes via the confirmation link alone", doneG.status === 302 && (doneG.headers.location || "").includes("emailchange=done"), doneG.headers.location);
const trip2 = await googleTrip("signin", { profile: { sub: "google-sub-343", email: "ec-g@b343.dev" } });
check("after the change: Google sign-in still lands (sub index intact)", trip2.cb.status === 302 && (trip2.cb.headers.location || "").includes("google=signedin") && !!trip2.cb.cookie, `${trip2.cb.status} ${trip2.cb.headers.location}`);
const meG = await invoke("GET", "/api/auth/me", { cookie: trip2.cb.cookie });
check("Google sign-in lands on the SAME account, now carrying the new email", meG.json && meG.json.user && meG.json.user.id === gId && meG.json.user.email === "ec-g-new@b343.dev", JSON.stringify(meG.json && meG.json.user));

// ---------- business role shares the flow ----------
console.log("== Build -349: business role ==");
const bizReg = await invoke("POST", "/api/auth/register", { body: { role: "business", name: "Biz Owner", businessName: "Change Tacos", email: "ec-biz@b343.dev", password: "bizpassword1", market: "Hampton Roads", city: "Norfolk", category: "Restaurants, Cafes & Food Trucks", planId: "launch", agreedTerms: true, agreedPostCompliance: true } });
check("business registers for the email-change flow", bizReg.status === 200 || bizReg.status === 201, JSON.stringify(bizReg.json));
const bizLogin = await login("ec-biz@b343.dev", "bizpassword1");
const reqBiz = await invoke("POST", "/api/auth/email-change", { body: { email: "ec-biz-new@b343.dev" }, cookie: bizLogin.cookie });
const doneBiz = await confirmLink(reqBiz.json.devEmailChangeToken);
const bizNewLogin = await login("ec-biz-new@b343.dev", "bizpassword1");
check("business completes the same change end to end", doneBiz.status === 302 && (doneBiz.headers.location || "").includes("emailchange=done") && bizNewLogin.status === 200, `${doneBiz.status} ${JSON.stringify(bizNewLogin.json)}`);

// ---------- email builders ----------
console.log("== Build -349: email wording ==");
{
  const router = require(path.join(root, "netlify/functions/lib/router.js"));
  const u = { name: "Change Tester", email: "old@b343.dev" };
  const c = router.emailChangeConfirmEmail(u, "new@b343.dev", "https://app.magpielocal.com/api/auth/email-change/confirm?token=tok123");
  check("confirm email carries the link, the new address, the 30-minute single-use line, no em dashes", c.text.includes("tok123") && c.text.includes("new@b343.dev") && c.text.includes("works once") && c.text.includes("30 minutes") && !c.text.includes("—"), c.text.slice(0, 200));
  const n = router.emailChangeNoticeEmail(u, "new@b343.dev");
  check("notice email tells the old address a change was requested + if-this-wasn't-you guidance", /requested/.test(n.subject) && n.text.includes("was not you") && !n.text.includes("—"), n.text.slice(0, 200));
  const d = router.emailChangeDoneEmail(u, "old@b343.dev", "new@b343.dev");
  check("done email names old and new addresses", d.text.includes("old@b343.dev") && d.text.includes("new@b343.dev") && !d.text.includes("—"), d.text.slice(0, 200));
}

mockServer.close();
console.log(`\nverify-build349: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
