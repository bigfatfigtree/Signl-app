// Times the exact doQuickClaim submit chain against the dev server:
//   POST /auth/register -> PATCH /me/profile -> POST /neighbor/claim-complete
// Usage: node /tmp/time-submit.mjs <port> <seedCount> <runs>
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = parseInt(process.argv[2] || "8941", 10);
const SEED = parseInt(process.argv[3] || "60", 10);
const RUNS = parseInt(process.argv[4] || "3", 10);
const BASE = `http://localhost:${PORT}`;
const ROOT = process.env.APP_ROOT;
const DB = path.join(os.tmpdir(), `signl-time-submit-${PORT}-${Date.now()}.json`);

function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const t0 = performance.now();
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    const ms = performance.now() - t0;
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data, ms };
  };
}

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: ROOT,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL: "jeff@joinsignl.com", ADMIN_PASSWORD: "TimePass!488x", APP_URL: BASE, SIGNL_MAIL_STUB: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

async function waitUp() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return await r.json(); } catch (e) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

try {
  const boot = await waitUp();
  const cat = (boot.creatorCategories || ["Food & Drink"])[0];
  const market = "Virginia Beach";
  console.log(`bootstrap ok. category=${cat}`);

  // Seed roster so claim-complete's fresh market-wide compute has real work.
  const seedClient = client();
  const tSeed0 = performance.now();
  for (let i = 0; i < SEED; i++) {
    const r = await seedClient("POST", "/api/auth/register", {
      role: "creator", quickClaim: true,
      email: `seed${i}@fixtures.dev`, password: "seedpassword1",
      market, city: "Virginia Beach", handle: `seedcreator${i}`,
      primaryPlatform: "instagram",
      audienceStack: { instagram: 1200 + i * 37 }, followerCount: 1200 + i * 37,
      localAudiencePct: 40, categories: [cat],
      agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true,
    });
    if (r.status !== 201) { console.log("seed failed", i, r.status, JSON.stringify(r.data).slice(0, 200)); break; }
  }
  console.log(`seeded ${SEED} creators in ${Math.round(performance.now() - tSeed0)}ms`);

  for (let run = 0; run < RUNS; run++) {
    const c = client();
    const email = `timed${run}-${Date.now()}@fixtures.dev`;
    const reg = await c("POST", "/api/auth/register", {
      role: "creator", quickClaim: true,
      email, password: "timedpassword1",
      market, city: "Norfolk", handle: `timedcreator${run}x${Date.now() % 100000}`,
      primaryPlatform: "instagram",
      audienceStack: { instagram: 5000 }, followerCount: 5000,
      localAudiencePct: 45, categories: [cat],
      agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true,
    });
    if (reg.status !== 201) { console.log(`run ${run}: register FAILED ${reg.status}`, JSON.stringify(reg.data).slice(0, 300)); continue; }
    // The exact PATCH doQuickClaim sends today (facts sync + name).
    const patch = await c("PATCH", "/api/me/profile", {
      city: "Norfolk", categories: [cat], localAudiencePct: 45, audienceStack: { instagram: 5000 },
    });
    const nb = await c("POST", "/api/neighbor/claim-complete", { variant: "generic" });
    const total = reg.ms + patch.ms + nb.ms;
    console.log(`run ${run}: register=${reg.ms.toFixed(0)}ms patch=${patch.ms.toFixed(0)}ms claim-complete=${nb.ms.toFixed(0)}ms | BLOCKING TOTAL (old)=${total.toFixed(0)}ms | register-only (new blocking)=${reg.ms.toFixed(0)}ms | statuses ${reg.status}/${patch.status}/${nb.status}`);
  }
} finally {
  server.kill("SIGKILL");
  try { fs.unlinkSync(DB); } catch (e) {}
}
