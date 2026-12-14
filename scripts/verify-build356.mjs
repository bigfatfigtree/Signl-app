#!/usr/bin/env node
// verify-build356.mjs — Build -356: the press-kit profile design
// (Jeff's order, 2026-12-13). The creator public profile, the
// in-app creator profile, the WYSIWYG profile editor, and the
// business profiles move to the approved media-kit system: album
// cover masthead with the white logo directly on the photo (no
// backing plate, ever), the soft ink gradient #0E4066 -> #0A2E4A
// -> #062137 (blue since Build -382, never the old near-black), the local score as the
// blue-to-green gradient showpiece carrying BOTH the local and
// the total follower counts, numbered tracklist sections, and
// empty = gone on every public surface. All existing content is
// carried: the full rate card with its terms lines, the Visit
// Guarantee and payment protection wording, the stay-on-Magpie
// line, the message-availability note, the Standard Visit panel,
// the self-reported vs measured honesty labels, the -350
// demographics, Charter Creator status, and tier standing.
// Two optional fields are added (creator.engagementPct,
// creator.kitWork, capped at 6 tiles); nothing is required, no
// migration discards or truncates a stored value, and visibility
// rules are unchanged (pending creators stay dark).
// Run: node scripts/verify-build356.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const css = fs.readFileSync(path.join(ROOT, "public/profile356.css"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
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

part("A. Stamp + stylesheet wiring");
check("stamp: -356 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.13-386";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-386"'));
check("index.html loads /profile356.css at the -356 bust", indexHtml.includes('/profile356.css?v=2026.12.13-386'));
check("the stylesheet exists on disk", fs.existsSync(path.join(ROOT, "public/profile356.css")));

part("B. The design system pins");
check("soft ink gradient is the three approved stops (blue, Build -382)", css.includes("#0E4066") && css.includes("#0A2E4A") && css.includes("#062137"));
check("muted ink text is #A9C6DE (blue, Build -382)", css.includes("#A9C6DE"));
check("the old near-black ink never appears in the kit stylesheet", !css.includes("#0D130F"));
check("brand gradient runs blue to green", css.includes("linear-gradient(92deg, #0A9BDB 0%, #00C2A8 55%, #35D465 100%)"));
check("the cover logo sits directly on the photo: no backing plate on .k356-logo", (() => { const r = rule(css, ".k356-cover img.k356-logo {"); return r.length > 0 && r.includes("background: none") && !r.includes("background: #"); })());
check("Book is a rounded rectangle, not a pill", rule(css, ".k356-book {").includes("border-radius: 14px"));
check("no em dash anywhere in the kit stylesheet copy", !css.includes("—"));

part("C. Client render + editor wiring");
check("kit render helpers exist", appJs.includes("function k356CoverHtml") && appJs.includes("function k356ScoreHtml") && appJs.includes("function k356Section"));
check("sections number lazily: an absent section never leaves a numbering gap", appJs.includes('if (!inner) return "";') && appJs.includes('typeof no === "function" ? no() : no'));
check("the public profile renders the kit", appJs.includes("renderPublicProfile") && appJs.includes("k356CoverHtml({ photoUrl: p.photoUrl"));
check("the score carries BOTH counts", appJs.includes("local followers") && appJs.includes("total followers"));
check("honesty labels survive: self-reported wording present", appJs.includes("Self-reported: the creator's own number") && appJs.includes("Self-reported by the creator."));
check("Founding Creator status renders on the cover (Build -362 sanctioned rename of the -356 Charter pin)", appJs.includes("k362FoundingBadgeHtml()") && metaJs.includes("foundingBadge362()"));
check("tier standing renders on the cover", appJs.includes("p.tierBand") && appJs.includes("c.tierBand"));
check("the trust lines ride the new rates section", appJs.includes("BOOKME_GUARANTEE_LINE") && appJs.includes("BOOKME_STAYS_LINE"));
check("the Standard Visit includes panel is in the kit", appJs.includes("What a booking includes") && appJs.includes("visitIncludesHtml"));
check("the owner quote is gated on real reviews", appJs.includes("function k356QuoteHtml") && appJs.includes("const r = (Array.isArray(p.reviews) ? p.reviews : []).find((x) => x && x.comment);"));
check("WYSIWYG editor exists and is wired into the creator Profile tab", appJs.includes("function kit356EditorHtml") && appJs.includes("function kit356Edit") && (appJs.match(/kit356EditorHtml\(u\)/g) || []).length >= 2);
check("the editor preview is built from the creator's own record (prefill)", appJs.includes("function kit356OwnPreviewHtml") && appJs.includes("kit356OwnPreviewHtml(state.user"));
check("editor saves go through PATCH /me/profile and refresh the preview", appJs.includes("kit356PreviewRefresh") && appJs.includes('api("PATCH", "/me/profile"'));
check("the completeness prompt is closable and says the profile was not reset", appJs.includes("Open sections, only if you want them") && appJs.includes("filled from what you already entered") && appJs.includes("state.k356PromptOff"));
check("business surfaces use the kit too", appJs.includes("function bizProfileCardHtml") && appJs.includes("k356CoverHtml({ photoUrl: coverPhoto") && appJs.includes("function renderBrandProfilePage") && appJs.includes("function kit356NatBrandPreviewHtml"));
check("the business editor paints the WYSIWYG card on input", appJs.includes("bindKit356BizCard"));

part("D. Server payload + storage");
check("the payload carries the -350 demographics", routerJs.includes("publicDemographics350(c.audienceDemographics || null"));
check("the payload carries avg views and the kit work tiles", routerJs.includes('avgViews: typeof c.avgViews === "number"') && routerJs.includes("kitWork: kitWorkView356(c)"));
check("kit work is validated and capped at 6", routerJs.includes("const KIT_WORK_MAX_356 = 6") && routerJs.includes("function normalizeKitWork356"));
check("kit work photos must be the creator's own uploads or https images", routerJs.includes('photo.startsWith("/api/users/")') && routerJs.includes("must be one of your own gallery photos"));
check("PATCH accepts the two new optional fields only", routerJs.includes("if (b.engagementPct !== undefined)") && routerJs.includes("if (b.kitWork !== undefined)"));
check("the server-rendered public page is the kit design", metaJs.includes("k356-cover") && metaJs.includes("k356-score") && metaJs.includes("Combined audience"));
check("the server page keeps the honesty label and the guarantee", metaJs.includes("Self-reported: the creator's own number") && metaJs.includes("Visit Guarantee"));
check("kit work reads from the already-loaded record (in-memory map, no store reads)", routerJs.includes("function kitWorkView356(c)") && routerJs.includes("kitWork: kitWorkView356(c)"));

part("E. Served over HTTP (dev server, same handler as production)");
const PORT = 8956;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b356-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b356.dev", ADMIN_PASSWORD: "qa-admin-pass-356" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -356 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-386", String(bootRes.headers.get("x-signl-build")));
  const servedCss = await (await fetch(BASE + "/profile356.css?v=2026.12.13-386")).text();
  check("served profile356.css carries the ink gradient", servedCss.includes("#0E4066") && servedCss.includes("#062137"));
  const servedIndex = await (await fetch(BASE + "/")).text();
  check("served shell references the kit stylesheet", servedIndex.includes("/profile356.css?v=2026.12.13-386"));
  const ghost = await fetch(BASE + "/api/c/no-such-creator-356");
  check("an unknown creator stays dark (404), visibility rules unchanged", ghost.status === 404, String(ghost.status));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build356: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
