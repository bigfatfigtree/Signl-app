#!/usr/bin/env node
// QA seed for the Build -335 rendered proof: one approved
// business, one approved creator with an $80 listed licensing
// fee, and one delivered comped post between them. Seeds
// through the real API against a throwaway local DB, writes
// .qa-tmp/qa335-state.json, then keeps the dev server alive for
// the Playwright driver (scripts/qa-build335.py).
// Run: node scripts/qa-build335-seed.mjs

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8955;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "<MASKED_SECRET_001>";

let passed = 0;
let failed = 0;
let currentPart = "boot";
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build335-"));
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
    try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not come up");
}

function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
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
    try { data = JSON.parse(text); } catch (e) { /* html error page */ }
    return { status: res.status, data, text };
  };
}

const uniq = () => Math.random().toString(36).slice(2, 9);
let n = 0;
function creatorPayload(overrides = {}) {
  n += 1;
  return {
    role: "creator",
    name: `License Creator ${n}`,
    email: `lic${n}-${uniq()}@fixtures.dev`,
    password: "<redacted>",
    market: "Hampton Roads",
    city: "Norfolk",
    handle: `lic${n}${uniq()}`,
    categories: ["Food & Drink"],
    compCategories: ["Restaurant meals"],
    tierBand: "Locals",
    followerCount: 3000,
    avgViews: 900,
    localAudiencePct: 62,
    bio: "",
    agreedHonestPosts: true,
    agreedFtcDisclosure: true,
    agreedPostCompliance: true,
    agreedTerms: true, agreedPostCompliance: true,
    ...overrides,
  };
}
async function registerCreator(overrides = {}) {
  const c = makeClient();
  const payload = creatorPayload(overrides);
  const r = await c("POST", "/api/auth/register", payload);
  return { client: c, payload, res: r, user: r.data && r.data.user };
}
async function registerBusiness(admin, planId, businessName) {
  const c = makeClient();
  const r = await c("POST", "/api/auth/register", {
    role: "business",
    name: "Biz Owner",
    email: `biz-${uniq()}@fixtures.dev`,
    password: "<redacted>",
    market: "Hampton Roads",
    city: "Norfolk",
    businessName,
    category: "Restaurant",
    planId,
    agreedTerms: true, agreedPostCompliance: true,
  });
  if (r.status === 201) {
    await admin("POST", "/api/admin/review", { userId: r.data.user.id, decision: "approve" });
    await admin("POST", "/api/admin/businesses/activate", { userId: r.data.user.id });
  }
  return { client: c, res: r, user: r.data && r.data.user };
}
async function adminClient() {
  const c = makeClient();
  const r = await c("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (r.status !== 200) throw new Error("admin login failed: " + r.status);
  return c;
}
async function countEvents(admin, type) {
  const r = await admin("GET", `/api/admin/events?type=${encodeURIComponent(type)}&limit=2000`);
  return (r.data.events || []).length;
}
async function momentumOf(client) {
  const me = await client("GET", "/api/auth/me");
  return me.data.user.momentum;
}
function editDb(fn) {
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  fn(db);
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 1));
}

const DAY = 24 * 3600 * 1000;
let postN = 0;
async function deliveredPost(admin, bizC, creatorReg, offerBody) {
  await admin("POST", "/api/admin/review", { userId: creatorReg.user.id, decision: "approve" });
  const off = await bizC("POST", "/api/offers", { spots: 1, creatorId: creatorReg.user.id, ...offerBody });
  if (off.status !== 201) throw new Error("offer failed: " + JSON.stringify(off.data));
  const acc = await creatorReg.client("POST", `/api/offers/${off.data.offer.id}/accept`, { visitDate: "2026-10-21" });
  if (acc.status !== 201) throw new Error("accept failed: " + JSON.stringify(acc.data));
  const conf = await bizC("POST", `/api/bookings/${acc.data.booking.id}/confirm`, {});
  if (conf.status !== 200) throw new Error("confirm failed: " + JSON.stringify(conf.data));
  postN += 1;
  const post = await creatorReg.client("POST", "/api/posts", { bookingId: acc.data.booking.id, url: `https://www.instagram.com/p/license${postN}/`, disclosedComp: true });
  if (post.status !== 201) throw new Error("post failed: " + JSON.stringify(post.data));
  return { offer: off.data.offer, booking: acc.data.booking, post: post.data.post };
}

try {
  startServer();
  await waitUp();
  const admin = await adminClient();
  const bizC = makeClient();
  const bizRes = await bizC("POST", "/api/auth/register", {
    role: "business", name: "Biz Owner", email: "biz335@proof.test", password: "<REDACTED_SECRET>",
    market: "Hampton Roads", city: "Norfolk", businessName: "Clearinghouse Kitchen",
    category: "Restaurant", planId: "self-service", agreedTerms: true, agreedPostCompliance: true,
  });
  if (bizRes.status !== 201) throw new Error("business register failed: " + JSON.stringify(bizRes.data).slice(0, 200));
  await admin("POST", "/api/admin/review", { userId: bizRes.data.user.id, decision: "approve" });
  await admin("POST", "/api/admin/businesses/activate", { userId: bizRes.data.user.id });
  const feeC = await registerCreator({ password: "<REDACTED_SECRET>" });
  await admin("POST", "/api/admin/review", { userId: feeC.user.id, decision: "approve" });
  const setFee = await feeC.client("PATCH", "/api/me/profile", { licensingFee: 80 });
  if (setFee.status !== 200) throw new Error("fee set failed: " + JSON.stringify(setFee.data).slice(0, 200));
  const v1 = await deliveredPost(admin, bizC, feeC, { title: "Comp dinner 335", whatComped: "Meal for two, on us", dollarCap: 100 });
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const post = db[`post:${v1.post.id}`];
  const state = {
    base: BASE,
    bizEmail: "biz335@proof.test", bizPw: "Proof335!biz",
    creatorEmail: feeC.payload.email, creatorPw: "Proof335!creator",
    postId: v1.post.id, bookingId: v1.booking.id, reportToken: post.reportToken,
    dbFile,
  };
  fs.writeFileSync(".qa-tmp/qa335-state.json", JSON.stringify(state, null, 1));
  console.log("QA335 SEEDED", JSON.stringify(state));
  await new Promise(() => {});
} catch (e) {
  console.error("SEED ERROR", e && e.stack || e);
  process.exit(1);
}
