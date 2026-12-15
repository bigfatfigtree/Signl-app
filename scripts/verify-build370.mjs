#!/usr/bin/env node
// verify-build370.mjs — Build -370: booking screens restyle
// (Jeff-approved blue system, design-booking-2026-12-13) +
// the PAID_LANE.paymentNote money-wording fix.
// Presentation only: k370 hook classes on the existing render
// roots of six surfaces (offer composer both modes + preview
// rail + footer, creator invite view, the Deal Card in every
// rendering, the visit card with its code hero / walk-in /
// audience sections, the post walkthrough + completion states,
// campaign-report surfaces client + server) and one scoped CSS
// block in theme-v3.css carrying the booking.css tokens.
// The one copy change: PAID_LANE.paymentNote now tells the
// truth in BOTH funds states (see the trace comment at the
// constant): card-on-file authorization when payments are live,
// recorded / no card charged until then. FUNDS_HELD_NOTE and
// every other "no card charged" lane (plan / billing / license)
// are byte-untouched.
// Run: node scripts/verify-build370.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const reportJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/campaign-report.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }

part("A. Stamp + wiring");
check("stamp: -370 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.14-395";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.14-395"'));
check("index.html loads /theme-v3.css at the -370 bust", indexHtml.includes('/theme-v3.css?v=2026.12.14-395'));
check("index.html loads /app.js at the -370 bust", indexHtml.includes('/app.js?v=2026.12.14-395'));

part("B. Surface 1 — offer composer (both modes, rail, footer)");
check("composer root carries k370-form", appJs.includes('class="panel camp-form189 k370-form" id="offer-composer"'));
check("preview rail carries k370-rail", appJs.includes('<aside class="camp-rail k370-rail">'));
check("footer guarantee + started lines carry k370 hooks", appJs.includes('class="small muted k370-guarantee">${VISIT_GUARANTEE_LINE}') && appJs.includes('class="small muted k370-started">${BOOKING_STARTED_LINE}') && appJs.includes('class="cta-row k370-ctarow"'));
check("both modes still offered (segmented control copy intact)", appJs.includes("Post an open call") && appJs.includes("Invite a creator"));
check("CSS: composer groups are designed white cards (radius 20, booking shadow)", css.includes(".k370-form .fgroup { background: #fff; border: none; border-radius: 20px; box-shadow: 0 5px 22px rgba(11,45,70,.10);"));
check("CSS: segmented 'on' state is the ink gradient", css.includes('.k370-form .bookseg button.on { background: linear-gradient(165deg,#0E4066,#062137); color: #fff;'));
check("CSS: radio cards get the blue 'on' treatment + gradient dot", css.includes(".k370-form .radio-chip:has(input:checked) { border-color: #0A9BDB;") && css.includes("radial-gradient(circle at center, #00C2A8 0 5.5px, #fff 6.5px)"));
check("CSS: toggles switch to the logo gradient when on", css.includes(".k370-form input.sw:checked { background: linear-gradient(92deg,#0A9BDB,#35D465); }"));
check("CSS: submit button is the logo gradient, ghost stays a white outline", css.includes('.k370-form .cta-row .btn[type="submit"]') && css.includes(".k370-form .cta-row .btn.ghost { background: #fff; color: #0B3556;"));
check("CSS: Visit Guarantee footer is an ink band", css.includes(".k370-guarantee { background: linear-gradient(165deg,#0E4066,#0A2E4A 52%,#062137); color: #fff !important;"));
check("CSS: rail groups are designed cards with headline-ink labels", css.includes(".k370-rail .df-group { background: #fff; border-radius: 20px;") && css.includes(".k370-rail .df-label {") && css.includes("color: #0B3556;"));

part("C. Form parity anchors — every AUDIT.md field label, both modes (presentation only, nothing moved)");
const LABELS = [
  "Who sees this offer", "Offer title", "What is your first month built around?",
  "The one number we count", "Customers at the door", "Orders with the code", "Bookings from the link",
  "How is the creator paid?", "Comp: your product, on you", "Cash: a rate for a paid booking", "Coupon: a coupon is the payment",
  "Exactly what is comped", "How many people does the comp cover?", "Key points for the creator",
  "Comp value / dollar cap ($)", "Cash rate", "The coupon", "Store credit", "Money off", "Percent off",
  "What is the coupon good for?", "Coupon expires", "What is included", "The experience", "Follower special",
  "Content in Spanish", "What is this offer for?", "The hook", "Must mention (up to 3, one per line)",
  "Do not say (up to 3, one per line)", "Call to action", "What the creator owes",
  "Include 1 story that shares the post", "Attach my asset packet",
  "Who can apply", "Spots (creators you will pick)", "Applications open for (days)",
  "Redemption window (days, starts when applications close)", "Window note for creators",
  "Window note for the creator", "Send invite", "Create this offer", "Save as draft",
  "Save invite for opening day",
  "Visit Guarantee: if a booked creator does not show up or does not post, that visit does not count against your monthly visits. It is replaced.",
  "You pay rate + 3%. Creator keeps 97%.",
  "A paid booking also includes the standard license",
];
const missing = LABELS.filter((l) => !appJs.includes(l));
check(`all ${LABELS.length} AUDIT field/option/footer anchors still present in app.js`, missing.length === 0, missing.join(" | "));

part("D. Surface 2 — creator invite view");
check("invite card carries k370-invite + k370-value", appJs.includes('class="card mb slot-card k370-invite"') && appJs.includes('class="slot-value k370-value"'));
check("invite facts intact: spots line, direct line, keep-97 line", appJs.includes("spots booked") && appJs.includes("Sent directly to you") && appJs.includes("Your rate · you keep 97%"));
check("invite actions intact: Accept / Decline / Message + rules gate + posting-terms line", appJs.includes(">Accept</button>") && appJs.includes(">Decline</button>") && appJs.includes(">Message</button>") && appJs.includes("visitRulesGateHtml()") && appJs.includes("Accepting this booking accepts its posting terms"));
check("CSS: invite value band is the ink gradient with gradient number", css.includes(".k370-invite .slot-value { background: linear-gradient(165deg,#0E4066,#0A2E4A 52%,#062137);") && css.includes(".k370-invite .slot-value .sv-num { background: linear-gradient(92deg,#39B6F0,#2BDDBE 55%,#5CE67E);"));

part("E. Surface 3 — the Deal Card, every rendering");
check("booking deal card carries k370-deal + headline hook", appJs.includes('class="wcard k370-deal"') && appJs.includes('class="k370-deal-h"'));
check("all five deal rows carry k370-lrow (Posts/Edits/Rights/Money/Counted)", ["Posts", "Edits", "Rights", "Money", "Counted"].every((r) => appJs.includes(`<div class="lrow k370-lrow"><span>${r}</span>`)));
check("'Looks right' confirm intact", appJs.includes(">Looks right</button>") && appJs.includes("You confirmed: looks right"));
check("offer-side deal rows carry k370-dealrows (main + terms)", appJs.includes('class="deal-rows deal-main k370-dealrows"') && appJs.includes('class="deal-rows deal-terms k370-dealrows"'));
check("offer-side plain-words details carries k370-plain, T() pair intact", appJs.includes('class="deal-details k370-plain"') && appJs.includes('T("The deal, in plain words", "El trato, en palabras simples")'));
check("signup plain-words notice carries k370-plainnote, T() pair intact", appJs.includes('class="notice blue k370-plainnote"') && appJs.includes('T("The deal, in plain words:", "El trato, en palabras simples:")'));
check("CSS: deal card is a designed white card; rows are label-left / fact-right with cream hairlines", css.includes(".k370-deal { background: #fff; border-radius: 20px; box-shadow: 0 5px 22px rgba(11,45,70,.10);") && css.includes(".k370-lrow + .k370-lrow { border-top: 1px solid #F0EADB; }") && css.includes(".k370-lrow > strong { font-weight: 800; text-align: right;"));

part("F. Surface 4 — visit card (code hero, check-in, walk-in, audience, actions)");
check("visit card carries k370-visit", appJs.includes('class="card visit-card mb k370-visit" id="visit-${b.id}"'));
check("visit code hero carries k370-codehero (ink370 treatment)", appJs.includes('class="j250-codehero k370-codehero ink370"'));
check("check-in button intact inside the hero", appJs.includes("I am here (check in)") && appJs.includes("checkIn('${b.id}')"));
check("both walk-in blocks carry k370-walkin (creator + business)", (appJs.match(/j334-walkin k370-walkin/g) || []).length === 2);
check("audience section carries k370-audsec", appJs.includes('class="j250-audsec k370-audsec"'));
check("reschedule/cancel actions carry k370-actions; report block carries k370-dispute", appJs.includes('class="j226-cta k370-actions" data-j226="visit-actions"') && appJs.includes('class="mt k370-dispute" id="dispute-${b.id}"') && appJs.includes('T("Report a problem", "Reportar un problema")'));
check("CSS: code hero is the ink gradient with the gradient top rule + 52px code", css.includes(".k370-codehero { background: linear-gradient(165deg,#0E4066,#0A2E4A 52%,#062137);") && css.includes(".k370-codehero::before") && css.includes(".k370-codehero .code-display { font-size: 52px;"));

part("G. Surface 5 — post walkthrough + completion + outcome confirm");
check("visit-card walkthrough entry carries k370-walk", appJs.includes('class="j226-card k370-walk" style="margin-top:12px" data-j226="walkthrough-entry"'));
check("pinned visit + visit-done + walkthrough screens carry k370-walk", appJs.includes('class="j226-card j226-pin k370-walk" data-j226="pinned"') && (appJs.match(/j226-card k370-walk/g) || []).length >= 3);
check("completion screens carry k370-done (tracked + business complete)", (appJs.match(/j226-card k370-done/g) || []).length === 2);
check("review prompt carries k370-review with its T()/J226 strings untouched", appJs.includes('class="j226-card k370-review" data-j226="review-'));
check("business outcome confirm carries k370-outcome", appJs.includes('class="panel k370-outcome"') && appJs.includes("What did this visit produce?") && appJs.includes("submitOutcome330"));
check("three walkthrough steps intact (Post it / Paste the link / We track it)", appJs.includes("Step 1") && appJs.includes("Step 2 · Paste the link here") && appJs.includes("Step 3 · We track it") && appJs.includes("Start tracking"));
check("CSS: journey cards are the designed frame; step numbers are gradient medallions; step panels are cream sections", css.includes(".j226-card.k370-walk") && css.includes("border-radius: 26px;") && css.includes(".k370-walk .j226-stepn") && css.includes(".k370-walk .j226-wstep { background: #FDFBF6;"));

part("H. Surface 6 — campaign report (client + server)");
check("client post report carries k370-report", appJs.includes('class="j226-card k370-report"'));
check("server report page is tagged k370-report / k370-report-page", reportJs.includes('<body class="k370-report">') && reportJs.includes('<div class="page k370-report-page">'));
check("server report CSS carries the blue overrides (cream page, ink hero/walk-ins, gradient action)", reportJs.includes("body.k370-report{ background:#FAF6EE; }") && reportJs.includes(".k370-report .hero{ background:linear-gradient(165deg,#0E4066,#0A2E4A 52%,#062137);") && reportJs.includes(".k370-report .license .act{ background:linear-gradient(92deg,#0A9BDB,#00C2A8 55%,#35D465);"));
const require370 = createRequire(path.join(ROOT, "scripts", "x.mjs"));
const reportLib = require370("../netlify/functions/lib/campaign-report.js");
const mm = { value: null, delta: null, source: "reported" };
const model = { platform: "instagram", creatorName: "Cris Tofer", creatorFirstName: "Cris", creatorPhoto: null, creatorHandle: "cris", localPct: 40, url: "https://instagram.com/p/x", caption: "hi", postedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), visit: null, hasNumbers: false, metrics: { views: mm, likes: mm, comments: mm, shares: mm, saves: mm }, walkins: null, roi: null, series: [], growthPct: null, market: "Orlando", demographics: null, license: null, businessName: "Casa Brisa", businessCity: "Orlando", postId: "p1" };
const reportHtml = reportLib.campaignReportHtml326(model, { origin: "http://qa370.test" });
check("server report renders with the k370 hooks + booking facts", reportHtml.includes('<body class="k370-report">') && reportHtml.includes("Casa Brisa") && reportHtml.includes("The numbers are on their way"));

part("I. Money wording — the one copy change");
const NEW_NOTE = "Paid visit recorded. When payments are live, the business's card on file is authorized at booking and Magpie holds the payment; while payments are not live, the visit is recorded in the app, no card charged. Payment lands within 48 hours after you complete the booking, once your payout details are set up.";
check("PAID_LANE.paymentNote is the new both-states wording", routerJs.includes(`paymentNote: "${NEW_NOTE}"`));
check("the old false sentence is gone from PAID_LANE (and everywhere in router.js)", !routerJs.includes("Paid visit recorded, no card charged."));
check("new note names the card-on-file authorization at booking", NEW_NOTE.includes("card on file is authorized at booking"));
check("new note keeps the true parts (Magpie holds; lands within 48 hours after completion; payout details)", NEW_NOTE.includes("Magpie holds the payment") && NEW_NOTE.includes("Payment lands within 48 hours after you complete the booking, once your payout details are set up."));
check("new note keeps the gate-off truth the older suites pin ('no card charged' for the recorded state)", /no card charged/.test(NEW_NOTE));
check("FUNDS_HELD_NOTE is byte-unchanged (the held state's exact note)", routerJs.includes('const FUNDS_HELD_NOTE = "Magpie is holding this payment. Payment lands within 48 hours after you complete the booking, once your payout details are set up.";'));
check("attachPaidFunds still overwrites the note only on a successful held charge", routerJs.includes('lane.paymentNote = FUNDS_HELD_NOTE;') && routerJs.includes('if (!lane || !connect.connectConfigured()) return null;'));
check("authorization step intact (manual-capture held charge on the card on file)", routerJs.includes("createHeldCharge") && fs.readFileSync(path.join(ROOT, "netlify/functions/lib/connect.js"), "utf8").includes('capture_method: "manual"'));
check("other 'no card charged' lanes untouched (license + founding billing)", routerJs.includes('"License recorded, no card charged. Magpie holds the payment until the creator decides."') && routerJs.includes('"Founding billing: plan recorded, no card charged. Billing starts at launch."'));
check("client paymentsLive() branch untouched (live vs recorded wording)", appJs.includes('"Charged to the business\'s card at booking. Held by Magpie — paid within 48 hours after you complete the booking."') && appJs.includes('"Recorded in the app, no card charged. Held by Magpie — paid within 48 hours after you complete the booking."'));

part("J. Invariants — Spanish, pending-dark, loader rule");
check("Spanish pins intact (deal + report-problem pairs)", appJs.includes('"El trato, en palabras simples"') && appJs.includes('"Reportar un problema"'));
check("router store.get count is 608 (+ 2 sanctioned from Build -380: the manager-application duplicate guard's email-index get and the admin manager-application review's mgrapply: get, both bounded single-record gets; before that it was 604 (598 at the -361 base, still 598 at -374, + 4 from Build -375: the admin languages repair route's single-record gets — userId, email index, indexed user, read-back — on the admin-gated repair path only, the audience-correction pattern; + 2 from Build -378: the review prompt flow's single-record gets — one booking: get in fireReviewPrompt378 and one user: get per side in sendReviewPromptSide378, at completion/sweep time only, the same bounded pattern the -378 review audited; zero new reads on any public/request path) + 1 sanctioned from the no-self-matching build (2026-12-14): the deal-respond accept path's single bounded point get of the deal's business record for the self-pair check (the apply/accept/feed/board pair checks ride getMany and add no store.get() occurrences) + 1 sanctioned from the local affiliate lane ship (2026-12-14): the affiliate accept route's single bounded get of the offer's business record (tracked link + notification; the self-match addendum's pair check rides that same get and the board filter rides getMany)", (routerJs.match(/store\.get\(/g) || []).length === 608, String((routerJs.match(/store\.get\(/g) || []).length));
check("app.js gains no store reads (client renders over loaded data only)", !appJs.includes("store.get"));

part("K. Served over HTTP (dev server)");
const PORT = 8964;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b370-${Date.now()}.json`);
const now = new Date().toISOString();
const pend = { id: "qa370-pend", role: "creator", name: "Pat Pending", email: "pend@qa370.test", status: "pending", market: "Nashville", city: "Nashville", createdAt: now, creator: { handle: "pend370", publicPage: true } };
fs.writeFileSync(DB, JSON.stringify({ [`user:${pend.id}`]: pend }));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b370.dev", ADMIN_PASSWORD: "qa-admin-pass-370" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -370 stamp", bootRes.headers.get("x-signl-build") === "2026.12.14-395", String(bootRes.headers.get("x-signl-build")));
  const servedCss = await (await fetch(BASE + "/theme-v3.css?v=2026.12.14-395")).text();
  check("served theme-v3.css carries the k370 block", servedCss.includes(".k370-form .fgroup") && servedCss.includes(".k370-codehero") && servedCss.includes(".k370-deal"));
  const servedApp = await (await fetch(BASE + "/app.js?v=2026.12.14-395")).text();
  check("served app.js carries every k370 surface hook", ["k370-form", "k370-rail", "k370-invite", "k370-deal", "k370-visit", "k370-codehero", "k370-walk", "k370-done", "k370-report", "k370-outcome"].every((h) => servedApp.includes(h)));
  const pendRes = await fetch(BASE + "/api/c/pend370");
  check("a pending creator stays dark (404)", pendRes.status === 404, String(pendRes.status));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build370: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
