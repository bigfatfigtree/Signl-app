// Build -432 timing harness shim (test tooling only, never
// shipped): wraps the store module's exported reads/writes with
// a Netlify Blobs latency model so local timings reason about
// PRODUCTION per-request cost, per the LOADER RULE — local file
// store reads are ~0ms and prove nothing about the live app.
//
// Model (RTT = BLOBS_RTT_MS, default 45ms, one Blobs HTTPS
// round trip at production latency):
//   get           -> 1 trip
//   set           -> 1 trip
//   listKeys(n)   -> ceil(n/1000) trips (Blobs list paging)
//   getMany(n)    -> ceil(n/12) trips (the store's fetchValues
//                    runs bounded-concurrency chunks of 12,
//                    awaited chunk by chunk)
//   list(n rows)  -> 1 + ceil(n/12) trips (listKeys + getMany)
// Every wrapped call appends {op, trips} as a JSON line to
// BLOBS_TRIPS_LOG so the harness can count round trips per
// measured request.
const Module = require("node:module");
const fs = require("node:fs");

const RTT = parseFloat(process.env.BLOBS_RTT_MS || "45");
const LOG = process.env.BLOBS_TRIPS_LOG || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function log(op, trips) {
  if (!LOG) return;
  try { fs.appendFileSync(LOG, JSON.stringify({ op, trips }) + "\n"); } catch (e) { /* counting is best-effort */ }
}

let patched = false;
function wrap(store) {
  if (!store || typeof store.get !== "function" || store.__blobsShim432) return;
  const origGet = store.get, origSet = store.set, origList = store.list,
    origGetMany = store.getMany, origListKeys = store.listKeys;
  store.get = async (k) => { const v = await origGet(k); log("get", 1); await sleep(RTT); return v; };
  store.set = async (k, v) => { const r = await origSet(k, v); log("set", 1); await sleep(RTT); return r; };
  store.listKeys = async (p) => { const ks = await origListKeys(p); const t = Math.max(1, Math.ceil(ks.length / 1000)); log("listKeys", t); await sleep(t * RTT); return ks; };
  store.getMany = async (keys) => { const rows = await origGetMany(keys); const t = Math.max(1, Math.ceil((keys || []).length / 12)); log("getMany", t); await sleep(t * RTT); return rows; };
  store.list = async (p) => { const rows = await origList(p); const t = 1 + Math.ceil(rows.length / 12); log("list", t); await sleep(t * RTT); return rows; };
  store.__blobsShim432 = true;
}

const origLoad = Module._load;
Module._load = function (request, parent) {
  const out = origLoad.apply(this, arguments);
  if (!patched && /(^|[\\/])store$/.test(request)) {
    patched = true;
    try { wrap(out); } catch (e) { /* the harness reports raw timings if the wrap fails */ }
  }
  return out;
};
