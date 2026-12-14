#!/usr/bin/env node
// verify-build361.mjs — Build -361: social links + box demotions
// (Jeff, 2026-12-13: "Yes do the social links. Yes do the boxes.").
// Item A: every "everywhere" channel row (client public render,
// server render, in-app creator detail, editor preview) is a
// real link to the creator's page on that platform — stored URL
// wins, else the canonical handle pattern, else the row stays
// plain text; a URL is never invented. The "Their channels"
// block gains the same handle-only fallback.
// Item B: (1) a snapshot with one or two tiles no longer
// renders as a big standalone card — its figures move into the
// everywhere card as extra rows; a fuller snapshot keeps the
// card. (2) The green .visit-mint "What a booking includes"
// panel is gone; its full wording moves verbatim into a quiet
// small-print block directly under the Rates card. (3) The old
// three-card row rebalances (k361-row2 / k361-row1) so no empty
// or half-empty feature card remains.
// Run: node scripts/verify-build361.mjs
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
check("stamp: -361 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.13-387";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-387"'));
check("index.html loads /profile356.css at the -361 bust", indexHtml.includes('/profile356.css?v=2026.12.13-387'));

part("B. Item A — one shared URL builder per renderer, identical rules");
const HOSTS = ["https://instagram.com/", "https://tiktok.com/@", "https://youtube.com/@", "https://facebook.com/", "https://x.com/", "https://snapchat.com/add/"];
check("client builder k361SocialUrl exists with all six canonical patterns", appJs.includes("function k361SocialUrl") && HOSTS.every((h) => appJs.includes(h)));
check("server builder socialUrl361 exists with all six canonical patterns", metaJs.includes("function socialUrl361") && HOSTS.every((h) => metaJs.includes(h)));
check("both builders treat a handle-shaped stored url as a handle", appJs.includes('if (u && !/^https?:\\/\\//i.test(u)) { if (!h) h = u; u = ""; }') && metaJs.includes('if (u && !/^https?:\\/\\//i.test(u)) { if (!h) h = u; u = ""; }'));
check("both builders normalize a leading @ and refuse non-handle shapes", appJs.includes('h.replace(/^@+/, "")') && metaJs.includes('h.replace(/^@+/, "")') && appJs.includes('/[\\s/]/.test(bare)') && metaJs.includes('/[\\s/]/.test(bare)'));
check("client channel rows wrap in an anchor via k361ChannelRowHtml (whole row is the tap target)", appJs.includes("function k361ChannelRowHtml") && appJs.includes('`<a class="k356-prow k361-prow-link" href="${esc(href)}" target="_blank" rel="noopener">${inner}${K373_ARROW}</a>`') && appJs.includes("k361ChannelRowHtml(`<div><div class=\"pl\">"));
check("server channel rows wrap in an anchor via channelRow361", metaJs.includes("function channelRow361") && metaJs.includes("channelRow361(`<div><div class=\"pl\">"));
check("public + editor everywhere renders go through k356ChannelsHtml with the builder inside", (appJs.match(/k356ChannelsHtml\(/g) || []).length >= 3);
check("in-app detail everywhere rows use the shared builder", appJs.includes("k361SocialUrl(r.platform, r.handle, r.url)"));
check("masthead strip items link out in both renderers", appJs.includes("k361-strip-link") && metaJs.includes("k361-strip-link"));
check("'Their channels' block falls back to handle-built links", appJs.includes("const href = k361SocialUrl(k, l.handle, l.url);"));
check("channel anchors carry target _blank + rel noopener in both renderers", appJs.includes('target="_blank" rel="noopener">${inner}${K373_ARROW}</a>') && metaJs.includes('target="_blank" rel="noopener">${inner}${ARROW_373}</a>'));

part("C. Item B1 — snapshot demotion");
check("client snapshot tiles are built by one shared k361SnapshotTiles", appJs.includes("function k361SnapshotTiles") && appJs.includes("function k361SnapshotDemoted") && appJs.includes("function k361SnapshotRowsHtml"));
check("client demotion is exactly one or two tiles", appJs.includes("return n > 0 && n <= 2;"));
check("client snapshot card renders nothing when demoted", appJs.includes('if (k361SnapshotDemoted(p)) return "";'));
check("demoted figures become everywhere rows labeled like the tiles", appJs.includes('class="k356-prow k361-tile-row"') && metaJs.includes('class="k356-prow k361-tile-row"'));
check("public + editor everywhere cards receive the demoted rows", appJs.includes("k356ChannelsHtml(p, total, k361SnapshotRowsHtml(p))") && appJs.includes("k361SnapshotRowsHtml(p))));"));
check("in-app detail everywhere card receives the demoted rows", appJs.includes("const snapRows361 = k361SnapshotRowsHtml(snapObj361);"));
check("server demotion is exactly one or two tiles", metaJs.includes("const snapDemoted361 = tiles.length > 0 && tiles.length <= 2;"));
check("server snapshot section is suppressed when demoted", metaJs.includes('(tiles.length && !snapDemoted361)'));
check("the -359 demographics block keeps its audience-panel home in both renderers (not moved into the snapshot logic)", appJs.includes("breakdownHtml + k359DemoHtml(p)") && metaJs.includes("${demo359}"));

part("D. Item B2/B3 — includes panel demoted under Rates; row rebalanced");
check("client visitIncludesHtml now renders the -382 Standard Visit one-liner + popover, not the mint panel or the -361 small print", appJs.includes('class="svline"') && appJs.includes('class="svpop" hidden') && appJs.includes('class="svh">Every comped visit includes</div>') && !appJs.includes('class="visit-mint"') && !appJs.includes("k361-visitprint"));
check("server visit includes renders the -382 one-liner + popover, not the mint panel or the -361 small print", metaJs.includes('class="svline"') && metaJs.includes('class="svpop"') && metaJs.includes('class="svh">Every comped visit includes</div>') && !metaJs.includes('class="visit-mint"') && !metaJs.includes("k361-visitprint"));
check("the full Standard Visit summary text still renders in the popover (client)", appJs.includes('class="svfull">${esc(text)}</p>'));
check("the full Standard Visit summary text still renders in the popover (server)", metaJs.includes('class="svfull">${escHtml(p.visitIncludes)}</p>'));
check("the four Standard Visit rows survive verbatim in both renderers", ["1 post/reel + 1 story", "Native share only, creator tagged", "Repost + ad use for 90 days", "Creators own their content. Nobody edits it."].every((s) => appJs.includes(s) && metaJs.includes(s)));
check("the 'The Standard Visit, in full' line survives verbatim in both renderers", appJs.includes('class="svfullh">The Standard Visit, in full</div>') && metaJs.includes('class="svfullh">The Standard Visit, in full</div>'));
check("public profile places the one-liner inside the Rates section", appJs.includes('</div></div>${visitIncludesHtml(p.visitIncludes)}`'));
check("in-app detail places the one-liner inside the Rates section", appJs.includes("whatYouGetHtml(c) + visitIncludesHtml(p.visitIncludes)"));
check("editor preview places the one-liner inside the Rates section", appJs.includes('</div></div>${visitIncludesHtml(standardVisit().summary)}`'));
check("server places the one-liner inside the Rates section", metaJs.includes('</div></div>${visitIncludes}`'));
check("no standalone 'What a booking includes' kit section remains in the public/server renderers", !appJs.includes('k356Section(kNext, "What a booking includes"') && !metaJs.includes('section("What a booking includes"'));
check("row3 markup is unchanged in both renderers (rebalance lives in CSS)", appJs.includes('class="k357-row3"') && metaJs.includes('class="k357-row3"'));
check("CSS: -382 one-liner + popover styles present, popover hides when [hidden]", css.includes(".svline {") && css.includes(".svpop {") && css.includes(".svpop[hidden] { display: none; }") && !css.includes(".k361-visitprint"));
check("CSS: row3 rebalances by content at desktop (two columns with a snapshot, one without)", css.includes(".k357-row3:has(.k357-sec-snapshot) { grid-template-columns: 1fr 1fr; }") && css.includes(".k357-row3:not(:has(.k357-sec-snapshot)) { grid-template-columns: 1fr; }"));
check("CSS: linked rows keep the row layout (link resets only)", css.includes("a.k356-prow.k361-prow-link { text-decoration: none; color: inherit;"));

part("E. CTA + visibility pins carried forward");
const ctaBad = /(Book [^<"{]*on Magpie<|Book on Magpie<)/;
check("no 'Book on Magpie' CTA string in either renderer", !ctaBad.test(appJs.replace(/\/\/[^\n]*Book on Magpie[^\n]*/g, "")) && !ctaBad.test(metaJs));
check("client public Book buttons still read Book <FirstName>", appJs.includes('>Book ${esc(firstName356)}</button>') && appJs.includes('>Book ${esc(firstName356)}</a>'));
check("server Book links still read Book <FirstName>", metaJs.includes('>Book ${escHtml(firstName)}</a>'));

part("F. Served over HTTP (dev server, seeded shapes)");
const PORT = 8961;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b361-${Date.now()}.json`);
const now = new Date().toISOString();
const mkUser = (id, name, handle, creator) => ({ id, role: "creator", name, email: `${id}@qa361.test`, status: "approved", market: "Nashville", city: "Nashville", createdAt: now, creator: { handle, publicPage: true, compOpen: true, couponOpen: true, categories: ["Food & Drink"], localAudiencePct: 40, localAudienceSource: "Self-reported", ...creator } });
// Shape (i): avgViews only. Channels exercise every URL rule:
// instagram handle-only; tiktok stored URL beats a wrong handle;
// youtube @-handle; facebook handle-less/plain (no handle);
// linkedin handle-only (Build -373: links via /in/ pattern);
// x stored url
// is handle-shaped; snapchat handle-only.
const cris = mkUser("qa361-cris", "Cris Tofer", "cris361", {
  paidRate: 150, licensingFee: 280, avgViews: 50000, xUrl: "xhandle361",
  audienceStack: { instagram: 300000, tiktok: 50000, youtube: 20000, facebook: 100, x: 5000, snapchat: 3000, linkedin: 2000 },
  platformLinks: {
    tiktok: { handle: "wronghandle", url: "https://www.tiktok.com/@cristtk" },
    youtube: { handle: "@crisyt" },
    snapchat: { handle: "snap361" },
    linkedin: { handle: "crisli" },
  },
});
// Shape (ii): avgViews + engagementPct (two tiles).
const duo = mkUser("qa361-duo", "Duo Demote", "duo361", {
  avgViews: 12000, engagementPct: 4.5,
  audienceStack: { instagram: 8000 },
});
// Shape (iii): full demographics creator (many tiles).
const full = mkUser("qa361-full", "Full Demo", "full361", {
  avgViews: 45000, engagementPct: 6.2, spanishAudiencePct: 12,
  audienceStack: { instagram: 12400, tiktok: 18700 },
  audienceDemographics: {
    confirmedAt: now, source: "screenshot",
    ageBands: { "18-24": 18, "25-34": 41, "35-44": 22, "45-54": 11, "55-64": 5, "65+": 3 },
    gender: { women: 68, men: 32 },
    peakWindows: [{ days: "Tue to Thu", hours: "6 PM to 9 PM" }],
  },
});
const pend = { ...mkUser("qa361-pend", "Pat Pending", "pend361", {}), status: "pending" };
const dbSeed = {};
for (const u of [cris, duo, full, pend]) dbSeed[`user:${u.id}`] = u;
fs.writeFileSync(DB, JSON.stringify(dbSeed));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b361.dev", ADMIN_PASSWORD: "qa-admin-pass-361" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -361 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-387", String(bootRes.headers.get("x-signl-build")));
  const servedCss = await (await fetch(BASE + "/profile356.css?v=2026.12.13-387")).text();
  check("served profile356.css carries the -361 demotion styles + the -382 one-liner styles", servedCss.includes(".svline") && servedCss.includes(".svpop") && servedCss.includes(":has(.k357-sec-snapshot)") && servedCss.includes("k361-prow-link"));

  const crisHtml = await (await fetch(BASE + "/c/cris361")).text();
  check("shape (i): instagram row links from the handle", crisHtml.includes('href="https://instagram.com/cris361"'));
  check("shape (i): stored tiktok URL wins over the stored handle", crisHtml.includes('href="https://www.tiktok.com/@cristtk"') && !crisHtml.includes('href="https://tiktok.com/@wronghandle"'));
  check("shape (i): youtube row builds from an @-handle", crisHtml.includes('href="https://youtube.com/@crisyt"'));
  check("shape (i): handle-shaped stored x url is treated as a handle", crisHtml.includes('href="https://x.com/xhandle361"'));
  check("shape (i): snapchat row builds the /add/ pattern", crisHtml.includes('href="https://snapchat.com/add/snap361"'));
  check("shape (i): facebook row (no handle, no url) stays plain — no facebook.com href", !crisHtml.includes("facebook.com/"));
  check("shape (i): linkedin row links from the handle (Build -373 pattern table)", crisHtml.includes('href="https://www.linkedin.com/in/crisli"'));
  check("shape (i): channel anchors open in a new tab with rel noopener", crisHtml.includes('target="_blank" rel="noopener"'));
  check("shape (i): avg-views figure rides the everywhere card as a row", crisHtml.includes("k361-tile-row") && crisHtml.includes("Avg views / post") && crisHtml.includes("50K"));
  check("shape (i): no standalone snapshot card/section", !crisHtml.includes("k357-sec-snapshot") && !crisHtml.includes("Audience snapshot"));
  check("shape (i): row3 holds only the Rates section (CSS :has sizes it to one column)", /class="k357-row3">[^]*?k357-sec-rates/.test(crisHtml) && !/class="k357-row3">[^]*?k357-sec-snapshot/.test(crisHtml));
  check("shape (i): no .visit-mint panel in the served page", !crisHtml.includes("visit-mint"));
  check("shape (i): the -382 one-liner sits under Rates with the full Standard Visit wording in its popover", crisHtml.includes("svline") && crisHtml.includes("svpop") && crisHtml.includes("Every comped visit includes") && crisHtml.includes("Every Magpie comped visit includes: 1 post or reel + 1 story"));
  check("shape (i): the four Standard Visit rows are present", ["1 post/reel + 1 story", "Native share only", "Repost + ad use for 90 days", "Creators own their content"].every((s) => crisHtml.includes(s)));
  check("shape (i): CTA still reads Book Cris", crisHtml.includes("Book Cris"));

  const duoHtml = await (await fetch(BASE + "/c/duo361")).text();
  check("shape (ii): both demoted figures ride the everywhere card", duoHtml.includes("Avg views / post") && duoHtml.includes("12K") && duoHtml.includes("Engagement") && duoHtml.includes("4.5%"));
  check("shape (ii): no standalone snapshot card/section", !duoHtml.includes("k357-sec-snapshot") && !duoHtml.includes("Audience snapshot"));

  const fullHtml = await (await fetch(BASE + "/c/full361")).text();
  check("shape (iii): full snapshot keeps its standalone card", fullHtml.includes("k357-sec-snapshot") && fullHtml.includes("Audience snapshot"));
  check("shape (iii): no demoted tile rows when the card stands", !fullHtml.includes("k361-tile-row"));
  check("shape (iii): row3 holds snapshot + rates (CSS :has sizes it to two columns)", /class="k357-row3">[^]*?k357-sec-snapshot[^]*?k357-sec-rates/.test(fullHtml));
  check("shape (iii): demographics figures still on the page", fullHtml.includes("68%") && fullHtml.includes("25-34"));

  const pendRes = await fetch(BASE + "/api/c/pend361");
  check("a pending creator stays dark (404)", pendRes.status === 404, String(pendRes.status));
  const ghost = await fetch(BASE + "/api/c/no-such-creator-361");
  check("an unknown creator stays dark (404), visibility rules unchanged", ghost.status === 404, String(ghost.status));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build361: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
