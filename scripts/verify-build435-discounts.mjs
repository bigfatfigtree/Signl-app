// Build -435 follow-up verification: the Admin Discounts room,
// discount codes, and the Stripe path.
//
// Proves, end to end:
//  - the admin Discounts nav entry + area payload exist, and
//    non-admins cannot reach the area, the codes, or the terms
//    endpoint;
//  - terms set through the Discounts area's editor path land on
//    the record and change the charges the real billing path
//    (planChargeFor via the receipt export) produces — set,
//    edit, and clear, with exact monthly amounts;
//  - discount codes: created in the area, redeemed at signup
//    and from the Wallet, landing as custom terms through the
//    same path; double redemption, the usage limit, an inactive
//    code, an expired code, a not-yet-started code, and an
//    out-of-scope code are all refused and change nothing;
//  - precedence: the most recent application wins (code over
//    earlier hand-set terms, later hand-set terms over a code);
//  - Stripe: a business with stepped terms checks out at the
//    discounted first-step amount through an ad-hoc price (not
//    the catalog price, no founding coupon stacked), and the
//    subscription.created webhook lays the remaining steps out
//    as a Stripe subscription schedule with the right prices
//    and phase boundaries; a single-step (code) business gets
//    the discounted checkout price and NO schedule; a business
//    with no terms and no code checks out at the untouched
//    catalog price with the founding coupon, minting nothing.
//
// Boots the dev server against a throwaway store and a fake
// Stripe HTTP server (STRIPE_API_BASE), the established
// verify-billing pattern. Stripe stays in TEST mode by
// construction: the fake is the only Stripe it can reach.

import { spawn } from "node:child_process";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";

const APP_PORT = 8971;
const STRIPE_PORT = 8972;
const BASE = `http://127.0.0.1:${APP_PORT}`;
const DB = `/tmp/signl-verify-435d-${process.pid}.json`;
const ADMIN_EMAIL = "jeff@magpielocal.com";
const ADMIN_PASSWORD = "admin-password-123";
const WEBHOOK_SECRET = "whsec_testsecret";
const SELF_PRICE = "price_founding_self";
const GROWTH_PRICE = "price_founding_growth";
const MANAGED_PRICE = "price_founding_managed";

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ok  ${name}`); }
  else { failed++; failures.push(name); console.log(`FAIL  ${name}${extra !== undefined ? ` — got: ${JSON.stringify(extra)}` : ""}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- fake Stripe ----------
const stripeCalls = [];
const fakePrices = new Map(); // id -> {id, product, unit_amount}
let priceSeq = 0, sessionSeq = 0, schedSeq = 0;
const PERIOD_START = Math.floor(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1) / 1000);
const stripeServer = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const params = new URLSearchParams(raw);
    const flat = {};
    for (const [k, v] of params.entries()) flat[k] = v;
    stripeCalls.push({ method: req.method, url: req.url, flat });
    const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    const url = req.url.split("?")[0];
    if (req.method === "GET" && url === "/v1/coupons/FOUNDING100") return send(200, { id: "FOUNDING100", object: "coupon", amount_off: 10000, currency: "usd", duration: "once" });
    const priceGet = url.match(/^\/v1\/prices\/(.+)$/);
    if (req.method === "GET" && priceGet) {
      const id = decodeURIComponent(priceGet[1]);
      if (fakePrices.has(id)) return send(200, fakePrices.get(id));
      if ([SELF_PRICE, GROWTH_PRICE, MANAGED_PRICE].includes(id)) return send(200, { id, object: "price", product: "prod_founding" });
      return send(404, { error: { message: "No such price" } });
    }
    if (req.method === "POST" && url === "/v1/prices") {
      const id = `price_terms_${++priceSeq}`;
      const rec = { id, object: "price", product: flat.product, unit_amount: Number(flat.unit_amount), currency: flat.currency, recurring: { interval: "month" } };
      fakePrices.set(id, rec);
      return send(200, rec);
    }
    if (req.method === "POST" && url === "/v1/checkout/sessions") {
      const id = `cs_test_${++sessionSeq}`;
      return send(200, { id, object: "checkout.session", url: `https://checkout.stripe.test/${id}` });
    }
    if (req.method === "POST" && url === "/v1/subscription_schedules") {
      const id = `sub_sched_${++schedSeq}`;
      return send(200, { id, object: "subscription_schedule", phases: [{ start_date: PERIOD_START, items: [] }] });
    }
    if (req.method === "POST" && /^\/v1\/subscription_schedules\/.+$/.test(url)) {
      return send(200, { id: decodeURIComponent(url.split("/").pop()), object: "subscription_schedule" });
    }
    return send(404, { error: { message: `fake stripe: unhandled ${req.method} ${req.url}` } });
  });
});
const callsTo = (method, prefix) => stripeCalls.filter((c) => c.method === method && c.url.startsWith(prefix));
const lastSession = () => { const s = callsTo("POST", "/v1/checkout/sessions"); return s[s.length - 1]; };

// ---------- HTTP client ----------
async function call(method, path, cookie, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (e) { /* csv */ }
  const setCookie = res.headers.get("set-cookie");
  return { status: res.status, body: parsed, cookie: setCookie ? setCookie.split(";")[0] : cookie };
}
function signWebhook(payload) {
  const t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${payload}`).digest("hex");
  return `t=${t},v1=${sig}`;
}
async function fireWebhook(event) {
  const payload = JSON.stringify(event);
  const res = await fetch(`${BASE}/api/stripe/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "stripe-signature": signWebhook(payload) },
    body: payload,
  });
  return res.status;
}

// ---------- date helpers (mirror the server's month math) ----------
const pad2 = (n) => String(n).padStart(2, "0");
function monthKeyPlus(base, plus) {
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + plus, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}
function addMonthsUnix(ts, months) {
  const d = new Date(ts * 1000);
  d.setUTCMonth(d.getUTCMonth() + months);
  return Math.floor(d.getTime() / 1000);
}
const NOW = new Date();
const mk = (plus) => monthKeyPlus(NOW, plus);
const todayPlus = (days) => { const d = new Date(Date.now() + days * 86400000); return d.toISOString().slice(0, 10); };

// ---------- fixtures ----------
let seq = 0;
async function makeBusiness(adminCookie, name, market, plan) {
  seq += 1;
  const email = `biz${seq}@fixtures.dev`;
  const reg = await call("POST", "/api/auth/register", null, {
    role: "business", businessName: name, name: `${name} Owner`, email,
    password: "password12345", market, agreedTerms: true,
    ...(plan ? { planId: plan } : {}),
  });
  if (reg.status !== 201) throw new Error(`register ${name} failed: ${reg.status} ${JSON.stringify(reg.body)}`);
  const id = reg.body.user.id;
  const approve = await call("POST", "/api/admin/review", adminCookie, { userId: id, decision: "approve" });
  if (approve.status !== 200) throw new Error(`approve ${name} failed: ${approve.status}`);
  const act = await call("POST", "/api/admin/businesses/activate", adminCookie, { userId: id });
  if (act.status !== 200) throw new Error(`activate ${name} failed: ${act.status}`);
  return { id, email, cookie: reg.cookie };
}
async function charge(cookie, plus) {
  // The receipt export's credit block is the business-facing
  // read of planChargeFor: its state (custom / applied / used /
  // banked) and the line carrying the month's charge amount —
  // the same surface verify-build435 asserts against.
  const r = await call("GET", `/api/me/receipt-export?month=${mk(plus)}`, cookie);
  if (r.status !== 200) throw new Error(`receipt ${mk(plus)} failed: ${r.status} ${JSON.stringify(r.body)}`);
  const credit = (r.body.export && r.body.export.credit) || {};
  const line = String(credit.line || "");
  const m = line.match(/charged?[^$]*\$([0-9][0-9,]*\.?[0-9]*)/i) || line.match(/charge[^$]*\$([0-9][0-9,]*\.?[0-9]*)/i);
  return { state: credit.state, amount: m ? Number(m[1].replace(/,/g, "")) : null, line };
}
const readDb = () => JSON.parse(fs.readFileSync(DB, "utf8"));
const dbUser = (id) => readDb()[`user:${id}`];

// ---------- boot ----------
await new Promise((r) => stripeServer.listen(STRIPE_PORT, "127.0.0.1", r));
try { fs.unlinkSync(DB); } catch (e) {}
const server = spawn("node", ["scripts/dev-server.mjs"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(APP_PORT),
    SIGNL_LOCAL: "1",
    SIGNL_LOCAL_DB: DB,
    ADMIN_EMAIL, ADMIN_PASSWORD,
    SIGNL_TEST_ALLOW_BUSINESS: "1",
    STRIPE_SECRET_KEY: "sk_test_fake",
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    STRIPE_API_BASE: `http://127.0.0.1:${STRIPE_PORT}`,
    STRIPE_PRICE_FOUNDING_SELF_SERVICE: SELF_PRICE,
    STRIPE_PRICE_FOUNDING_GROWTH: GROWTH_PRICE,
    STRIPE_PRICE_FOUNDING_MANAGED: MANAGED_PRICE,
    APP_URL: BASE,
  },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${BASE}/api/health`); up = r.status > 0; } catch (e) { await sleep(400); }
}
if (!up) { console.error("server never came up"); process.exit(1); }

try {
  const admin = await call("POST", "/api/auth/login", null, { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin login", admin.status === 200, admin.status);
  const A = admin.cookie;

  // ---------- static client checks ----------
  const appJs = fs.readFileSync("public/app.js", "utf8");
  check("admin rail carries the Discounts entry high in group a", appJs.includes(`add("a", "receipt", "Discounts", "return go('dashboard','Discounts')"`));
  check("Discounts entry: one rail onclick + a row in each admin menu builder (drawer + Everything panel)", appJs.split(`go('dashboard','Discounts')`).length - 1 === 1 && appJs.split(`R("receipt", "Discounts"`).length - 1 === 2);
  check("renderAdmin dispatches the Discounts room", appJs.includes(`if (tab === "Discounts") loadAdminDiscounts435();`));
  check("terms editor offers all 6 periods", appJs.includes("const CT_EDITOR_ROWS = 6"));
  check("Wallet carries the plain code field", appJs.includes(`id="redeem-code-input"`) && appJs.includes("Have a code?"));
  check("signup form carries the code field", appJs.includes(`id="jb-code"`));
  check("the business Wallet has no Discounts tab (segments stay plan/bookings/receipts)",
    appJs.includes(`["plan", "bookings", "receipts"].includes(state.bizWalletSeg125)`));

  // ---------- the area payload + gates ----------
  const areaBiz = await makeBusiness(A, "Area Bakery", "Nashville", "self-service");
  const area = await call("GET", "/api/admin/discounts", A);
  check("GET /admin/discounts answers for admin", area.status === 200, area.status);
  check("area payload lists businesses", !!(area.body && Array.isArray(area.body.businesses) && area.body.businesses.some((u) => u.id === areaBiz.id)));
  check("area payload carries codes + launch dates + market names",
    !!(area.body && Array.isArray(area.body.codes) && area.body.launchDates && Array.isArray(area.body.marketNames) && area.body.marketNames.includes("Nashville")));
  const areaAsBiz = await call("GET", "/api/admin/discounts", areaBiz.cookie);
  check("a business cannot read the Discounts area", areaAsBiz.status === 403, areaAsBiz.status);
  const areaAnon = await call("GET", "/api/admin/discounts", null);
  check("signed-out cannot read the Discounts area", areaAnon.status === 401 || areaAnon.status === 403, areaAnon.status);
  const codeAsBiz = await call("POST", "/api/admin/discount-codes", areaBiz.cookie, { code: "NOPE1", kind: "flat", value: 1 });
  check("a business cannot save a discount code", codeAsBiz.status === 403, codeAsBiz.status);
  const termsAsBiz = await call("POST", "/api/admin/custom-terms", areaBiz.cookie, { userId: areaBiz.id, terms: null });
  check("a business cannot set custom terms", termsAsBiz.status === 403, termsAsBiz.status);

  // ---------- E2E: terms from the area change real billing ----------
  // The chain the Mission deal uses, anchored "now" so the
  // current month prices deterministically: free, then $49 x3,
  // then $99 ongoing.
  const chain = {
    periods: [
      { kind: "free", value: null, startType: "now", startOffsetMonths: 0, endType: "months", months: 1, startDate: null, endDate: null },
      { kind: "flat", value: 49, startType: "now", startOffsetMonths: 1, endType: "months", months: 3, startDate: null, endDate: null },
      { kind: "flat", value: 99, startType: "now", startOffsetMonths: 4, endType: "indefinite", months: null, startDate: null, endDate: null },
    ],
    launchDate: null, note: "",
  };
  const setChain = await call("POST", "/api/admin/custom-terms", A, { userId: areaBiz.id, terms: chain });
  check("setting the chain through the area editor path succeeds", setChain.status === 200, setChain.status);
  const areaAfter = await call("GET", "/api/admin/discounts", A);
  const listed = (areaAfter.body.businesses || []).find((u) => u.id === areaBiz.id);
  check("the area now lists the business with its terms", !!(listed && listed.business && listed.business.customTerms));
  check("the area's first step is the free month", !!(listed && listed.business.customTermsView && listed.business.customTermsView.steps && listed.business.customTermsView.steps[0].kind === "free"),
    listed && listed.business.customTermsView && listed.business.customTermsView.steps);
  const expectChain = [0, 49, 49, 49, 99];
  for (let i = 0; i < expectChain.length; i++) {
    const ch = await charge(areaBiz.cookie, i);
    check(`chain month +${i} charges $${expectChain[i]} as custom terms`, ch.amount === expectChain[i] && ch.state === "custom", ch);
  }
  // Edit from the area: the $49 step becomes $59 AND starts a
  // month later — month +1 falls out of cover entirely and
  // bills the standard plan price.
  const edited = {
    periods: [
      { kind: "free", value: null, startType: "now", startOffsetMonths: 0, endType: "months", months: 1, startDate: null, endDate: null },
      { kind: "flat", value: 59, startType: "now", startOffsetMonths: 2, endType: "months", months: 3, startDate: null, endDate: null },
      { kind: "flat", value: 99, startType: "now", startOffsetMonths: 5, endType: "indefinite", months: null, startDate: null, endDate: null },
    ],
    launchDate: null, note: "",
  };
  const setEdited = await call("POST", "/api/admin/custom-terms", A, { userId: areaBiz.id, terms: edited });
  check("editing the chain through the area succeeds", setEdited.status === 200, setEdited.status);
  const e0 = await charge(areaBiz.cookie, 0);
  check("edited month +0 still free", e0.amount === 0 && e0.state === "custom", e0);
  const e1 = await charge(areaBiz.cookie, 1);
  check("edited month +1 falls out of cover and bills the standard $199", e1.amount === 199 && e1.state !== "custom", e1);
  const e2 = await charge(areaBiz.cookie, 2);
  check("edited month +2 charges the new $59", e2.amount === 59 && e2.state === "custom", e2);
  const e5 = await charge(areaBiz.cookie, 5);
  check("edited month +5 charges $99", e5.amount === 99 && e5.state === "custom", e5);
  // Clear from the area: standard founding pricing returns.
  const cleared = await call("POST", "/api/admin/custom-terms", A, { userId: areaBiz.id, terms: null });
  check("clearing through the area succeeds", cleared.status === 200, cleared.status);
  const c0 = await charge(areaBiz.cookie, 0);
  check("cleared month +0 is the founding-credit $99, not custom", c0.amount === 99 && c0.state === "applied", c0);
  const c1 = await charge(areaBiz.cookie, 1);
  check("cleared month +1 is the standard $199", c1.amount === 199 && c1.state !== "custom", c1);

  // ---------- discount codes ----------
  const codeBiz = await makeBusiness(A, "Code Cafe", "Richmond", "growth");
  const plainBiz = await makeBusiness(A, "Plain Pizza", "Richmond");
  const save49 = await call("POST", "/api/admin/discount-codes", A, {
    code: "TEST49", kind: "flat", value: 49, durationMonths: 3,
    startsOn: null, expiresOn: null, maxRedemptions: 1, scope: { type: "any" }, active: true,
  });
  check("admin creates code TEST49", save49.status === 200 && save49.body.code && save49.body.code.code === "TEST49", save49.status);
  check("the code reads in plain words", !!(save49.body.code && save49.body.code.line.includes("$49")), save49.body && save49.body.code);
  const redeem = await call("POST", "/api/me/redeem-code", codeBiz.cookie, { code: "test49" });
  check("the business redeems the code (case-insensitive)", redeem.status === 200 && redeem.body.ok === true, redeem.status);
  const r0 = await charge(codeBiz.cookie, 0);
  check("code month +0 charges the code's $49 on a $349 plan", r0.amount === 49 && r0.state === "custom", r0);
  const r1 = await charge(codeBiz.cookie, 1);
  check("code month +1 still charges $49", r1.amount === 49 && r1.state === "custom", r1);
  const r6 = await charge(codeBiz.cookie, 6);
  check("code month +6 is back to the standard $349 (3-month duration)", r6.amount === 349 && r6.state !== "custom", r6);
  const recAfter = dbUser(codeBiz.id);
  check("the redemption is logged as code-sourced, naming the code",
    !!(recAfter.business.customTermsLog || []).some((e) => e.action === "code" && e.code === "TEST49"),
    recAfter.business.customTermsLog);
  const again = await call("POST", "/api/me/redeem-code", codeBiz.cookie, { code: "TEST49" });
  check("redeeming the same code twice is refused", again.status === 400 && /already used/.test(again.body.error || ""), again.body);
  const exhausted = await call("POST", "/api/me/redeem-code", plainBiz.cookie, { code: "TEST49" });
  check("a second business hits the usage limit and is refused", exhausted.status === 400 && /used up/.test(exhausted.body.error || ""), exhausted.body);
  const p0 = await charge(plainBiz.cookie, 0);
  check("the refused business's billing is untouched", p0.state !== "custom", p0);
  const off = await call("POST", "/api/admin/discount-codes", A, {
    code: "TEST49", kind: "flat", value: 49, durationMonths: 3,
    startsOn: null, expiresOn: null, maxRedemptions: 1, scope: { type: "any" }, active: false,
  });
  check("admin turns the code off (redemption history kept)", off.status === 200 && off.body.code.active === false && off.body.code.redemptions === 1, off.body && off.body.code);
  const thirdBiz = await makeBusiness(A, "Third Table", "Richmond");
  const inactive = await call("POST", "/api/me/redeem-code", thirdBiz.cookie, { code: "TEST49" });
  check("an inactive code is refused", inactive.status === 400 && /not active/.test(inactive.body.error || ""), inactive.body);
  await call("POST", "/api/admin/discount-codes", A, {
    code: "GONE10", kind: "flat", value: 10, durationMonths: null,
    startsOn: null, expiresOn: todayPlus(-1), maxRedemptions: null, scope: { type: "any" }, active: true,
  });
  const expired = await call("POST", "/api/me/redeem-code", thirdBiz.cookie, { code: "GONE10" });
  check("an expired code is refused", expired.status === 400 && /expired/.test(expired.body.error || ""), expired.body);
  await call("POST", "/api/admin/discount-codes", A, {
    code: "LATER10", kind: "flat", value: 10, durationMonths: null,
    startsOn: todayPlus(1), expiresOn: null, maxRedemptions: null, scope: { type: "any" }, active: true,
  });
  const future = await call("POST", "/api/me/redeem-code", thirdBiz.cookie, { code: "LATER10" });
  check("a code that has not started is refused", future.status === 400 && /does not start/.test(future.body.error || ""), future.body);
  await call("POST", "/api/admin/discount-codes", A, {
    code: "NASHONLY", kind: "flat", value: 10, durationMonths: null,
    startsOn: null, expiresOn: null, maxRedemptions: null, scope: { type: "market", market: "Nashville" }, active: true,
  });
  const outScope = await call("POST", "/api/me/redeem-code", thirdBiz.cookie, { code: "NASHONLY" });
  check("a market-scoped code refuses a business in another market", outScope.status === 400 && /Nashville/.test(outScope.body.error || ""), outScope.body);
  const unknown = await call("POST", "/api/me/redeem-code", thirdBiz.cookie, { code: "NOSUCHCODE" });
  check("an unknown code is refused in plain words", unknown.status === 400 && /not one of ours/.test(unknown.body.error || ""), unknown.body);

  // Precedence: most recent application wins, both directions.
  const precBiz = await makeBusiness(A, "Precedence Plates", "Richmond");
  await call("POST", "/api/admin/custom-terms", A, { userId: precBiz.id, terms: {
    periods: [{ kind: "flat", value: 79, startType: "now", startOffsetMonths: 0, endType: "indefinite", months: null, startDate: null, endDate: null }],
    launchDate: null, note: "",
  } });
  const h0 = await charge(precBiz.cookie, 0);
  check("hand-set terms charge $79", h0.amount === 79 && h0.state === "custom", h0);
  await call("POST", "/api/admin/discount-codes", A, {
    code: "D49", kind: "flat", value: 49, durationMonths: null,
    startsOn: null, expiresOn: null, maxRedemptions: null, scope: { type: "any" }, active: true,
  });
  const precRedeem = await call("POST", "/api/me/redeem-code", precBiz.cookie, { code: "D49" });
  check("the code redeems over hand-set terms", precRedeem.status === 200, precRedeem.status);
  const pc0 = await charge(precBiz.cookie, 0);
  check("after the code, billing is the code's $49 (most recent wins)", pc0.amount === 49 && pc0.state === "custom", pc0);
  await call("POST", "/api/admin/custom-terms", A, { userId: precBiz.id, terms: {
    periods: [{ kind: "flat", value: 79, startType: "now", startOffsetMonths: 0, endType: "indefinite", months: null, startDate: null, endDate: null }],
    launchDate: null, note: "",
  } });
  const ph0 = await charge(precBiz.cookie, 0);
  check("hand-set terms saved after the code win back: $79", ph0.amount === 79 && ph0.state === "custom", ph0);
  const precRec = dbUser(precBiz.id);
  check("the terms log shows set, code, set in order",
    JSON.stringify((precRec.business.customTermsLog || []).map((e) => e.action)) === JSON.stringify(["set", "code", "set"]),
    (precRec.business.customTermsLog || []).map((e) => e.action));

  // Signup redemption.
  await call("POST", "/api/admin/discount-codes", A, {
    code: "JOIN25", kind: "percent", value: 25, durationMonths: null,
    startsOn: null, expiresOn: null, maxRedemptions: null, scope: { type: "any" }, active: true,
  });
  seq += 1;
  const joinReg = await call("POST", "/api/auth/register", null, {
    role: "business", businessName: "Joiner Juice", name: "Joiner Owner", email: `biz${seq}@fixtures.dev`,
    password: "password12345", market: "Richmond", agreedTerms: true, planId: "self-service", discountCode: "JOIN25",
  });
  check("signup with a code succeeds and reports it applied",
    joinReg.status === 201 && joinReg.body.discountCode && joinReg.body.discountCode.applied === true, joinReg.body && joinReg.body.discountCode);
  const j0 = await charge(joinReg.cookie, 0);
  check("the signup code prices the first month at 25% off $199 = $149.25", j0.amount === 149.25 && j0.state === "custom", j0);

  // ---------- Stripe: the discounted amount is what Stripe is handed ----------
  const stripeBiz = await makeBusiness(A, "Stripe Suites", "Nashville");
  await call("POST", "/api/admin/custom-terms", A, { userId: stripeBiz.id, terms: chain });
  const pricesBefore = fakePrices.size;
  const co = await call("POST", "/api/billing/checkout", stripeBiz.cookie, { planId: "self-service" });
  check("terms checkout starts", co.status === 200 && !!co.body.url, co.status);
  const sess = lastSession();
  const zeroPriceCall = callsTo("POST", "/v1/prices").find((c) => c.flat.unit_amount === "0");
  check("checkout minted an ad-hoc $0 price for the free first step", !!zeroPriceCall, callsTo("POST", "/v1/prices").map((c) => c.flat));
  const zeroPriceId = [...fakePrices.values()].find((p) => p.unit_amount === 0);
  check("the checkout session's line item is the $0 terms price, not the catalog price",
    !!sess && !!zeroPriceId && sess.flat["line_items[0][price]"] === zeroPriceId.id && sess.flat["line_items[0][price]"] !== SELF_PRICE,
    sess && sess.flat);
  check("no founding coupon is stacked on a terms checkout", !!sess && !Object.keys(sess.flat).some((k) => k.startsWith("discounts")), sess && sess.flat);
  check("the session is marked as a custom-terms checkout", !!sess && sess.flat["metadata[customTerms]"] === "1", sess && sess.flat);
  const whStatus = await fireWebhook({
    id: "evt_terms_created", type: "customer.subscription.created",
    data: { object: {
      id: "sub_terms1", object: "subscription", customer: "cus_terms1", status: "active",
      current_period_start: PERIOD_START, current_period_end: addMonthsUnix(PERIOD_START, 1),
      metadata: { businessId: stripeBiz.id, priceId: zeroPriceId.id, planId: "self-service", customTerms: "1" },
      items: { data: [{ id: "si_terms1", price: { id: zeroPriceId.id } }] },
    } },
  });
  check("the subscription.created webhook is accepted", whStatus === 200, whStatus);
  const schedCreates = callsTo("POST", "/v1/subscription_schedules").filter((c) => c.url === "/v1/subscription_schedules");
  check("a subscription schedule was created from the subscription",
    schedCreates.length === 1 && schedCreates[0].flat.from_subscription === "sub_terms1", schedCreates.map((c) => c.flat));
  const schedUpdates = callsTo("POST", "/v1/subscription_schedules/").filter((c) => c.url !== "/v1/subscription_schedules");
  const upd = schedUpdates[schedUpdates.length - 1];
  const p49 = [...fakePrices.values()].find((p) => p.unit_amount === 4900);
  const p99 = [...fakePrices.values()].find((p) => p.unit_amount === 9900);
  check("the schedule lays out 3 phases", !!upd && upd.flat["phases[0][items][0][price]"] && upd.flat["phases[1][items][0][price]"] && upd.flat["phases[2][items][0][price]"] && !upd.flat["phases[3][items][0][price]"], upd && upd.flat);
  check("phase 1 is the $0 price, ending one month in",
    !!upd && !!zeroPriceId && upd.flat["phases[0][items][0][price]"] === zeroPriceId.id && Number(upd.flat["phases[0][end_date]"]) === addMonthsUnix(PERIOD_START, 1),
    upd && upd.flat);
  check("phase 2 is the $49 price, ending four months in",
    !!upd && !!p49 && upd.flat["phases[1][items][0][price]"] === p49.id && Number(upd.flat["phases[1][end_date]"]) === addMonthsUnix(PERIOD_START, 4),
    upd && upd.flat);
  check("phase 3 is the $99 price, open-ended",
    !!upd && !!p99 && upd.flat["phases[2][items][0][price]"] === p99.id && upd.flat["phases[2][end_date]"] === undefined,
    upd && upd.flat);
  const stripeRec = dbUser(stripeBiz.id);
  check("the schedule id is recorded on the business",
    !!(stripeRec.business.subscription && stripeRec.business.subscription.termsScheduleId), stripeRec.business.subscription);
  check("ad-hoc prices were minted only for the terms steps (0, 4900, 9900 cents)",
    fakePrices.size - pricesBefore === 3, [...fakePrices.values()].map((p) => p.unit_amount));

  // Code variant: single-step terms — discounted checkout, no schedule.
  const codeStripeBiz = await makeBusiness(A, "Code Suites", "Richmond");
  await call("POST", "/api/me/redeem-code", codeStripeBiz.cookie, { code: "D49" });
  const schedCountBefore = callsTo("POST", "/v1/subscription_schedules").length;
  const co2 = await call("POST", "/api/billing/checkout", codeStripeBiz.cookie, { planId: "self-service" });
  check("code checkout starts", co2.status === 200, co2.status);
  const sess2 = lastSession();
  check("the code checkout's line item is the $49 terms price",
    !!sess2 && !!p49 && sess2.flat["line_items[0][price]"] === p49.id, sess2 && sess2.flat);
  const wh2 = await fireWebhook({
    id: "evt_code_created", type: "customer.subscription.created",
    data: { object: {
      id: "sub_code1", object: "subscription", customer: "cus_code1", status: "active",
      current_period_start: PERIOD_START, current_period_end: addMonthsUnix(PERIOD_START, 1),
      metadata: { businessId: codeStripeBiz.id, priceId: p49.id, planId: "self-service", customTerms: "1" },
      items: { data: [{ id: "si_code1", price: { id: p49.id } }] },
    } },
  });
  check("the code subscription webhook is accepted", wh2 === 200, wh2);
  check("a single-step terms chain creates NO schedule",
    callsTo("POST", "/v1/subscription_schedules").length === schedCountBefore,
    callsTo("POST", "/v1/subscription_schedules").length - schedCountBefore);

  // Failure direction: no terms, no code — the untouched catalog path.
  const plainStripeBiz = await makeBusiness(A, "Catalog Corner", "Richmond");
  const pricesBeforePlain = fakePrices.size;
  const co3 = await call("POST", "/api/billing/checkout", plainStripeBiz.cookie, { planId: "self-service" });
  check("plain checkout starts", co3.status === 200, co3.status);
  const sess3 = lastSession();
  check("the plain checkout's line item is the founding catalog price",
    !!sess3 && sess3.flat["line_items[0][price]"] === SELF_PRICE, sess3 && sess3.flat);
  check("the plain checkout carries the founding coupon as before",
    !!sess3 && sess3.flat["discounts[0][coupon]"] === "FOUNDING100", sess3 && sess3.flat);
  check("the plain checkout minted no ad-hoc price", fakePrices.size === pricesBeforePlain, fakePrices.size - pricesBeforePlain);
  check("the plain checkout is not marked custom-terms", !!sess3 && sess3.flat["metadata[customTerms]"] === undefined, sess3 && sess3.flat);

  console.log(`\nverify-build435-discounts: ${passed} passed, ${failed} failed`);
  if (failures.length) console.log("failures:\n - " + failures.join("\n - "));
} finally {
  server.kill("SIGTERM");
  stripeServer.close();
  try { fs.unlinkSync(DB); } catch (e) {}
}
process.exit(failed ? 1 : 0);
