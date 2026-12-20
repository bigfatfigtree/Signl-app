#!/usr/bin/env node
// Build -464 verification (Jeff, 2026-12-20): the business
// two-mode booking flow with the simplified offer composer.
//   1. Pools never mix: /discover/audience returns only
//      non-home creators listed at >=5% for the city (switch
//      off and below-floor excluded); /discover?homeOnly=1
//      returns only home creators; plain /discover unchanged.
//   2. Kind enforced at send: posts-only to a home creator
//      refused, in-person to an audience-only creator refused,
//      posts-only below the floor refused, missing or wrong
//      confirmation statement refused.
//   3. The freeze: kind, plan cover, the exact confirmation
//      statement and the audience snapshot land on the deal;
//      posts-only terms carry NO visit fields; the rate is
//      pinned to the creator's listed rate server-side.
//   4. Materialization: the accepted posts-only booking keeps
//      the kind, has no visit date, carries the send-time
//      snapshot, and counts against the plan allotment — as
//      does an in-person plan-covered hire; a legacy paid
//      booking does not.
//   5. Deliverables validation: the extended shape clamps,
//      the legacy shape is byte-identical.
//   6. Static pins: the approved copy (de-gendered per Jeff's
//      2026-12-20 correction), the corrected Ready bar (no
//      approval promise; approval defaults OFF), the ad line
//      as a Magpie term, checkbox gating, receipt wording.
// Run: node scripts/verify-twomode464.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const require = createRequire(import.meta.url);
const router = require("../netlify/functions/lib/router.js");
const PORT = 9264;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-464";

let passed = 0, failed = 0;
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
}

// ---------- unit: pure helpers ----------
console.log("Unit: deliverables + kind helpers + allotment");
const VD = router.validateDeliverables;
const legacy = VD({ posts: 2, story: true }, "paid");
check("legacy deliverables shape byte-identical", JSON.stringify(legacy) === JSON.stringify({ posts: 2, story: true, windowHours: null }), JSON.stringify(legacy));
const ext = VD({ posts: 9, stories: 9, photos: 99, exclusivityDays: 14, customNote: "x".repeat(400), approveBeforePost: true }, "paid");
check("extended clamps: posts 5, stories 5, photos 10", ext.posts === 5 && ext.stories === 5 && ext.photos === 10, JSON.stringify(ext));
check("extended: exclusivity snaps to the offered spans", ext.exclusivityDays === 0);
check("extended: note capped at 300", typeof ext.customNote === "string" && ext.customNote.length === 300);
check("extended: story bool derives from the count", VD({ stories: 0, story: true }, "paid").story === false && VD({ stories: 2 }, "paid").story === true);
check("extended: approval flag strict true only", VD({ stories: 1, approveBeforePost: 1 }, "paid").approveBeforePost === false);
const TM = router.__twoMode464;
check("statement: posts-only exact", TM.kindStatement464("posts_only", "Jordan Ellis") === "I understand Jordan Ellis is creating a post only and will not come to my business in person.");
check("statement: in-person exact", TM.kindStatement464("in_person", "Maya Chen") === "I understand Maya Chen will come to my business in person for this visit.");
check("ack: exact statement passes", !!TM.kindAck464({ kindAck: { confirmed: true, statement: TM.kindStatement464("posts_only", "Jordan Ellis") } }, "posts_only", "Jordan Ellis"));
check("ack: wrong creator name refused", TM.kindAck464({ kindAck: { confirmed: true, statement: TM.kindStatement464("posts_only", "Someone Else") } }, "posts_only", "Jordan Ellis") === null);
check("ack: unticked refused", TM.kindAck464({ kindAck: { confirmed: false, statement: "x" } }, "posts_only", "Jordan Ellis") === null);
const scrubbed = TM.scrubTermsPostsOnly464({ timingWindow: "day", visitDate: "2026-12-23", visitTime: "11:00" }, {});
check("scrub: no visit fields survive", scrubbed.timingWindow === null && scrubbed.visitDate === null && scrubbed.visitTime === null);
check("scrub: posting window defaults to a 7-day window", scrubbed.postingTerms && scrubbed.postingTerms.type === "window" && scrubbed.postingTerms.byDate > scrubbed.postingTerms.notBefore);
const nowMs = Date.now();
const allot = TM.planAllowanceFor([
  { kind: "paid", planCovered: true, createdAt: new Date(nowMs).toISOString() },
  { kind: "paid", createdAt: new Date(nowMs).toISOString() },
  { kind: "comp", createdAt: new Date(nowMs).toISOString() },
], { visitsPerMonth: 10 }, nowMs);
check("allotment: plan-covered hires of both kinds count, legacy paid does not", allot.used === 2, JSON.stringify(allot));
const receipt = router.buildReceiptRecord(
  { id: "bk-464", kind: "paid", bookingKind: "posts_only", planCovered: true, businessId: "biz", businessName: "Peachtree Coffee", creatorId: "cr-aud464", creatorName: "Jordan Ellis", market: "Atlanta", title: "Post booking", paidLane: { businessTotal: 150, creatorNet: 145.5 }, updatedAt: new Date(nowMs).toISOString() },
  { localAudience: 7600, marketSharePct: 38, market: "Atlanta", totalAudience: 20000 },
  null, new Date(nowMs).toISOString(), null);
check("receipt record carries the frozen kind + plan cover", receipt.bookingKind === "posts_only" && receipt.planCovered === true, JSON.stringify({ k: receipt.bookingKind, p: receipt.planCovered }));

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const D1 = "2026-11-01T00:00:00.000Z";
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const pw = { passwordSalt: salt, passwordHash: hash };
addUser({ id: "biz-atl464", role: "business", email: "biz@b464.dev", name: "Peachtree Owner", ...pw, status: "approved", market: "Atlanta", city: "Atlanta", createdAt: D1, updatedAt: D1, business: { businessName: "Peachtree Coffee", category: "Coffee", categories: ["Coffee"], scope: "market", accessState: "active", plan: "growth", planSelectedAt: D1 } });
const baseCreator = { categories: ["Food & Drink"], hasPhoto: true, agreedPostCompliance: true };
addUser({ id: "cr-home464", role: "creator", email: "maya@b464.dev", name: "Maya Chen", ...pw, status: "approved", market: "Atlanta", city: "Atlanta", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "maya464", localAudiencePct: 55, audienceStack: { instagram: 12000 }, totalAudience: 12000, followerCount: 12000, paidRate: 200 } });
addUser({ id: "cr-aud464", role: "creator", email: "jordan@b464.dev", name: "Jordan Ellis", ...pw, status: "approved", market: "Boston", city: "Boston", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "jordan464", localAudiencePct: 40, audienceStack: { instagram: 20000 }, totalAudience: 20000, followerCount: 20000, paidRate: 150, audienceMarkets: [{ market: "Atlanta", pct: 38, active: true }] } });
addUser({ id: "cr-low464", role: "creator", email: "low@b464.dev", name: "Low Share", ...pw, status: "approved", market: "Boston", city: "Boston", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "low464", localAudiencePct: 40, audienceStack: { instagram: 8000 }, totalAudience: 8000, followerCount: 8000, paidRate: 100, audienceMarkets: [{ market: "Atlanta", pct: 3, active: true }] } });
addUser({ id: "cr-off464", role: "creator", email: "off@b464.dev", name: "Switched Off", ...pw, status: "approved", market: "Boston", city: "Boston", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "off464", localAudiencePct: 40, audienceStack: { instagram: 8000 }, totalAudience: 8000, followerCount: 8000, paidRate: 100, audienceMarkets: [{ market: "Atlanta", pct: 25, active: false }] } });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build464-"));
const dbPath = path.join(tmp, "db.json");
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b464.dev", ADMIN_PASSWORD: PASS };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "META_APP_ID", "META_APP_SECRET", "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* gone */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 250)); }
const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));
async function loginAs(email) {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password: PASS });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return c;
}
const biz = await loginAs("biz@b464.dev");

// ---------- pools ----------
console.log("Pools never mix");
const aud = await biz.req("GET", "/api/discover/audience?market=Atlanta");
const audIds = (aud.data.creators || []).map((c) => c.userId);
check("audience pool: the 38% Boston creator is in", aud.status === 200 && audIds.includes("cr-aud464"), `${aud.status} ${JSON.stringify(audIds)}`);
check("audience pool: home creator never appears", !audIds.includes("cr-home464"));
check("audience pool: below-floor (3%) excluded", !audIds.includes("cr-low464"));
check("audience pool: switched-off (25%, off) excluded", !audIds.includes("cr-off464"));
const audCard = (aud.data.creators || []).find((c) => c.userId === "cr-aud464") || {};
check("audience card: kind + hero number + share + source", audCard.bookingKind === "posts_only" && audCard.followersInMarket === 7600 && audCard.audienceSharePct === 38 && typeof audCard.audienceSource === "string" && audCard.homeMarket === "Boston", JSON.stringify(audCard).slice(0, 240));
const homeOnly = await biz.req("GET", "/api/discover?market=Atlanta&homeOnly=1");
const homeIds = (homeOnly.data.creators || []).map((c) => c.userId);
check("in-person pool: home creator in, audience creator out", homeIds.includes("cr-home464") && !homeIds.includes("cr-aud464"), JSON.stringify(homeIds));
const plain = await biz.req("GET", "/api/discover?market=Atlanta");
const plainIds = (plain.data.creators || []).map((c) => c.userId);
check("plain /discover unchanged: listed pool carries both", plainIds.includes("cr-home464") && plainIds.includes("cr-aud464"), JSON.stringify(plainIds));

// ---------- kind enforcement at send ----------
console.log("Kind enforcement at send");
const stmtPosts = (n) => `I understand ${n} is creating a post only and will not come to my business in person.`;
const stmtInPerson = (n) => `I understand ${n} will come to my business in person for this visit.`;
const extDeliverables = { posts: 2, stories: 3, photos: 2, approveBeforePost: true, runAsAd: true, bioLink: false, exclusivityDays: 30, customNote: "Please feature the oat latte." };
const sendPosts = (over = {}) => biz.req("POST", "/api/deals", { creatorId: "cr-aud464", kind: "paid", cashRate: 150, bookingKind: "posts_only", kindAck: { confirmed: true, statement: stmtPosts("Jordan Ellis") }, deliverables: extDeliverables, postingWindow: { notBefore: "2026-12-21", byDate: "2026-12-28" }, includes: "A bag of beans, shipped to the creator", expiresInHours: 48, ...over });
const bad1 = await sendPosts({ creatorId: "cr-home464", kindAck: { confirmed: true, statement: stmtPosts("Maya Chen") } });
check("posts-only to a home creator refused", bad1.status === 400, `${bad1.status}`);
const bad2 = await sendPosts({ creatorId: "cr-low464", kindAck: { confirmed: true, statement: stmtPosts("Low Share") } });
check("posts-only below the floor refused", bad2.status === 400, `${bad2.status}`);
const bad3 = await biz.req("POST", "/api/deals", { creatorId: "cr-aud464", kind: "paid", cashRate: 150, bookingKind: "in_person", kindAck: { confirmed: true, statement: stmtInPerson("Jordan Ellis") }, deliverables: { posts: 1, stories: 3 } });
check("in-person to an audience-only creator refused", bad3.status === 400, `${bad3.status}`);
const bad4 = await sendPosts({ kindAck: { confirmed: true, statement: stmtPosts("Somebody Else") } });
check("mismatched confirmation statement refused", bad4.status === 400, `${bad4.status}`);
const bad5 = await sendPosts({ kindAck: undefined });
check("missing confirmation refused", bad5.status === 400, `${bad5.status}`);

// ---------- the freeze ----------
console.log("The freeze at send");
const sent = await sendPosts({ cashRate: 999 });
check("posts-only send accepted", sent.status === 201, `${sent.status} ${JSON.stringify(sent.data).slice(0, 200)}`);
const dealId = sent.data && sent.data.deal && sent.data.deal.id;
const storedDeal = db()[`vdeal:${dealId}`] || {};
const curTerms = (storedDeal.history || [])[0] ? storedDeal.history[0].terms : {};
check("deal frozen: kind + plan cover", storedDeal.bookingKind === "posts_only" && storedDeal.planCovered === true);
check("deal frozen: exact statement + tick", storedDeal.kindAck && storedDeal.kindAck.statement === stmtPosts("Jordan Ellis") && storedDeal.kindAck.confirmed === true, JSON.stringify(storedDeal.kindAck));
check("deal frozen: audience snapshot (38% of 20,000)", storedDeal.audienceSnapshot && storedDeal.audienceSnapshot.marketSharePct === 38 && storedDeal.audienceSnapshot.localAudience === 7600, JSON.stringify(storedDeal.audienceSnapshot));
check("posts-only terms: NO visit fields", curTerms.timingWindow === null && (curTerms.visitDate === null || curTerms.visitDate === undefined) && (curTerms.visitTime === null || curTerms.visitTime === undefined), JSON.stringify({ tw: curTerms.timingWindow, vd: curTerms.visitDate }));
check("posts-only terms: posting window is the sent window", curTerms.postingTerms && curTerms.postingTerms.type === "window" && curTerms.postingTerms.notBefore === "2026-12-21" && curTerms.postingTerms.byDate === "2026-12-28", JSON.stringify(curTerms.postingTerms));
check("posts-only terms: rate pinned to the listed rate, not the sent 999", curTerms.cashRate === 150, `${curTerms.cashRate}`);
check("posts-only terms: extended deliverables frozen", curTerms.deliverables && curTerms.deliverables.stories === 3 && curTerms.deliverables.story === true && curTerms.deliverables.photos === 2 && curTerms.deliverables.approveBeforePost === true && curTerms.deliverables.runAsAd === true && curTerms.deliverables.exclusivityDays === 30 && curTerms.deliverables.customNote === "Please feature the oat latte.", JSON.stringify(curTerms.deliverables));
check("posts-only deal title is a post booking", storedDeal.title === "Post booking", storedDeal.title);

// ---------- materialization ----------
console.log("Materialization: accept -> booking");
const jordan = await loginAs("jordan@b464.dev");
const acc = await jordan.req("POST", `/api/deals/${dealId}/respond`, { action: "accept" });
check("creator accepts the posts-only deal", acc.status === 200, `${acc.status} ${JSON.stringify(acc.data).slice(0, 200)}`);
const bookingId = (db()[`vdeal:${dealId}`] || {}).bookingId;
const booking = db()[`booking:${bookingId}`] || {};
check("booking frozen: kind + plan cover + ack", booking.bookingKind === "posts_only" && booking.planCovered === true && booking.kindAck && booking.kindAck.statement === stmtPosts("Jordan Ellis"), JSON.stringify({ k: booking.bookingKind, p: booking.planCovered }));
check("booking: no visit date or time", booking.visitDate === "" && (booking.visitTime === "" || booking.visitTime === undefined), JSON.stringify({ vd: booking.visitDate, vt: booking.visitTime }));
check("booking: send-time snapshot rides (38%)", booking.audienceSnapshot && booking.audienceSnapshot.marketSharePct === 38, JSON.stringify(booking.audienceSnapshot));
check("booking: paid lane at the listed rate", booking.paidLane && booking.paidLane.rate === 150, JSON.stringify(booking.paidLane && booking.paidLane.rate));

// ---------- in-person + legacy ----------
console.log("In-person two-mode + legacy shapes");
const sentIn = await biz.req("POST", "/api/deals", { creatorId: "cr-home464", kind: "paid", cashRate: 200, bookingKind: "in_person", kindAck: { confirmed: true, statement: stmtInPerson("Maya Chen") }, timingWindow: "day", visitDate: "2026-12-23", visitTime: "11:00", postingTerms: { type: "standard" }, deliverables: { posts: 1, stories: 3 }, expiresInHours: 48 });
check("in-person send accepted", sentIn.status === 201, `${sentIn.status} ${JSON.stringify(sentIn.data).slice(0, 200)}`);
const inDeal = db()[`vdeal:${sentIn.data && sentIn.data.deal && sentIn.data.deal.id}`] || {};
const inTerms = (inDeal.history || [])[0] ? inDeal.history[0].terms : {};
check("in-person frozen: kind + visit day + arrival time", inDeal.bookingKind === "in_person" && inTerms.visitDate === "2026-12-23" && inTerms.visitTime === "11:00", JSON.stringify({ vd: inTerms.visitDate, vt: inTerms.visitTime }));
const legacyDeal = await biz.req("POST", "/api/deals", { creatorId: "cr-home464", kind: "paid", cashRate: 200, deliverables: { posts: 1, story: true }, expiresInHours: 48 });
check("legacy paid deal still sends", legacyDeal.status === 201, `${legacyDeal.status}`);
const legacyStored = db()[`vdeal:${legacyDeal.data && legacyDeal.data.deal && legacyDeal.data.deal.id}`] || {};
const legacyTerms = (legacyStored.history || [])[0] ? legacyStored.history[0].terms : {};
check("legacy deal: no kind frozen, deliverables legacy-shaped", !legacyStored.bookingKind && legacyTerms.deliverables && legacyTerms.deliverables.story === true && !("stories" in legacyTerms.deliverables), JSON.stringify(legacyTerms.deliverables));

// ---------- static pins ----------
console.log("Static pins: approved copy");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const block464 = appJs.slice(appJs.indexOf("Build -464: two-mode booking"), appJs.indexOf("The Lineup (Build -154)"));
check("mode switch: both modes, plain words", appJs.includes("Lives in your city · can come to you") && appJs.includes("Followers in your city · can live anywhere"));
check("heroes de-gendered", block464.includes("IN PERSON — THE CREATOR COMES TO YOU") && block464.includes("POSTS ONLY — THE CREATOR DOES NOT COME IN"));
check("no gendered pronouns anywhere in the -464 client block", !/\b(he|she|his|her|him)\b/i.test(block464.replace(/the creator's/gi, "")), (block464.match(/\b(he|she|his|her|him)\b/gi) || []).join(","));
check("extras wording exact (Jeff's corrected lines)", ["Approve it before it goes live", "The creator sends you the post first. You get 3 days to ask for one round of changes.", "Run the creator's post as an ad", "Your link in the creator's profile", "A link to your business sits in the creator's profile for 24 hours after the post.", "Get photos to post yourself", "The creator sends you the photo files. You can post them on your own pages.", "No competitors for a while", "The creator won't post for a competing business during that time."].every((s) => block464.includes(s)));
check("ad line is a Magpie term, no platform-expiry claim", block464.includes("The creator shares an ad code for a 30-day run") && !/platform ends|expires (the|your) ad|ad (code )?expires/i.test(block464));
check("Ready bar: corrected, no approval promise anywhere", block464.includes("covered by your plan") && block464.includes("Change anything below, or just send.") && block464.includes("<b>Ready as-is:</b>") && !appJs.includes("you see it before it posts"));
check("approval extra defaults OFF in state", block464.includes("approve: false"));
check("checkbox gates the send button", block464.includes('s.ack && !s.sending ? "" : "disabled"') && block464.includes("bk464Ack(this.checked)"));
check("checkbox statements exact in the send path", block464.includes("is creating a post only and will not come to my business in person.") && block464.includes("will come to my business in person for this visit."));
check("custom note: 300 cap + guardrail line verbatim", block464.includes('maxlength="300"') && block464.includes("The standard terms always apply and a note can't change them: honest, disclosed posts, and the 90-day license included with every paid booking."));
check("creator offer: not-expected-to-travel line before Accept", appJs.includes("You are <strong>not</strong> expected to travel or visit in person"));
check("creator offer: in-their-words quote block + accept-everything line", appJs.includes("bk464-quoteblock") && appJs.includes("Accepting accepts everything on this card, the note included."));
check("receipt: posts-only visit line", appJs.includes('["Visit", "None — posts only"]') && appJs.includes("Post receipt"));
check("audience card: badge + no-visit face + book posts", appJs.includes("POSTS ONLY") && appJs.includes("Posts only · no visit") && appJs.includes("Book posts"));
check("server pins: audience route, homeOnly, kind freeze", routerJs.includes('seg[1] === "audience"') && routerJs.includes('query.homeOnly === "1"') && routerJs.includes("function kindAck464") && routerJs.includes("planCovered: true"));

console.log(`\nverify-twomode464: ${passed} passed, ${failed} failed`);
if (failed) { console.error("Failures:", fails.join(" | ")); process.exit(1); }
process.exit(0);
