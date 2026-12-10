// Magpie Local List snapshot refresh — BACKGROUND function
// (Build -304). Netlify runs *-background functions with a
// 15-minute budget and answers the caller 202 immediately.
//
// The Local List compute (refreshLocalListSnapshot304 in
// lib/router.js) lives here and ONLY here: GET
// /api/public/local-list used to run five full prefix scans
// plus O(N^2) points math on the request path (live probe
// 2026-12-10: 504s at 31s), behind an in-process memo that is
// effectively always cold on Netlify's ephemeral instances.
// The compute runs here on the */5 schedule
// (local-list-refresh.mjs) and on the handler's throttled
// read-path nudge; it stores one record at
// config:localListSnapshot and the GET serves that record,
// never builds.
//
// Auth: the caller must carry the SIGNL_SWEEP_TOKEN as the
// x-signl-sweep-token header (fail closed when unset). Body
// may be JSON { force: true } to bypass the freshness skip.
const { runLocalListRefresh304 } = require("./lib/router");

exports.handler = async (event) => {
  const token = process.env.SIGNL_SWEEP_TOKEN || "";
  const headers = event.headers || {};
  const given = headers["x-signl-sweep-token"] || headers["X-Signl-Sweep-Token"] || "";
  if (!token || given !== token) {
    return { statusCode: 403, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: "forbidden" }) };
  }
  let force = false;
  try { force = !!(event.body && JSON.parse(event.body).force); } catch (e) { /* empty body is fine */ }
  try {
    const out = await runLocalListRefresh304({ force });
    console.log("Magpie local list snapshot refresh:", JSON.stringify(out));
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, refresh: out }) };
  } catch (e) {
    console.error("Magpie local list snapshot refresh failed:", e);
    return { statusCode: 500, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: false, error: String((e && e.message) || e) }) };
  }
};
