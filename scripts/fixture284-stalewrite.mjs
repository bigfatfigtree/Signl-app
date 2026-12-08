#!/usr/bin/env node
// Build -284 fixture: perform ONE stale whole-record write
// through the real store, the exact @raleighfamilyadventure
// mechanism — a copy of the user record as it looked BEFORE a
// decision (status "pending", decision fields cleared, or the
// status field missing entirely in "missing" mode), carrying
// one fresh field change (staleWrite284), written back over
// the decided record. The store's status lock is the only
// thing that can keep the decision intact.
//
// Usage: node scripts/fixture284-stalewrite.mjs <dbPath> <userId> [pending|missing]
// Prints one JSON line: { beforeStatus, afterStatus,
// afterReviewedBy, marker } read back through the store.
import { createRequire } from "node:module";

const [db, userId, mode] = process.argv.slice(2);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = db;

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store");

const before = await store.get(`user:${userId}`);
if (!before) {
  console.log(JSON.stringify({ error: `no record for ${userId}` }));
  process.exit(2);
}
const stale = { ...before, reviewedBy: null, reviewedAt: null, staleWrite284: new Date().toISOString() };
if (mode === "missing") delete stale.status;
else stale.status = "pending";
await store.set(`user:${userId}`, stale);
const after = await store.get(`user:${userId}`);
console.log(JSON.stringify({
  beforeStatus: before.status || null,
  afterStatus: after.status || null,
  afterReviewedBy: after.reviewedBy || null,
  marker: after.staleWrite284 || null,
}));
