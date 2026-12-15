#!/usr/bin/env node
// Build -379 fixture suite: manager dashboard page-readiness.
// mgrReadiness379 computes an 8-item readiness array from the
// creator record already in memory (zero new store reads);
// managerCreatorRow309 carries readiness (+ markets when >1);
// GET /manager/summary counts gain unclaimed (seats + invited-
// not-joined) and bookingsThisMonth (one bounded allBookings()
// read, the memoized list /manager/home already performs).
// Client: readiness chips on roster cards, full checklist in the
// (i) detail, a Page readiness card on the creator page, and
// UNCLAIMED / BOOKINGS THIS MONTH tiles on both summary cards.
// Run: node scripts/verify-build379.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");

console.log("== stamp ==");
check("BUILD_ID is 2026.12.15-411", buildJs.includes('exports.BUILD_ID = "2026.12.15-411"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-411"'));

console.log("== server statics ==");
check("mgrReadiness379 present", routerJs.includes("function mgrReadiness379(u)"));
const hStart = routerJs.indexOf("function mgrReadiness379(u)");
const hEnd = routerJs.indexOf("function managerCreatorRow309", hStart);
const hSlice = hStart >= 0 && hEnd > hStart ? routerJs.slice(hStart, hEnd) : "";
check("readiness: 8 items in order with exact labels",
  ["photo|Profile photo", "handles|Social handles", "languages|Languages", "topics|Topics they post about", "rates|Rates", "about|About", "neighborhood|Neighborhood", "avgviews|Average views"].every((s) => { const [id, label] = s.split("|"); return hSlice.includes(`{ id: "${id}", label: "${label}"`); }) &&
  ["photo", "handles", "languages", "topics", "rates", "about", "neighborhood", "avgviews"].every((id, i, a) => i === 0 || hSlice.indexOf(`id: "${id}"`) > hSlice.indexOf(`id: "${a[i - 1]}"`)));
check("readiness: photo mirrors the row photoUrl test", hSlice.includes("!!(c.hasPhoto || c.photoUrlExternal)"));
check("readiness: handles uses channelsFor226 + the count-only row rule", hSlice.includes("channelsFor226(u)") && hSlice.includes("r.followers != null && !r.handle && !r.url"));
check("readiness: rates covers paidRate / licensingFee / compCategories minus PAID_COMP", hSlice.includes("c.paidRate") && hSlice.includes("c.licensingFee") && hSlice.includes("x !== PAID_COMP"));
check("readiness: about is the 40-char bio rule", hSlice.includes('String(c.bio || "").trim().length >= 40'));
check("readiness: zero store reads in the helper", !hSlice.includes("store.get(") && !hSlice.includes("store.list"));
const rowStart = routerJs.indexOf("function managerCreatorRow309");
const rowEnd = routerJs.indexOf("async function managerInvites309", rowStart);
const rowSlice = rowStart >= 0 && rowEnd > rowStart ? routerJs.slice(rowStart, rowEnd) : "";
check("row carries readiness", rowSlice.includes("readiness: mgrReadiness379(u)"));
check("row carries markets only when more than one listed market", rowSlice.includes("listed379.length > 1") && rowSlice.includes("markets: listed379.map((e) => e.market)"));
const sStart = routerJs.indexOf('seg[1] === "summary"');
const sEnd = routerJs.indexOf('seg[1] === "creator"', sStart);
const sSlice = sStart >= 0 && sEnd > sStart ? routerJs.slice(sStart, sEnd) : "";
check("summary handler slice contains unclaimed", sSlice.includes("unclaimed"));
check("summary handler slice contains bookingsThisMonth", sSlice.includes("bookingsThisMonth"));
check("summary: unclaimed = seatState seat + invited rows (id === null)", sSlice.includes('"seat"') && sSlice.includes("r.id === null"));
check("summary: sanctioned allBookings usage for bookingsThisMonth", sSlice.includes("await allBookings()") && sSlice.includes("bookingsThisMonth379"));
check("summary: month-start pattern + expired/cancelled excluded", sSlice.includes("monthStart379.setDate(1)") && sSlice.includes('b.status !== "expired"') && sSlice.includes('b.status !== "cancelled"'));
check("router store.get( count is 608 (604 at the -379 baseline: the -375 base was 602 and Build -378 reviews added exactly 2 bounded gets; + 2 sanctioned from Build -380: the public manager-application duplicate guard's single email-index get and the admin manager-application review's single mgrapply: get, both bounded single-record gets) + 1 sanctioned from the no-self-matching build (2026-12-14): the deal-respond accept path's single bounded point get of the deal's business record for the self-pair check (the apply/accept/feed/board pair checks ride getMany and add no store.get() occurrences) + 1 sanctioned from the local affiliate lane ship (2026-12-14): the affiliate accept route's single bounded get of the offer's business record (tracked link + notification; the self-match addendum's pair check rides that same get and the board filter rides getMany)", (routerJs.match(/store\.get\(/g) || []).length === 608, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== client statics ==");
check("mgrReadinessChips379 present in app.js", appJs.includes("function mgrReadinessChips379(c)"));
check("chips: green Page ready when nothing missing", appJs.includes("Page ready") && appJs.includes("mgrc-chip-green"));
check("chips: exact amber short labels", ["No photo", "Handles missing", "No languages", "No topics", "No rates", "No About", "No neighborhood", "No avg views"].every((s) => appJs.includes(`"${s}"`)));
check("chips wrapped in mgrc-flags379", appJs.includes("mgrc-flags379"));
check("mgrc-flags379 CSS in theme-v3.css", themeCss.includes(".mgrc-flags379"));
check("Page readiness in app.js (roster detail + creator card)", (appJs.match(/Page readiness/g) || []).length >= 2);
check("roster detail checklist rows Done / Still missing", appJs.includes('"Done" : "Still missing"') || appJs.includes('? "Done" : "Still missing"'));
check("creator card hero: of 8 ready", appJs.includes("of 8 ready"));
check("tiles wired in roster summary card", appJs.includes("counts.unclaimed") && appJs.includes("counts.bookingsThisMonth"));
check("tiles: UNCLAIMED + BOOKINGS THIS MONTH labels in both summary cards", (appJs.match(/UNCLAIMED/g) || []).length >= 2 && (appJs.match(/BOOKINGS THIS MONTH/g) || []).length >= 2);
check("markets plural line: join up to 3, else first two + N more", appJs.includes("c.markets.join(") && appJs.includes("more`"));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build379-") + "/db.json";
const PW = "verify-build379-pass";
const SALT = "verifybuild379salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
{
  const seed = {};
  const mkUser = (id, over) => {
    const u = Object.assign({ id, email: `${id.toLowerCase()}@fixtures.dev`, name: id, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs - 86400000), tester: false }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
  };
  mkUser("mgrA379", { role: "manager", manager: { agencyName: "Readiness Fixtures A" } });
  mkUser("mgrB379", { role: "manager", manager: { agencyName: "Readiness Fixtures B" } });
  mkUser("complete379", { role: "creator", creator: { handle: "complete379", managerId: "mgrA379", hasPhoto: true, audienceStack: { instagram: 9000 }, platformLinks: { instagram: { handle: "complete379" } }, languages: ["English"], categories: ["Food & Drink"], paidRate: 150, bio: "Complete creator bio that is comfortably over forty characters long.", neighborhood: "East Nashville", avgViews: 4200, localAudiencePct: 40, audienceMarkets: [{ market: "Austin", pct: 20 }] } });
  mkUser("partial379", { role: "creator", creator: { handle: "partial379", managerId: "mgrA379", hasPhoto: true, audienceStack: { tiktok: 5000 }, languages: [], categories: ["Music"], paidRate: null, licensingFee: null, compCategories: [], bio: "short", neighborhood: "", localAudiencePct: 30 } });
  mkUser("seat379", { role: "creator", creator: { handle: "seat379", managerId: "mgrA379", seatState: "seat", audienceStack: { instagram: 1200 } } });
  mkUser("other379", { role: "creator", creator: { handle: "other379", managerId: "mgrB379", hasPhoto: true, audienceStack: { instagram: 3000 }, languages: ["English"], categories: ["Music"] } });
  seed["mgrinvite:inv379a"] = { id: "inv379a", managerId: "mgrA379", status: "submitted", createdAt: iso(nowMs - 86400000), entries: [{ name: "Invited Ivy", handle: "invitedivy379", platform: "instagram", market: "Nashville" }] };
  seed["booking:bk379a"] = { id: "bk379a", creatorId: "complete379", status: "booked", createdAt: iso(nowMs) };
  seed["booking:bk379b"] = { id: "bk379b", creatorId: "complete379", status: "booked", createdAt: iso(nowMs - 40 * 86400000) };
  seed["booking:bk379c"] = { id: "bk379c", creatorId: "other379", status: "booked", createdAt: iso(nowMs) };
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9379;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(id) {
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `${id.toLowerCase()}@fixtures.dev`, password: PW }) });
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
}
async function get(p, cookie) {
  const headers = {}; if (cookie) headers.Cookie = cookie;
  const r = await fetch(BASE + p, { headers });
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch (e) {}
  return { status: r.status, text, data };
}

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== behavior (live fixture): manager A summary ==");
  const aLogin = await login("mgrA379");
  check("manager A login works", aLogin.status === 200 && !!aLogin.cookie, `${aLogin.status}`);
  const sumA = await get("/api/manager/summary", aLogin.cookie);
  check("A summary 200", sumA.status === 200, `${sumA.status} ${sumA.text.slice(0, 160)}`);
  const rosterA = (sumA.data && sumA.data.roster) || [];
  const complete = rosterA.find((r) => r.id === "complete379");
  const partial = rosterA.find((r) => r.id === "partial379");
  check("complete379 readiness all done", !!complete && Array.isArray(complete.readiness) && complete.readiness.length === 8 && complete.readiness.every((r) => r.done), JSON.stringify(complete && complete.readiness));
  check("complete379 markets [Nashville, Austin]", !!complete && JSON.stringify(complete.markets) === JSON.stringify(["Nashville", "Austin"]), JSON.stringify(complete && complete.markets));
  const expectedPartial = { photo: true, handles: false, languages: false, topics: true, rates: false, about: false, neighborhood: false, avgviews: false };
  check("partial379 readiness matches the expected map item by item", !!partial && Array.isArray(partial.readiness) && partial.readiness.every((r) => expectedPartial[r.id] === r.done), JSON.stringify(partial && partial.readiness));
  check("counts.roster = 3", !!sumA.data && sumA.data.counts && sumA.data.counts.roster === 3, JSON.stringify(sumA.data && sumA.data.counts));
  check("counts.unclaimed = 2 (seat + invited)", !!sumA.data && sumA.data.counts && sumA.data.counts.unclaimed === 2, JSON.stringify(sumA.data && sumA.data.counts));
  check("counts.bookingsThisMonth = 1", !!sumA.data && sumA.data.counts && sumA.data.counts.bookingsThisMonth === 1, JSON.stringify(sumA.data && sumA.data.counts));
  check("no B-roster id anywhere in A summary JSON", !sumA.text.includes("other379"));

  console.log("== behavior: creator detail + scoping ==");
  const cross = await get("/api/manager/creator/other379", aLogin.cookie);
  check("A GET /manager/creator/other379 -> 404", cross.status === 404, `${cross.status}`);
  const det = await get("/api/manager/creator/partial379", aLogin.cookie);
  check("A GET /manager/creator/partial379 -> 200 with readiness", det.status === 200 && !!det.data && !!det.data.creator && Array.isArray(det.data.creator.readiness), `${det.status}`);
  const bLogin = await login("mgrB379");
  check("manager B login works", bLogin.status === 200 && !!bLogin.cookie, `${bLogin.status}`);
  const sumB = await get("/api/manager/summary", bLogin.cookie);
  check("B summary contains other379 and NOT complete379", sumB.status === 200 && sumB.text.includes("other379") && !sumB.text.includes("complete379"), `${sumB.status}`);
  const anon = await get("/api/manager/summary", null);
  check("anon GET /manager/summary refused (401 auth gate; the handler's own gate is 403 for non-managers)", anon.status === 401 || anon.status === 403, `${anon.status}`);
  const creatorLogin = await login("complete379");
  const creatorTry = await get("/api/manager/summary", creatorLogin.cookie);
  check("non-manager (creator) GET /manager/summary -> 403", creatorTry.status === 403, `${creatorTry.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -379 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
