#!/usr/bin/env node
// verify-build317.mjs — Build -317: the claim platform picker is
// a tile grid (Jeff, 2026-12-10 23:20 ET, from his own screenshot
// of the claim page: "Make this cleaner and visually appealing.
// How you select these.").
//
// Proven here:
//   A. Source pins — the stamp; the claim screen renders the
//      tile control (platformTilesHtml) while the full form and
//      profile keep the chip control; all 17 brand glyphs ship;
//      the tile CSS (uniform grids, gradient selected state,
//      hidden-tail rule) is in theme-v3; the pick keeps the
//      hidden-input + sync contract (pickPlatformTile writes
//      #c85-platform and runs syncClaimPlatform).
//   B. Behavioral — against the dev server on a fixture store:
//      the Fabiola rule end to end at the API the claim posts
//      to. A TikTok-only quick claim (primaryPlatform tiktok,
//      a count on the TikTok row ONLY, nothing on Instagram)
//      registers clean and the record carries primaryPlatform
//      tiktok, a tiktok-only stack, and a tiktok.com profile
//      URL. A claim whose only count sits on a NON-primary row
//      also passes (the -297 rule). A claim with no count
//      anywhere is still refused — the gate is any-platform,
//      not no-gate.
// Run: node scripts/verify-build317.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 8947;
const BASE = `http://localhost:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-build317-${Date.now()}.json`);
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const theme3 = fs.readFileSync(path.join(root, "public/theme-v3.css"), "utf8");

check("BUILD_ID is 2026.12.10-317", buildJs.includes('exports.BUILD_ID = "2026.12.10-317"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-317"') && indexHtml.includes("/app.js?v=2026.12.10-317") && !indexHtml.includes("2026.12.10-316"));
check("claim screen renders the tile picker", appSrc.includes('platformTilesHtml("c85-platform", d.platform, "syncClaimPlatform")'));
check("claim screen no longer renders chips", !appSrc.includes('platformChipsHtml("c85-platform"'));
check("full form + profile keep the chip picker", appSrc.includes('platformChipsHtml("jc-platform"') && appSrc.includes('platformChipsHtml("p-platform"'));
const GLYPH_IDS = ["instagram", "tiktok", "youtube", "facebook", "pinterest", "snapchat", "threads", "x", "linkedin", "twitch", "reddit", "kick", "bluesky", "discord", "spotify", "patreon", "substack"];
check("all 17 platform glyphs ship", GLYPH_IDS.every((id) => new RegExp(`\\n  ${id}: "`).test(appSrc)), GLYPH_IDS.filter((id) => !new RegExp(`\\n  ${id}: "`).test(appSrc)).join(","));
check("lead four are Instagram, TikTok, YouTube, Facebook", appSrc.includes('PLATFORM_MAIN4_317 = ["instagram", "tiktok", "youtube", "facebook"]'));
check("pick keeps the hidden-input + sync contract", appSrc.includes("function pickPlatformTile(btn, id, syncName)") && appSrc.includes("input.value = val;") && appSrc.includes('window[syncName]'));
check("expander exists and starts open for a tail pick", appSrc.includes("function togglePlatformMore(btn)") && appSrc.includes("tail.some((p) => p.id === sel)"));
check("tile CSS: uniform grids", theme3.includes(".ptgrid-main { display: grid; grid-template-columns: 1fr 1fr;") && theme3.includes(".ptgrid-tail { display: grid; grid-template-columns: repeat(3, 1fr);"));
check("tile CSS: hidden tail stays hidden under grid display", theme3.includes(".ptgrid-tail[hidden] { display: none; }"));
check("tile CSS: selected state is the blue-to-green gradient", theme3.includes(".ptile.on {") && theme3.includes("var(--grad) border-box") && theme3.includes(".ptile.on .ptile-ic { fill: url(#ptgrad317); }"));
check("no pill styling on the tiles", theme3.includes(".ptile { display: flex;") && !/\.ptile \{[^}]*border-radius: 999px/.test(theme3));

// --- B: behavioral — the Fabiola rule at the register API -----
console.log("== B: TikTok-only claim at the register API ==");
fs.writeFileSync(DB, "{}");
const server = spawn("node", ["scripts/dev-server.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", ADMIN_EMAIL: "jeff@joinsignl.com", ADMIN_PASSWORD: "<redacted>", APP_URL: "https://app.magpielocal.com" },
  stdio: "ignore",
});
try {
  check("dev server boots", await waitForServer());
  const AGREE = { agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true };

  const tt = client();
  const ttReg = await tt("POST", "/api/auth/register", {
    role: "creator", quickClaim: true, email: "tiktokonly317@fixtures.dev", password: "<redacted>",
    market: "Miami", city: "Miami", handle: "tiktokonly317", primaryPlatform: "tiktok",
    audienceStack: { tiktok: 4200 }, followerCount: 4200, localAudiencePct: 60,
    categories: ["Food & Drink"], ...AGREE,
  });
  check("TikTok-only claim registers (2xx)", ttReg.status >= 200 && ttReg.status < 300, JSON.stringify(ttReg.data).slice(0, 200));
  const ttc = (ttReg.data.user || {}).creator || {};
  check("record primaryPlatform is tiktok", ttc.primaryPlatform === "tiktok", JSON.stringify(ttc.primaryPlatform));
  check("record stack is tiktok-only (no instagram count)", ttc.audienceStack && ttc.audienceStack.tiktok === 4200 && !ttc.audienceStack.instagram, JSON.stringify(ttc.audienceStack));
  check("record profile URL is the TikTok one", (ttc.primaryProfileUrl || "").includes("tiktok.com/@tiktokonly317"), ttc.primaryProfileUrl);

  const cross = client();
  const crossReg = await cross("POST", "/api/auth/register", {
    role: "creator", quickClaim: true, email: "crossrow317@fixtures.dev", password: "<redacted>",
    market: "Miami", city: "Miami", handle: "crossrow317", primaryPlatform: "instagram",
    audienceStack: { tiktok: 900 }, localAudiencePct: 40, ...AGREE,
  });
  check("count on a non-primary row alone also satisfies the claim (2xx)", crossReg.status >= 200 && crossReg.status < 300, JSON.stringify(crossReg.data).slice(0, 200));

  const none = client();
  const noneReg = await none("POST", "/api/auth/register", {
    role: "creator", quickClaim: true, email: "nocount317@fixtures.dev", password: "<redacted>",
    market: "Miami", city: "Miami", handle: "nocount317", primaryPlatform: "tiktok",
    localAudiencePct: 40, ...AGREE,
  });
  check("no count anywhere is still refused (400)", noneReg.status === 400 && /follower count is required/.test(noneReg.data.error || ""), JSON.stringify(noneReg.data).slice(0, 200));
} finally {
  server.kill("SIGTERM");
  try { fs.unlinkSync(DB); } catch (e) { /* ignore */ }
}

console.log(`\nBuild -317 verification: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
