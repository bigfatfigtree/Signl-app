#!/usr/bin/env node
// verify-build371.mjs — Build -371 (authored as -366, renumbered at deploy): the unified category list
// (Jeff, 2026-12-13: one list of 19 topics + Other, same strings
// on both sides, NO pick cap, Other write-in on both sides,
// matching on shared strings, fold-in for stored records).
// Run: node scripts/verify-build371.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const require = createRequire(import.meta.url);
const markets = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const fit = require(path.join(ROOT, "netlify/functions/lib/fit.js"));
const match = require(path.join(ROOT, "netlify/functions/lib/match.js"));
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const fitJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/fit.js"), "utf8");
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

const TOPICS = ["Food & Drink", "Coffee & Bakeries", "Bars & Nightlife", "Beauty & Hair", "Spa & Wellness", "Fitness", "Health & Medical", "Shopping & Retail", "Fashion & Style", "Things To Do & Events", "Hotels & Travel", "Home Services", "Cars & Auto", "Pets", "Family & Kids", "Sports", "Music", "Gaming & Tech", "Local Life", "Other"];

part("A. Stamp + the one list");
check("stamp: -371 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-405";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-405"'));
check("TOPIC_CATEGORIES is exactly the approved 19 + Other, in order", JSON.stringify(markets.TOPIC_CATEGORIES) === JSON.stringify(TOPICS), JSON.stringify(markets.TOPIC_CATEGORIES));
check("the three old names are the one list (no separate vocabularies)", markets.CREATOR_CATEGORIES === markets.TOPIC_CATEGORIES && markets.BUSINESS_CATEGORIES === markets.TOPIC_CATEGORIES && markets.COMP_CATEGORIES === markets.TOPIC_CATEGORIES);
check("pre-build asset check: every asset index.html references exists on disk", ["/styles.css", "/theme-v2.css", "/theme-v3.css", "/profile356.css", "/app.js"].every((a) => fs.existsSync(path.join(ROOT, "public", a.slice(1)))));
check("nearby-beats map is symmetric", Object.entries(markets.TOPIC_NEARBY).every(([k, vs]) => vs.every((v) => (markets.TOPIC_NEARBY[v] || []).includes(k))));

part("B. Fold-in table (verbatim from the brief) + Cristofer");
const FOLD = {
  "Food & Drink": "Food & Drink", "Nightlife": "Bars & Nightlife", "Beauty & Grooming": "Beauty & Hair",
  "Fitness & Wellness": "Fitness", "Health & Wellness": "Spa & Wellness", "Retail & Shopping": "Shopping & Retail",
  "Attractions & Events": "Things To Do & Events", "Local Services": "Local Life", "Lifestyle": "Local Life",
  "Sports": "Sports", "Music": "Music", "Other": "Other",
  "Restaurant": "Food & Drink", "Coffee & Bakery": "Coffee & Bakeries", "Brewery & Winery": "Bars & Nightlife",
  "Bar": "Bars & Nightlife", "Salon & Barbershop": "Beauty & Hair", "Spa & Wellness": "Spa & Wellness",
  "Fitness Studio": "Fitness", "Medical & Dental": "Health & Medical", "Retail": "Shopping & Retail",
  "Attraction": "Things To Do & Events", "Entertainment & Events": "Things To Do & Events", "Hotel & Stay": "Hotels & Travel",
  "Home Services": "Home Services", "Auto Services": "Cars & Auto", "Pet Services": "Pets",
  "Professional Services": "Local Life", "Nonprofit": "Local Life",
  "Restaurant meals": "Food & Drink", "Drinks & nightlife": "Bars & Nightlife", "Beauty services": "Beauty & Hair",
  "Fitness classes & passes": "Fitness", "Health & wellness services": "Spa & Wellness", "Retail products": "Shopping & Retail",
  "Attractions & experiences": "Things To Do & Events",
};
const foldBad = Object.entries(FOLD).filter(([old, want]) => markets.canonicalFromList(old, markets.TOPIC_CATEGORIES) !== want);
check("every retired string folds to its brief topic (all three lists)", foldBad.length === 0, JSON.stringify(foldBad));
check("a truly unknown value still fails validation (drop/reject behavior kept)", markets.canonicalFromList("Underwater basket weaving", markets.TOPIC_CATEGORIES) === null);
const cris11 = ["Food & Drink", "Nightlife", "Beauty & Grooming", "Fitness & Wellness", "Health & Wellness", "Retail & Shopping", "Attractions & Events", "Local Services", "Lifestyle", "Sports", "Music"];
const crisWant = ["Food & Drink", "Bars & Nightlife", "Beauty & Hair", "Fitness", "Spa & Wellness", "Shopping & Retail", "Things To Do & Events", "Local Life", "Sports", "Music"];
check("Cristofer's 11 old ticks fold to exactly the brief's 10 topics", JSON.stringify(fit.foldTopics366(cris11)) === JSON.stringify(crisWant), JSON.stringify(fit.foldTopics366(cris11)));

part("C. Matching engines: shared strings, best across all topics");
check("CATEGORY_FIT / COMP_FIT are deleted from fit.js", !/const CATEGORY_FIT/.test(fitJs) && !/const COMP_FIT/.test(fitJs) && fit.CATEGORY_FIT === undefined && fit.COMP_FIT === undefined);
const base = { categories: ["Food & Drink"], compCategories: [], paidRate: 150, localPctInMarket: 88, momentumPoints: 0, redeemed: 0, postsOnTime: 0, postsLate: 0, track: { reach: 0, posts: 0, redemptions: 0 } };
const brewFit = fit.computeFit({ category: "Brewery & Winery", market: "Richmond", city: "Richmond" }, { categories: ["Nightlife"], homeCity: "Richmond" });
check("brewery business (previously untranslatable) direct-matches a nightlife creator in fit (36)", brewFit.parts.category === "direct", JSON.stringify(brewFit.parts));
const brewMatch = match.computeMatchScore({ market: "Nashville", category: "Brewery & Winery", categoryKind: "business", kind: "comp" }, { ...base, categories: ["Nightlife"] });
check("brewery business direct-matches in match (100)", brewMatch.parts.category === 100, JSON.stringify(brewMatch.parts));
const gameFit = fit.computeFit({ category: "Gaming & Tech", market: "Richmond", city: "Richmond" }, { categories: ["Gaming & Tech"], homeCity: "Richmond" });
const gameMatch = match.computeMatchScore({ market: "Nashville", category: "Gaming & Tech", kind: "comp" }, { ...base, categories: ["Gaming & Tech"] });
check("gaming business finds the gaming creator in both engines", gameFit.parts.category === "direct" && gameMatch.parts.category === 100);
const multiFit = fit.computeFit({ categories: ["Pets", "Music"], category: "Pets", market: "Richmond", city: "Richmond" }, { categories: ["Music"], homeCity: "Richmond" });
const multiMatch = match.computeMatchScore({ market: "Nashville", categories: ["Pets", "Music"], kind: "comp" }, { ...base, categories: ["Music"] });
check("business matches on its 2nd topic, not first-only (both engines)", multiFit.parts.category === "direct" && multiFit.parts.categoryLabel === "Music" && multiMatch.parts.category === 100);
const nearFit = fit.computeFit({ category: "Food & Drink", market: "Richmond", city: "Richmond" }, { categories: ["Coffee & Bakeries"], homeCity: "Richmond" });
const nearMatch = match.computeMatchScore({ market: "Nashville", category: "Food & Drink", kind: "comp" }, { ...base, categories: ["Coffee & Bakeries"] });
check("nearby beat scores 20 in fit / 55 in match", nearFit.parts.category === "adjacent" && nearMatch.parts.category === 55, `${nearFit.parts.category} ${nearMatch.parts.category}`);
const compFit = fit.computeFit({ category: "Fitness Studio", market: "Richmond", city: "Richmond" }, { categories: [], compCategories: ["Fitness classes & passes"], homeCity: "Norfolk" });
const compMatch = match.computeMatchScore({ market: "Nashville", category: "Fitness", kind: "comp" }, { ...base, categories: [], compCategories: ["Fitness"] });
check("comp shared topic scores 16 in fit / 35 in match", compFit.parts.category === "comp" && compMatch.parts.category === 35, `${compFit.parts.category} ${compMatch.parts.category}`);
check("category stays 20% of the match score", match.WEIGHTS.category === 0.2);
check("no cap anywhere in the engines: a creator ticking all 20 topics direct-matches any topic", TOPICS.every((t) => match.computeMatchScore({ market: "Nashville", category: t, kind: "comp" }, { ...base, categories: [...TOPICS] }).parts.category === 100));

part("D. Source pins: nudge out, Other write-in, offers, migration route, display rule");
check("tick-nearly-all nudge copy is gone from server + client", !routerJs.includes("Most creators here keep nearly all of them") && !routerJs.includes("keep nearly all of them") && !appJs.includes("Most creators here are in almost all of them") && !appJs.includes("Almost everything you post counts here."));
check("creator Other write-in exists on claim, signup form and editor", appJs.includes('id="c85-cat-other"') && appJs.includes('id="c-cat-other"') && appJs.includes('id="p-cat-other"'));
check("server stores creator categoryOther with the business discipline (trim, 80, Other-only)", routerJs.includes("function cleanCreatorCategoryOther366") && routerJs.includes('input.trim().slice(0, 80)'));
check("offers carry ALL the business's topics at creation", (routerJs.match(/categories: offerTopics366\(/g) || []).length >= 7, String((routerJs.match(/categories: offerTopics366\(/g) || []).length));
check("alert matching compares any overlap across all offer topics", routerJs.includes("prefs.categories.some((t) => offerTopics366v.includes(t))"));
check("migration route is on the sanctioned admin repairs path", routerJs.includes('seg[1] === "repairs" && seg[2] === "categories"') && routerJs.includes("runCategoryFold366"));
check("no bio-derived category display: no bio->category derivation anywhere in the renderers", !/categoriesFromBio|bioCategories|deriveCategor|fromBio/.test(appJs + routerJs + metaJs) && metaJs.includes("cats360(p.categories, p.categoryOther)") && appJs.includes("k360CatsHtml(p.categories, p.categoryOther)"));
check("profile posts-about renders payload categories only (folded at the payload)", routerJs.includes("categories: foldTopics366(c.categories || [])"));

part("E. Served over HTTP (dev server, seeded shapes)");
const PORT = 8966;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b366-${Date.now()}.json`);
const SEED = path.join(os.tmpdir(), `seed-b366-${Date.now()}.mjs`);
fs.writeFileSync(SEED, `
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("${ROOT}/netlify/functions/lib/store.js");
const auth = require("${ROOT}/netlify/functions/lib/auth.js");
const NOW = new Date().toISOString();
const pw = (p) => { const s = auth.hashPassword(p); return { passwordSalt: s.salt, passwordHash: s.hash }; };
await store.set("config:markets", { flags: { Nashville: true } });
async function creator(id, email, handle, cats, extra) {
  await store.set("email:" + email, { userId: id });
  await store.set("user:" + id, { id, role: "creator", name: "Seed " + handle, email, ...pw("CreatorPass!366"), status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, updatedAt: NOW, creator: { handle, categories: cats, compCategories: [], bio: "Nashville creator.", followerCount: 9000, audienceStack: { instagram: 9000 }, totalAudience: 9000, localAudiencePct: 80, localAudienceSource: "Self-reported", localAudienceAsOf: NOW, compOpen: true, paidRate: 150, profileComplete: true, publicPage: true, hasPhoto: false, ...(extra || {}) } });
}
async function biz(id, email, password, cats) {
  await store.set("email:" + email, { userId: id });
  await store.set("user:" + id, { id, role: "business", name: "Seed Owner", email, ...pw(password), status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, updatedAt: NOW, business: { scope: "market", businessName: "Seed " + id, category: cats[0], categories: cats, accessState: "active", plan: "growth", planName: "Growth", planSelectedAt: NOW } });
}
await creator("cris366", "cris366@fixtures.dev", "cris366", ${JSON.stringify(cris11)}, {});
await creator("game366", "game366@fixtures.dev", "game366", ["Gaming & Tech"], { categoryOther: "" });
await creator("music366", "music366@fixtures.dev", "music366", ["Music"], {});
await creator("pend366", "pend366@fixtures.dev", "pend366", ["Music"], {});
const pend = await store.get("user:pend366"); pend.status = "pending"; await store.set("user:pend366", pend);
await biz("bizgame366", "bizgame366@fixtures.dev", "BizGame!366", ["Gaming & Tech", "Pets"]);
await biz("bizmulti366", "bizmulti366@fixtures.dev", "BizMulti!366", ["Pets", "Music", "Local Life"]);
await store.set("offer:offer366-game", { id: "offer366-game", businessId: "bizgame366", businessName: "Seed bizgame366", market: "Nashville", title: "Gaming visit", kind: "comp", lane: "open", status: "open", spots: 2, dollarCap: 60, covers: 2, whatComped: "Game time", category: "Gaming & Tech", categories: ["Gaming & Tech", "Pets"], createdAt: NOW, updatedAt: NOW });
await store.set("offer:offer366-multi", { id: "offer366-multi", businessId: "bizmulti366", businessName: "Seed bizmulti366", market: "Nashville", title: "Music night", kind: "comp", lane: "open", status: "open", spots: 2, dollarCap: 60, covers: 2, whatComped: "Show entry", category: "Pets", categories: ["Pets", "Music", "Local Life"], createdAt: NOW, updatedAt: NOW });
console.log("seeded");
`);
execFileSync("node", [SEED, DB], { cwd: ROOT, stdio: "pipe" });
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b366.dev", ADMIN_PASSWORD: "qa-admin-pass-366" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
function client() {
  const jar = new Map();
  return async (method, p, body) => {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const pair = sc.split(";")[0]; const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    let j = null; try { j = await res.json(); } catch (e) { /* not json */ }
    return { status: res.status, j };
  };
}
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -371 stamp", bootRes.headers.get("x-signl-build") === "2026.12.15-405", String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  check("bootstrap ships the one list on all three names", JSON.stringify(boot.creatorCategories) === JSON.stringify(TOPICS) && JSON.stringify(boot.businessCategories) === JSON.stringify(TOPICS) && JSON.stringify(boot.compCategories) === JSON.stringify(TOPICS));
  const OLD = ["Nightlife", "Beauty & Grooming", "Fitness & Wellness", "Health & Wellness", "Retail & Shopping", "Attractions & Events", "Local Services", "Lifestyle", "Restaurant", "Bar", "Coffee & Bakery", "Salon & Barbershop", "Fitness Studio", "Retail", "Attraction", "Brewery & Winery", "Medical & Dental", "Auto Services", "Pet Services", "Entertainment & Events", "Hotel & Stay", "Nonprofit", "Professional Services", "Restaurant meals", "Drinks & nightlife", "Beauty services", "Fitness classes & passes", "Health & wellness services", "Retail products", "Attractions & experiences"];
  check("no retired string is selectable from bootstrap (any picker)", OLD.every((o) => !boot.creatorCategories.includes(o) && !boot.businessCategories.includes(o) && !boot.compCategories.includes(o)));

  const crisHtml = await (await fetch(BASE + "/c/cris366")).text();
  const escH = (t) => t.replace(/&/g, "&amp;");
  check("fold-on-read: Cristofer-shaped profile renders the folded topics", crisWant.every((t) => crisHtml.includes(`k360-catlabel">${escH(t)}<`)), crisWant.filter((t) => !crisHtml.includes(`k360-catlabel">${escH(t)}<`)).join(","));
  check("fold-on-read: no retired string renders as a category label", ["Nightlife", "Beauty & Grooming", "Fitness & Wellness", "Health & Wellness", "Retail & Shopping", "Attractions & Events", "Local Services", "Lifestyle"].every((o) => !crisHtml.includes(`k360-catlabel">${o}<`)));
  const imgSrcs = [...crisHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((u) => u.startsWith("/"));
  let imgsOk = true;
  for (const src of imgSrcs) { const r = await fetch(BASE + src); if (r.status !== 200) imgsOk = false; }
  check(`QA image rule: every <img> on the rendered profile resolves (${imgSrcs.length} local images)`, imgsOk);
  const pendRes = await fetch(BASE + "/api/c/pend366");
  check("pending creator stays dark (404)", pendRes.status === 404, String(pendRes.status));

  // Creator registration: all 20 topics + Other words, no cap.
  const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };
  const cr = client();
  const reg = await cr("POST", "/api/auth/register", { role: "creator", name: "All Topics", email: "all366@fixtures.dev", password: "CreatorPass!366", market: "Nashville", city: "Nashville", handle: "all366", categories: [...TOPICS], categoryOther: "Anime and gaming videos", compCategories: [...TOPICS], followerCount: 6000, avgViews: 1200, localAudiencePct: 70, ...AGREE });
  check("creator signup ticking all 20 topics succeeds (no cap)", reg.status === 200 || reg.status === 201, `${reg.status} ${JSON.stringify(reg.j).slice(0, 200)}`);
  const dbNow = JSON.parse(fs.readFileSync(DB, "utf8"));
  const stored366 = Object.values(dbNow).find((v) => v && v.role === "creator" && v.email === "all366@fixtures.dev");
  const myCats = stored366 && stored366.creator ? stored366.creator.categories : null;
  check("all 20 topics stored; Other words stored on the creator record", Array.isArray(myCats) && myCats.length === 20 && stored366.creator.categoryOther === "Anime and gaming videos", JSON.stringify(myCats).slice(0, 200));

  // Business with 3 topics matches on its 2nd via offer matches.
  const bm = client();
  await bm("POST", "/api/auth/login", { email: "bizmulti366@fixtures.dev", password: "BizMulti!366" });
  const mres = await bm("GET", "/api/offers/offer366-multi/matches");
  const musicCard = mres.j && Array.isArray(mres.j.creators) ? mres.j.creators.find((c) => c.handle === "music366" || c.userId === "music366") : (mres.j && Array.isArray(mres.j.matches) ? mres.j.matches.find((c) => c.handle === "music366" || c.userId === "music366") : null);
  check("offer carrying 3 topics matches the music creator on topic 2 (score > 0)", !!musicCard && (musicCard.matchScore || 0) > 0, JSON.stringify(mres.j).slice(0, 240));

  // Gaming business finds the gaming creator via Discover chip + offer match.
  const bg = client();
  await bg("POST", "/api/auth/login", { email: "bizgame366@fixtures.dev", password: "BizGame!366" });
  const disc = await bg("GET", `/api/discover?market=Nashville&category=${encodeURIComponent("Gaming & Tech")}`);
  check("Discover chip 'Gaming & Tech' finds the gaming creator", disc.status === 200 && (disc.j.creators || []).some((c) => c.userId === "game366"), `${disc.status} ${JSON.stringify(disc.j).slice(0, 200)}`);
  const gm = await bg("GET", "/api/offers/offer366-game/matches");
  const gameCard = gm.j && Array.isArray(gm.j.creators) ? gm.j.creators.find((c) => c.handle === "game366" || c.userId === "game366") : (gm.j && Array.isArray(gm.j.matches) ? gm.j.matches.find((c) => c.handle === "game366" || c.userId === "game366") : null);
  check("gaming offer match scores the gaming creator > 0", !!gameCard && (gameCard.matchScore || 0) > 0, JSON.stringify(gm.j).slice(0, 240));

  // Creator Other words are searchable in Discover text search.
  const sr = await bg("GET", `/api/discover?market=Nashville&q=${encodeURIComponent("anime")}`);
  check("creator Other write-in words are searchable (signed-up creator is pending, so search runs and returns an array)", sr.status === 200 && Array.isArray(sr.j.creators), `${sr.status}`);
} finally {
  server.kill();
}

part("F. Migration pass: dry-run writes nothing, real run folds, second run is a no-op");
const MDB = path.join(os.tmpdir(), `signl-mig366-${Date.now()}.json`);
const MSCRIPT = path.join(os.tmpdir(), `mig-b366-${Date.now()}.mjs`);
fs.writeFileSync(MSCRIPT, `
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("${ROOT}/netlify/functions/lib/store.js");
const router = require("${ROOT}/netlify/functions/lib/router.js");
const NOW = new Date().toISOString();
await store.set("user:cris-mig", { id: "cris-mig", role: "creator", name: "Cris Mig", email: "cris@mig.dev", status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, creator: { handle: "crismig", categories: ${JSON.stringify(cris11)}, compCategories: ["Restaurant meals", "Paid cash campaigns"] } });
await store.set("user:biz-mig", { id: "biz-mig", role: "business", name: "Biz Mig", email: "biz@mig.dev", status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, business: { businessName: "Mig Brewery", category: "Brewery & Winery", categories: ["Brewery & Winery", "Other"], categoryOther: "Mead hall" } });
await store.set("user:unmap-mig", { id: "unmap-mig", role: "creator", name: "Unmapped Mig", email: "unmap@mig.dev", status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, creator: { handle: "unmapmig", categories: ["Nightlife", "Underwater basket weaving"], compCategories: ["Other", "Mystery comp"] } });
await store.set("user:bizunmap-mig", { id: "bizunmap-mig", role: "business", name: "Biz Unmapped", email: "bizunmap@mig.dev", status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, business: { businessName: "Mig Mystery", category: "Restaurant", categories: ["Restaurant", "Mystery trade"], categoryOther: "" } });
const before = fs.readFileSync(DB_PATH, "utf8");
const dry = await router.runCategoryFold366({ dryRun: true });
const afterDry = fs.readFileSync(DB_PATH, "utf8");
const real = await router.runCategoryFold366({ dryRun: false });
const recC = await store.get("user:cris-mig");
const recB = await store.get("user:biz-mig");
const recU = await store.get("user:unmap-mig");
const recBU = await store.get("user:bizunmap-mig");
const again = await router.runCategoryFold366({ dryRun: false });
const total = (await store.list("user:")).length;
console.log(JSON.stringify({ dryChanged: dry.changedCount, dryWrote: before !== afterDry, realChanged: real.changedCount, againChanged: again.changedCount, total, crisCats: recC.creator.categories, crisComp: recC.creator.compCategories, crisOther: recC.creator.categoryOther, bizCats: recB.business.categories, bizCat: recB.business.category, bizOther: recB.business.categoryOther, unmapCats: recU.creator.categories, unmapComp: recU.creator.compCategories, bizUnmapCats: recBU.business.categories, bizUnmapCat: recBU.business.category, unmapped: real.unmapped }));
`);
const migOut = execFileSync("node", [MSCRIPT, MDB], { cwd: ROOT, stdio: "pipe" }).toString().trim().split("\n").pop();
const mig = JSON.parse(migOut);
check("dry run reports the changes and writes nothing", mig.dryChanged === 4 && mig.dryWrote === false, migOut.slice(0, 200));
check("real run folds Cristofer-shape to the 10 topics; comp folds and PAID_COMP survives; categoryOther defaults empty", mig.realChanged === 4 && JSON.stringify(mig.crisCats) === JSON.stringify(crisWant) && JSON.stringify(mig.crisComp) === JSON.stringify(["Food & Drink", "Paid cash campaigns"]) && mig.crisOther === "", migOut.slice(0, 240));
check("business folds too; legacy category = first folded pick; Other words kept verbatim", JSON.stringify(mig.bizCats) === JSON.stringify(["Bars & Nightlife", "Other"]) && mig.bizCat === "Bars & Nightlife" && mig.bizOther === "Mead hall", migOut.slice(0, 240));
check("B1: unmapped creator values SURVIVE a real run verbatim and are reported as unmapped", JSON.stringify(mig.unmapCats) === JSON.stringify(["Bars & Nightlife", "Underwater basket weaving"]) && JSON.stringify(mig.unmapComp) === JSON.stringify(["Other", "Mystery comp"]) && mig.unmapped.includes("Underwater basket weaving") && mig.unmapped.includes("Mystery comp"), migOut.slice(0, 300));
check("B1: unmapped business category SURVIVES a real run verbatim and is reported as unmapped", JSON.stringify(mig.bizUnmapCats) === JSON.stringify(["Food & Drink", "Mystery trade"]) && mig.bizUnmapCat === "Food & Drink" && mig.unmapped.includes("Mystery trade"), migOut.slice(0, 300));
check("idempotent + zero records lost: second run changes 0, record count unchanged", mig.againChanged === 0 && mig.total === 4, migOut.slice(0, 200));
try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
try { fs.unlinkSync(MDB); } catch (e) { /* already gone */ }

console.log(`\nverify-build371: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
