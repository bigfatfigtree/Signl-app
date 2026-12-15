#!/usr/bin/env node
// Creator profile cleanup (2026-12-12) verification — the My profile
// editor restructure into card sections + the audience-grid state fix.
//
//   A. Card sections: creatorProfileHtml renders titled card sections
//      (head card, market card, public-profile card, .pf-sec form
//      groups) and every pre-existing control/id survives.
//   B. Audience grid is a platform card list (#p-stack-grid carries
//      .pf-plat rows with a state mount per platform).
//   C. State derivation: grid captions come ONLY from the shared
//      pfPlatNoteHtml(publicState) builder; the stale hardcoded
//      "TikTok connect is being prepared" caption is GONE from the
//      audience grid; loadConnectedAccounts makes the ONE
//      /me/platforms fetch and feeds both the panel and the grid.
//   D. Behavior (functions evaluated with stubs + a fake DOM):
//      connected / available / unavailable / manual fixtures render
//      the right caption, the right input lock, and grid/panel
//      agreement for the same payload.
//   E. CSS: the card/list/highlight styles exist in theme-v3.css,
//      scoped to .pf-profile / .pf-conn, gradient = brand --grad.
//   F. No stamp bump (BUILD_ID / index.html stay at -343; the
//      coordinator assigns the stamp at merge time).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const app = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const css3 = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const build = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const index = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  if (ok) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? " — " + detail : "")); }
}
function fnBody(src, sig) {
  const i = src.indexOf(sig);
  if (i < 0) return "";
  const j = src.indexOf("\nfunction ", i + sig.length);
  return src.slice(i, j < 0 ? undefined : j);
}
const cph = fnBody(app, "function creatorProfileHtml(");
const lca = fnBody(app, "async function loadConnectedAccounts(");

// ---------- A. Card sections + control survival ----------
check("A1 profile root is .panel.pf-profile", cph.includes('class="panel pf-profile"'));
check("A2 head card wraps name/score/peek", cph.includes('class="pf-card pf-head"') && cph.includes('id="my-score"') && cph.includes('id="profile-peek-sw"'));
check("A3 market is its own card", cph.includes('id="pf-market-card"') && cph.includes("saveProfileMarket()"));
check("A4 public profile card keeps Copy/View/proof", cph.includes('class="field pf-card"') && cph.includes("copyPublicProfile()") && cph.includes("Listing proof sheet"));
check("A5 five form sections present as .fgroup cards (original class strings kept)", ["profile-basics", "pf-about", "pf-links", "pf-audience", "pf-create"].every((id) => cph.includes(`id="${id}"`)) && css3.includes(".pf-profile .fgroup {"));
check("A6 segment groups still map to the same section ids",
  app.includes('PROFILE_SEG_GROUPS290 = { basics: "profile-basics", about: "pf-about", photos: "pf-about", links: "pf-links", audience: "pf-audience", create: "pf-create", rates: "pf-create", bio: "pf-create" }'));
const CONTROL_IDS = ["p-market", "p-market-city", "p-add-platform", "p-add-account-platform", "p-accounts", "p-localpct", "p-stack-total", "p-name", "p-bio", "p-pitch", "p-city", "profile-peek", "profile-edit-wrap", "my-showcase", "form-error", "save-ok"];
const STACK_IDS = ["p-followers", "p-stack-tiktok", "p-stack-facebook", "p-stack-x", "p-stack-linkedin", "p-stack-youtube", "p-stack-snapchat"];
check("A7 every pre-existing control id survives", CONTROL_IDS.every((id) => cph.includes(`id="${id}"`)) && STACK_IDS.every((id) => cph.includes(`"${id}"`)),
  [...CONTROL_IDS.filter((id) => !cph.includes(`id="${id}"`)), ...STACK_IDS.filter((id) => !cph.includes(`"${id}"`))].join(","));
check("A8 save path unchanged (one form, doUpdateCreator, Save profile)", cph.includes('onsubmit="return doUpdateCreator(event)"') && cph.includes("Save profile"));
check("A9 audience total is a highlighted number", cph.includes('class="pf-bignum" id="p-stack-total"'));

// ---------- B. Platform card list ----------
check("B1 grid container is the platform list", cph.includes('class="pf-plat-list" id="p-stack-grid"'));
check("B2 stack rows render as .pf-plat cards with state mounts", cph.includes('class="pf-plat" data-platform="${id}"') && cph.includes('id="pf-note-${id}"'));
check("B3 extra stack rows use the same card row", fnBody(app, "function extraStackRowHtml(").includes('class="pf-plat"'));
check("B4 add-platform + add-account rows survive", cph.includes("pfAddPlatform()") && cph.includes("pfAddAccount()"));

// ---------- C. State derivation ----------
check("C1 stale TikTok caption is GONE from the audience grid", !cph.includes("TikTok connect is being prepared"));
check("C2 grid builder carries no hardcoded gate text", !cph.includes("Facebook is covered by the same Meta review") && !cph.includes("Instagram verification is in review with Meta"));
check("C3 shared builder exists and keys off publicState.state", app.includes("function pfPlatNoteHtml(p, c)") && fnBody(app, "function pfPlatNoteHtml(").includes('p.state === "connected"'));
check("C4 shared builder never emits the stale caption", !fnBody(app, "function pfPlatNoteHtml(").includes("being prepared"));
check("C5 ONE /me/platforms fetch feeds panel + grid", lca.includes('api("GET", "/me/platforms")') && lca.includes("caRowHtml") && lca.includes("applyPfPlatformStates(data.platforms || [])"));
check("C6 creatorProfileHtml itself fetches nothing", !cph.includes("api(") && !cph.includes('api("GET", "/me/platforms")'));
check("C7 applyPfPlatformStates targets the row mounts + inputs", fnBody(app, "function applyPfPlatformStates(").includes("pf-note-${p.platform}") && app.includes("PF_STACK_INPUTS"));

// ---------- D. Behavior ----------
const stubs = `
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fmtDate = (iso) => (iso ? "Dec 1, 2026" : "");
const igVerificationLine = () => "Verified line.";
const state = { user: { creator: {} } };
`;
const pfSeg = app.slice(app.indexOf("const PF_STACK_INPUTS"), app.indexOf("\nfunction caRowHtml("));
const caSeg = fnBody(app, "function caRowHtml(");
const ctx = vm.createContext({ console });
vm.runInContext(stubs + pfSeg + "\n" + caSeg + "\nthis.__t = { pfPlatNoteHtml, applyPfPlatformStates, caRowHtml };", ctx);
const T = ctx.__t;

const FIX = {
  ttConnected: { platform: "tiktok", label: "TikTok", state: "connected", connected: true, accountLabel: "@rooneytune", lastSyncAt: "2026-12-12T10:00:00Z", lastCount: 4321, lastSyncStatus: "ok" },
  ttAvailable: { platform: "tiktok", label: "TikTok", state: "available", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
  ttPlanned: { platform: "tiktok", label: "TikTok", state: "planned", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
  ytConnectedHidden: { platform: "youtube", label: "YouTube", state: "connected", connected: true, accountLabel: "@hiddenchan", lastSyncAt: "2026-12-10T10:00:00Z", lastCount: null, lastSyncStatus: "ok" },
  ytEnabling: { platform: "youtube", label: "YouTube", state: "enabling", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
  igEnabling: { platform: "instagram", label: "Instagram", state: "enabling", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
  igAvailable: { platform: "instagram", label: "Instagram", state: "available", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
  fbInReview: { platform: "facebook", label: "Facebook", state: "in_review", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
  xManual: { platform: "x", label: "X", state: "manual", connected: false, accountLabel: null, lastSyncAt: null, lastCount: null, lastSyncStatus: null },
};
const n = (p) => T.pfPlatNoteHtml(p, {});
check("D1 TikTok connected: Synced + @handle, input locks, no stale text",
  n(FIX.ttConnected).html.includes("Synced") && n(FIX.ttConnected).html.includes("@rooneytune") && n(FIX.ttConnected).lock === true && !n(FIX.ttConnected).html.includes("being prepared"));
check("D2 TikTok available: Connect TikTok button from state", n(FIX.ttAvailable).html.includes("ttConnect()") && n(FIX.ttAvailable).html.includes("Connect TikTok") && n(FIX.ttAvailable).lock === false);
check("D3 TikTok planned: honest not-open caption, no stale text", n(FIX.ttPlanned).html.includes("not open yet") && !n(FIX.ttPlanned).html.includes("being prepared"));
check("D4 YouTube connected-but-unreadable: Connected, stays editable", n(FIX.ytConnectedHidden).html.includes("Connected") && n(FIX.ytConnectedHidden).html.includes("hides its subscriber count") && n(FIX.ytConnectedHidden).lock === false);
check("D5 YouTube enabling: switched-on caption", n(FIX.ytEnabling).html.includes("being switched on"));
check("D6 Instagram enabling: switched-on caption (Build -403)", n(FIX.igEnabling).html.includes("being switched on"));
check("D7 Instagram available: Connect Instagram button", n(FIX.igAvailable).html.includes("igConnect()"));
check("D8 Facebook in_review: its own App Review caption (Builds -403/-404)", n(FIX.fbInReview).html.includes("Facebook connect is in review with Meta under its own App Review"));
check("D9 X manual: plain Self-reported, editable", n(FIX.xManual).html.includes("Self-reported.") && n(FIX.xManual).lock === false);

// Fake DOM: applyPfPlatformStates writes mounts + lock states.
const mounts = {}, inputs = {};
for (const p of Object.values(FIX)) {
  mounts[`pf-note-${p.platform}`] = { innerHTML: "" };
  inputs[{ instagram: "p-followers", tiktok: "p-stack-tiktok", facebook: "p-stack-facebook", x: "p-stack-x", linkedin: "p-stack-linkedin", youtube: "p-stack-youtube", snapchat: "p-stack-snapchat" }[p.platform]] = { disabled: false };
}
ctx.document = { getElementById: (id) => mounts[id] || inputs[id] || null };
// One state per platform, as a real payload carries.
T.applyPfPlatformStates([FIX.ttConnected, FIX.ytConnectedHidden, FIX.igEnabling, FIX.fbInReview, FIX.xManual]);
check("D10 apply: TikTok mount shows Synced @rooneytune and its input is locked",
  mounts["pf-note-tiktok"].innerHTML.includes("Synced") && mounts["pf-note-tiktok"].innerHTML.includes("@rooneytune") && inputs["p-stack-tiktok"].disabled === true);
check("D11 apply: YouTube mount Connected, input stays enabled", mounts["pf-note-youtube"].innerHTML.includes("Connected") && inputs["p-stack-youtube"].disabled === false);
check("D12 apply: Instagram mount carries the switched-on state", mounts["pf-note-instagram"].innerHTML.includes("being switched on") && inputs["p-followers"].disabled === false);

// Grid/panel agreement on the same payload: for every fixture the
// panel row (caRowHtml) and the grid note agree on connected-ness
// and on whether a Connect action exists.
let agree = true, agreeDetail = "";
for (const p of [FIX.ttConnected, FIX.ttAvailable, FIX.ttPlanned, FIX.ytConnectedHidden, FIX.ytEnabling, FIX.igEnabling, FIX.igAvailable, FIX.fbInReview]) {
  const grid = n(p).html, panel = T.caRowHtml(p);
  const gridConn = /Synced|Connected/.test(grid), panelConn = /Connected|Synced/.test(panel) && p.state === "connected";
  if (p.state === "connected" && !(gridConn && panelConn)) { agree = false; agreeDetail = p.platform + " connected mismatch"; }
  const gridConnect = /Connect (TikTok|YouTube|Instagram)/.test(grid), panelConnect = /Connect (TikTok|YouTube|Instagram)/.test(panel);
  if (gridConnect !== panelConnect) { agree = false; agreeDetail = p.platform + " connect-action mismatch"; }
}
check("D13 grid and panel agree for connected/available/unavailable fixtures", agree, agreeDetail);

// ---------- E. CSS ----------
check("E1 card styles scoped to the profile", css3.includes(".pf-profile .pf-card") && css3.includes(".pf-profile .fgroup {"));
check("E2 platform list styles exist", css3.includes(".pf-plat-list") && css3.includes(".pf-plat-input input"));
check("E3 highlighted numbers use the brand gradient", css3.includes(".pf-bignum") && /\.pf-bignum\s*\{[^}]*var\(--grad\)/.test(css3) && css3.includes("#my-score .badge.ok"));
check("E4 phone layout stacks the platform rows", css3.includes("@media (max-width: 640px)") && /\.pf-plat \{ flex-direction: column/.test(css3));

// ---------- F. Stamp untouched ----------
check("F1 BUILD_ID still -343 (coordinator stamps at merge)", build.includes("2026.12.12-343") && index.includes("2026.12.12-343"));

console.log(`\nverify-build344: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
