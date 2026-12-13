#!/usr/bin/env node
// verify-build355.mjs — Build -355: the signed-out intro film reaches
// the bottom of the screen in the iOS in-app browser (Jeff's order,
// 2026-12-12). CSS only. The intro stage and the film were sized by
// position: fixed; inset: 0 and width/height: 100% alone, with the
// stage and film backgrounds white; on iOS the layout/visual
// viewport mismatch left the fixed stage short of the bottom edge
// and the uncovered strip rendered white. The fix pins the stage
// and the film to the dynamic viewport height: height: 100% first
// (fallback), height: 100dvh second, in .intro-stage and in
// .intro-video/.intro-poster, with object-fit: cover retained.
// Nothing else moves: the Skip control, the -349 sign-in surface
// (.entry-*/.signin-*), the film asset, overlay content,
// positioning and timing are all untouched. The intro.css
// cache-bust moves design-intro-10 -> design-intro-11 and the
// stamp moves to 2026.12.13-357.
// Run: node scripts/verify-build355.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const introCss = fs.readFileSync(path.join(ROOT, "public/intro.css"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }

// Extract one CSS rule block (selector header through its closing brace).
function rule(selectorHead) {
  const i = introCss.indexOf(selectorHead);
  if (i < 0) return "";
  const j = introCss.indexOf("}", i);
  return introCss.slice(i, j + 1);
}

part("A. Stamp + cache-bust");
check("stamp: -355 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.13-357";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-357"'));
check("index.html references intro.css at design-intro-11", indexHtml.includes("/intro.css?v=design-intro-11"));
check("index.html no longer references design-intro-10", !indexHtml.includes("design-intro-10"));

part("B. The dvh pins");
const stage = rule(".intro-stage {");
check(".intro-stage carries height: 100% followed by height: 100dvh",
  stage.includes("height: 100%;\n  height: 100dvh;"), stage);
check(".intro-stage keeps position: fixed; inset: 0 and its white ground",
  stage.includes("position: fixed;") && stage.includes("inset: 0;") && stage.includes("background: #ffffff;") && stage.includes("overflow: hidden;"), stage);
const film = rule(".intro-video,\n.intro-poster {");
check(".intro-video/.intro-poster carries height: 100% followed by height: 100dvh",
  film.includes("height: 100%;\n  height: 100dvh;"), film);
check(".intro-video/.intro-poster retains object-fit: cover",
  film.includes("object-fit: cover;") && film.includes("object-position: center;"), film);
check("intro.css carries exactly two 100dvh pins (stage + film, nothing else)",
  (introCss.match(/100dvh/g) || []).length === 2, String((introCss.match(/100dvh/g) || []).length));

part("C. Untouched surfaces");
const EXPECTED_SKIP = `.intro-skip {
  position: absolute;
  top: calc(16px + env(safe-area-inset-top));
  right: 16px;
  z-index: 3;
  appearance: none;
  border: 0;
  cursor: pointer;
  padding: 9px 20px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  color: #0b0d0c;
  font-family: "Instrument Sans", sans-serif;
  font-size: 0.92rem;
  font-weight: 700;
  box-shadow: 0 2px 14px rgba(11, 13, 12, 0.22);
}`;
check(".intro-skip rule is byte-identical to the pre--355 rule", rule(".intro-skip {") === EXPECTED_SKIP, rule(".intro-skip {"));
const entryBg = rule(".entry-bg {");
check(".entry-bg (the -349 sign-in surface) carries NO dvh pin", entryBg.length > 0 && !entryBg.includes("100dvh") && entryBg.includes("height: 100%;"), entryBg);
check("reduced-motion intro rule survives (film hands to sign-in)",
  introCss.includes("@media (prefers-reduced-motion: reduce)") && introCss.includes(".intro-video { display: none; }"));

part("D. Served over HTTP (dev server, same handler as production)");
const PORT = 8955;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b355-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b355.dev", ADMIN_PASSWORD: "qa-admin-pass-355" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -355 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-357", String(bootRes.headers.get("x-signl-build")));
  const servedCss = await (await fetch(BASE + "/intro.css?v=design-intro-11")).text();
  check("served intro.css carries both dvh pins", servedCss.includes("height: 100%;\n  height: 100dvh;") && (servedCss.match(/100dvh/g) || []).length === 2);
  const servedIndex = await (await fetch(BASE + "/")).text();
  check("served shell references design-intro-11", servedIndex.includes("/intro.css?v=design-intro-11"));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build355: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
