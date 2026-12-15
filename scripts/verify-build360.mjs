#!/usr/bin/env node
// verify-build360.mjs — Build -360: profile polish pass
// (Jeff's feedback on the -359 desktop render, 2026-12-13).
// Three items, both renderers, both viewports: (1) the desktop
// three-card row (snapshot / rates / includes) stretches to one
// even height so no card leaves a blank hole, and the snapshot
// card composes its tiles to fill (a lone tile goes full width
// at poster scale, the source note pins to the card foot);
// (2) categories leave the About chip row and become a standout
// designed listing: an ink checklist card under its own
// 'What <First> posts about' section, kept separate from the
// open-to-comps checklist (same category values, presentation
// only, empty = gone); (3) the Recent work video/post area
// (kit tiles + Work embeds + Top posts embeds) stays present
// and designed. No data, gates, visibility, or market state
// changed.
// Run: node scripts/verify-build360.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const css = fs.readFileSync(path.join(ROOT, "public/profile356.css"), "utf8");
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

part("A. Stamp + wiring");
check("stamp: -360 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-398";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-398"'));
check("index.html loads /profile356.css at the -360 bust", indexHtml.includes('/profile356.css?v=2026.12.15-398'));

part("B. CTA copy: no 'Book ... on Magpie' CTA anywhere on the profile surface");
const ctaBad = /(Book [^<"{]*on Magpie<|Book on Magpie<)/;
check("client renderers carry no 'Book on Magpie' CTA string", !ctaBad.test(appJs.replace(/\/\/[^\n]*Book on Magpie[^\n]*/g, "")));
check("server renderer carries no 'Book on Magpie' CTA string", !ctaBad.test(metaJs));
check("client public Book buttons read Book <FirstName>", appJs.includes('>Book ${esc(firstName356)}</button>') && appJs.includes('>Book ${esc(firstName356)}</a>'));
check("server Book links read Book <FirstName>", metaJs.includes('>Book ${escHtml(firstName)}</a>'));
check("editor preview closing button reads Book <FirstName>", appJs.includes('<span class="k356-book">Book ${esc(firstName)}</span>'));
check("legacy book-me card button reads Book <FirstName>", appJs.includes('>Book ${esc((p.name || "them")'));
check("trust/legal sentences that merely mention Magpie are untouched", appJs.includes("Bookings that start on Magpie stay on Magpie") && metaJs.includes("Bookings that start on Magpie stay on Magpie") && metaJs.includes("Paying businesses can message this creator right here on Magpie."));

part("C. Sticky bar gone");
check("no bookme-sticky markup in either profile renderer", !appJs.includes("bookme-sticky") && !metaJs.includes("bookme-sticky"));

part("D. Composition pins");
check("composition is scoped under .k357", css.includes(".public-profile.k357") && css.includes("body.k357-public"));
check("signed-out chrome suppression is pinned", css.includes("body.k357-public .topbar"));
check("Anton carries the massive name", css.includes("font-family: Anton") && css.includes(".k357 .k356-cover h1.k356-name"));
check("mobile cover is full-bleed and viewport tall", css.includes(".public-profile.k357 .k356-cover") && css.includes("height: 78vh"));
check("mobile name is viewport scaled", css.includes("font-size: 17.5vw"));
check("mobile score number is viewport scaled", css.includes("font-size: 34vw"));
check("desktop split masthead grid exists", css.includes("grid-template-columns: 42% 58%"));
check("desktop panel exists and the cover overlay hides at desktop", css.includes(".k357-panel") && css.includes(".public-profile.k357 .k356-cover-id { display: none; }"));
check("standalone score + under-band button hide at desktop (panel carries both)", css.includes(".public-profile.k357 > .k356-score { display: none; }"));
check("everywhere becomes a horizontal stat band at desktop", css.includes(".k357-sec-everywhere .k356-card { display: flex"));
check("snapshot/rates/includes row exists in both renderers", appJs.includes('class="k357-row3"') && metaJs.includes('class="k357-row3"'));
check("desktop close is panel-less on cream", css.includes(".public-profile.k357 .k356-closing { background: none"));
check("gallery is posters, not a scroll strip", css.includes(".k357-gallery { display: grid") && appJs.includes("k357-gal-first") && metaJs.includes("k357-gal-first"));
check("quote is poster scale", css.includes(".k357 .k356-quote .q { font-size: 30px"));
check("social quick links fold onto the cover in both renderers", appJs.includes("socialsHtml: profileHeaderSocialsHtml(p)") && metaJs.includes('class="k357-socials"'));
check("desktop panel is built in both renderers", appJs.includes("function k357PanelHtml") && metaJs.includes("const panel357"));
check("platform strip is built in both renderers", appJs.includes("function k357StripHtml") && metaJs.includes("const strip357"));
check("rates trust wording has a designed tick-row home", css.includes(".k357 .k356-trust p:before"));
check("message note has a designed card home (server)", metaJs.includes('class="k356-card k357-msg"'));
check("proof cards use card language in both renderers", appJs.includes('class="wcard k356-card"') && metaJs.includes('class="wcard k356-card"'));
check("server shell loads Anton and suppresses chrome on the served profile", metaJs.includes("family=Anton") && metaJs.includes('id="k357-shell"'));
check("business surfaces do not carry the .k357 composition root", !appJs.includes('class="k356 k357 biz') && appJs.includes("function bizProfileCardHtml"));


part("D2. Build -359 pins");
check("count is the score headline in both renderers", appJs.includes('k356-big k356-grad-text k359-count') && metaJs.includes('k356-big k356-grad-text k359-count'));
check("lead line reads local followers in <market> in both renderers", appJs.includes('local followers in ${esc(o.market') && metaJs.includes('local followers in ${escHtml(view.market)}'));
check("percentage is a smaller secondary element in both renderers", appJs.includes('k359-pct') && appJs.includes('% local') && metaJs.includes('k359-pct') && metaJs.includes('% local'));
check("total followers at readable size in the showpiece in both renderers", appJs.includes('k359-total') && appJs.includes('total followers') && metaJs.includes('k359-total') && metaJs.includes('total followers'));
check("count sizing is pinned in CSS (mobile vw + panel)", css.includes('.k356-score .k359-count { font-size: 19vw') && css.includes('.k357-panel-score .k359-count { font-size: 60px'));
check("demographics block builder exists in both renderers", appJs.includes('function k359DemoHtml') && metaJs.includes('const demo359'));
check("demographics block is empty when no record (empty = gone)", appJs.includes('if (!d) return "";') && metaJs.includes('if (!d) return "";'));
check("demographics block shows gender + age bars with the -356 honesty label", appJs.includes('Audience breakdown') && appJs.includes('Who follows') && appJs.includes('Age groups') && appJs.includes('confirmed by the creator. A rough guide') && metaJs.includes('Audience breakdown') && metaJs.includes('confirmed by the creator. A rough guide'));
check("demographics block rides the audience panel in both renderers", appJs.includes('breakdownHtml + k359DemoHtml(p)') && metaJs.includes('${demo359}'));
check("About is one designed card in both renderers", appJs.includes('k359-aboutcard') && metaJs.includes('k359-aboutcard') && css.includes('.k359-aboutcard'));
check("bio gets the quote treatment in both renderers", appJs.includes('k359-bio') && metaJs.includes('k359-bio') && css.includes('.k359-bio'));
check("open-to comps are checklist rows in both renderers", appJs.includes('function k359CompRowsHtml') && metaJs.includes('compRows359') && css.includes('.k359-openrow'));
check("no plain-paragraph bio or loose comp line remains in the kit About", !appJs.includes('p.bio ? `<p>${esc(p.bio)}</p>`') && !metaJs.includes('p.bio ? `<p>${escHtml(p.bio)}</p>`'));
check("photo tiles are bigger with a top-weighted crop", css.includes('.k357-gal-first { height: 320px') && css.includes('.k357-gal-item { height: 210px') && css.includes('object-position: 50% 25%'));
check("desktop masthead can grow for the demographics panel", css.includes('min-height: 740px'));
check("business surfaces still carry no .k359 composition root of their own", !appJs.includes('k356 k359') && !appJs.includes('k357 biz'));

part("D3. Build -360 pins");
check("three-card row stretches to one even height (no blank hole)", css.includes(".public-profile.k357 .k357-row3 { align-items: stretch; }") && css.includes(".public-profile.k357 .k357-row3 .k356-card { flex: 1 1 auto; }") && css.includes(".public-profile.k357 .k357-row3 .visit-mint { flex: 1 1 auto; }"));
check("snapshot card composes to fill: tiles centre, lone tile poster scale, note pinned to foot", css.includes(".k357 .k357-sec-snapshot .k356-tiles { flex: 1 1 auto; align-content: center; }") && css.includes(".k357 .k357-sec-snapshot .k356-tile:only-child .n { font-size: 52px; }") && css.includes(".k357 .k357-sec-snapshot .k356-srcnote { margin-top: auto;"));
check("categories builder exists in both renderers", appJs.includes("function k360CatsHtml") && metaJs.includes("const cats360"));
check("categories render as a designed ink checklist card in both renderers", appJs.includes('class="k360-catcard"') && appJs.includes('class="k360-catrow"') && metaJs.includes('class="k360-catcard"') && metaJs.includes('class="k360-catrow"') && css.includes(".k360-catcard") && css.includes(".k360-catrow"));
check("categories carry their own section identity in both renderers", appJs.includes("posts about`, k360CatsHtml") && metaJs.includes("posts about`, cats360"));
check("categories are empty = gone in both renderers", appJs.includes('if (!list.length) return "";') && metaJs.includes('if (!list.length) return "";'));
check("no category chip row remains in any kit About (public, detail, editor, server)", !appJs.includes('class="k356-cats"') && !metaJs.includes('class="k356-cats"'));
check("open-to-comps checklist stays its own element, unmerged", appJs.includes("function k359CompRowsHtml") && metaJs.includes("compRows359") && !appJs.includes("k360CatsHtml(p.compCategories"));
check("editor preview categories section is tappable to a real editor sheet (no dead tap target)", appJs.includes('key === "categories"') && appJs.includes("Open the categories editor"));
check("category listing is a standout ink card in CSS", css.includes(".k360-catcard {") && css.includes("background: var(--k356-ink)") && css.includes(".k360-tick"));
check("video/post area present in the client Recent work section (kit tiles + Work embeds + Top posts)", appJs.includes("k356WorkTilesHtml(p), workGridHtml(p), showcase226Html(p, { public: true })") && appJs.includes("function workGridHtml") && appJs.includes('class="work-cell'));
check("video/post area present in the server Recent work section (kit tiles + profile work embeds)", metaJs.includes("const workInner = kitTilesHtml + workHtml;") && metaJs.includes("profileWorkHtml(p)"));
check("Recent work section keeps its designed root in both renderers", appJs.includes('"k357-sec-work"') && metaJs.includes('"k357-sec-work"') && css.includes(".k357 .k357-sec-work .work-cell"));

part("E. Served over HTTP (dev server, same handler as production)");
const PORT = 8960;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b360-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b360.dev", ADMIN_PASSWORD: "qa-admin-pass-360" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -360 stamp", bootRes.headers.get("x-signl-build") === "2026.12.15-398", String(bootRes.headers.get("x-signl-build")));
  const servedCss = await (await fetch(BASE + "/profile356.css?v=2026.12.15-398")).text();
  check("served profile356.css carries the -360 polish", servedCss.includes(".k360-catcard") && servedCss.includes(".k360-catrow") && servedCss.includes("align-items: stretch"));
  const ghost = await fetch(BASE + "/api/c/no-such-creator-360");
  check("an unknown creator stays dark (404), visibility rules unchanged", ghost.status === 404, String(ghost.status));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build360: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
