#!/usr/bin/env node
// verify-build382.mjs — Build -382: the blue palette swap, the
// Standard Visit one-liner, and the comps check gap (Jeff,
// 2026-12-13). The soft ink gradient goes deep blue (#0E4066 ->
// #0A2E4A -> #062137) with muted ink text #A9C6DE across the kit
// stylesheet and the national pricing band; the -361 small-print
// Standard Visit block becomes ONE line under Rates with the full
// wording in the .svpop info popover (client toggle k382SvInfo,
// server page renders the popover open); the creator dashboard
// home panel's "Open to comps:" line finally carries the check
// mark every other surface has.
// Run: node scripts/verify-build382.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const css = fs.readFileSync(path.join(ROOT, "public/profile356.css"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const metaJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/profile-meta.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }
function rule(cssText, selectorHead) {
  const i = cssText.indexOf(selectorHead);
  if (i < 0) return "";
  const j = cssText.indexOf("}", i);
  return cssText.slice(i, j + 1);
}

part("A. Stamp");
check("stamp: -382 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.13-383";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-383"'));
check("index.html loads /profile356.css at the -382 bust", indexHtml.includes('/profile356.css?v=2026.12.13-383'));

part("B. The blue palette");
check("kit ink gradient is the blue stops", css.includes("--k356-ink: linear-gradient(165deg, #0E4066 0%, #0A2E4A 52%, #062137 100%);"));
check("muted ink text is #A9C6DE", css.includes("--k356-ink-mute: #A9C6DE;"));
check("no green ink stops remain in the kit stylesheet", !css.includes("#1E4A41") && !css.includes("#173B34") && !css.includes("#122E2A") && !css.includes("#A7C8BB"));
check("ghost Book button ink is #0B3556 (color + border)", rule(css, ".k356-book.ghost {").includes("color: #0B3556") && rule(css, ".k356-book.ghost {").includes("border: 1.5px solid #0B3556"));
check("category card shadow is the blue ink rgba", css.includes("box-shadow: 0 8px 26px rgba(6,33,55,.28)"));
check("national pricing band is the blue gradient", themeCss.includes("background: linear-gradient(120deg, #0E4066, #0A2E4A 55%, #062137);"));
check("server audience paragraph muted ink is #A9C6DE", metaJs.includes('color:#A9C6DE">Where their audience lives:'));
check("the cover scrim is untouched (still the photo scrim rgba)", css.includes("rgba(14,32,28,"));

part("C. The Standard Visit one-liner (client)");
check("visitIncludesHtml renders .svline + hidden .svpop", appJs.includes('class="svline"') && appJs.includes('class="svpop" hidden') && appJs.includes('class="svh">Every comped visit includes</div>'));
check("the one-liner copy is the approved line", appJs.includes("<b>The Standard Visit</b>") && appJs.includes("what a comped visit includes"));
check("the info button calls k382SvInfo with the approved aria label", appJs.includes('onclick="return k382SvInfo(event,this)"') && appJs.includes('aria-label="What the Standard Visit includes"'));
check("k382SvInfo exists and toggles like k362BadgeInfo (closes the others)", appJs.includes("function k382SvInfo(ev, btn)") && appJs.includes('document.querySelectorAll(".svpop")'));
check("the popover still carries the rows + the full summary", appJs.includes('class="svfullh">The Standard Visit, in full</div>') && appJs.includes('class="svfull">${esc(text)}</p>') && appJs.includes("${standardVisitRowsHtml()}"));
check("no k361-visitprint remains in the client", !appJs.includes("k361-visitprint"));
check("the three render sites still call visitIncludesHtml unchanged", appJs.includes("${visitIncludesHtml(p.visitIncludes)}") && appJs.includes("whatYouGetHtml(c) + visitIncludesHtml(p.visitIncludes)") && appJs.includes("${visitIncludesHtml(standardVisit().summary)}"));

part("D. The Standard Visit one-liner (server page)");
check("server renders .svline + .svpop with the same heading", metaJs.includes('class="svline"') && metaJs.includes('class="svpop"') && metaJs.includes('class="svh">Every comped visit includes</div>'));
check("server popover carries the full summary in .svfull", metaJs.includes('class="svfull">${escHtml(p.visitIncludes)}</p>'));
check("no k361-visitprint remains on the server", !metaJs.includes("k361-visitprint"));

part("E. One-liner styles");
check("profile356.css carries .svline/.svpop styles", css.includes(".svline {") && css.includes(".svpop {") && css.includes(".svpop .drow") && css.includes(".svpop .svfull"));
check("the popover hides when [hidden]", css.includes(".svpop[hidden] { display: none; }"));
check("the info glyph keeps the approved look (18px circle, #0A6EBD)", rule(css, ".svline .sv-i {").includes("width: 18px") && rule(css, ".svline .sv-i {").includes("border: 1.5px solid #0A6EBD") && rule(css, ".svline .sv-i {").includes("cursor: pointer"));
check("popover headings use the headline ink #0B3556", css.includes(".svpop .svh {") && css.includes("color: #0B3556"));
check("no k361-visitprint styles remain", !css.includes(".k361-visitprint"));

part("F. The comps check on the dashboard home panel");
check("the home panel line carries the check glyph before 'Open to comps:'", appJs.includes('<span style="color:#0a9b8a;font-weight:900">&#10003;</span> Open to comps:'));

part("G. Served over HTTP (dev server, same handler as production)");
const PORT = 8982;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b382-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b382.dev", ADMIN_PASSWORD: "qa-admin-pass-382" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -382 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-383", String(bootRes.headers.get("x-signl-build")));
  const servedCss = await (await fetch(BASE + "/profile356.css?v=2026.12.13-383")).text();
  check("served profile356.css carries the blue ink + the one-liner styles", servedCss.includes("#0E4066") && servedCss.includes("#A9C6DE") && servedCss.includes(".svline {") && servedCss.includes(".svpop[hidden] { display: none; }"));
  const servedTheme = await (await fetch(BASE + "/theme-v3.css?v=2026.12.13-383")).text();
  check("served theme-v3.css carries the blue pricing band", servedTheme.includes("linear-gradient(120deg, #0E4066, #0A2E4A 55%, #062137)"));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build382: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
