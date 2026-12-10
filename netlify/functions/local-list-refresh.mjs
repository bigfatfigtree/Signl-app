// Magpie Local List snapshot refresh trigger (Build -304).
//
// The payload behind GET /api/public/local-list is
// PRECOMPUTED: the build that used to run on the request path
// (five full prefix scans + O(N^2) points math; live 504s at
// 31s on 2026-12-10) runs in the local-list-refresh-background
// function (15-minute budget) and stores one record at
// config:localListSnapshot. The GET serves that record in one
// fetch and never builds — the per-endpoint in-process memos
// were effectively always cold on Netlify's ephemeral
// instances. This schedule just fires the background function
// every 5 minutes; the compute fits the background budget and
// never touches a request path.
//
// Auth: when SIGNL_SWEEP_TOKEN is set in the Netlify
// environment, the call carries it as the x-signl-sweep-token
// header and the background function requires it. Netlify
// scheduled functions can only be invoked by the schedule;
// they are not reachable over HTTP.
export const config = { schedule: "*/5 * * * *" };

export default async () => {
  const base = process.env.APP_URL || "https://app.magpielocal.com";
  const headers = { "Content-Type": "application/json" };
  if (process.env.SIGNL_SWEEP_TOKEN) headers["x-signl-sweep-token"] = process.env.SIGNL_SWEEP_TOKEN;
  try {
    const res = await fetch(`${base}/.netlify/functions/local-list-refresh-background`, { method: "POST", headers, body: "{}" });
    const text = await res.text();
    console.log(`Magpie local list snapshot refresh: HTTP ${res.status} ${text.slice(0, 300)}`);
    return new Response(JSON.stringify({ ok: res.ok, status: res.status }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("Magpie local list snapshot refresh call failed:", e);
    return new Response(JSON.stringify({ ok: false, error: String(e && e.message || e) }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
};
