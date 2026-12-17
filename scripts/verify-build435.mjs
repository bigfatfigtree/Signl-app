// Build -435 verification: Jeff's custom price terms control.
// From a business's record in Admin, Jeff can set custom price
// terms on any business account: free (full or for a period),
// a percent off the plan price, a fixed dollar amount off, or
// a flat monthly rate, including stepped chains, each period
// with the start and end he picks (now / at launch / a date,
// plus a month offset; ending after N months, on a date, or
// with no end date). The stored structure prices the month in
// planChargeFor and generates the plain-words lines the
// business sees on its own side.
// Mission Hotels is the first record: launch Wed Jan 20, 2027,
// month 1 free, then $49/month for 3 months, then $99/month
// with no end date.
// Amendment (Jeff, 2026-12-17): launch-anchored terms anchor
// to the MARKET's launch date, not a date typed per record.
// Moving the market date +14 days moves every period boundary
// and charge month exactly 14 days; fixed-date periods do not
// move. And the terms get their own nav home on the business
// side (Your terms), with the Wallet keeping a one-line
// summary plus the link.
// Run: node scripts/verify-build435.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 8965;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "<MASKED_SECRET_001>";
const DB = path.join(os.tmpdir(), `signl-verify-435-${Date.now()}.json`);

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}

function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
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
    return { status: res.status, data };
  };
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE + "/api/bootstrap");
      if (res.ok) return true;
    } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: path.join(path.dirname(new URL(import.meta.url).pathname), ".."),
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

const MISSION_TERMS = {
  launchDate: "2027-01-20",
  note: "",
  periods: [
    { kind: "free", value: null, startType: "launch", startDate: null, startOffsetMonths: 0, endType: "months", months: 1, endDate: null },
    { kind: "flat", value: 49, startType: "launch", startDate: null, startOffsetMonths: 1, endType: "months", months: 3, endDate: null },
    { kind: "flat", value: 99, startType: "launch", startDate: null, startOffsetMonths: 4, endType: "indefinite", months: null, endDate: null },
  ],
};
const MISSION_LINES = [
  "Free from January 20, 2027 through February 19, 2027.",
  "Then $49 a month from February 20, 2027 through May 19, 2027.",
  "Then $99 a month from May 20, 2027, with no end date set.",
];

try {
  // Static wiring: the terms view renders on the surfaces a
  // business actually opens (Wallet plan tab + founding Home),
  // and the admin editor exists on the Review row.
  const appJs = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "public", "app.js"), "utf8");
  check("Wallet plan tab renders customTermsView", appJs.includes("ctView189") && appJs.includes("ctView189.lines.map"));
  check("founding Home shows the current rate, no terms card (Jeff reversal)", appJs.includes("Your rate") && !appJs.includes("customTermsCardHtml"));
  check("admin Review row carries the terms editor", appJs.includes("customTermsEditorHtml") && appJs.includes("saveCustomTerms"));
  check("plan picker hides while custom terms are in place", appJs.includes('ctView189 ? "" : `<div class="plan-cards">'));
  check("No business Discounts nav, page, or panel (Jeff reversal)", !appJs.includes("YourTerms") && !appJs.includes("renderYourTermsTab") && !appJs.includes("See your discounts") && !appJs.includes("customTermsCardHtml"));
  check("Wallet plan panel carries the chain as ordinary billing lines", appJs.includes("ctView189.lines.map") && !appJs.includes("The full chain lives on its own page"));
  check("admin market card carries the launch date control", appJs.includes("saveMarketLaunchDate") && appJs.includes("/admin/markets/launch-date"));
  check("terms editor names the market launch anchor", appJs.includes("Market launch date") && appJs.includes("At market launch"));

  check("dev server comes up", await waitForServer());

  const admin = client();
  const adminLogin = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin login 200", adminLogin.status === 200, String(adminLogin.status));

  // Mission Hotels signs up the way Kristen will: a business
  // registration (Nashville, plan Self-Service).
  const mh = client();
  const mhReg = await mh("POST", "/api/auth/register", {
    role: "business", name: "Kristen Cowley", businessName: "Mission Hotels", email: "kristenc@anchorrentals.net",
    password: "<MASKED_SECRET_003>", market: "Nashville", city: "Nashville", category: "Other", planId: "self-service",
    signupSource: "mission-hotels", agreedTerms: true, agreedPostCompliance: true,
  });
  check("Mission Hotels registers (201)", mhReg.status === 201, JSON.stringify(mhReg.data).slice(0, 200));
  const mhId = mhReg.data.user.id;

  // No terms yet: the business payload carries no terms view.
  const meBefore = await mh("GET", "/api/auth/me");
  check("no terms view before terms are set", !(meBefore.data.user.business.customTermsView), JSON.stringify(meBefore.data.user.business.customTermsView || null));

  // A non-admin cannot set terms.
  const forbidden = await mh("POST", "/api/admin/custom-terms", { userId: mhId, terms: MISSION_TERMS });
  check("business cannot set its own terms (401/403)", forbidden.status === 401 || forbidden.status === 403, String(forbidden.status));

  // Admin sets the Mission chain.
  const set = await admin("POST", "/api/admin/custom-terms", { userId: mhId, terms: MISSION_TERMS });
  check("admin sets Mission terms (200)", set.status === 200, JSON.stringify(set.data).slice(0, 240));
  const lines = set.data.business && set.data.business.customTermsView ? set.data.business.customTermsView.lines : [];
  check("Mission lines are exact", JSON.stringify(lines) === JSON.stringify(MISSION_LINES), JSON.stringify(lines));

  // The business sees the same lines on its own side.
  const meAfter = await mh("GET", "/api/auth/me");
  const bizLines = meAfter.data.user.business.customTermsView ? meAfter.data.user.business.customTermsView.lines : [];
  check("business payload carries the same lines", JSON.stringify(bizLines) === JSON.stringify(MISSION_LINES), JSON.stringify(bizLines));

  // The recorded charge follows the chain, month by month.
  const chargeLine = async (month) => {
    const r = await mh("GET", `/api/me/receipt-export?month=${month}`);
    return r.data.export && r.data.export.credit ? r.data.export.credit : null;
  };
  const jan = await chargeLine("2027-01");
  check("Jan 2027 (launch month) charges $0 under the free period", !!jan && jan.state === "custom" && /\$0(\.00)?\b/.test(jan.line), jan ? jan.line : "no export");
  const feb = await chargeLine("2027-02");
  check("Feb 2027 charges $49", !!feb && feb.state === "custom" && /\$49(\.00)?\b/.test(feb.line), feb ? feb.line : "no export");
  const apr = await chargeLine("2027-04");
  check("Apr 2027 still charges $49 (third $49 month is May's span, Apr is inside)", !!apr && /\$49(\.00)?\b/.test(apr.line), apr ? apr.line : "no export");
  const may = await chargeLine("2027-05");
  check("May 2027 charges $99 (the $99 rate holds the month's last day)", !!may && /\$99(\.00)?\b/.test(may.line), may ? may.line : "no export");
  const sep = await chargeLine("2027-09");
  check("Sep 2027 charges $99 (indefinite)", !!sep && /\$99(\.00)?\b/.test(sep.line), sep ? sep.line : "no export");

  // Amendment: the chain anchors to the MARKET's launch date.
  // The first save above carried Jan 20 as the market date.
  // Re-setting the same chain with NO launch date in the
  // payload still lands on the exact lines, because the server
  // reads the market's date, not a date typed on the record.
  const ANCHORED_TERMS = { launchDate: null, note: "", periods: MISSION_TERMS.periods };
  const anchored = await admin("POST", "/api/admin/custom-terms", { userId: mhId, terms: ANCHORED_TERMS });
  check("launch-anchored terms set without a typed date (200)", anchored.status === 200, JSON.stringify(anchored.data).slice(0, 200));
  const anchoredLines = anchored.data.business && anchored.data.business.customTermsView ? anchored.data.business.customTermsView.lines : [];
  check("anchored lines still exact (derived from the market date)", JSON.stringify(anchoredLines) === JSON.stringify(MISSION_LINES), JSON.stringify(anchoredLines));

  // A business cannot move a market launch date; bad shapes
  // and unknown markets are refused.
  const mhForbidden = await mh("POST", "/api/admin/markets/launch-date", { market: "Nashville", launchDate: "2027-02-03" });
  check("business cannot set a market launch date (401/403)", mhForbidden.status === 401 || mhForbidden.status === 403, String(mhForbidden.status));
  const badMarketDate = await admin("POST", "/api/admin/markets/launch-date", { market: "Nashville", launchDate: "2027-13-40" });
  check("impossible market launch date refused (400)", badMarketDate.status === 400, String(badMarketDate.status));
  const badMarket = await admin("POST", "/api/admin/markets/launch-date", { market: "Nowhereville", launchDate: "2027-02-03" });
  check("unknown market refused (400)", badMarket.status === 400, String(badMarket.status));

  // Move Nashville's launch +14 days (Jan 20 -> Feb 3): every
  // period boundary and the billing clock move exactly 14 days.
  const moved = await admin("POST", "/api/admin/markets/launch-date", { market: "Nashville", launchDate: "2027-02-03" });
  check("market launch date moves (200)", moved.status === 200, JSON.stringify(moved.data).slice(0, 200));
  check("the move restamped the anchored record", moved.data.updatedBusinesses >= 1, JSON.stringify(moved.data));
  const SHIFTED_LINES = [
    "Free from February 3, 2027 through March 5, 2027.",
    "Then $49 a month from March 6, 2027 through June 2, 2027.",
    "Then $99 a month from June 3, 2027, with no end date set.",
  ];
  const meShifted = await mh("GET", "/api/auth/me");
  const shiftedView = meShifted.data.user.business.customTermsView || {};
  check("shifted lines move exactly 14 days", JSON.stringify(shiftedView.lines) === JSON.stringify(SHIFTED_LINES), JSON.stringify(shiftedView.lines));
  const st = shiftedView.steps || [];
  check("shifted step spans move exactly 14 days", st.length === 3 && st[0].start === "2027-02-03" && st[0].end === "2027-03-05" && st[1].start === "2027-03-06" && st[1].end === "2027-06-02" && st[2].start === "2027-06-03" && st[2].end === null, JSON.stringify(st));
  check("view flags the chain as launch-anchored", shiftedView.launchAnchored === true, String(shiftedView.launchAnchored));
  const febShift = await chargeLine("2027-02");
  check("Feb 2027 now charges $0 (the free month moved over it)", !!febShift && /\$0(\.00)?\b/.test(febShift.line), febShift ? febShift.line : "no export");
  const mayShift = await chargeLine("2027-05");
  check("May 2027 now charges $49 (the $99 step moved past it)", !!mayShift && /\$49(\.00)?\b/.test(mayShift.line), mayShift ? mayShift.line : "no export");
  const sepShift = await chargeLine("2027-09");
  check("Sep 2027 still charges $99 after the move", !!sepShift && /\$99(\.00)?\b/.test(sepShift.line), sepShift ? sepShift.line : "no export");

  // Restore Jan 20: everything moves back.
  const restored = await admin("POST", "/api/admin/markets/launch-date", { market: "Nashville", launchDate: "2027-01-20" });
  check("market launch date restored (200)", restored.status === 200, String(restored.status));
  const meRestored = await mh("GET", "/api/auth/me");
  const restoredLines = meRestored.data.user.business.customTermsView ? meRestored.data.user.business.customTermsView.lines : [];
  check("restored lines are the original chain", JSON.stringify(restoredLines) === JSON.stringify(MISSION_LINES), JSON.stringify(restoredLines));
  const febBack = await chargeLine("2027-02");
  check("Feb 2027 charges $49 again after the restore", !!febBack && /\$49(\.00)?\b/.test(febBack.line), febBack ? febBack.line : "no export");

  // Fixed-date periods stay available and do NOT follow the
  // market launch date.
  const FIXED_TERMS = { launchDate: null, note: "", periods: [{ kind: "flat", value: 79, startType: "date", startDate: "2027-03-01", startOffsetMonths: 0, endType: "months", months: 2, endDate: null }] };
  const FIXED_LINE = "$79 a month from March 1, 2027 through April 30, 2027.";
  const fixedSet = await admin("POST", "/api/admin/custom-terms", { userId: mhId, terms: FIXED_TERMS });
  check("fixed-date terms set (200)", fixedSet.status === 200, JSON.stringify(fixedSet.data).slice(0, 200));
  const fixedLines = fixedSet.data.business && fixedSet.data.business.customTermsView ? fixedSet.data.business.customTermsView.lines : [];
  check("fixed-date line is exact", JSON.stringify(fixedLines) === JSON.stringify([FIXED_LINE]), JSON.stringify(fixedLines));
  await admin("POST", "/api/admin/markets/launch-date", { market: "Nashville", launchDate: "2027-02-03" });
  const meFixed = await mh("GET", "/api/auth/me");
  const fixedLinesAfter = meFixed.data.user.business.customTermsView ? meFixed.data.user.business.customTermsView.lines : [];
  check("fixed-date line does not move with the market date", JSON.stringify(fixedLinesAfter) === JSON.stringify([FIXED_LINE]), JSON.stringify(fixedLinesAfter));
  await admin("POST", "/api/admin/markets/launch-date", { market: "Nashville", launchDate: "2027-01-20" });
  const backToMission = await admin("POST", "/api/admin/custom-terms", { userId: mhId, terms: MISSION_TERMS });
  check("Mission chain restored after the fixed-date check", backToMission.status === 200, String(backToMission.status));

  // The other levers: percent off and amount off price off the
  // plan, and a full-free period prices at 0.
  const two = client();
  const twoReg = await two("POST", "/api/auth/register", {
    role: "business", name: "Second Owner", businessName: "Second Stack", email: "secondstack@fixtures.dev",
    password: "<MASKED_SECRET_003>", market: "Richmond", city: "Richmond", category: "Restaurant", planId: "growth",
    agreedTerms: true, agreedPostCompliance: true,
  });
  const twoId = twoReg.data.user.id;
  const pct = await admin("POST", "/api/admin/custom-terms", {
    userId: twoId,
    terms: { launchDate: null, note: "", periods: [{ kind: "percent", value: 25, startType: "now", startDate: null, startOffsetMonths: 0, endType: "indefinite", months: null, endDate: null }] },
  });
  check("percent terms set (200)", pct.status === 200, JSON.stringify(pct.data).slice(0, 200));
  const pctLine = pct.data.business.customTermsView.lines[0] || "";
  check("percent line reads in plain words", /25% off your plan price from .* with no end date set\./.test(pctLine), pctLine);
  const nowKey = new Date().toISOString().slice(0, 7);
  const twoExport = await two("GET", `/api/me/receipt-export?month=${nowKey}`);
  const twoCredit = twoExport.data.export ? twoExport.data.export.credit : null;
  check("25% off Growth ($349) charges $261.75 this month", !!twoCredit && twoCredit.state === "custom" && /\$261\.75\b/.test(twoCredit.line), twoCredit ? twoCredit.line : "no export");

  const amt = await admin("POST", "/api/admin/custom-terms", {
    userId: twoId,
    terms: { launchDate: null, note: "", periods: [{ kind: "amount", value: 50, startType: "now", startDate: null, startOffsetMonths: 0, endType: "months", months: 2, endDate: null }] },
  });
  check("amount terms set (200)", amt.status === 200, JSON.stringify(amt.data).slice(0, 200));
  const twoExport2 = await two("GET", `/api/me/receipt-export?month=${nowKey}`);
  const twoCredit2 = twoExport2.data.export ? twoExport2.data.export.credit : null;
  check("$50 off Growth charges $299 this month", !!twoCredit2 && /\$299(\.00)?\b/.test(twoCredit2.line), twoCredit2 ? twoCredit2.line : "no export");

  const free = await admin("POST", "/api/admin/custom-terms", {
    userId: twoId,
    terms: { launchDate: null, note: "", periods: [{ kind: "free", value: null, startType: "now", startDate: null, startOffsetMonths: 0, endType: "indefinite", months: null, endDate: null }] },
  });
  check("full-free terms set (200)", free.status === 200, JSON.stringify(free.data).slice(0, 200));
  const twoExport3 = await two("GET", `/api/me/receipt-export?month=${nowKey}`);
  const twoCredit3 = twoExport3.data.export ? twoExport3.data.export.credit : null;
  check("full-free charges $0 this month", !!twoCredit3 && /\$0(\.00)?\b/.test(twoCredit3.line), twoCredit3 ? twoCredit3.line : "no export");

  // Validation: bad shapes are refused, nothing is stored.
  const badPct = await admin("POST", "/api/admin/custom-terms", { userId: twoId, terms: { periods: [{ kind: "percent", value: 0, startType: "now", endType: "indefinite" }] } });
  check("percent of 0 refused (400)", badPct.status === 400, String(badPct.status));
  const badDate = await admin("POST", "/api/admin/custom-terms", { userId: twoId, terms: { periods: [{ kind: "flat", value: 10, startType: "date", endType: "indefinite" }] } });
  check("date-start without the date refused (400)", badDate.status === 400, String(badDate.status));
  const badTarget = await admin("POST", "/api/admin/custom-terms", { userId: "no-such-user", terms: MISSION_TERMS });
  check("unknown business refused (404)", badTarget.status === 404, String(badTarget.status));

  // Clearing removes the terms and the business-side view.
  const cleared = await admin("POST", "/api/admin/custom-terms", { userId: mhId, terms: null });
  check("clearing Mission terms (200, null)", cleared.status === 200 && cleared.data.business.customTerms === null, JSON.stringify(cleared.data).slice(0, 160));
  const meCleared = await mh("GET", "/api/auth/me");
  check("business payload has no terms view after clearing", !(meCleared.data.user.business.customTermsView), "");

  // The change log kept both the set and the clear.
  const db = JSON.parse(fs.readFileSync(DB, "utf8"));
  const mhRec = db[`user:${mhId}`] || Object.values(db).find((v) => v && v.id === mhId);
  const log = mhRec && mhRec.business ? mhRec.business.customTermsLog : null;
  check("customTermsLog kept set + clear entries", Array.isArray(log) && log.length >= 2 && log.some((e) => e.action === "set") && log.some((e) => e.action === "cleared"), JSON.stringify(log || null).slice(0, 200));

  // Restore the Mission terms so the seeded record the parent
  // renders carries the chain.
  const restore = await admin("POST", "/api/admin/custom-terms", { userId: mhId, terms: MISSION_TERMS });
  check("Mission terms restored for render seeding", restore.status === 200, String(restore.status));
} finally {
  server.kill("SIGTERM");
  try { fs.unlinkSync(DB); } catch (e) { /* temp db cleanup is best-effort */ }
}

console.log(`\nverify-build435: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures: " + failures.join(" | "));
process.exit(failed ? 1 : 0);
