// Build -387 verification: ADMIN ACTIVATION TAB (dormant-safe).
// Unit: override precedence across all four surfaces plus
// master-OFF inertness. API E2E against the real dev server:
// gate, state, master roundtrip, people, override writes and
// refusals, bulk, and the existing markets toggle (the tab adds
// no new market-write path). Test store only.
// Run: node scripts/verify-build390.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const require = createRequire(import.meta.url);
const PORT = 8947; const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com"; const ADMIN_PASSWORD = "AdminPass!387x";
const DB = path.join(os.tmpdir(), `signl-verify-build390-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB, "{}");
const store = require("../netlify/functions/lib/store.js");
const national = require("../netlify/functions/lib/national.js");
const activation = require("../netlify/functions/lib/national-activation.js");
let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); } }

console.log("== static ==");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const modSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/activation-admin.js"), "utf8");
check("stamp is 2026.12.15-399 (ship sweep)", buildSrc.includes("2026.12.15-399"));
check("router store.get( count still exactly 610 on the merged tree (production -386/-387 added 2 between -385 and -388; this chain adds none)", (routerSrc.match(/store\.get\(/g) || []).length === 610, String((routerSrc.match(/store\.get\(/g) || []).length));
check("module builds NO market-write path (no setMarketLive, no config:markets write)", !/setMarketLive/.test(modSrc) && !/config:markets/.test(modSrc));
check("client market switch uses the existing markets toggle endpoint", appJs.includes('api("POST", "/admin/markets/toggle"') && appJs.includes("act387ToggleMarket"));
check("gate has the activation case", routerSrc.includes('case "activation"'));
check("client: Activation room gated on markets.view + rail item + render dispatch", appJs.includes('"Activation": ["markets.view"]') && appJs.includes("go('dashboard','Activation')") && appJs.includes('tab === "Activation"'));
check("client: master OFF and ON plain lines present", appJs.includes("Off. National campaigns are closed. Creators only see local work in live markets.") && appJs.includes("On. Every approved creator with a finished profile is activated for national brands and music, in every market."));
check("client: inert note present", appJs.includes("While the master switch is off, the settings below are saved but nothing reaches creators."));
check("client: city picker present (Show cities label, helper, selection state, card hook)", appJs.includes("Show cities") && appJs.includes("Pick one or more cities to see just those.") && appJs.includes("act387CityPick") && appJs.includes("data-act387-market=") && appJs.includes("act387ApplyCityPick"));
check("client: city picker has in-dropdown search, removable chips and Clear all", appJs.includes('id="act387-city-search"') && appJs.includes("Type a city name") && appJs.includes("data-act387-remove=") && appJs.includes("data-act387-clearall") && appJs.includes("Clear all"));
check("client: city picker reads the same markets payload (no new endpoint)", appJs.includes('id="act387-city-list"') && !appJs.slice(appJs.indexOf("Admin: Activation (Build -387)"), appJs.indexOf("async function activateMarketBusinesses")).includes("/admin/activation/markets"));
check("client: no pill buttons and no em dashes in the Activation room", (() => { const f = appJs.slice(appJs.indexOf("Admin: Activation (Build -387)"), appJs.indexOf("async function activateMarketBusinesses")); return !/pill/.test(f) && !f.includes("—"); })());

console.log("== unit: override precedence ==");
{
  const depsOn = { profileCompleteOf: (u) => !!u._complete, isTester: (u) => !!u._tester, activationOn: true, allUsers: async () => pop };
  const depsOff = { ...depsOn, activationOn: false };
  const brand = { role: "business", status: "approved", business: { scope: "national", verifiedAt: "2026-01-01T00:00:00.000Z" } };
  const camp = { status: "open" };
  const eligible = { id: "e1", role: "creator", status: "approved", _complete: true, _tester: false };
  const eligibleOff = { ...eligible, id: "e2", nationalOverride: "off" };
  const unfinishedOn = { id: "e3", role: "creator", status: "approved", _complete: false, _tester: false, nationalOverride: "on" };
  const unfinished = { id: "e4", role: "creator", status: "approved", _complete: false, _tester: false };
  const pendingOn = { id: "e5", role: "creator", status: "pending", _complete: true, _tester: false, nationalOverride: "on" };
  var pop = [eligible, eligibleOff, unfinishedOn, unfinished, pendingOn];
  check("off beats rule eligibility: raiser ineligible with plain reason", national.raiserEligibility(eligibleOff, null, depsOn).eligible === false && /held back/.test(national.raiserEligibility(eligibleOff, null, depsOn).reason));
  check("off: isNationallyActivated false", activation.isNationallyActivated(eligibleOff, depsOn) === false);
  check("off: campaign not visible + hidden reason is the generic line", national.campaignVisibleToCreator(camp, brand, eligibleOff, depsOn) === false && national.campaignHiddenReason(camp, brand, eligibleOff, depsOn) === "This campaign is not open right now.");
  check("on + unfinished: raiser eligible", national.raiserEligibility(unfinishedOn, null, depsOn).eligible === true);
  check("on + unfinished: isNationallyActivated true", activation.isNationallyActivated(unfinishedOn, depsOn) === true);
  check("on + unfinished: campaign visible, no finish-your-profile reason", national.campaignVisibleToCreator(camp, brand, unfinishedOn, depsOn) === true && national.campaignHiddenReason(camp, brand, unfinishedOn, depsOn) === "");
  const discOn = await national.discoveryPopulation(depsOn);
  check("discovery with flag on: eligible + override-on unfinished in; off, plain unfinished, pending out", discOn.map((u) => u.id).sort().join(",") === "e1,e3", discOn.map((u) => u.id).join(","));
  check("pending with hand-seeded override on: not activated anywhere", national.raiserEligibility(pendingOn, null, depsOn).eligible === false && activation.isNationallyActivated(pendingOn, depsOn) === false && national.campaignVisibleToCreator(camp, brand, pendingOn, depsOn) === false);
  console.log("== unit: master OFF inertness ==");
  const discOff = await national.discoveryPopulation(depsOff);
  var pop = [eligible, { ...eligibleOff, nationalOverride: undefined }, unfinishedOn, unfinished, pendingOn].map((u) => { const c = { ...u }; delete c.nationalOverride; return c; });
  const discOffClean = await national.discoveryPopulation(depsOff);
  check("flag OFF: discovery with overrides seeded equals discovery without overrides", discOff.map((u) => u.id).join(",") === discOffClean.map((u) => u.id).join(","), `${discOff.map((u) => u.id)} vs ${discOffClean.map((u) => u.id)}`);
  check("flag OFF: override off does not block a rule-eligible creator", national.raiserEligibility(eligibleOff, null, depsOff).eligible === true && national.campaignVisibleToCreator(camp, brand, eligibleOff, depsOff) === true);
  check("flag OFF: override on does not activate an unfinished creator", national.raiserEligibility(unfinishedOn, null, depsOff).eligible === false && activation.isNationallyActivated(unfinishedOn, { ...depsOff, activationOn: false }) === false);
}

function client() { const jar = new Map(); async function call(method, p, body) { const headers = {}; if (body) headers["Content-Type"] = "application/json"; const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined }); for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } } const text = await res.text(); let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; } return { status: res.status, data }; } return call; }
let server = null;
function startServer() { server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1" }, stdio: ["ignore", "pipe", "pipe"] }); server.stderr.on("data", (d) => process.stderr.write("[server] " + d)); }
async function stopServer() { if (server) { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 500)); server = null; } }
async function waitUp() { for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return true; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); } return false; }
try {
  execFileSync("node", ["scripts/qa-build390-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer(); check("dev server boots", await waitUp());
  const admin = client(), cleo = client(), tmView = client(), tmNone = client();
  check("sign-ins", (await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })).status === 200
    && (await cleo("POST", "/api/auth/login", { email: "cleo387@fixtures.dev", password: "FixturePass!387" })).status === 200
    && (await tmView("POST", "/api/auth/login", { email: "tmview387@fixtures.dev", password: "FixturePass!387" })).status === 200
    && (await tmNone("POST", "/api/auth/login", { email: "tmnone387@fixtures.dev", password: "FixturePass!387" })).status === 200);
  console.log("== gate ==");
  check("non-admin refused on state", (await cleo("GET", "/api/admin/activation/state")).status === 403);
  check("non-admin refused on master write", (await cleo("POST", "/api/admin/activation/master", { on: true })).status === 403);
  check("teammate with markets.view can GET state", (await tmView("GET", "/api/admin/activation/state")).status === 200);
  check("teammate with markets.view is denied writes", (await tmView("POST", "/api/admin/activation/master", { on: true })).status === 403 && (await tmView("POST", "/api/admin/activation/override", { creatorId: "creator-cleo387", override: "off" })).status === 403 && (await tmView("POST", "/api/admin/activation/bulk", { market: "Miami" })).status === 403);
  check("teammate without markets.view is refused GET", (await tmNone("GET", "/api/admin/activation/state")).status === 403);
  console.log("== state + master ==");
  const st0 = await admin("GET", "/api/admin/activation/state");
  check("absent record reads OFF", st0.status === 200 && st0.data.activation.on === false, JSON.stringify(st0.data.activation));
  const mia = (st0.data.markets || []).find((m) => m.name === "Miami");
  check("state markets come from adminMarketRows (Miami approved 2 tester-excluded, complete 1, pending 1)", !!mia && mia.creatorsApproved === 2 && mia.creatorsApprovedComplete === 1 && mia.creatorsPending === 1, JSON.stringify(mia));
  const ma = st0.data.marketActivation && st0.data.marketActivation.Miami;
  check("marketActivation Miami: total 4, approved 3 (tester included), ruleEligible 1 (Cleo only, tester excluded), activatedNow 1", !!ma && ma.total === 4 && ma.approved === 3 && ma.ruleEligible === 1 && ma.activatedNow === 1, JSON.stringify(ma));
  const mOn = await admin("POST", "/api/admin/activation/master", { on: true });
  check("master POST on returns the record", mOn.status === 200 && mOn.data.activation.on === true && !!mOn.data.activation.updatedAt, JSON.stringify(mOn.data));
  const st1 = await admin("GET", "/api/admin/activation/state");
  check("master GET roundtrip reads ON", st1.data.activation.on === true);
  const mOff = await admin("POST", "/api/admin/activation/master", { on: false });
  const st2 = await admin("GET", "/api/admin/activation/state");
  check("master roundtrip back OFF", mOff.data.activation.on === false && st2.data.activation.on === false);
  console.log("== people ==");
  const pAll = await admin("GET", "/api/admin/activation/people");
  check("people lists all 8 creators, masterOn false rides along", pAll.status === 200 && pAll.data.total === 8 && pAll.data.masterOn === false, JSON.stringify({ total: pAll.data.total, masterOn: pAll.data.masterOn }));
  const byId = Object.fromEntries((pAll.data.rows || []).map((r) => [r.id, r]));
  check("people states: Cleo activated, Uma not-activated (profile), Paz not-activated (pending), Hank held, Ona activated by override", byId["creator-cleo387"].nationalState === "activated" && byId["creator-uma387"].nationalState === "not-activated" && /Profile not finished/.test(byId["creator-uma387"].reason) && byId["creator-paz387"].nationalState === "not-activated" && /Not approved/.test(byId["creator-paz387"].reason) && byId["creator-hank387"].nationalState === "held" && byId["creator-ona387"].nationalState === "activated", JSON.stringify(byId));
  const pQ = await admin("GET", "/api/admin/activation/people?q=uma387");
  check("people search matches handle", pQ.data.total === 1 && pQ.data.rows[0].id === "creator-uma387", JSON.stringify(pQ.data).slice(0, 200));
  const pM = await admin("GET", "/api/admin/activation/people?market=Nashville");
  check("people market filter returns the 4 Nashville creators", pM.data.total === 4, String(pM.data.total));
  console.log("== override writes ==");
  const oPend = await admin("POST", "/api/admin/activation/override", { creatorId: "creator-paz387", override: "on" });
  check("override on refused for pending creator", oPend.status === 400 && /not approved/.test(oPend.data.error || ""), JSON.stringify(oPend.data));
  const oTest = await admin("POST", "/api/admin/activation/override", { creatorId: "creator-tess387", override: "on" });
  check("override on refused for tester", oTest.status === 400, JSON.stringify(oTest.data));
  const o404 = await admin("POST", "/api/admin/activation/override", { creatorId: "nope-387", override: "on" });
  check("override on a missing record is 404", o404.status === 404);
  const oUma = await admin("POST", "/api/admin/activation/override", { creatorId: "creator-uma387", override: "on" });
  check("override on for approved unfinished creator lands and row reads activated", oUma.status === 200 && oUma.data.row.override === "on" && oUma.data.row.nationalState === "activated", JSON.stringify(oUma.data));
  const oCleo = await admin("POST", "/api/admin/activation/override", { creatorId: "creator-cleo387", override: "off" });
  check("override off lands and row reads held", oCleo.status === 200 && oCleo.data.row.nationalState === "held", JSON.stringify(oCleo.data));
  const oClear = await admin("POST", "/api/admin/activation/override", { creatorId: "creator-cleo387", override: null });
  check("override clear removes the setting and row reads activated again", oClear.status === 200 && oClear.data.row.override === null && oClear.data.row.nationalState === "activated", JSON.stringify(oClear.data));
  console.log("== bulk ==");
  const bulk = await admin("POST", "/api/admin/activation/bulk", { market: "Nashville" });
  check("bulk Nashville: 2 changed (Nash + Nina), 1 already on (Ona), 1 held off untouched (Hank), 0 skipped", bulk.status === 200 && bulk.data.changed === 2 && bulk.data.alreadyOn === 1 && bulk.data.heldOff === 1 && bulk.data.skipped === 0, JSON.stringify(bulk.data));
  const pAfter = await admin("GET", "/api/admin/activation/people?market=Nashville");
  const afterById = Object.fromEntries((pAfter.data.rows || []).map((r) => [r.id, r]));
  check("bulk never overwrote the hold: Hank still off, Ona still on, Nash and Nina now on", afterById["creator-hank387"].override === "off" && afterById["creator-ona387"].override === "on" && afterById["creator-nash387"].override === "on" && afterById["creator-nina387"].override === "on", JSON.stringify(afterById));
  console.log("== market flip through the existing route ==");
  const flip = await admin("POST", "/api/admin/markets/toggle", { market: "Miami", live: true });
  check("existing toggle flips Miami live and reports launch nudges", flip.status === 200 && flip.data.live === true && !!flip.data.launchNudges, JSON.stringify(flip.data).slice(0, 250));
  const stLive = await admin("GET", "/api/admin/activation/state");
  check("Activation state reads the same live flag the toggle wrote", (stLive.data.markets || []).find((m) => m.name === "Miami").live === true);
  const flipOff = await admin("POST", "/api/admin/markets/toggle", { market: "Miami", live: false });
  check("toggle back off", flipOff.status === 200 && flipOff.data.live === false);
  const dbEnd = JSON.parse(fs.readFileSync(DB, "utf8"));
  const flags = (dbEnd["config:markets"] && dbEnd["config:markets"].flags) || {};
  check("end: zero markets live in the test store, master flag OFF", Object.values(flags).every((v) => !v) && !(dbEnd["config:nationalActivation"] && dbEnd["config:nationalActivation"].on), JSON.stringify({ flags, act: dbEnd["config:nationalActivation"] }));
} catch (e) { check("suite completed without exception", false, String(e && e.stack || e)); }
finally { await stopServer(); }
console.log(`\nverify-build390: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
