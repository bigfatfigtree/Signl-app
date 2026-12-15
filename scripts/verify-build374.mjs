#!/usr/bin/env node
// verify-build374.mjs — Build -374: Find walls first-screen fix (follow-up to -372)
// (Jeff, 2026-12-13). The final3 cards become the face of both
// Find walls; presentation only.
//
// Seeded proofs (client functions extracted from public/app.js
// and run in a vm sandbox with stubbed DOM/api, the
// verify-build226-update-client pattern):
//   (a) mobile business wall: the shelf (cards) is the default
//       face; the best-matches text panel is reordered BELOW
//       the shop layout on mobile by CSS (desktop DOM order
//       untouched) and still loads.
//   (b) search narrows the rendered cards (f-q -> runDiscover
//       -> shelf), with the api stub applying the server's
//       documented q semantics (name/handle substring).
//   (c) a filter narrows the rendered cards (book mode "paid"
//       through the real shelfClientFilter).
//   (d) the mode toggle still reaches the list view.
//   (e) desktop shelf structure unchanged (loadDiscover markup
//       order pinned) while the cards carry the new anatomy:
//       local-count headline present, .cc-chip strip absent.
//   (f) creator wall cards carry the Open campaigns panel and
//       the exact "Apply for this opportunity" gradient button
//       on the findOffersGrab action.
//   (g) creator default order = open-first then nearest on
//       seeded offers; the Sort control still re-orders.
//   (h) the creator filter panel carries the full desktop set.
//   (i) the honest empty state renders where no offers exist.
// Run: node scripts/verify-build374.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }
const slice = (src, a, b) => { const i = src.indexOf(a); const j = src.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error(`slice markers missing: ${a} .. ${b}`); return src.slice(i, j); };
const count = (s, sub) => String(s).split(sub).length - 1;

part("A. Stamp + wiring");
check("stamp: -374 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-397";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-397"'));
check("index.html loads assets at the -374 bust", indexHtml.includes('/app.js?v=2026.12.15-397') && indexHtml.includes('/theme-v3.css?v=2026.12.15-397'));
const pkg = fs.readFileSync(path.join(ROOT, "package.json"), "utf8");
check("package.json wires verify-build374 (own entry + chain tail)", pkg.includes('"verify-build374": "node scripts/verify-build374.mjs"') && pkg.includes("npm run verify-build373 && npm run verify-build374"));

part("B. Source pins — business wall");
const discoverSeg = slice(appJs, "async function loadDiscover()", "// ---------- The Lineup (Build -154) ----------");
check("desktop composition unchanged: best-matches div still sits above the shop layout in loadDiscover",
  discoverSeg.indexOf('id="best-matches-330"') > -1 && discoverSeg.indexOf('id="best-matches-330"') < discoverSeg.indexOf('class="shop-layout"'));
check("desktop composition unchanged: rail + search row + results ids all present",
  ["id=\"disc-rail\"", "id=\"f-q\"", "id=\"disc-rail-btn\"", "id=\"discover-toggle\"", "id=\"discover-results\""].every((s) => discoverSeg.includes(s)));
check("mobile relocation is CSS-only and mobile-scoped (flex order under 900px, :has-scoped to the Discover composition)",
  themeCss.includes("#tab-body:has(> #best-matches-330) { display: flex; flex-direction: column; }")
  && themeCss.includes("#tab-body:has(> #best-matches-330) > .shop-layout { order: 2; }")
  && themeCss.includes("#tab-body:has(> #best-matches-330) > #best-matches-330 { order: 3; }"));
check("the relocation rules live inside a max-width:899px block (desktop untouched)",
  themeCss.slice(themeCss.lastIndexOf("@media (max-width: 899px)")).includes("#best-matches-330"));
check("mobile filter sheet presentation: grouped sections, plain labels, segment as rows, no new pill classes",
  themeCss.includes(".shop-rail .df-group { margin-bottom: 18px; padding-bottom: 16px; border-bottom: 1px solid #EAF0F6; }")
  && themeCss.includes(".shop-rail .bookseg { display: grid; gap: 6px; }")
  && !slice(themeCss, "Build -372 (Jeff, 2026-12-13): Find walls visual rebuild.", "/* The honest empty state").includes("border-radius: 999px"));

part("C. Source pins — card anatomy");
const creatorCardSeg = slice(appJs, "function feedCreatorCard226Html", "/* Build -372: the \"When\" highlight");
check("creator card: local-count headline + % as type + labeled total", creatorCardSeg.includes("fc372-locn") && creatorCardSeg.includes("fc372-locp") && creatorCardSeg.includes("total followers"));
check("creator card: NO .cc-chip pill strip", !creatorCardSeg.includes("cc-chip"));
check("creator card: badge emblems reuse the -362 components", creatorCardSeg.includes("cardBadges372Html(c)") && appJs.includes("k362FoundingBadgeHtml()") && appJs.includes("k362TierBadgeHtml(tier)"));
check("creator card: languages spelled out via the -362 line", creatorCardSeg.includes("k362LangsHtml(p.languages)"));
check("creator card: Paid booking line + check chip beside Open to comps + top channel foot",
  creatorCardSeg.includes("Paid booking") && creatorCardSeg.includes("compChip372Html(c)") && creatorCardSeg.includes("topChannel372Html(c)")
  && appJs.includes("fc372-ck") && appJs.includes("Open to comps"));
check("creator card: Book / See profile actions unchanged", creatorCardSeg.includes("startOffer('${c.userId}')") && creatorCardSeg.includes("openCreatorProfile('${c.userId}')"));
const stackSeg = slice(appJs, "function discoverStackCard", "function discoverEndHtml");
check("deck card: pill strip gone there too", !stackSeg.includes("cc-chip") && stackSeg.includes("fc372-locn"));
const offerCardSeg = slice(appJs, "function feedOfferCard226Html", "function feedBusinessCard226Html");
check("offer card: Open campaigns panel + exact gradient Apply label on findOffersGrab",
  offerCardSeg.includes("Open campaigns") && offerCardSeg.includes("Apply for this opportunity") && offerCardSeg.includes("findOffersGrab('${o.id}')") && offerCardSeg.includes("fc372-apply"));
check("offer card: See full offer / Save for later / Not for me kept", offerCardSeg.includes("openOffer226('${o.id}')") && offerCardSeg.includes("findOffersLater('${o.id}')") && offerCardSeg.includes("findOffersHide('${o.id}')"));
check("no new local asset paths in the -372 code (photos ride payload URLs)", !/src="\/[^"]*\.(png|jpe?g|webp)/.test(creatorCardSeg + offerCardSeg));

part("D. Source pins — creator wall order + filters + empty state");
check("default order helper exists with the foSpots predicate + the close rank map",
  appJs.includes("function foDefaultOrder372(list)") && appJs.includes('(Number(o.spots) || 0) - (Number(o.filledCount) || 0) > 0 ? 0 : 1') && appJs.includes('"Same neighborhood": 0, "Under 2 miles": 1, "Under 5 miles": 2'));
check("renderFindOffers defaults to open372 and the Sort control offers it first, other sorts intact",
  appJs.includes('const sort = state.foSort || "open372";') && appJs.includes('<option value="open372"') && appJs.includes("Open first, nearest first")
  && appJs.includes('<option value="new"') && appJs.includes('<option value="value"'));
check("honest empty-state copy kept verbatim, restyled with fo-empty372",
  appJs.includes('class="empty-state fo-empty372"') && count(appJs, "Your market has not opened yet, so no business can post here yet.") >= 2 && themeCss.includes(".fo-empty372 {"));

part("D2. Source pins — Build -374 first-screen fix");
check("business wall: slim header carries the ONE surviving subtext line",
  discoverSeg.includes('sub: "Shop local creators near you, ranked by how local their audience is, not by follower count."'));
check("business wall: the three intro blocks are gone from the top (no ranking paragraph, no founding note, no old subtext)",
  !discoverSeg.includes("Invite the ones who fit.") && !discoverSeg.includes('<strong>Ranked by how local their audience is, not by follower count.</strong>') && !discoverSeg.includes("founding roster is still joining. New creators show up here"));
check("business wall: search row sits inside .shop-main above the count, results, then the Lineup slot BELOW the results grid",
  discoverSeg.indexOf('class="shop-searchrow"') > discoverSeg.indexOf('class="shop-main"')
  && discoverSeg.indexOf('id="discover-results"') > discoverSeg.indexOf('class="shop-searchrow"')
  && discoverSeg.indexOf('id="lineup-slot"') > discoverSeg.indexOf('id="discover-results"'));
check("search + Filters row reads as a deliberate header row (bordered card row in the -374 CSS block)",
  themeCss.includes(".shop-layout .shop-searchrow {") && themeCss.includes("border: 1.5px solid #C9D9E6;") && themeCss.includes(".shop-layout .shop-searchrow .sr-filters {"));
check("Lineup renders as visual cards in the fc372 family (compact variant function, cover, local headline, Book/View)",
  appJs.includes("function lineupMemberCard374Html(c, market)") && appJs.includes('data-u226="lineup-card"') && appJs.includes('class="lineup-grid374"')
  && slice(appJs, "function lineupMemberCard374Html", "function lineupCardHtml").includes("fc372-locn") && slice(appJs, "function lineupMemberCard374Html", "function lineupCardHtml").includes("startOffer('${c.userId}')") && slice(appJs, "function lineupMemberCard374Html", "function lineupCardHtml").includes("openCreatorProfile('${c.userId}')"));
check("Lineup: the old initial-circle text rows are gone",
  !slice(appJs, "function lineupCardHtml", "function lineupDismiss()").includes("E3F5EA") && !slice(appJs, "function lineupCardHtml", "function lineupDismiss()").includes("border-radius:50%"));
check("Lineup handle truncation is pinned in CSS (min-width:0 + ellipsis on handle and name)",
  themeCss.includes(".lineup-handle374 { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }") && themeCss.includes(".lineup-name374 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }"));
check("desktop: the -248 Lineup hide is retired (Lineup shows below the wall on desktop too)",
  !themeCss.includes("#lineup-slot { display: none; }"));
check("creator wall: the early-access intro note now sits BELOW the offer grid, not above it",
  (() => { const seg = slice(appJs, "function renderFindOffers()", "async function findOffersGrab"); const ea = seg.indexOf("Charter creators, the founding class"); const grid = seg.indexOf("mirror-grid"); return grid > -1 && ea > grid; })());

/* ---------- vm sandbox: run the real client functions ---------- */
const els = {};
function elStub(id) {
  if (!els[id]) els[id] = { id, value: "", checked: false, innerHTML: "", textContent: "", style: {}, selectedOptions: [{ textContent: "Orlando" }], classList: { toggle: () => {}, add: () => {}, remove: () => {} }, setAttribute: () => {}, getAttribute: () => null, addEventListener: () => {}, focus: () => {}, setSelectionRange: () => {} };
  return els[id];
}
let bestMatchesCalls = 0;
const ALL_CREATORS = [
  { userId: "cr-cris", name: "Cristofer Baiao", city: "Orlando", market: "Orlando", photoUrl: "https://img.example/cris.jpg",
    profile: { handle: "cristoferdivo", categories: ["Food & Drink", "Local life"], compOpen: true, paidRate: 150, languages: ["English", "Portuguese"], compCategories: ["Restaurant meals"], charter: true, tierBand: "Headliners", localAudiencePct: 6 },
    channels: [{ platform: "youtube", label: "YouTube", handle: "@cristoferdivo", followers: 396475, localPct: 6 }], totalAudience: 396475, matchScore: 92, isFavorite: false },
  { userId: "cr-val", name: "Valeria Rios", city: "Orlando", market: "Orlando", photoUrl: "https://img.example/val.jpg",
    profile: { handle: "valeria.mueve", categories: ["Fitness"], compOpen: true, paidRate: null, languages: ["English", "Spanish"], compCategories: [], localAudiencePct: 45 },
    channels: [{ platform: "tiktok", label: "TikTok", handle: "@valeria.mueve", followers: 41200, localPct: 45 }], totalAudience: 41200, isFavorite: false },
];
const ALL_OFFERS = [
  { id: "of-filled-near", businessId: "biz-a", businessName: "Filled Near", businessCity: "Nashville", category: "Food & Drink", title: "Filled brunch", kind: "comp", spots: 2, filledCount: 2, distanceBand: "Same neighborhood", businessImageUrl: "https://img.example/a.jpg" },
  { id: "of-open-far", businessId: "biz-b", businessName: "Open Far", businessCity: "Nashville", category: "Retail", title: "Far fitting", kind: "paid", cashRate: 120, spots: 3, filledCount: 1, distanceBand: "Under 5 miles", businessImageUrl: "https://img.example/b.jpg" },
  { id: "of-open-near", businessId: "biz-c", businessName: "Open Near", businessCity: "Nashville", category: "Food & Drink", title: "Near dinner", kind: "comp", whatComped: "a dinner for two", spots: 2, filledCount: 0, distanceBand: "Same neighborhood", businessImageUrl: "https://img.example/c.jpg" },
];
const sandbox = {
  console, URLSearchParams,
  setTimeout: (fn) => { fn(); return 0; }, clearTimeout: () => {},
  state: { user: { id: "biz1", role: "business", market: "Orlando" }, lang: "en", discover: [], discoverMode: "shelf", discoverCats: [], discoverBookMode: "any", discoverRate: "any", discoverMinPeople: 0, openOffers: [], foRailOpen: false },
  localStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
  document: { getElementById: (id) => elStub(id), querySelector: () => null, querySelectorAll: () => [] },
  esc: (s) => String(s === null || s === undefined ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"),
  fmtPrice: (n) => (Number(n) % 1 ? Number(n).toFixed(2) : String(Math.round(Number(n)))),
  fmtNum: (n) => (Number(n) >= 1000 ? (Number(n) / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(Number(n) || 0)),
  fmtFull: (n) => Math.round(Number(n) || 0).toLocaleString("en-US"),
  fmtDay: (ts) => new Date(ts).toISOString().slice(0, 10),
  J226: (en) => en,
  currencySymbolForMarket: () => "$",
  ownCurrencySymbol: () => "$",
  totalAudienceOf: (x) => Number(x && x.totalAudience) || 0,
  stackList: () => [],
  PLATFORM_LABELS_ALL: { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" },
  blueCheck226Html: () => "",
  firstName226: (n) => String(n || "").trim().split(" ")[0] || "",
  channelsOf226: (x) => { const rec = (x && x.profile) || x || {}; const list = (x && x.channels) || rec.channels || []; return list.map((ch) => ({ platform: String(ch.platform || "").toLowerCase(), label: ch.label || ch.platform || "", handle: ch.handle || "", followers: ch.followers != null ? ch.followers : (ch.count != null ? ch.count : null), localPct: ch.localPct != null ? ch.localPct : null, url: ch.url || "" })).sort((a, b) => (Number(b.followers) || 0) - (Number(a.followers) || 0)); },
  handleLabel: (h) => { const s = String(h == null ? "" : h).trim().replace(/^@+/, ""); return /^[A-Za-z0-9._-]{2,40}$/.test(s) ? "@" + s : ""; },
  couponSummaryClient: () => "",
  deliverablePhraseClient: () => "1 post + 1 story",
  creatorCard: (c) => sandbox.feedCreatorCard226Html(c),
  deckQueue: (key, all) => ({ visible: all, parked: [] }),
  loadBestMatches330: () => { bestMatchesCalls++; },
  shelfTrayHtml: () => "",
  syncDeckChrome: () => {},
  discActiveCount: () => 0,
  deckChromeHtml: () => "",
  deckTeachHtml: () => "",
  ensureDeckState: async () => {},
  paintDiscCatCounts: () => {}, syncDiscoverCatChips: () => {}, paintDiscCatBoxes: () => {}, syncUniversityOptions: () => {},
  cardLocalCount: () => null,
  sigBriefArg: () => null,
  uxGrid203: (htmls, cap, cls) => `<div class="ux-grid ${cls}">${htmls.join("")}</div>`,
  renderNationalLane: () => {},
  savedFeedButton226Html: () => "",
  api: async (m, p) => {
    const q = new URLSearchParams(String(p).split("?")[1] || "").get("q");
    const creators = q ? ALL_CREATORS.filter((c) => (c.name + " " + (c.profile.handle || "")).toLowerCase().includes(q.toLowerCase())) : ALL_CREATORS;
    return { creators, reconciliation: null, universities: [] };
  },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const src = [
  slice(appJs, "const K362_FOUNDING_LABEL", "// Language picker (Build -362)"),
  slice(appJs, "const U226_MATCH", "function feedBusinessCard226Html"),
  slice(appJs, "function shelfTileHtml", "async function shelfToggleFav"),
  slice(appJs, "function shelfClientFilter", "function discoverBookModeSet"),
  slice(appJs, "function setDiscoverCount", "function shelfTrayHtml"),
  slice(appJs, "function mirrorPriceLine", "async function loadFindOffers"),
  slice(appJs, "function foActiveCount", "function renderFindOffers"),
  slice(appJs, "function renderFindOffers()", "async function findOffersGrab"),
  slice(appJs, "async function runDiscover()", "// ---------- V5: Discover as a card stack"),
  slice(appJs, "function discoverModeToggleHtml", "async function deckToggleFav"),
  slice(appJs, "function setDiscoverMode", "function renderDiscoverResults"),
  slice(appJs, "function renderDiscoverResults()", "function discoverListHtml"),
  slice(appJs, "function discoverListHtml", "function discoverStackCard"),
  slice(appJs, "function lineupDismissKey", "function lineupDismiss()"),
].join("\n");
vm.runInContext(src, sandbox);
const M = sandbox;
const flush = () => new Promise((r) => setTimeout(r, 20));

part("E. Seeded render — creator card anatomy (e)");
const card = M.feedCreatorCard226Html(ALL_CREATORS[0]);
check("local follower count is the headline number (23,789 = 6% of 396,475)", card.includes('<span class="fc372-locn">23,789</span>'));
check("% local rides as type beside it", card.includes("6% local"));
check("total followers labeled under", card.includes("<b>396,475</b> total followers"));
check("languages spelled out in full", card.includes("English") && card.includes("Portuguese"));
check("one interests line", card.includes('<div class="fc372-ints">Food &amp; Drink · Local life</div>'));
check("Paid booking $150 plainly visible", card.includes("Paid booking") && card.includes("$150"));
check("check chip beside Open to comps, comp named", card.includes("fc372-ck") && card.includes("Open to comps") && card.includes("Restaurant meals"));
check("badge emblem on the photo (Founding Creator, -362 component)", card.includes("fc372-badges") && card.includes("k362-badge") && card.includes("Founding Creator"));
check("match badge kept", card.includes("u226-matchbadge"));
check("name + handle over the photo", card.includes("fc372-id") && card.includes("@cristoferdivo"));
check("top channel at the foot", card.includes("fc372-foot") && card.includes("YouTube"));
check("no cc-chip anywhere on the card", !card.includes("cc-chip"));
check("photo img rides the payload URL", card.includes('<img src="https://img.example/cris.jpg"'));

part("F. Seeded render — business wall face, search, filter, toggle (a-d)");
elStub("f-q").value = ""; elStub("f-market").value = "Orlando"; elStub("f-tier").value = ""; elStub("f-sort").value = "local";
elStub("f-neighborhood").value = ""; elStub("f-comp").value = ""; elStub("f-fmin").value = ""; elStub("f-fmax").value = ""; elStub("f-minlocal").value = ""; elStub("f-budget").value = ""; elStub("f-paid").checked = false; elStub("f-university").value = "";
await M.runDiscover(); await flush();
let wall = elStub("discover-results").innerHTML;
check("(a) shelf is the default face and renders cards", wall.includes("shelf-grid") && count(wall, 'data-u226="creator-card"') === 2);
check("(a) best-matches panel still loads (it is reordered by CSS, not removed)", bestMatchesCalls > 0);
elStub("f-q").value = "Valeria";
await M.runDiscover(); await flush();
wall = elStub("discover-results").innerHTML;
check("(b) search narrows the rendered cards to the match", wall.includes("Valeria Rios") && !wall.includes("Cristofer Baiao") && count(wall, 'data-u226="creator-card"') === 1);
elStub("f-q").value = "";
M.state.discover = ALL_CREATORS; M.state.discoverBookMode = "paid";
M.renderDiscoverResults();
wall = elStub("discover-results").innerHTML;
check("(c) the paid book-mode filter narrows the rendered cards (comp-only-rate creator drops)", wall.includes("Cristofer Baiao") && !wall.includes("Valeria Rios"));
M.state.discoverBookMode = "any"; M.renderDiscoverResults();
M.setDiscoverMode("list");
wall = elStub("discover-results").innerHTML;
check("(d) the mode toggle still reaches the list view", M.state.discoverMode === "list" && wall.includes("creator-grid") && count(wall, 'data-u226="creator-card"') === 2);
M.setDiscoverMode("shelf");

part("G. Seeded render — creator wall cards, order, filters, empty state (f-i)");
const oc = M.feedOfferCard226Html(ALL_OFFERS[2]);
check("(f) offer card carries the Open campaigns panel", oc.includes('data-u226="open-campaigns"') && oc.includes("Open campaigns") && oc.includes("The visit:") && oc.includes("The post:") && oc.includes("When:"));
check("(f) the Apply action is the gradient button with the exact approved words, on findOffersGrab",
  oc.includes('class="btn u226-primary fc372-apply" onclick="findOffersGrab(\'of-open-near\')"') && oc.includes(">Apply for this opportunity</button>"));
const ordered = M.foDefaultOrder372(ALL_OFFERS).map((o) => o.id);
check("(g) default order helper: open first, then nearest", JSON.stringify(ordered) === JSON.stringify(["of-open-near", "of-open-far", "of-filled-near"]), ordered.join(","));
M.state.openOffers = ALL_OFFERS; delete M.state.foSort;
M.renderFindOffers();
let fo = elStub("cr-findoffers").innerHTML;
check("(g) the wall renders in the default order", fo.indexOf("Open Near") > -1 && fo.indexOf("Open Near") < fo.indexOf("Open Far") && fo.indexOf("Open Far") < fo.indexOf("Filled Near"));
check("(h) the filter panel carries the full desktop set", fo.includes('id="fo-rail"') && ["Sort", "The offer", "Category", "Distance from you", "When", "Good to know"].every((s) => fo.includes(`<div class="df-label">${s}</div>`)) && fo.includes('id="fo-q"') && fo.includes("Open first, nearest first"));
M.state.foSort = "new"; M.renderFindOffers();
fo = elStub("cr-findoffers").innerHTML;
check("(g) the Sort control still re-orders (Newest first = payload order)", fo.indexOf("Filled Near") < fo.indexOf("Open Far"));
M.state.openOffers = []; M.state.user = { role: "creator", founding: { marketLive: false } };
M.renderFindOffers();
fo = elStub("cr-findoffers").innerHTML;
check("(i) honest empty state renders where no offers exist", fo.includes("fo-empty372") && fo.includes("Your market has not opened yet") && !fo.includes("fc372-apply"));

part("H. Seeded render — Build -374 Lineup cards");
const LU374 = { businessName: "Fixture Taqueria", market: "Nashville", compCount: 2, paidCount: 1, paidTotal: 150, combinedNeighbors: 71200, anyExtrapolated: false, creators: [
  { userId: "lu-ruth", name: "Ruth Prima", handle: "soy.ruthmamaprimeriz", photoUrl: "https://img.example/ruth.jpg", why: "Food & Drink match", neighborCount: 45500, neighborExtrapolated: false, localPct: 82, paidRate: 150, compOpen: true, blueCheck: false },
  { userId: "lu-lena", name: "Lena Local", handle: "lena.local", photoUrl: null, why: "Lives nearby", neighborCount: 25700, neighborExtrapolated: true, localPct: 92, paidRate: null, compOpen: true, blueCheck: false },
] };
const luHtml = M.lineupCardHtml(LU374);
check("Lineup renders visual cards, not text rows", count(luHtml, 'data-u226="lineup-card"') === 2 && luHtml.includes("lineup-grid374") && !luHtml.includes("E3F5EA"));
check("Lineup card: photo cover rides the payload URL", luHtml.includes('<img src="https://img.example/ruth.jpg"'));
check("Lineup card: local follower count is the headline (45.5k with 82% local beside it)", luHtml.includes('<span class="fc372-locn">45.5k</span>') && luHtml.includes("82% local"));
check("Lineup card: the long handle renders in the truncating handle element", luHtml.includes('<div class="fc372-handle lineup-handle374">@soy.ruthmamaprimeriz</div>'));
check("Lineup card: extrapolated member is honestly labeled Potential", luHtml.includes("Potential local followers"));
check("Lineup card: Paid booking + check chip beside Open to comps", luHtml.includes("Paid booking") && luHtml.includes("$150") && luHtml.includes("fc372-ck") && luHtml.includes("Open to comps"));
check("Lineup card: Book / View actions on the wall-card actions", luHtml.includes("startOffer('lu-ruth')") && luHtml.includes("openCreatorProfile('lu-ruth')") && luHtml.includes(">View</button>"));
check("Lineup section keeps its header, totals and Book all", luHtml.includes("Your Lineup") && luHtml.includes("Book all") && luHtml.includes("lineupBookAll()"));

console.log(`\nverify-build374: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("failures:", failures.join(" | ")); process.exit(1); }
