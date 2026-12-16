#!/usr/bin/env node
// Build -432 timing harness: Jeff's manager Home + Notifications
// "take forever to load", measured the production way — the
// local file store answers in ~0ms, so every store read rides
// the Blobs latency shim (scripts/blobs-latency-shim.cjs,
// 45ms per modeled round trip) and the harness counts the
// round trips each endpoint burns. Same seed, same shim, two
// trees: build431 (the "before": its manager/notifications
// code is byte-identical to production -430 on these paths)
// and build432 (the "after").
//
// Seed scale (mirrors the Dec 16 production register): ~730
// users (689 creators, 27 businesses, partners, 1 manager with
// a 12-creator roster), 180 offers across all 27 businesses,
// 120 bookings, 4,000 messages, 60 manager invite records.
//
// Run: node scripts/time-build432.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const TREE_AFTER = path.join(here, "..");
const TREE_BEFORE = path.join(here, "..", "..", "signl-app-build431");
const SHIM = path.join(here, "blobs-latency-shim.cjs");
const PASS = "fixture-pass-432";

// ---------- seed ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const D1 = "2026-11-01T00:00:00.000Z";
const iso = (ms) => new Date(ms).toISOString();
const NOW = Date.now();

function seedData() {
  const data = {};
  const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
  // The manager Jeff plays: agency set, 12 roster creators.
  addUser({ id: "mgr-432", role: "manager", email: "mgr@b432.dev", name: "Timing Manager", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, manager: { agencyName: "Timing Agency", contactName: "Timing Manager", createdAt: D1, demo: false } });
  const rosterIds = [];
  for (let i = 0; i < 12; i++) {
    const id = `cr-r${i}`;
    rosterIds.push(id);
    addUser({ id, role: "creator", email: `${id}@b432.dev`, name: `Roster Creator ${i}`, passwordSalt: salt, passwordHash: hash, status: i % 3 === 0 ? "pending" : "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { handle: `roster${i}`, managerId: "mgr-432", managerMode: i % 2 ? "monitor" : "full", categories: ["Food & Drink"], localAudiencePct: 55, audienceStack: { instagram: 900 }, totalAudience: 900, followerCount: 900, hasPhoto: true, bio: "Roster fixture.", neighborhood: "East Nashville", languages: ["English"], avgViews: 1200 } });
  }
  const otherCreators = [];
  for (let i = 0; i < 677; i++) {
    const id = `cr-o${i}`;
    otherCreators.push(id);
    addUser({ id, role: "creator", email: `${id}@b432.dev`, name: `Creator ${i}`, passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { handle: `creator${i}`, categories: ["Food & Drink"], localAudiencePct: 40, audienceStack: { instagram: 700 }, totalAudience: 700, followerCount: 700, hasPhoto: true } });
  }
  const bizIds = [];
  for (let i = 0; i < 27; i++) {
    const id = `biz-${i}`;
    bizIds.push(id);
    addUser({ id, role: "business", email: `${id}@b432.dev`, name: `Business ${i}`, passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, business: { name: `Business ${i}`, category: "Restaurant", neighborhood: "Downtown", city: "Nashville", about: "Fixture business.", photoUrls: [`https://example.com/b${i}.jpg`], gallery: [`https://example.com/b${i}.jpg`] } });
  }
  for (let i = 0; i < 3; i++) {
    addUser({ id: `pt-${i}`, role: "partner", email: `pt-${i}@b432.dev`, name: `Partner ${i}`, passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, partner: { name: `Partner Org ${i}`, type: "media", signupSource: `ptsrc${i}` } });
  }
  // Offers: 180 — 36 to the roster, 144 spread over other creators.
  let oi = 0;
  const mkOffer = (creatorId) => {
    const id = `of-${oi}`;
    const businessId = bizIds[oi % bizIds.length];
    data[`offer:${id}`] = { id, creatorId, businessId, businessName: `Business ${oi % bizIds.length}`, title: `Offer ${oi}`, kind: "comp", status: oi % 5 === 0 ? "open" : "open", whatComped: "Dinner for two", market: "Nashville", createdAt: iso(NOW - (oi + 1) * 3600e3), updatedAt: iso(NOW - (oi + 1) * 3600e3) };
    oi++;
  };
  for (const cid of rosterIds) { mkOffer(cid); mkOffer(cid); mkOffer(cid); }
  for (let i = 0; i < 144; i++) mkOffer(otherCreators[i % otherCreators.length]);
  // Bookings: 120.
  for (let i = 0; i < 120; i++) {
    const id = `bk-${i}`;
    data[`booking:${id}`] = { id, offerId: `of-${i % 180}`, creatorId: i < 24 ? rosterIds[i % 12] : otherCreators[i % otherCreators.length], businessId: bizIds[i % bizIds.length], status: "booked", createdAt: iso(NOW - i * 86400e3), visitDate: iso(NOW - (i % 7) * 86400e3) };
  }
  // Messages: 4,000 across the platform; 240 involve the manager.
  for (let i = 0; i < 4000; i++) {
    const id = `ms-${i}`;
    const mgrThread = i < 240;
    data[`message:${id}`] = { id, fromId: mgrThread ? (i % 2 ? "mgr-432" : rosterIds[i % 12]) : otherCreators[i % otherCreators.length], toId: mgrThread ? (i % 2 ? rosterIds[i % 12] : "mgr-432") : bizIds[i % bizIds.length], body: "Fixture message.", createdAt: iso(NOW - i * 60e3) };
  }
  // Manager invites: 60 platform-wide, 15 of them the manager's.
  for (let i = 0; i < 60; i++) {
    const id = `mi-${i}`;
    data[`mgrinvite:${id}`] = { id, managerId: i < 15 ? "mgr-432" : `mgr-other-${i % 5}`, entries: [{ name: "Invited One", handle: `inv${i}` }], status: "submitted", createdAt: iso(NOW - i * 86400e3) };
  }
  // Notes for the manager: 25.
  for (let i = 0; i < 25; i++) {
    const id = `nt-${i}`;
    data[`note:mgr-432:${id}`] = { id, userId: "mgr-432", kind: "offer_received", text: `Fixture note ${i}`, data: {}, createdAt: iso(NOW - i * 3600e3), readAt: i % 2 ? iso(NOW - i * 1800e3) : null };
  }
  return data;
}

// ---------- run one tree ----------
async function measureTree(label, root, port) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `signl-time432-${label}-`));
  const dbPath = path.join(tmp, "db.json");
  const tripsPath = path.join(tmp, "trips.jsonl");
  fs.writeFileSync(dbPath, JSON.stringify(seedData()));
  fs.writeFileSync(tripsPath, "");
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: `http://127.0.0.1:${port}`, ADMIN_EMAIL: "admin@b432.dev", ADMIN_PASSWORD: PASS, NODE_OPTIONS: `--require ${SHIM}`, BLOBS_TRIPS_LOG: tripsPath, BLOBS_RTT_MS: "45" };
  for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "META_APP_ID", "META_APP_SECRET", "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"]) delete env[k];
  const server = spawn("node", ["scripts/dev-server.mjs", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let serverLog = "";
  server.stderr.on("data", (d) => { serverLog += d; });
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 80; i++) { try { const r = await fetch(base + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 250)); }
    const login = async (email) => {
      const res = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: PASS }) });
      if (res.status !== 200) throw new Error(`login ${email}: ${res.status}`);
      const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      return sc.map((c) => c.split(";")[0]).join("; ");
    };
    const tripsSince = (offset) => {
      const lines = fs.readFileSync(tripsPath, "utf8").split("\n").filter(Boolean).slice(offset);
      return lines.reduce((a, l) => a + (JSON.parse(l).trips || 0), 0);
    };
    const tripLines = () => fs.readFileSync(tripsPath, "utf8").split("\n").filter(Boolean).length;
    const timed = async (cookie, p) => {
      const off = tripLines();
      const t0 = Date.now();
      const res = await fetch(base + p, { headers: { cookie } });
      const body = await res.json().catch(() => null);
      const ms = Date.now() - t0;
      return { ms, trips: tripsSince(off), status: res.status, body };
    };
    const out = { label, endpoints: {} };
    const mgr = await login("mgr@b432.dev");
    const cr = await login("cr-r0@b432.dev");
    const eps = [
      ["manager summary", mgr, "/api/manager/summary"],
      ["manager home", mgr, "/api/manager/home"],
      ["manager notifications?full=1", mgr, "/api/notifications?full=1"],
      ["creator notifications?full=1", cr, "/api/notifications?full=1"],
    ];
    for (const [name, cookie, p] of eps) {
      const cold = await timed(cookie, p);
      const warms = [];
      for (let i = 0; i < 3; i++) warms.push(await timed(cookie, p));
      warms.sort((a, b) => a.ms - b.ms);
      out.endpoints[name] = { coldMs: cold.ms, coldTrips: cold.trips, warmMs: warms[1].ms, warmTrips: warms[1].trips, status: cold.status };
    }
    return out;
  } finally {
    try { server.kill("SIGKILL"); } catch (e) { /* gone */ }
    if (serverLog && process.env.TIME432_DEBUG) process.stderr.write(serverLog.slice(-2000));
  }
}

const before = await measureTree("build431", TREE_BEFORE, 9241);
const after = await measureTree("build432", TREE_AFTER, 9242);
console.log("\n=== Build -432 timing (45ms modeled Blobs round trip; ~730 users, 180 offers, 4,000 messages) ===");
for (const name of Object.keys(before.endpoints)) {
  const b = before.endpoints[name], a = after.endpoints[name];
  console.log(`${name}:`);
  console.log(`  before (-431): cold ${b.coldMs}ms / ${b.coldTrips} trips · warm ${b.warmMs}ms / ${b.warmTrips} trips (HTTP ${b.status})`);
  console.log(`  after  (-432): cold ${a.coldMs}ms / ${a.coldTrips} trips · warm ${a.warmMs}ms / ${a.warmTrips} trips (HTTP ${a.status})`);
}
fs.writeFileSync(path.join(os.tmpdir(), "time-build432-results.json"), JSON.stringify({ before, after }, null, 2));
