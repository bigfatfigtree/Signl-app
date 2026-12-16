#!/usr/bin/env node
// Build -433 verification (Jeff, 2026-12-16): Manager Discover.
//   1. GET /manager/discover: managers only; the payload is
//      real records only — open-lane offers in the roster's
//      markets through the -162 fence (a not-live market's
//      offer, a sample offer and a tester business's offer
//      never appear), with per-offer fits computed from the
//      roster (approved + profile-gate + listed-in-market +
//      the Charter first-day window).
//   2. The readiness prompt data: roster creators with
//      unfinished profiles ride the payload with their real
//      missing items.
//   3. POST /manager/discover/send: clones the open offer
//      into a direct offer in the creator's Offers (the
//      existing plumbing — the manager summary picks it up),
//      notifies the creator, refuses duplicates, non-roster
//      creators, profile-gate failures, wrong-market creators
//      and windowed offers; the source offer stays open.
//   4. A manager whose markets are not live gets the honest
//      prelaunch state: no offers, no invented numbers.
//   5. Static pins: nav placement (rail, phone bar, menus),
//      the Discover launch treatment, the logo-plate rule
//      (no background on .brand-lockup anywhere), build stamps.
//
// Run: node scripts/verify-build433.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9244;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-433";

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

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const D1 = "2026-11-01T00:00:00.000Z";
const OLD = "2026-12-13T00:00:00.000Z"; // 3 days before the run: outside the Charter window
const NOW = new Date().toISOString();
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const mgrUser = (id, email, name, agency) => ({ id, role: "manager", email, name, passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, manager: { agencyName: agency, contactName: name, createdAt: D1, demo: false } });
const creatorUser = (id, email, name, handle, market, extra) => ({ id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash, status: "approved", market, city: market, createdAt: D1, updatedAt: D1, creator: { handle, managerId: "mgr-433", categories: ["Food & Drink"], localAudiencePct: 55, audienceStack: { instagram: 900 }, totalAudience: 900, followerCount: 900, hasPhoto: true, bio: `${name} posts about food and local spots all over town, every week.`, neighborhood: "Downtown", languages: ["English"], avgViews: 1200, paidRate: 150, ...extra } });

addUser(mgrUser("mgr-433", "mgr@b433.dev", "Manager Main", "Main Agency"));
addUser(mgrUser("mgr2-433", "mgr2@b433.dev", "Manager Two", "Two Agency"));
// Fit + finished: the clean fit.
addUser(creatorUser("cr-fit-433", "fit@b433.dev", "Fit Fiona", "fitfiona433", "Nashville", {}));
// Gate-complete but readiness-incomplete (no photo, no bio):
// fits, AND rides the finish-your-profiles prompt.
addUser(creatorUser("cr-ready-433", "ready@b433.dev", "Ready Rita", "readyrita433", "Nashville", { hasPhoto: false, bio: "" }));
// Profile-gate incomplete (no categories): never fits.
addUser(creatorUser("cr-gate-433", "gate@b433.dev", "Gate Gail", "gategail433", "Nashville", { categories: [] }));
// Complete, but in Austin (not a live market, not the offers' market).
addUser(creatorUser("cr-atx-433", "atx@b433.dev", "Austin Amy", "austinamy433", "Austin", {}));
// Manager Two's only creator: complete, in Austin.
const atx2 = creatorUser("cr-atx2-433", "atx2@b433.dev", "Austin Andy", "austinandy433", "Austin", {});
atx2.creator.managerId = "mgr2-433";
addUser(atx2);

addUser({ id: "biz-433", role: "business", email: "biz@b433.dev", name: "Biz Owner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, business: { businessName: "Sunrise Bakery", category: "Bakery", neighborhood: "The Gulch", city: "Nashville", about: "A neighborhood bakery on the corner." } });
addUser({ id: "biz-test-433", role: "business", email: "bizt@b433.dev", name: "Tester Biz", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, tester: true, business: { businessName: "Tester Cafe", category: "Cafe" } });

data["config:markets"] = { flags: { Nashville: true } };
const offer = (o) => { data[`offer:${o.id}`] = o; };
offer({ id: "off-old-433", businessId: "biz-433", businessName: "Sunrise Bakery", market: "Nashville", category: "Bakery", title: "Tasting menu night", kind: "comp", whatComped: "A tasting menu for two", includes: "A tasting menu for two", dollarCap: 75, spots: 3, status: "open", deliverables: { posts: 1, story: true }, visitWindow: "Any time within 7 days", createdAt: OLD, updatedAt: OLD, publishedAt: OLD });
offer({ id: "off-fresh-433", businessId: "biz-433", businessName: "Sunrise Bakery", market: "Nashville", category: "Bakery", title: "Grand opening reel", kind: "paid", cashRate: 250, dollarCap: 250, paidBrief: "One reel of the opening morning", spots: 2, status: "open", deliverables: { posts: 1, story: true }, visitWindow: "This week", createdAt: NOW, updatedAt: NOW, publishedAt: NOW });
offer({ id: "off-atx-433", businessId: "biz-433", businessName: "Sunrise Bakery", market: "Austin", category: "Bakery", title: "Austin visit", kind: "comp", whatComped: "Brunch for two", dollarCap: 60, spots: 2, status: "open", deliverables: { posts: 1, story: true }, createdAt: OLD, updatedAt: OLD, publishedAt: OLD });
offer({ id: "off-sample-433", businessId: "biz-433", businessName: "Sunrise Bakery", market: "Nashville", category: "Bakery", title: "Sample visit", kind: "comp", whatComped: "Sample", dollarCap: 50, spots: 2, status: "open", sample: true, deliverables: { posts: 1, story: true }, createdAt: OLD, updatedAt: OLD, publishedAt: OLD });
offer({ id: "off-tester-433", businessId: "biz-test-433", businessName: "Tester Cafe", market: "Nashville", category: "Cafe", title: "Tester visit", kind: "comp", whatComped: "Coffee", dollarCap: 40, spots: 2, status: "open", deliverables: { posts: 1, story: true }, createdAt: OLD, updatedAt: OLD, publishedAt: OLD });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build433-"));
const dbPath = path.join(tmp, "db.json");
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b433.dev", ADMIN_PASSWORD: PASS };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "META_APP_ID", "META_APP_SECRET", "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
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

// ---------- 1: the Discover payload ----------
console.log("Discover payload");
const mgr = await loginAs("mgr@b433.dev");
const d1 = await mgr.req("GET", "/api/manager/discover");
check("manager: 200 + live state (open offers exist in a live roster market)", d1.status === 200 && d1.data.state === "live", `${d1.status} ${JSON.stringify(d1.data).slice(0, 200)}`);
const ids = (d1.data.offers || []).map((o) => o.id).sort();
check("only the two unfenced Nashville offers appear (Austin not live, sample, tester business all fenced)", JSON.stringify(ids) === JSON.stringify(["off-fresh-433", "off-old-433"]), JSON.stringify(ids));
const oldOffer = (d1.data.offers || []).find((o) => o.id === "off-old-433") || {};
const fitIds = (oldOffer.fits || []).map((c) => c.id).sort();
check("old offer fits exactly the two gate-complete Nashville creators", JSON.stringify(fitIds) === JSON.stringify(["cr-fit-433", "cr-ready-433"]), JSON.stringify(fitIds));
check("old offer carries the business's real neighborhood + city", oldOffer.businessNeighborhood === "The Gulch" && oldOffer.businessCity === "Nashville", JSON.stringify(oldOffer).slice(0, 200));
const freshOffer = (d1.data.offers || []).find((o) => o.id === "off-fresh-433") || {};
check("fresh offer is listed but fits nobody yet (Charter first-day window)", freshOffer.fitsCount === 0, JSON.stringify(freshOffer.fits || []));
check("rosterCount counts the whole roster", d1.data.rosterCount === 4, String(d1.data.rosterCount));
const inc = d1.data.incomplete || [];
const rita = inc.find((c) => c.id === "cr-ready-433");
check("the finish-profiles data names Rita with her real missing items (photo + short bio)", !!rita && rita.missing.includes("a photo") && rita.missing.includes("a short bio"), JSON.stringify(inc).slice(0, 300));
check("the gate-incomplete creator also rides the prompt data", inc.some((c) => c.id === "cr-gate-433"));
check("the finished creator does NOT ride the prompt data", !inc.some((c) => c.id === "cr-fit-433"));
const crFit = await loginAs("fit@b433.dev");
const d403 = await crFit.req("GET", "/api/manager/discover");
check("a creator gets 403 on the manager Discover payload", d403.status === 403, String(d403.status));

// ---------- 2: prelaunch state ----------
console.log("Prelaunch state");
const mgr2 = await loginAs("mgr2@b433.dev");
const d2 = await mgr2.req("GET", "/api/manager/discover");
check("manager two (Austin only, market not live): prelaunch, zero offers", d2.status === 200 && d2.data.state === "prelaunch" && (d2.data.offers || []).length === 0, JSON.stringify(d2.data).slice(0, 200));
check("manager two: roster counted, nobody flagged unfinished", d2.data.rosterCount === 1 && (d2.data.incomplete || []).length === 0, JSON.stringify(d2.data).slice(0, 200));

// ---------- 3: the send ----------
console.log("Discover send");
const s1 = await mgr.req("POST", "/api/manager/discover/send", { offerId: "off-old-433", creatorId: "cr-fit-433" });
check("send to Fit Fiona: 201 with the new offer id", s1.status === 201 && !!(s1.data.offer && s1.data.offer.id), `${s1.status} ${JSON.stringify(s1.data).slice(0, 160)}`);
const cloneId = s1.data.offer && s1.data.offer.id;
const clone = db()[`offer:${cloneId}`] || {};
check("the clone is a direct offer in Fiona's Offers (creatorId set, lane direct, open, one spot)", clone.creatorId === "cr-fit-433" && clone.lane === "direct" && clone.status === "open" && clone.spots === 1, JSON.stringify(clone).slice(0, 240));
check("the clone names its Discover source", clone.sourceOfferId433 === "off-old-433" && clone.viaManagerDiscover433 === "mgr-433");
check("the source offer is untouched (still open, still unaddressed)", (db()["offer:off-old-433"] || {}).status === "open" && !(db()["offer:off-old-433"] || {}).creatorId);
const notes = Object.entries(db()).filter(([k]) => k.startsWith("note:cr-fit-433:")).map(([, v]) => v);
check("Fiona was notified (offer_received note)", notes.some((n) => n.kind === "offer_received"), JSON.stringify(notes.map((n) => n.kind)));
const sum = await mgr.req("GET", "/api/manager/summary");
check("the manager summary's offer rows carry the sent offer as waiting on Fiona (existing plumbing)", (sum.data.offers || []).some((o) => o.id === cloneId && o.creatorId === "cr-fit-433" && o.state === "waiting"), JSON.stringify((sum.data.offers || []).map((o) => o.id)));
const sDup = await mgr.req("POST", "/api/manager/discover/send", { offerId: "off-old-433", creatorId: "cr-fit-433" });
check("a second send of the same offer to the same creator: 409", sDup.status === 409, String(sDup.status));
const sGate = await mgr.req("POST", "/api/manager/discover/send", { offerId: "off-old-433", creatorId: "cr-gate-433" });
check("send to the profile-gate creator: 400 (profile not finished)", sGate.status === 400, `${sGate.status} ${JSON.stringify(sGate.data).slice(0, 160)}`);
const sMarket = await mgr.req("POST", "/api/manager/discover/send", { offerId: "off-old-433", creatorId: "cr-atx-433" });
check("send to the Austin creator for a Nashville offer: 400 (not in the market)", sMarket.status === 400, String(sMarket.status));
const sWindow = await mgr.req("POST", "/api/manager/discover/send", { offerId: "off-fresh-433", creatorId: "cr-fit-433" });
check("send of the fresh offer inside its first-day window: 400", sWindow.status === 400, `${sWindow.status} ${JSON.stringify(sWindow.data).slice(0, 160)}`);
const sRoster = await mgr2.req("POST", "/api/manager/discover/send", { offerId: "off-old-433", creatorId: "cr-fit-433" });
check("another manager sending to Fiona: 404 (not on their roster)", sRoster.status === 404, String(sRoster.status));
const s2 = await mgr.req("POST", "/api/manager/discover/send", { offerId: "off-old-433", creatorId: "cr-ready-433" });
check("the same open offer can also go to Rita (the open offer is not consumed)", s2.status === 201, String(s2.status));
const d3 = await mgr.req("GET", "/api/manager/discover");
const oldAfter = (d3.data.offers || []).find((o) => o.id === "off-old-433") || {};
check("after both sends the offer fits nobody (sent creators leave the fit list)", oldAfter.fitsCount === 0, JSON.stringify(oldAfter.fits || []));

// ---------- 4: static pins ----------
console.log("Static pins");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const themeCss = fs.readFileSync(path.join(root, "public/theme-v3.css"), "utf8");
const stylesCss = fs.readFileSync(path.join(root, "public/styles.css"), "utf8");
check("MANAGER_TABS carries Discover directly after Offers", appJs.includes('const MANAGER_TABS = ["Home", "GettingStarted", "Roster", "Offers", "Discover",'));
check("phone bar order: Home, Roster, Offers, Discover, Money, Menu", appJs.includes('manager: ["Home", "Roster", "Offers", "Discover", "Money", "__menu137"]'));
check("rail carries Discover directly after Offers", appJs.includes('{ icon: "deck", label: "Offers", tab: "Offers", on: t === "Offers" },\n      { icon: "search", label: "Discover", tab: "Discover", on: t === "Discover" },'));
check("Everything/menu rows carry Discover after Offers", appJs.includes('label: "Discover", sub: "Open offers from local businesses, matched to your roster.", tab: "Discover"') && appJs.includes('R("search", "Discover", "Open offers from local businesses, matched to your roster", "Discover")'));
check("the nav item carries the tab-discover433 treatment class", appJs.includes('" tab-discover433"') && themeCss.includes(".tab-item.tab-discover433 .tab-ic::after") && themeCss.includes("background:linear-gradient(120deg,#185BFF,#00B67A); }"));
check("Discover client renders both states and the send flow", appJs.includes("mgrDiscoverPrelaunch433") && appJs.includes("mgrDiscoverCard433") && appJs.includes("mgrDiscoverSend433") && appJs.includes("Almost <span class=\"mgrc-grad\">time.</span>"));
check("pre-launch copy carries no invented numbers or example offers", appJs.includes("Discover opens when your markets go live, and that is coming soon.") && !appJs.includes("Sunrise Bakery"));
check("server: Discover routes + payload builder exist", routerJs.includes("managerDiscover433") && routerJs.includes('seg[1] === "discover"') && routerJs.includes("sourceOfferId433"));
check("server: Discover reads ride memoized lists + one getMany (no serial per-offer gets in the builder)", routerJs.includes("store.getMany(bizIds433.map(") && routerJs.includes('listMemoized210'));
// Jeff's condition: the header logo never sits on a white plate.
// The .brand-lockup wrapper (the shared header lockup in the rail
// head, the phone top bar and the drawer) must carry NO
// background in any stylesheet.
const lockupRules = [...themeCss.matchAll(/\.brand-lockup\s*\{[^}]*\}/g), ...stylesCss.matchAll(/\.brand-lockup\s*\{[^}]*\}/g)].map((m) => m[0]);
check("logo plate rule: .brand-lockup carries no background in any stylesheet", lockupRules.length > 0 && lockupRules.every((r) => !/background/.test(r)), JSON.stringify(lockupRules));
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("build stamps at 2026.12.16-433 in build.js + index.html", buildJs.includes('BUILD_ID = "2026.12.16-433"') && indexHtml.includes("2026.12.16-433") && !indexHtml.includes("2026.12.16-432"));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { console.error("Failing:", fails.join(" | ")); process.exit(1); }
process.exit(0);
