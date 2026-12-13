#!/usr/bin/env node
// verify-build362.mjs — Build -362: profile badges + languages
// (Jeff, 2026-12-13). (1) "Charter Creator" is renamed
// "Founding Creator" on the profile badge constructions and
// both badges (Founding + tier) wear an emblem/medallion with
// an info popover in plain words. (2) The masthead strip
// carries the TOP THREE channels by followers. (3) Both
// percentage bars are gone (the local-audience bar in the
// score showpiece and the segmented "Where their audience
// lives" bar); the text and numbers stay. (4) A new optional
// `languages` field: canonical list, picker in signup + the
// profile editor, validated profile-update + register writes,
// payload projections, spelled out in full near the top of
// every profile construction; unset = entirely gone.
// Run: node scripts/verify-build362.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const css = fs.readFileSync(path.join(ROOT, "public/profile356.css"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "public/theme-v2.css"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const metaJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/profile-meta.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const marketsJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/markets.js"), "utf8");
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
check("stamp: -362 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.13-379";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-379"'));
check("index.html loads /profile356.css at the -362 bust", indexHtml.includes('/profile356.css?v=2026.12.13-379'));

part("B. Item 1 — Founding Creator emblem badges, both renderers");
check("client label is a single string (K362_FOUNDING_LABEL)", appJs.includes('const K362_FOUNDING_LABEL = "Founding Creator";'));
check("server label is a single string (K362_FOUNDING_LABEL)", metaJs.includes('const K362_FOUNDING_LABEL = "Founding Creator";'));
check("client badge builders exist (founding + tier)", appJs.includes("function k362FoundingBadgeHtml") && appJs.includes("function k362TierBadgeHtml") && appJs.includes("function k362BadgeHtml"));
check("server badge builders exist (founding + tier)", metaJs.includes("function foundingBadge362") && metaJs.includes("function tierBadge362") && metaJs.includes("function badge362"));
check("no 'Charter Creator' badge string remains in the client profile constructions", !appJs.includes('charter-seal sm">Charter Creator') && !appJs.includes('`<span class="badge">Founding Creator</span>`'));
check("no 'Charter Creator' badge string remains in the server profile construction", !metaJs.includes('charter-seal sm">Charter Creator') && !metaJs.includes('`<span class="badge">Founding Creator</span>`'));
check("public construction wears both emblems", appJs.includes("k362FoundingBadgeHtml(),\n    p.tierBand ? k362TierBadgeHtml(p.tierBand) : \"\""));
check("in-app detail wears both emblems (charter-gated founding, as before)", appJs.includes("p.charter ? k362FoundingBadgeHtml() : \"\"") && appJs.includes("p.tierBand ? k362TierBadgeHtml(p.tierBand) : \"\""));
check("editor preview wears both emblems", appJs.includes("badges: [k362FoundingBadgeHtml(), c.tierBand ? k362TierBadgeHtml(c.tierBand) : \"\"]"));
check("server construction wears both emblems", metaJs.includes("foundingBadge362(),\n    p.tierBand ? tierBadge362(p.tierBand) : \"\""));
check("every badge carries an info button wired to the popover toggle", appJs.includes('class="k362-info" onclick="return k362BadgeInfo(event,this)"') && metaJs.includes('class="k362-info" onclick="return k362BadgeInfo(event,this)"') && appJs.includes("function k362BadgeInfo"));
check("founding explainer reuses the standing facts (first approved, before launch, permanent, 24 hours)", appJs.includes("one of the first creators approved on Magpie in their market, before it launched. The badge is permanent, and founding creators see new paid offers 24 hours before everyone else") && metaJs.includes("one of the first creators approved on Magpie in their market, before it launched. The badge is permanent, and founding creators see new paid offers 24 hours before everyone else"));
check("tier explainer states the real derivation (automatic, total followers across platforms, nobody picks)", appJs.includes("sets each creator's tier automatically from their total followers across all their platforms") && appJs.includes("Nobody picks their own tier") && metaJs.includes("sets each creator's tier automatically from their total followers across all their platforms"));
check("tier ranges match the tier table (500-2k / 2k-15k / 15k+)", appJs.includes('Headliners: "15,000 or more", Locals: "2,000 to 15,000", Neighbors: "500 to 2,000"') && metaJs.includes('Headliners: "15,000 or more", Locals: "2,000 to 15,000", Neighbors: "500 to 2,000"'));
check("CSS: medallion treatment (gradient ring, dark centre, popover, info button)", css.includes(".k362-med {") && css.includes(".k362-pop {") && css.includes(".k362-info {") && css.includes("border-radius: 50%"));
check("the stored charter field is untouched (label only)", routerJs.includes("charter: c.charter === true"));

part("C. Item 2 — top-3 channels strip, both renderers");
check("client strip sorts by followers desc and takes three", appJs.includes(".slice().sort((a, b) => (b.followers || 0) - (a.followers || 0)).slice(0, 3)"));
check("server strip sorts by followers desc and takes three", metaJs.includes("const stripChans362 = chans.filter((ch) => ch.followers > 0).slice().sort((a, b) => (b.followers || 0) - (a.followers || 0)).slice(0, 3);"));
check("strip items still link via the -361 builder", appJs.includes("k361SocialUrl(ch.platform, ch.handle, ch.url)") && metaJs.includes("socialUrl361(ch.platform, ch.handle, ch.url)"));

part("D. Item 3 — both percentage bars killed, text stays");
check("client score showpiece emits no .k356-bar", !appJs.includes('<div class="k356-bar">'));
check("server score showpiece emits no .k356-bar", !metaJs.includes('<div class="k356-bar">'));
check("client segmented audience-lives bar is gone", !appJs.includes('aria-label="Where this creator\'s audience lives"'));
check("server segmented audience-lives bar is gone", !metaJs.includes('aria-label="Where this creator\'s audience lives"'));
check("client 'Where their audience lives' text paragraph stays", appJs.includes('<p class="small muted" style="margin:6px 0 0">Where their audience lives:'));
check("server 'Where their audience lives' text paragraph stays", metaJs.includes('<p class="small" style="margin:6px 0 0;color:#A7C8BB">Where their audience lives:'));
check("the -359 demographics bars are untouched (different feature)", appJs.includes("k359-dbar") && metaJs.includes("k359-dbar"));
check("local count headline + % as type stay (client)", appJs.includes("k359-count") && appJs.includes("k359-pct"));

part("E. Item 4 — languages field end to end");
check("canonical list lives in markets.js with a sensible size", marketsJs.includes("const CREATOR_LANGUAGES = [") && marketsJs.includes('"Portuguese"') && marketsJs.includes('"English"'));
check("bootstrap carries creatorLanguages", routerJs.includes("creatorLanguages: CREATOR_LANGUAGES,"));
check("shared validator cleanLanguages362 (null clears, off-list errors, dedupe, cap)", routerJs.includes("function cleanLanguages362(raw)") && routerJs.includes("if (raw === null) return { languages: [] };") && routerJs.includes("CREATOR_LANGUAGES.includes(v)") && routerJs.includes("out.length > 20"));
check("profile-update handler mirrors the spanishAudiencePct discipline", routerJs.includes("if (b.languages !== undefined)") && routerJs.includes("changes.languages = [Array.isArray(user.creator.languages) ? user.creator.languages : [], langRes.languages];") && routerJs.includes("if (langRes.error) return err(400, langRes.error);"));
check("register validates + stores on both creator doors", routerJs.includes("const signupLanguages = role === \"creator\" && b.languages !== undefined ? cleanLanguages362(b.languages) : { languages: [] };") && routerJs.includes("languages: signupLanguages.languages,"));
check("public payload projection carries languages", routerJs.includes("languages: Array.isArray(c.languages) ? c.languages : [],"));
check("book-me payload projection carries languages", routerJs.includes("languages: full.languages,"));
check("client languages line builder exists in both renderers, empty = gone", appJs.includes("function k362LangsHtml") && metaJs.includes("function langs362") && appJs.includes('class="k362-langs"') && metaJs.includes('class="k362-langs"'));
check("languages line is wired into cover + panel (client public)", appJs.includes("langsHtml: k362LangsHtml(p.languages), socialsHtml") && appJs.includes("badges: coverBadges, langsHtml: k362LangsHtml(p.languages)"));
check("languages line is wired into in-app detail + editor preview", appJs.includes("badges: coverBadges, langsHtml: k362LangsHtml(p.languages), socialsHtml") && appJs.includes("langsHtml: k362LangsHtml(c.languages)"));
check("languages line is wired into the server cover + panel", (metaJs.match(/langs362\(p\.languages\)/g) || []).length >= 2);
check("picker component exists with search + checkbox rows + chips", appJs.includes("function langPick362Html") && appJs.includes('type="search"') && appJs.includes("langpick362-row") && appJs.includes("function langPick362Values") && appJs.includes("function langPick362Remove"));
check("picker is in signup (jc) and the profile editor (p)", appJs.includes('langPick362Html("jc", [])') && appJs.includes('langPick362Html("p", c.languages || [])'));
check("signup submit sends languages", appJs.includes('languages: langPick362Values("jc"),'));
check("editor save sends languages when the picker rendered", appJs.includes('...(document.getElementById("p-langpick") ? { languages: langPick362Values("p") } : {})'));
check("picker CSS exists (panel, scrollable list, chips)", themeCss.includes(".langpick362-panel") && themeCss.includes(".langpick362-list") && themeCss.includes(".langpick362-chip"));
check("client fallback list matches the canonical list's endpoints", appJs.includes('const K362_LANGS_FALLBACK = ["Afrikaans"') && appJs.includes('"Zulu"]'));

part("F. Served over HTTP (dev server, seeded shapes + live auth flows)");
const PORT = 8972;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b362-${Date.now()}.json`);
const now = new Date().toISOString();
const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };
const mkUser = (id, name, handle, creator) => ({ id, role: "creator", name, email: `${id}@qa362.test`, status: "approved", market: "Orlando", city: "Orlando", createdAt: now, creator: { handle, publicPage: true, compOpen: true, couponOpen: true, categories: ["Food & Drink"], localAudiencePct: 40, localAudienceSource: "Self-reported", ...creator } });
// Channels deliberately out of follower order: strip must show
// YouTube 300k, Instagram 250k, TikTok 100k — and NOT X 5k.
const cris = mkUser("qa362-cris", "Cris Tofer", "cris362", {
  charter: true, tierBand: "Headliners", paidRate: 150, licensingFee: 280, avgViews: 50000,
  languages: ["English", "Portuguese"],
  audienceStack: { instagram: 250000, tiktok: 100000, youtube: 300000, x: 5000 },
  platformLinks: { x: { handle: "crisx362" } },
});
const nolang = mkUser("qa362-nolang", "No Lang", "nolang362", {
  tierBand: "Locals", audienceStack: { instagram: 8000 },
});
const pend = { ...mkUser("qa362-pend", "Pat Pending", "pend362", {}), status: "pending" };
const dbSeed = {};
for (const u of [cris, nolang, pend]) dbSeed[`user:${u.id}`] = u;
fs.writeFileSync(DB, JSON.stringify(dbSeed));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b362.dev", ADMIN_PASSWORD: "qa-admin-pass-362" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
function client() {
  const jar = new Map();
  return async (method, pth, body) => {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + pth, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) { const pair = c.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -362 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-379", String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.clone().json().catch(() => null);
  check("bootstrap carries the canonical language list (60-100)", !!boot && Array.isArray(boot.creatorLanguages) && boot.creatorLanguages.length >= 60 && boot.creatorLanguages.length <= 100 && boot.creatorLanguages.includes("Portuguese"), boot && String((boot.creatorLanguages || []).length));

  const crisHtml = await (await fetch(BASE + "/c/cris362")).text();
  check("served profile: Founding Creator emblem renders, Charter badge does not", crisHtml.includes("k362-badge") && crisHtml.includes("Founding Creator") && !crisHtml.includes("Charter Creator"));
  check("served profile: tier emblem renders with its range line", crisHtml.includes("Headliners") && crisHtml.includes("15,000 or more total followers"));
  check("served profile: info popovers carry both explainers", crisHtml.includes("one of the first creators approved on Magpie in their market") && crisHtml.includes("Nobody picks their own tier"));
  check("served profile: languages line spells both languages in full", crisHtml.includes("k362-langs") && crisHtml.includes("<b>English</b> &amp; <b>Portuguese</b>"));
  check("served profile: no .k356-bar anywhere", !crisHtml.includes("k356-bar"));
  check("served profile: strip is top-3 by followers (YouTube, Instagram, TikTok — no X)", (() => { const strip = (crisHtml.match(/<div class="k357-strip">[^]*?<\/div>/) || [""])[0]; const yi = strip.indexOf("YouTube"), ii = strip.indexOf("Instagram"), ti = strip.indexOf("TikTok"); return yi > -1 && ii > yi && ti > ii && !strip.includes("X "); })());
  const crisApi = await (await fetch(BASE + "/api/c/cris362")).json();
  check("public payload carries languages", !!crisApi.profile && JSON.stringify(crisApi.profile.languages) === '["English","Portuguese"]', JSON.stringify(crisApi.profile && crisApi.profile.languages));

  const nolangHtml = await (await fetch(BASE + "/c/nolang362")).text();
  check("no languages on the record = no languages element at all", !nolangHtml.includes("k362-langs") && !nolangHtml.includes("Posts in"));
  check("no languages: founding emblem still renders (non-charter path)", nolangHtml.includes("Founding Creator"));

  // Register (full form) stores languages; off-list refuses.
  const reg = client();
  const regRes = await reg("POST", "/api/auth/register", { role: "creator", name: "Lena Lang", email: "lena@qa362.test", password: "lena-pass-3620", market: "Orlando", city: "Orlando", handle: "lenalang362", followerCount: 5200, localAudiencePct: 61, categories: ["Food & Drink"], languages: ["Spanish", "English", "Spanish"], ...AGREE });
  check("register stores languages deduped", regRes.status === 201 && JSON.stringify(regRes.data.user.creator.languages) === '["Spanish","English"]', JSON.stringify(regRes.data.user && regRes.data.user.creator && regRes.data.user.creator.languages));
  const regBad = await client()("POST", "/api/auth/register", { role: "creator", name: "Bad Lang", email: "bad@qa362.test", password: "bad-pass-3620", market: "Orlando", city: "Orlando", handle: "badlang362", followerCount: 5200, localAudiencePct: 61, categories: ["Food & Drink"], languages: ["Klingon"], ...AGREE });
  check("register refuses an off-list language, naming it", regBad.status === 400 && String(regBad.data.error || "").includes("Klingon"), String(regBad.status));

  // Profile-update discipline: set, omit keeps, null clears, off-list refuses.
  const patch1 = await reg("PATCH", "/api/me/profile", { languages: ["English", "Portuguese"] });
  check("profile update sets languages", patch1.status === 200 && JSON.stringify(patch1.data.user.creator.languages) === '["English","Portuguese"]', JSON.stringify(patch1.data.user && patch1.data.user.creator && patch1.data.user.creator.languages));
  const patchOmit = await reg("PATCH", "/api/me/profile", { bio: "Orlando eats, in two languages." });
  check("a save that omits languages keeps the stored value", patchOmit.status === 200 && JSON.stringify(patchOmit.data.user.creator.languages) === '["English","Portuguese"]');
  const patchBad = await reg("PATCH", "/api/me/profile", { languages: ["Elvish"] });
  check("profile update refuses an off-list language (400, named)", patchBad.status === 400 && String(patchBad.data.error || "").includes("Elvish"), String(patchBad.status));
  const patchNull = await reg("PATCH", "/api/me/profile", { languages: null });
  check("null clears languages", patchNull.status === 200 && JSON.stringify(patchNull.data.user.creator.languages) === "[]");

  const pendRes = await fetch(BASE + "/api/c/pend362");
  check("a pending creator stays dark (404)", pendRes.status === 404, String(pendRes.status));
  const ghost = await fetch(BASE + "/api/c/no-such-creator-362");
  check("an unknown creator stays dark (404), visibility rules unchanged", ghost.status === 404, String(ghost.status));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build362: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
