#!/usr/bin/env node
// Build -495 verification: creator rate display (show / quote /
// flexible), Jeff ordered 2026-12-26.
//
// Proves, against a throwaway local DB:
//   - rateDisplay defaults to "show" everywhere (payloads carry
//     the normalized value, the rate card prints the price);
//   - PATCH /me/profile accepts exactly the three values and
//     rejects anything else (400), and never touches paidRate;
//   - quote mode: the public profile payload + rate card carry
//     NO price on the paid rows (price null + the quote marker),
//     paidRate itself stays on the record for booking math, the
//     discovery card carries rateDisplay, and the SSR /c/ page
//     prints "Contact for quote" and never the number (JSON-LD
//     included);
//   - flexible mode: the price prints with the Flexible marker
//     on the rate card and the SSR page;
//   - show mode after switching back prints the price again.
//
// Run: node scripts/verify-build495.mjs

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8935;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "test-admin-password-495";

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok ${name}`); }
  else { failed++; console.error(`FAIL ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-495-"));
const dbFile = path.join(tmp, "db.json");
let server = null;
function startServer() {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: root,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1", APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
}
async function stopServer() {
  if (!server) return;
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 400));
  server = null;
}
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return; } catch (e) { /* not up */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not come up");
}
function makeClient() {
  const jar = new Map();
  const api = async function (method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const part of setCookie.split(/,(?=[^;]+=)/)) {
      const m = part.trim().match(/^([^=]+)=([^;]*)/);
      if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); }
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* html */ }
    return { status: res.status, data, text };
  };
  api.raw = async function (p) {
    const res = await fetch(BASE + p);
    return { status: res.status, text: await res.text() };
  };
  return api;
}
const uniq = () => Math.random().toString(36).slice(2, 9);
async function login(email, password) {
  const c = makeClient();
  const r = await c("POST", "/api/auth/login", { email, password });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status}`);
  return c;
}
async function approve(admin, userId) {
  const r = await admin("POST", "/api/admin/review", { userId, decision: "approve" });
  if (r.status !== 200) throw new Error("approve failed: " + JSON.stringify(r.data));
}

try {
  startServer();
  await waitUp();
  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const anon = makeClient();

  const handle = `rd${uniq()}x`;
  const email = `${handle}@gmail.com`;
  const reg = await anon("POST", "/api/auth/register", {
    role: "creator", name: "Rate Display Creator", email, password: "password123",
    market: "Hampton Roads", city: "Norfolk", handle,
    categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals",
    followerCount: 3000, avgViews: 900, localAudiencePct: 62, bio: "",
    agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
  });
  if (reg.status !== 200 && reg.status !== 201) throw new Error("register failed: " + reg.status + " " + JSON.stringify(reg.data).slice(0, 200));
  const creator = await login(email, "password123");
  const me0 = await creator("GET", "/api/auth/me");
  const userId = me0.data.user.id;
  await approve(admin, userId);

  const setRate = await creator("PATCH", "/api/me/profile", { paidRate: 150 });
  check("paid rate $150 saves", setRate.status === 200 && setRate.data.user.creator.paidRate === 150, JSON.stringify(setRate.data).slice(0, 200));
  await creator("PATCH", "/api/me/profile", { publicPage: true });

  // ---- default: show ----
  let pub = await anon("GET", `/api/c/${handle}`);
  check("default profile payload rateDisplay is 'show'", pub.status === 200 && pub.data.profile.rateDisplay === "show", `${pub.status} ${JSON.stringify(pub.data && pub.data.profile && pub.data.profile.rateDisplay)}`);
  let paidRow = (pub.data.profile.rateCard || []).find((r) => r.kind === "paid");
  check("default rate card paid row prints the price", !!paidRow && paidRow.price === 150 && paidRow.rateDisplay === "show", JSON.stringify(paidRow));
  let ssr = await anon.raw(`/c/${handle}`);
  check("default SSR page prints $150 and no Contact for quote", ssr.status === 200 && ssr.text.includes("$150") && !ssr.text.includes("Contact for quote"), `${ssr.status}`);

  // ---- save path validation ----
  const bad = await creator("PATCH", "/api/me/profile", { rateDisplay: "hidden" });
  check("invalid rateDisplay rejected with 400", bad.status === 400, `${bad.status}`);
  const afterBad = await creator("GET", "/api/auth/me");
  check("invalid save changed nothing", rateDisplayOf(afterBad.data.user.creator) === "show" && afterBad.data.user.creator.paidRate === 150, JSON.stringify(afterBad.data.user.creator.rateDisplay));
  function rateDisplayOf(c) { return c && (c.rateDisplay === "quote" || c.rateDisplay === "flexible") ? c.rateDisplay : "show"; }

  // ---- quote ----
  const setQ = await creator("PATCH", "/api/me/profile", { rateDisplay: "quote" });
  check("quote saves", setQ.status === 200 && setQ.data.user.creator.rateDisplay === "quote", JSON.stringify(setQ.data).slice(0, 200));
  check("quote save leaves paidRate at 150 (booking math intact)", setQ.data.user.creator.paidRate === 150, `${setQ.data.user.creator.paidRate}`);
  pub = await anon("GET", `/api/c/${handle}`);
  paidRow = (pub.data.profile.rateCard || []).find((r) => r.kind === "paid");
  check("quote profile payload carries rateDisplay 'quote'", pub.data.profile.rateDisplay === "quote", JSON.stringify(pub.data.profile.rateDisplay));
  check("quote rate card paid row: no price, quote marker", !!paidRow && paidRow.price === null && paidRow.rateDisplay === "quote", JSON.stringify(paidRow));
  check("quote payload still carries paidRate 150 for booking math", pub.data.profile.paidRate === 150, `${pub.data.profile.paidRate}`);
  ssr = await anon.raw(`/c/${handle}`);
  check("quote SSR page prints Contact for quote", ssr.status === 200 && ssr.text.includes("Contact for quote"), `${ssr.status}`);
  check("quote SSR page never prints the rate ($150 absent, JSON-LD price absent)", !ssr.text.includes("$150") && !/"price":\s*150/.test(ssr.text), "");

  // discovery card (business viewer)
  const biz = makeClient();
  const breg = await biz("POST", "/api/auth/register", {
    role: "business", name: "Biz Owner", email: `bizrd-${uniq()}@gmail.com`, password: "password123",
    market: "Hampton Roads", city: "Norfolk", businessName: "Rate Display Diner", category: "Restaurant", planId: "growth", agreedTerms: true, agreedPostCompliance: true,
  });
  if (breg.status !== 200 && breg.status !== 201) throw new Error("business register failed: " + breg.status);
  const disc = await biz("GET", "/api/discover?market=Virginia%20Beach&paid=1");
  const card = (disc.data.creators || []).find((c) => c.userId === userId);
  check("discovery card carries rateDisplay 'quote'", !!card && card.profile.rateDisplay === "quote", JSON.stringify(card && card.profile && card.profile.rateDisplay));
  check("discovery paid=1 still lists the quote creator (paid lane filter unchanged)", !!card, "");

  // ---- flexible ----
  const setF = await creator("PATCH", "/api/me/profile", { rateDisplay: "flexible" });
  check("flexible saves", setF.status === 200 && setF.data.user.creator.rateDisplay === "flexible", JSON.stringify(setF.data).slice(0, 200));
  pub = await anon("GET", `/api/c/${handle}`);
  paidRow = (pub.data.profile.rateCard || []).find((r) => r.kind === "paid");
  check("flexible rate card paid row: price + flexible marker", !!paidRow && paidRow.price === 150 && paidRow.rateDisplay === "flexible", JSON.stringify(paidRow));
  ssr = await anon.raw(`/c/${handle}`);
  check("flexible SSR page prints $150 with the Flexible marker", ssr.status === 200 && ssr.text.includes("$150") && ssr.text.includes("Flexible"), `${ssr.status}`);

  // ---- back to show ----
  const setS = await creator("PATCH", "/api/me/profile", { rateDisplay: "show" });
  check("show saves", setS.status === 200 && setS.data.user.creator.rateDisplay === "show", `${setS.status}`);
  ssr = await anon.raw(`/c/${handle}`);
  check("show SSR page prints $150 again, no Contact for quote", ssr.text.includes("$150") && !ssr.text.includes("Contact for quote"), "");

  console.log(`\nverify-build495: ${passed} passed, ${failed} failed`);
  await stopServer();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error("verify-build495 error:", e);
  await stopServer();
  process.exit(2);
}
