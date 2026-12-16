// Verification of Build -423 (Jeff, 2026-12-16): LAUNCH the
// Instagram connect in the creator dashboard. Meta App Review
// approved both scopes on 2026-12-15 and the production lane
// proved live the morning of 2026-12-16 (GET /me/platforms
// reports instagram state "available"; the start route 302s to
// the real instagram.com OAuth URL with the approved scopes),
// but no creator was ever asked: the founding home carried no
// connect prompt, the profile-completion path had no connect
// step, and the Connected accounts panel sat below the whole
// profile editor on the Profile tab.
// Pins:
//   - profileCompletionFor gains an OPTIONAL "connect" item
//     (never required, no points) only while the Instagram lane
//     is configured; its done state reads the creator record's
//     platformSync.instagram mirror; profile completion itself
//     (required items) is unchanged either way;
//   - the founding-home Sig idea (cr_connect_ig) exists in the
//     client, gated on bootstrap oauthConfigured + not synced,
//     and its button targets the Connected accounts panel;
//   - the Connected accounts panel renders BEFORE the profile
//     editor on the Profile tab (both render sites);
//   - both stamps read 2026.12.16-423 and the router's
//     store.get( count is unchanged at the 619 baseline
//     (LOADER RULE: this build adds no store reads).
// Run: node scripts/verify-build423.mjs
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log("  PASS  " + name); }
  else { failed++; console.log("  FAIL  " + name + (detail ? " :: " + detail : "")); }
}

const creator = (extra) => ({
  id: "u423", role: "creator", status: "approved", city: "Nashville", market: "Nashville",
  creator: Object.assign({
    handle: "probe423", categories: ["Food & Drink"], localAudiencePct: 40,
    audienceStack: { instagram: 5200 }, hasPhoto: true, bio: "x".repeat(48),
    neighborhood: "East Nashville", publicPage: true,
  }, extra || {}),
});

// ---------- with the lane configured ----------
process.env.META_APP_ID = "423-test-app";
process.env.META_APP_SECRET = "423-test-secret";
delete require.cache[require.resolve("../netlify/functions/lib/router.js")];
delete require.cache[require.resolve("../netlify/functions/lib/platform-connect.js")];
let router = require("../netlify/functions/lib/router.js");

let pc = router.profileCompletionFor(creator());
let item = pc.items.find((i) => i.id === "connect");
check("connect item present when Instagram lane is configured", !!item);
check("connect item is optional (required false)", !!item && item.required === false);
check("connect item carries no points", !!item && (item.points === null || item.points === undefined));
check("connect item not done before any connection", !!item && item.done === false);
check("connect item label is plain words", !!item && /Connect Instagram/.test(item.label), item && item.label);
check("completion unaffected by the optional item", pc.complete === true, JSON.stringify(pc.missing));
check("connect id never in the missing list", !pc.missing.includes("connect"));

pc = router.profileCompletionFor(creator({ platformSync: { instagram: { lastCount: 5200, lastSyncAt: "2026-12-16T00:00:00.000Z" } } }));
item = pc.items.find((i) => i.id === "connect");
check("connect item done once the sync mirror is stamped", !!item && item.done === true);

// ---------- with the lane NOT configured ----------
delete process.env.META_APP_ID;
delete process.env.META_APP_SECRET;
delete require.cache[require.resolve("../netlify/functions/lib/router.js")];
delete require.cache[require.resolve("../netlify/functions/lib/platform-connect.js")];
router = require("../netlify/functions/lib/router.js");
pc = router.profileCompletionFor(creator());
check("no connect item when the lane is not configured", !pc.items.some((i) => i.id === "connect"));
check("completion still computed without the item", pc.complete === true, JSON.stringify(pc.missing));

// ---------- client pins ----------
const appJs = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
check("founding-home connect idea exists (cr_connect_ig)", appJs.includes("cr_connect_ig"));
check("connect idea gated on bootstrap oauthConfigured", /igCfg423\.oauthConfigured && !igSync423\.instagram/.test(appJs));
check("connect idea button targets the Connected accounts panel", appJs.includes('getElementById("connected-accounts")'));
const panelSites = appJs.match(/connectedAccountsHtml\(u\) \+ creatorProfileHtml\(u\)/g) || [];
check("Connected accounts panel renders before the profile editor (both Profile sites)", panelSites.length === 2, String(panelSites.length));
check("no render site keeps the panel below the editor", !/creatorProfileHtml\(u\) \+ connectedAccountsHtml\(u\)/.test(appJs));
check("earn rows route the connect item to the panel", appJs.includes('case "connect": return { tab: "Profile", scroll: "connected-accounts" };'));

// ---------- stamps + loader rule ----------
const buildJs = fs.readFileSync(new URL("../netlify/functions/lib/build.js", import.meta.url), "utf8");
check("server stamp is 2026.12.16-423", buildJs.includes('BUILD_ID = "2026.12.16-423"'));
const indexHtml = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
check("client stamps are 2026.12.16-423 (6 spots)", (indexHtml.match(/2026\.12\.16-423/g) || []).length === 6, String((indexHtml.match(/2026\.12\.16-423/g) || []).length));
const routerSrc = fs.readFileSync(new URL("../netlify/functions/lib/router.js", import.meta.url), "utf8");
const getCount = (routerSrc.match(/store\.get\(/g) || []).length;
check("router store.get( count unchanged at 619 (LOADER RULE)", getCount === 619, String(getCount));

console.log(`\nBuild -423 verify: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
