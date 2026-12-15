#!/usr/bin/env node
// verify-build378.mjs — Build -378: Two-Way Reviews (Jeff, 2026-12-13).
// A: creator profile bottom reviews section (public client renderer,
// server renderer, in-app press-kit detail) replacing the single
// pull-quote; public 3+ gate stays. B: businessReviews() helper +
// reviews/reviewSummary on GET /businesses/:id and brandProfileView,
// mirrored "Reviews from creators" sections in businessProfile226Html
// and renderBrandProfilePage. C: business Home nudge (oldest due
// booking only, shared -226 skip key). Supplement: the completion
// prompt flow — fireReviewPrompt378 (one notifyMilestone prompt
// per side per booking: note + email in one call, stamp-before-
// send idempotency; the email rides the existing designed273
// shell, email.js byte-unchanged, per Jeff's 2026-12-13 email
// restyle park), review_invite / review_reminder kinds
// (catalog + reminders pref category), the ?open=review&booking=<id>
// deep link with owner guard, and ONE reminder per side at 72h+
// from the post-followup sweep. No em dashes in any new copy.
// Run: node scripts/verify-build378.mjs
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const metaJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/profile-meta.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const nationalJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/national.js"), "utf8");
const emailJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/email.js"), "utf8");
const catalogJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/automations-catalog.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "public/profile356.css"), "utf8");

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }
const seg = (src, a, b) => { const i = src.indexOf(a); if (i < 0) return ""; const j = b ? src.indexOf(b, i + a.length) : -1; return src.slice(i, j < 0 ? undefined : j); };

part("A. Stamp + wiring");
check("stamp: -378 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-398";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-398"'));
check("index.html loads /profile356.css at the -378 bust", indexHtml.includes('/profile356.css?v=2026.12.15-398'));

part("B. Item A — creator reviews section (client + server)");
check("client section builder k378ReviewsInner378 exists with the press-kit parts", appJs.includes("function k378ReviewsInner378") && appJs.includes("k378-revsum") && appJs.includes("k378-revcard") && appJs.includes("Left after completed bookings on Magpie"));
check("public profile renders the numbered section 'Reviews from businesses'", appJs.includes('k356Section(kNext, "Reviews from businesses", k378ReviewsInner378(p.reviews, p.reviewSummary, "business")'));
check("in-app detail renders the same section from the card payload", appJs.includes('k356Section(kNext, "Reviews from businesses", k378ReviewsInner378(c.reviews, c.reviewSummary, "business")'));
check("the pull-quote is gone from both profile compositions (never both)", !appJs.includes("${k356QuoteHtml(p)}") && !appJs.includes("k356QuoteHtml({ reviews: c.reviews || [] })"));
check("the old reviewsHtml block lost its home in the press-kit composition only", appJs.includes("creatorShowcaseHtml(c, { noReviews: true })") && appJs.includes("opts && opts.noReviews ? \"\" : reviewsHtml(card)"));
check("server renderer builds the section and drops the quote", metaJs.includes('section("Reviews from businesses", reviewsInner378, "k378-sec-reviews")') && !metaJs.includes("k356-quote"));
check("CSS carries the section system (summary block, tinted cards, no nested shadow)", css.includes(".k378-revsum {") && css.includes(".k378-revcard {") && css.includes("background: #FBF8F1") && css.includes(".k378-chip {"));

part("C. Item B — business reviews (server + renderers)");
check("businessReviews helper beside creatorReviews, memoized lists only, FULL list returned (summary aggregates all, display caps at the caller)", routerJs.includes("async function businessReviews(businessId)") && seg(routerJs, "async function businessReviews", "// ---------- matching fit").includes("allBizReviews()") && seg(routerJs, "async function businessReviews", "// ---------- matching fit").includes("allUsers()") && !seg(routerJs, "async function businessReviews", "// ---------- matching fit").includes(".slice(0, 10)") && !seg(routerJs, "async function businessReviews", "// ---------- matching fit").includes("store.list"));
check("display shape resolves creator name + handle", routerJs.includes("function bizReviewDisplay") && routerJs.includes("creatorHandle: c.handle"));
check("GET /businesses/:id carries reviews (display capped) + reviewSummary over the full set", routerJs.includes("reviews: bizReviews378.slice(0, 10), reviewSummary: reviewSummaryOf(bizReviews378)"));
check("brandReviews378 aggregates the FULL set (summary over mine, display slice only)", seg(nationalJs, "async function brandReviews378", "function brandProfileView").includes("count: mine.length") && seg(nationalJs, "async function brandReviews378", "function brandProfileView").includes("mine.slice(0, 10).map"));
check("brandReviews378 reads the bizreview list through a local memo (versionFor + 30s TTL, the listMemoized210 contract)", nationalJs.includes("async function allBizReviews378") && seg(nationalJs, "async function allBizReviews378", "async function brandReviews378").includes('store.versionFor(["bizreview"])') && seg(nationalJs, "async function allBizReviews378", "async function brandReviews378").includes("30000"));
check("brandProfileView carries reviews + reviewSummary with an empty default", nationalJs.includes("reviews: (reviewsData378 && reviewsData378.reviews) || []") && nationalJs.includes("async function brandReviews378") && nationalJs.includes("brandProfileView(target, open, await brandReviews378(target.id))") && nationalJs.includes("brandProfileView(brand, [], await brandReviews378(brand.id))"));
check("businessProfile226Html mirrors the section 'Reviews from creators'", appJs.includes('k378ReviewsInner378(b.reviews, b.reviewSummary, "creator")') && seg(appJs, "function businessProfile226Html", "/* Saved area").includes("Reviews from creators"));
check("renderBrandProfilePage mirrors the section", seg(appJs, "async function renderBrandProfilePage", "// ---------- business: the national dashboard").includes('k356Section(nx, "Reviews from creators"'));

part("D. Item C — business Home nudge");
check("nudge builder + due picker exist (completed, unreviewed, oldest first)", appJs.includes("function bizReviewNudge378Html") && appJs.includes("function bizReviewDue378") && appJs.includes('b.status === "completed" && !b.creatorReview'));
check("nudge rides the business Home assembly", appJs.includes("${bizReviewNudge378Html(bookings)}"));
check("dismissal writes the shared -226 skip key for the business side", appJs.includes('localStorage.setItem("j226revskip:business:" + bookingId, "1")') && appJs.includes('reviewSkipped226(b.id, "business")'));
check("nudge deep-links the booking's review step", appJs.includes("/?open=review&booking=${encodeURIComponent(b.id)}") && appJs.includes("openReview226('${b.id}')"));

part("E. Supplement — prompt helper, emails, deep link, reminder");
check("fireReviewPrompt378 exists with the completion + sample fences", routerJs.includes("async function fireReviewPrompt378") && seg(routerJs, "async function fireReviewPrompt378", "async function fireReviewReminders378").includes('booking.status !== "completed"') && seg(routerJs, "async function fireReviewPrompt378", "async function fireReviewReminders378").includes("booking.sample"));
check("stamps land on the booking before sends (reviewPrompt378, stamp-then-send order)", seg(routerJs, "async function fireReviewPrompt378", "async function fireReviewReminders378").indexOf("store.set(`booking:${booking.id}`)") < seg(routerJs, "async function fireReviewPrompt378", "async function fireReviewReminders378").indexOf("sendReviewPromptSide378(booking, d.sideKey"));
check("call sites: post-submit route + sweep auto-confirm", routerJs.includes('await fireReviewPrompt378(booking.id, "post_submit")') && routerJs.includes('await fireReviewPrompt378(bk.id, "sweep_auto_confirm")'));
check("one notifyMilestone call per side covers note + email, with a design spec", seg(routerJs, "async function sendReviewPromptSide378", "async function fireReviewPrompt378").includes("notifyMilestone(userId, kind, copy.note, copy.subject, copy.mailText, { bookingId: booking.id, open: `review:${booking.id}`, link: copy.link }, copy.design)"));
check("copy is picked in the recipient language before the call (langOf226)", seg(routerJs, "async function sendReviewPromptSide378", "async function fireReviewPrompt378").includes('langOf226(u) === "es" ? "es" : "en"'));
check("design spec rides the existing shell: real hero photo + CTA deep link", routerJs.includes('hero273("honest-review-restaurant-phone.jpg")') && routerJs.includes("cta: { label: c.ctaLabel, href: link }") && routerJs.includes('signoff: "jeff"'));
check("both kinds map to the reminders pref category", routerJs.includes('review_invite: "reminders"') && routerJs.includes('review_reminder: "reminders"'));
check("both kinds are registered in the automations catalog (Visits and posts, subject-editable)", catalogJs.includes('kind: "review_invite"') && catalogJs.includes('kind: "review_reminder"') && seg(catalogJs, 'id: "review_invite"', 'id: "performance_reported"').includes('group: "Visits and posts"') && seg(catalogJs, 'id: "review_invite"', 'id: "performance_reported"').includes('editLevel: "subject"'));
check("email.js is byte-unchanged from base 9658ea4 and no new email builder exists (restyle parked)", crypto.createHash("sha256").update(emailJs).digest("hex") === "4d2d29e77813ad5f128ae8b7ee3c6b51164b28671144beae9214b39163bcf9ee" && !emailJs.includes("reviewEmailHtml378") && !routerJs.includes("reviewEmailHtml378"));
check("deep link: boot stashes review:<id>, apply owner-guards and opens the review step", appJs.includes('stashPendingOpen238("review:" + reviewBooking378)') && appJs.includes('target.startsWith("review:")') && appJs.includes("bk.creatorId === state.user.id") && appJs.includes("bk.businessId === state.user.id") && appJs.includes("openReview226(bookingId378)"));
check("reminder: one per side at 72h+ from the sweep, reviewed sides skipped, stamps guard repeats", routerJs.includes("async function fireReviewReminders378") && seg(routerJs, "async function fireReviewReminders378", "// Which lane a booking came from").includes("72 * 3600 * 1000") && seg(routerJs, "async function fireReviewReminders378", "// Which lane a booking came from").includes("st.remindedAt") && seg(routerJs, "async function fireReviewReminders378", "// Which lane a booking came from").includes("creatorReviewed.has(bk.id)") && routerJs.includes("summary.reviewReminders = await fireReviewReminders378(now)"));
check("no em dash in any new -378 copy (helper copy, nudge)", !seg(routerJs, "function reviewPromptCopy378", "// Sends ONE side").includes("—") && !seg(appJs, "function bizReviewNudge378Html", "function dismissBizReviewNudge378").includes("—") && !seg(routerJs, "async function fireReviewPrompt378", "// The ONE reminder").includes("—"));

part("F. Served over HTTP (dev server, seeded shapes)");
const PORT = 8963;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b378-${Date.now()}.json`);
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const day = 86400000;
const pw = (p) => { const salt = crypto.randomBytes(16).toString("hex"); return { passwordSalt: salt, passwordHash: crypto.scryptSync(p, salt, 64).toString("hex") }; };
const mkCreator = (id, name, handle, extra = {}) => ({ id, role: "creator", name, email: `${id}@qa378.test`, status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(nowMs - 90 * day), ...pw("pw-" + id), creator: { handle, publicPage: true, compOpen: true, categories: ["Food & Drink"], localAudiencePct: 40, localAudienceSource: "Self-reported", audienceStack: { instagram: 5000 } }, ...extra });
const mkBiz = (id, bizName, extra = {}) => ({ id, role: "business", name: bizName + " Owner", email: `${id}@qa378.test`, status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(nowMs - 90 * day), ...pw("pw-" + id), business: { businessName: bizName, category: "Restaurant", about: "A seeded business.", accessState: "active" }, ...extra });

const rita = mkCreator("qa378-rita", "Rita Reviews", "rita378");
const nina = mkCreator("qa378-nina", "Nina Noreviews", "nina378");
const two = mkCreator("qa378-two", "Tessa Two", "two378");
const pend = { ...mkCreator("qa378-pend", "Pat Pending", "pend378"), status: "pending" };
const promptC = mkCreator("qa378-promptc", "Pablo Prompt", "promptc378");
const prefC = mkCreator("qa378-prefc", "Pam Prefs", "prefc378", { notifyPrefs: { emailReminders: false } });
const esC = mkCreator("qa378-esc", "Elena Espanol", "esc378", { lang: "es" });
const sampleC = mkCreator("qa378-samplec", "Sam Sample", "samplec378");
const remC = mkCreator("qa378-remc", "Remy Reminder", "remc378");
const bizA = mkBiz("qa378-biza", "Casa Brisa");
const bizB = mkBiz("qa378-bizb", "Lake Eola Yoga");
const bizC = mkBiz("qa378-bizc", "Nightcap Diner");
const bizNone = mkBiz("qa378-biznone", "Quiet Corner");
const bizCap = mkBiz("qa378-bizcap", "Cap House");
const bizAgg = mkBiz("qa378-bizagg", "Agg House");
const promptB = mkBiz("qa378-promptb", "Prompt Pizza");
const prefB = mkBiz("qa378-prefb", "Prefs Place");
const esB = mkBiz("qa378-esb", "Casa Elena");
const sampleB = mkBiz("qa378-sampleb", "Sample Shop");
const remB = mkBiz("qa378-remb", "Reminder Roost");

const dbSeed = {};
for (const u of [rita, nina, two, pend, promptC, prefC, esC, sampleC, remC, bizA, bizB, bizC, bizNone, bizCap, bizAgg, promptB, prefB, esB, sampleB, remB]) {
  dbSeed[`user:${u.id}`] = u;
  dbSeed[`email:${u.email}`] = { userId: u.id };
}
const rev = (id, bookingId, creatorId, biz, stars, comment, atMs, chips = []) => ({ id, bookingId, creatorId, businessId: biz.id, businessName: biz.business.businessName, stars, comment, chips, createdAt: iso(atMs) });
const brez = (id, bookingId, creator, biz, stars, text, atMs, chips = []) => ({ id, bookingId, creatorId: creator.id, businessId: biz.id, businessName: biz.business.businessName, stars, text, chips, createdAt: iso(atMs) });
// Rita: 3 business reviews, stars 5/4/5 -> 4.7.
dbSeed["review:r1"] = rev("r1", "bk-x1", rita.id, bizA, 5, "Posted inside 48 hours and the reel filled our Friday book.", nowMs - 7 * day, ["Posted on time"]);
dbSeed["review:r2"] = rev("r2", "bk-x2", rita.id, bizB, 4, "Arrived early, posted the same day.", nowMs - 14 * day, []);
dbSeed["review:r3"] = rev("r3", "bk-x3", rita.id, bizC, 5, "Easy at the counter and great content.", nowMs - 21 * day, ["Great content"]);
// Tessa: only 2 reviews (public gate).
dbSeed["review:r4"] = rev("r4", "bk-x4", two.id, bizA, 5, "Lovely work.", nowMs - 3 * day, []);
dbSeed["review:r5"] = rev("r5", "bk-x5", two.id, bizB, 5, "Great again.", nowMs - 2 * day, []);
// Casa Brisa: 2 creator reviews, stars 5/4 -> 4.5, newest is Nina's.
dbSeed["bizreview:br1"] = brez("br1", "bk-x1", rita, bizA, 5, "Everything was set when I arrived.", nowMs - 6 * day, ["Welcoming"]);
dbSeed["bizreview:br2"] = brez("br2", "bk-x6", nina, bizA, 4, "Food was great, seating ran a little slow.", nowMs - 1 * day, ["Food was great"]);
// Cap House: 12 creator reviews -> payload caps at 10, newest first.
const capCreators = [];
for (let i = 0; i < 12; i++) {
  const c = mkCreator(`qa378-cap${i}`, `Cap Creator ${i}`, `cap${i}378`);
  capCreators.push(c);
  dbSeed[`user:${c.id}`] = c;
  dbSeed[`email:${c.email}`] = { userId: c.id };
  dbSeed[`bizreview:cap${i}`] = brez(`cap${i}`, `bk-cap${i}`, c, bizCap, 5, `Cap review ${i}.`, nowMs - (12 - i) * day, []);
}
// Agg House: 14 creator reviews. Newest 10 are 5 stars, oldest 4 are
// 1 star, so the full-set summary (14, 54/14 = 3.9) differs from any
// capped-10 summary (10, 5.0): the aggregate pins below can only pass
// if the summary runs over the full list.
for (let i = 0; i < 14; i++) {
  dbSeed[`bizreview:agg${i}`] = brez(`agg${i}`, `bk-agg${i}`, i % 2 ? nina : rita, bizAgg, i < 4 ? 1 : 5, `Agg review ${i}.`, nowMs - (14 - i) * day, []);
}
const bk = (id, creator, biz, status, extra = {}) => ({ id, creatorId: creator.id, businessId: biz.id, businessName: biz.business.businessName, creatorName: creator.name, title: "Seeded visit", status, market: "Nashville", createdAt: iso(nowMs - 10 * day), ...extra });
dbSeed["booking:inc1"] = bk("inc1", rita, bizA, "booked");
dbSeed["booking:comp1"] = bk("comp1", rita, bizA, "completed", { redeemedAt: iso(nowMs - 9 * day) });
dbSeed["booking:due1"] = bk("due1", promptC, promptB, "redeemed", { redeemedAt: iso(nowMs - 1 * day), postDeadline: iso(nowMs + 1 * day) });
dbSeed["booking:pref1"] = bk("pref1", prefC, prefB, "redeemed", { redeemedAt: iso(nowMs - 1 * day), postDeadline: iso(nowMs + 1 * day) });
dbSeed["booking:es1"] = bk("es1", esC, esB, "redeemed", { redeemedAt: iso(nowMs - 1 * day), postDeadline: iso(nowMs + 1 * day) });
dbSeed["booking:sample1"] = bk("sample1", sampleC, sampleB, "redeemed", { redeemedAt: iso(nowMs - 1 * day), postDeadline: iso(nowMs + 1 * day), sample: true });
// Reminder fixture: invite fired 73h ago, creator already reviewed, business has not.
const firedLongAgo = iso(nowMs - 73 * 3600 * 1000);
dbSeed["booking:rem1"] = bk("rem1", remC, remB, "completed", { redeemedAt: iso(nowMs - 5 * day), reviewPrompt378: { firedAt: firedLongAgo, creator: { noteAt: firedLongAgo, emailAt: firedLongAgo }, business: { noteAt: firedLongAgo, emailAt: firedLongAgo } } });
dbSeed["bizreview:rem1"] = brez("rem1", "rem1", remC, remB, 5, "Reviewed already, no reminder for me.", nowMs - 2 * day, []);
fs.writeFileSync(DB, JSON.stringify(dbSeed));

const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", SIGNL_TEST_ALLOW_BUSINESS: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b378.dev", ADMIN_PASSWORD: "qa-admin-pass-378" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const readDb = () => JSON.parse(fs.readFileSync(DB, "utf8"));
const notesFor = (db, userId, kind) => Object.entries(db).filter(([k, v]) => k.startsWith(`note:${userId}:`) && v && v.kind === kind).map(([, v]) => v);
const mailEvents = (db, userId, kind) => Object.values(db).filter((v) => v && v.type === `${kind}_email_sent` && v.subjectId === userId);
function client() {
  const jar = new Map();
  return async (method, p, body) => {
    const headers = { "Content-Type": "application/json" };
    const c = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (c) headers.Cookie = c;
    const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get("set-cookie");
    if (sc) for (const partStr of sc.split(/,(?=[^;]+=)/)) { const m = partStr.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch (e) { /* html */ }
    return { status: res.status, data, text, headers: res.headers };
  };
}
const login = async (u) => { const c = client(); const r = await c("POST", "/api/auth/login", { email: u.email, password: "pw-" + u.id }); if (r.status !== 200) throw new Error(`login ${u.id} -> ${r.status}`); return c; };

try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const boot = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -378 stamp", boot.headers.get("x-signl-build") === "2026.12.15-398", String(boot.headers.get("x-signl-build")));

  const ritaHtml = await (await fetch(BASE + "/c/rita378")).text();
  check("public profile (server render): section with hand-computed summary 4.7 / 3", ritaHtml.includes("Reviews from businesses") && ritaHtml.includes("4.7") && ritaHtml.includes("3 business reviews") && ritaHtml.includes("Left after completed bookings on Magpie"));
  check("public profile: review cards carry comment, business name, chips", ritaHtml.includes("Posted inside 48 hours and the reel filled our Friday book.") && ritaHtml.includes("Casa Brisa") && ritaHtml.includes("Posted on time"));
  check("public profile: no pull-quote anywhere on the page", !ritaHtml.includes("k356-quote"));
  const ritaPayload = await (await (client())("GET", "/api/c/rita378")).data;
  check("public payload at 3+: reviewSummary matches the records (3, 4.7)", ritaPayload && ritaPayload.profile && ritaPayload.profile.reviewSummary.count === 3 && ritaPayload.profile.reviewSummary.average === 4.7 && ritaPayload.profile.reviews.length === 3);
  const twoPayload = await (await (client())("GET", "/api/c/two378")).data;
  check("public gate: below 3 reviews the payload carries no rating or reviews", twoPayload && twoPayload.profile && twoPayload.profile.reviewSummary.count === 0 && (twoPayload.profile.reviews || []).length === 0);
  const twoHtml = await (await fetch(BASE + "/c/two378")).text();
  check("public gate: below 3 the server page has no reviews section", !twoHtml.includes("Reviews from businesses"));
  const ninaHtml = await (await fetch(BASE + "/c/nina378")).text();
  check("empty state: a creator with 0 reviews renders no section (server)", !ninaHtml.includes("Reviews from businesses") && !ninaHtml.includes("k378-revcard"));
  const pendRes = await (client())("GET", "/api/c/pend378");
  check("pending creator profile still 404s (dark rule untouched)", pendRes.status === 404, String(pendRes.status));

  const ritaClient = await login(rita);
  const bizRes = await ritaClient("GET", `/api/businesses/${bizA.id}`);
  const bizPayload = bizRes.data && bizRes.data.business;
  check("GET /businesses/:id: reviews resolve creator name + handle, newest first", !!bizPayload && bizPayload.reviews.length === 2 && bizPayload.reviews[0].creatorName === "Nina Noreviews" && bizPayload.reviews[0].creatorHandle === "nina378", JSON.stringify(bizPayload && bizPayload.reviews));
  check("GET /businesses/:id: reviewSummary matches the records (2, 4.5)", !!bizPayload && bizPayload.reviewSummary.count === 2 && bizPayload.reviewSummary.average === 4.5);
  const noneRes = await ritaClient("GET", `/api/businesses/${bizNone.id}`);
  check("empty state: a business with 0 reviews carries an empty list + zero summary", !!noneRes.data && noneRes.data.business.reviews.length === 0 && noneRes.data.business.reviewSummary.count === 0);
  const capRes = await ritaClient("GET", `/api/businesses/${bizCap.id}`);
  check("businessReviews caps at 10, newest first", !!capRes.data && capRes.data.business.reviews.length === 10 && capRes.data.business.reviews[0].comment === "Cap review 11." && capRes.data.business.reviews[9].comment === "Cap review 2.", JSON.stringify(capRes.data && capRes.data.business.reviews.map((r) => r.comment)));
  const aggRes = await ritaClient("GET", `/api/businesses/${bizAgg.id}`);
  check("summary aggregates the FULL list: 14 reviews display 10 but count 14, average 3.9 (not the capped 10 / 5.0)", !!aggRes.data && aggRes.data.business.reviews.length === 10 && aggRes.data.business.reviews[0].comment === "Agg review 13." && aggRes.data.business.reviewSummary.count === 14 && aggRes.data.business.reviewSummary.average === 3.9, JSON.stringify(aggRes.data && aggRes.data.business.reviewSummary));
  const brandAggRes = await ritaClient("GET", `/api/national/brands/${bizAgg.id}`);
  check("brand summary aggregates the FULL list too: count 14, average 3.9, display 10", !!brandAggRes.data && brandAggRes.data.brand.reviews.length === 10 && brandAggRes.data.brand.reviewSummary.count === 14 && brandAggRes.data.brand.reviewSummary.average === 3.9, JSON.stringify(brandAggRes.data && brandAggRes.data.brand.reviewSummary));
  const brandRes = await ritaClient("GET", `/api/national/brands/${bizA.id}`);
  check("brandProfileView carries the same reviews + summary", !!brandRes.data && brandRes.data.brand.reviews.length === 2 && brandRes.data.brand.reviewSummary.average === 4.5 && brandRes.data.brand.reviews[0].creatorHandle === "nina378", JSON.stringify(brandRes.data && brandRes.data.brand.reviews));

  part("G. Submit endpoints — guards pinned");
  const bizAClient = await login(bizA);
  const incBiz = await bizAClient("POST", "/api/bookings/inc1/review", { stars: 5, comment: "Too soon" });
  check("incomplete booking cannot be reviewed by the business (409)", incBiz.status === 409, String(incBiz.status));
  const incCr = await ritaClient("POST", "/api/bookings/inc1/review-business", { stars: 5, text: "Too soon" });
  check("incomplete booking cannot be reviewed by the creator (409)", incCr.status === 409, String(incCr.status));
  const okBiz = await bizAClient("POST", "/api/bookings/comp1/review", { stars: 5, comment: "Wonderful visit." });
  check("completed booking: business review lands (201)", okBiz.status === 201, String(okBiz.status));
  const dupBiz = await bizAClient("POST", "/api/bookings/comp1/review", { stars: 4, comment: "Again" });
  check("one review per side per booking: second business POST 409", dupBiz.status === 409, String(dupBiz.status));
  const okCr = await ritaClient("POST", "/api/bookings/comp1/review-business", { stars: 4, text: "Warm welcome." });
  check("completed booking: creator review lands (201)", okCr.status === 201, String(okCr.status));
  const dupCr = await ritaClient("POST", "/api/bookings/comp1/review-business", { stars: 4, text: "Again" });
  check("one review per side per booking: second creator POST 409", dupCr.status === 409, String(dupCr.status));

  part("H. Prompt flow — completion fires exactly one note + one email per side");
  const promptClient = await login(promptC);
  const postRes = await promptClient("POST", "/api/posts", { bookingId: "due1", url: "https://www.instagram.com/p/qa378due1/", caption: "#ad Great visit.", includesDisclosure: true });
  check("post-submit through the real route completes the booking (201)", postRes.status === 201, String(postRes.status) + " " + JSON.stringify(postRes.data).slice(0, 160));
  let db = readDb();
  check("exactly one review_invite note per side", notesFor(db, promptC.id, "review_invite").length === 1 && notesFor(db, promptB.id, "review_invite").length === 1);
  check("exactly one review_invite email per side", mailEvents(db, promptC.id, "review_invite").length === 1 && mailEvents(db, promptB.id, "review_invite").length === 1);
  const noteC = notesFor(db, promptC.id, "review_invite")[0] || {};
  check("the note carries the deep link with the booking id", !!(noteC.data && noteC.data.open === "review:due1" && String(noteC.data.link || "").includes("?open=review&booking=due1")), JSON.stringify(noteC.data));
  check("the booking carries both sides' prompt stamps", !!(db["booking:due1"].reviewPrompt378 && db["booking:due1"].reviewPrompt378.creator.noteAt && db["booking:due1"].reviewPrompt378.business.emailAt));

  const prefClient = await login(prefC);
  const prefRes = await prefClient("POST", "/api/posts", { bookingId: "pref1", url: "https://www.instagram.com/p/qa378pref1/", caption: "#ad Nice.", includesDisclosure: true });
  db = readDb();
  check("prefs: emailReminders off gets the note and no email; the other side still gets both", prefRes.status === 201 && notesFor(db, prefC.id, "review_invite").length === 1 && mailEvents(db, prefC.id, "review_invite").length === 0 && notesFor(db, prefB.id, "review_invite").length === 1 && mailEvents(db, prefB.id, "review_invite").length === 1, String(prefRes.status));

  const esClient = await login(esC);
  const esRes = await esClient("POST", "/api/posts", { bookingId: "es1", url: "https://www.instagram.com/p/qa378es1/", caption: "#ad Muy bien.", includesDisclosure: true });
  db = readDb();
  const esNote = notesFor(db, esC.id, "review_invite")[0] || {};
  check("Spanish parity: a lang=es creator gets the Spanish note", esRes.status === 201 && String(esNote.text || "").includes("¿Cómo fue"), String(esNote.text || "").slice(0, 120));

  const sampleClient = await login(sampleC);
  const sampleRes = await sampleClient("POST", "/api/posts", { bookingId: "sample1", url: "https://www.instagram.com/p/qa378sample/", caption: "#ad Sample.", includesDisclosure: true });
  db = readDb();
  check("sample booking: the post lands but no prompt fires on either side", sampleRes.status === 201 && notesFor(db, sampleC.id, "review_invite").length === 0 && notesFor(db, sampleB.id, "review_invite").length === 0 && !db["booking:sample1"].reviewPrompt378, String(sampleRes.status));

  part("I. Reminder — one per missing side at 72h+, from the sweep");
  const admin = client();
  const adminLogin = await admin("POST", "/api/auth/login", { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  check("admin login for the sweep", adminLogin.status === 200, String(adminLogin.status));
  const sweep1 = await admin("POST", "/api/admin/post-followup/sweep", { now: iso(nowMs) });
  db = readDb();
  check("sweep sends exactly one reminder to the side missing a review (business)", sweep1.status === 200 && notesFor(db, remB.id, "review_reminder").length === 1 && mailEvents(db, remB.id, "review_reminder").length === 1, String(sweep1.status));
  check("the side that already reviewed gets no reminder", notesFor(db, remC.id, "review_reminder").length === 0 && mailEvents(db, remC.id, "review_reminder").length === 0);
  check("fresh invites (under 72h) get no reminder", notesFor(db, promptB.id, "review_reminder").length === 0 && notesFor(db, promptC.id, "review_reminder").length === 0);
  await admin("POST", "/api/admin/post-followup/sweep", { now: iso(nowMs) });
  db = readDb();
  check("a second sweep run sends no second reminder", notesFor(db, remB.id, "review_reminder").length === 1 && mailEvents(db, remB.id, "review_reminder").length === 1);
} finally {
  server.kill();
  await new Promise((r) => setTimeout(r, 600));
}

part("J. Helper idempotency + units (direct, server stopped)");
const childFile = path.join(os.tmpdir(), `signl-verify-b378-child-${Date.now()}.cjs`);
fs.writeFileSync(childFile, `
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = ${JSON.stringify(DB)};
process.env.SIGNL_MAIL_STUB = "1";
process.env.APP_URL = ${JSON.stringify(BASE)};
const fs = require("fs");
(async () => {
  const router = require(${JSON.stringify(path.join(ROOT, "netlify/functions/lib/router.js"))});
  const email = require(${JSON.stringify(path.join(ROOT, "netlify/functions/lib/email.js"))});
  const out = {};
  const count = () => { const db = JSON.parse(fs.readFileSync(process.env.SIGNL_LOCAL_DB, "utf8")); return {
    notesC: Object.values(db).filter((v) => v && v.kind === "review_invite" && v.userId === "qa378-promptc").length,
    notesB: Object.values(db).filter((v) => v && v.kind === "review_invite" && v.userId === "qa378-promptb").length,
    mailC: Object.values(db).filter((v) => v && v.type === "review_invite_email_sent" && v.subjectId === "qa378-promptc").length,
    mailB: Object.values(db).filter((v) => v && v.type === "review_invite_email_sent" && v.subjectId === "qa378-promptb").length,
  }; };
  out.before = count();
  await router.fireReviewPrompt378("due1", "verify_reinvoke");
  await router.fireReviewPrompt378("due1", "verify_reinvoke");
  out.after = count();
  await router.fireReviewPrompt378("inc1", "verify_incomplete");
  const db2 = JSON.parse(fs.readFileSync(process.env.SIGNL_LOCAL_DB, "utf8"));
  out.incStamped = !!db2["booking:inc1"].reviewPrompt378;
  out.incNotes = Object.values(db2).filter((v) => v && v.kind === "review_invite" && (v.userId === "qa378-rita" || v.userId === "qa378-biza") && v.data && v.data.bookingId === "inc1").length;
  const br = await router.businessReviews("qa378-bizcap");
  out.bizCap = { n: br.length, first: br[0] && br[0].comment, firstName: br[0] && br[0].creatorName, firstHandle: br[0] && br[0].creatorHandle };
  const national = require(${JSON.stringify(path.join(ROOT, "netlify/functions/lib/national.js"))});
  const store = require(${JSON.stringify(path.join(ROOT, "netlify/functions/lib/store.js"))});
  let bizLists = 0;
  const origList = store.list.bind(store);
  store.list = async (p) => { if (p === "bizreview:") bizLists += 1; return origList(p); };
  const listsBefore = bizLists;
  const brAgg1 = await national.brandReviews378("qa378-bizagg");
  const listsAfterFirst = bizLists;
  const brAgg2 = await national.brandReviews378("qa378-bizagg");
  out.brandAgg = { n: brAgg1.reviews.length, count: brAgg1.reviewSummary.count, average: brAgg1.reviewSummary.average, first: brAgg1.reviews[0] && brAgg1.reviews[0].comment, firstCallLists: listsAfterFirst - listsBefore, secondCallLists: bizLists - listsAfterFirst, same: JSON.stringify(brAgg1) === JSON.stringify(brAgg2) };
  out.noBuilder = !("reviewEmailHtml378" in email);
  const bk378 = { id: "due1", creatorName: "Rita Reviews", businessName: "Casa Brisa" };
  const cpB = router.reviewPromptCopy378(bk378, "business", false, "en");
  const cpC = router.reviewPromptCopy378(bk378, "creator", false, "en");
  const cpEs = router.reviewPromptCopy378(bk378, "creator", false, "es");
  const allCopy = JSON.stringify([cpB, cpC, cpEs]);
  out.copy = { bizCta: cpB.design.cta.href, creCta: cpC.design.cta.href, bizLabel: cpB.design.cta.label, creLabel: cpC.design.cta.label,
    mailLink: cpB.mailText.includes("?open=review&booking=due1"), hero: cpB.design.hero, esSubject: cpEs.subject, emdash: allCopy.includes("\\u2014"),
    momentum: cpC.note.includes("+10 Momentum") };
  console.log(JSON.stringify(out));
})().catch((e) => { console.error(e); process.exit(2); });
`);
let childOut = null;
try {
  const raw = execFileSync("node", [childFile], { cwd: ROOT, env: { ...process.env }, encoding: "utf8", timeout: 120000 });
  childOut = JSON.parse(raw.trim().split("\n").pop());
} catch (e) { check("child helper run executes", false, String(e).slice(0, 200)); }
if (childOut) {
  check("re-invoking the helper on a completed booking fires nothing more", JSON.stringify(childOut.before) === JSON.stringify(childOut.after) && childOut.after.notesC === 1 && childOut.after.mailB === 1, JSON.stringify(childOut));
  check("helper on an incomplete booking fires nothing and stamps nothing", childOut.incStamped === false && childOut.incNotes === 0);
  check("businessReviews unit: FULL list returned (12), newest first, name + handle resolved", childOut.bizCap.n === 12 && childOut.bizCap.first === "Cap review 11." && childOut.bizCap.firstName === "Cap Creator 11" && childOut.bizCap.firstHandle === "cap11378", JSON.stringify(childOut.bizCap));
  check("brandReviews378 unit: full-set summary (14, 3.9) with display capped at 10, and the second call served from memo (no second bizreview: list)", childOut.brandAgg.n === 10 && childOut.brandAgg.count === 14 && childOut.brandAgg.average === 3.9 && childOut.brandAgg.first === "Agg review 13." && childOut.brandAgg.firstCallLists === 1 && childOut.brandAgg.secondCallLists === 0 && childOut.brandAgg.same, JSON.stringify(childOut.brandAgg));
  check("no new email builder is exported from email.js (restyle parked)", childOut.noBuilder === true);
  check("copy unit: design CTAs + text part carry the deep link, hero is the review photo, ES subject, +10 Momentum, no em dash", childOut.copy.bizCta.includes("?open=review&booking=due1") && childOut.copy.creCta.includes("?open=review&booking=due1") && childOut.copy.mailLink && childOut.copy.hero.includes("honest-review-restaurant-phone.jpg") && childOut.copy.bizLabel === "Review Rita" && childOut.copy.creLabel === "Review Casa Brisa" && childOut.copy.esSubject.startsWith("¿Cómo fue") && childOut.copy.momentum && !childOut.copy.emdash, JSON.stringify(childOut.copy));
}
try { fs.unlinkSync(childFile); } catch (e) { /* already gone */ }
try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }

console.log(`\nverify-build378: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
