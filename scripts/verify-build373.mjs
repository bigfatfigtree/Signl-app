#!/usr/bin/env node
// verify-build373.mjs — Build -373: Channel Links Everywhere
// (Jeff's standing rule, restated 2026-12-13: EVERY social
// channel on a profile shows the handle AND links out).
// The -361 URL builders carried patterns for six platforms
// only; this build completes the pattern table in all three
// copies (client k361SocialUrl, server socialUrl361, and the
// new router copy socialUrl373), wires server-side derivation
// into channelsFor226 / channelsForBusiness226 /
// creatorSocialLinks (multi-account extra rows included), fixes
// channelsOf226 centrally on the client, and adds the ↗
// affordance on every linked row/item. Discord and Spotify
// cannot be formed from a handle and stay plain — never faked.
// Run: node scripts/verify-build373.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const metaJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/profile-meta.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const require = createRequire(path.join(ROOT, "package.json"));
const router = require(path.join(ROOT, "netlify/functions/lib/router.js"));

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }

part("A. Stamp + wiring");
check("stamp: -373 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.14-394";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.14-394"'));

part("B. Pattern table present in all three builders");
const HOSTS = ["https://www.linkedin.com/in/", "https://www.twitch.tv/", "https://www.pinterest.com/", "https://www.reddit.com/user/", "https://kick.com/", "https://www.threads.net/@", "https://www.patreon.com/", "https://bsky.app/profile/", ".substack.com"];
check("client builder carries the full pattern table", HOSTS.every((h) => appJs.includes(h)));
check("server builder (profile-meta) carries the full pattern table", HOSTS.every((h) => metaJs.includes(h)));
check("router builder socialUrl373 exists with the full pattern table", routerJs.includes("function socialUrl373") && HOSTS.every((h) => routerJs.includes(h)));
check("bluesky bare-handle suffix in all three builders", [appJs, metaJs, routerJs].every((s) => s.includes('bare + ".bsky.social"') || s.includes('bare + ".bsky.social"')));
check("discord + spotify explicitly unformable in all three builders", [appJs, metaJs, routerJs].every((s) => s.includes('p === "discord" || p === "spotify"')));
check("router exports socialUrl373 alongside the channel builders", typeof router.socialUrl373 === "function" && typeof router.channelsFor226 === "function" && typeof router.channelsForBusiness226 === "function");

part("C. Builder behavior — identical table in all three copies");
function extract(src, startMarker, endMarker, exportLine) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a);
  if (a < 0 || b < 0) return null;
  const sandbox = {};
  vm.runInNewContext(src.slice(a, b) + "\n" + exportLine, sandbox);
  return sandbox.__t;
}
const client = extract(appJs, "const K361_SOCIAL_HOSTS", "// Build -373: the out-link affordance", "globalThis.__t = { f: k361SocialUrl };");
const metaB = extract(metaJs, "const SOCIAL_HOSTS_361", "// Build -373: the out-link affordance", "globalThis.__t = { f: socialUrl361 };");
check("client + server builders extract for direct testing", !!client && !!metaB);
const builders = [["client k361SocialUrl", client && client.f], ["server socialUrl361", metaB && metaB.f], ["router socialUrl373", router.socialUrl373]];
const CASES = [
  ["linkedin from @handle", "linkedin", "@crisli", "", "https://www.linkedin.com/in/crisli"],
  ["twitch from handle", "twitch", "cristv", "", "https://www.twitch.tv/cristv"],
  ["pinterest from handle", "pinterest", "crispins", "", "https://www.pinterest.com/crispins"],
  ["reddit /user/ pattern", "reddit", "cris_reddit", "", "https://www.reddit.com/user/cris_reddit"],
  ["kick from handle", "kick", "criskick", "", "https://kick.com/criskick"],
  ["threads @ pattern", "threads", "cristhr", "", "https://www.threads.net/@cristhr"],
  ["patreon from handle", "patreon", "crispat", "", "https://www.patreon.com/crispat"],
  ["bluesky bare handle gets .bsky.social", "bluesky", "cris", "", "https://bsky.app/profile/cris.bsky.social"],
  ["bluesky full handle used as-is", "bluesky", "cris.example.com", "", "https://bsky.app/profile/cris.example.com"],
  ["substack clean token", "substack", "criswrites", "", "https://criswrites.substack.com"],
  ["substack dirty token (space) stays plain", "substack", "cris writes", "", ""],
  ["substack dirty token (dot) stays plain", "substack", "cris.writes", "", ""],
  ["website domain-shaped handle links", "website", "", "example.com", "https://example.com"],
  ["website plain word stays plain", "website", "crisblog", "", ""],
  ["custom platform domain-shaped handle links", "custom:my-blog", "shop.example.com", "", "https://shop.example.com"],
  ["custom platform plain handle stays plain", "custom:my-blog", "crisblog", "", ""],
  ["discord cannot be formed — stays plain", "discord", "cris#1234", "", ""],
  ["spotify cannot be formed — stays plain", "spotify", "crisartist", "", ""],
  ["stored URL wins over the handle", "linkedin", "wronghandle", "https://www.linkedin.com/in/realcris", "https://www.linkedin.com/in/realcris"],
  ["handle-shaped stored url is treated as a handle", "twitch", "", "twitchhandle", "https://www.twitch.tv/twitchhandle"],
  ["existing six unchanged: instagram", "instagram", "@crisig", "", "https://instagram.com/crisig"],
  ["existing six unchanged: snapchat /add/", "snapchat", "crissnap", "", "https://snapchat.com/add/crissnap"],
  ["existing six unchanged: x", "x", "crisx", "", "https://x.com/crisx"],
  ["no handle, no url — plain", "linkedin", "", "", ""],
  ["handle with a space is not a handle", "twitch", "cris tv", "", ""],
];
for (const [name, platform, handle, url, want] of CASES) {
  for (const [bname, f] of builders) {
    check(`${bname}: ${name}`, typeof f === "function" && f(platform, handle, url) === want, typeof f === "function" ? f(platform, handle, url) : "no builder");
  }
}

part("D. Server derivation wiring (router, direct)");
const multi = router.channelsFor226({ handle: "firstig", audienceStack: { instagram: 3000 }, audienceAccounts: [{ platform: "instagram", handle: "firstig", count: 2000 }, { platform: "instagram", handle: "secondig", count: 1000 }] });
const extraRow = multi.find((r) => r.handle === "secondig");
check("multi-account extra row now carries a derived url", !!extraRow && extraRow.url === "https://instagram.com/secondig", JSON.stringify(extraRow));
const liRows = router.channelsFor226({ audienceStack: { linkedin: 900 }, platformLinks: { linkedin: { handle: "crisli" }, twitch: { handle: "cristv" }, discord: { handle: "crisdc" } } });
const liRow = liRows.find((r) => r.platform === "linkedin");
const twRow = liRows.find((r) => r.platform === "twitch");
const dcRow = liRows.find((r) => r.platform === "discord");
check("channelsFor226: handle-only linkedin row derives its url", !!liRow && liRow.url === "https://www.linkedin.com/in/crisli", JSON.stringify(liRow));
check("channelsFor226: handle-only twitch row (link source only) derives its url", !!twRow && twRow.url === "https://www.twitch.tv/cristv", JSON.stringify(twRow));
check("channelsFor226: discord row keeps url null (never faked)", !!dcRow && dcRow.url === null, JSON.stringify(dcRow));
const bizRows = router.channelsForBusiness226({ business: { platformLinks: { twitch: { handle: "biztwitch" } }, instagramHandle: "bizinsta", website: "bizexample.com" } });
const bizTw = bizRows.find((r) => r.platform === "twitch");
const bizIg = bizRows.find((r) => r.platform === "instagram");
const bizWeb = bizRows.find((r) => r.platform === "website");
check("channelsForBusiness226: handle-only twitch derives its url", !!bizTw && bizTw.url === "https://www.twitch.tv/biztwitch", JSON.stringify(bizTw));
check("channelsForBusiness226: legacy instagram handle derives its url", !!bizIg && bizIg.url === "https://instagram.com/bizinsta", JSON.stringify(bizIg));
check("channelsForBusiness226: bare-domain website gains https://", !!bizWeb && bizWeb.url === "https://bizexample.com", JSON.stringify(bizWeb));

part("E. Client wiring pins");
check("channelsOf226 resolves url centrally via the shared builder", appJs.includes('c.url = k361SocialUrl(c.platform, c.handle, c.url) || "";'));
check("j226 channel rows carry the arrow on linked rows", appJs.includes('class="j226-chanrow"') && appJs.includes('${inner}${arrow373}</a>') && appJs.includes('typeof K373_ARROW !== "undefined" ? K373_ARROW : ""'));
check("card social icons carry the arrow on linked icons", appJs.includes('class="k373-soc-arrow"'));
check("editor 'You everywhere' sheet rows use the row-link treatment", appJs.includes("channelsOf226(u).map((ch) => k361ChannelRowHtml("));
check("masthead socials carry the arrow in both renderers", appJs.includes('${esc(s.label)}${K373_ARROW}</a>') && metaJs.includes('${escHtml(s.label)}${ARROW_373}</a>'));
check("top-3 strip carries the arrow in both renderers", appJs.includes('${inner}${K373_ARROW}</a>') && metaJs.includes('${inner}${ARROW_373}</a>'));
check("channels list rows carry the arrow in both renderers", appJs.includes('${inner}${K373_ARROW}</a>') && metaJs.includes('${inner}${ARROW_373}</a>'));
check("router: creatorSocialLinks derives from platformLinksOf via the shared builder", routerJs.includes("const extraLinks = platformLinksOf(c);") && routerJs.includes("socialUrl373(k, extraLinks[k].handle, extraLinks[k].url)"));
check("router: channelsForBusiness226 derives inside push", routerJs.includes("const derived = socialUrl373(id, h, u);"));
check("LOADER RULE: no new store reads in the derivation (pure string work)", !/socialUrl373[^}]*store\./.test(routerJs) && !/socialUrl361[^}]*store\./.test(metaJs));

part("F. Served over HTTP (dev server, seeded shapes)");
const PORT = 8973;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b373-${Date.now()}.json`);
const now = new Date().toISOString();
const PW = "verify-373-pass";
const SALT = "verify373salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const mkUser = (id, name, handle, creator) => ({ id, role: "creator", name, email: `${id}@qa373.test`, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Nashville", city: "Nashville", createdAt: now, creator: { handle, publicPage: true, compOpen: true, couponOpen: true, categories: ["Food & Drink"], localAudiencePct: 40, localAudienceSource: "Self-reported", ...creator } });
const cris = mkUser("qa373-cris", "Cris Links", "cris373", {
  paidRate: 150,
  audienceStack: { instagram: 300000, linkedin: 2000 },
  platformLinks: {
    linkedin: { handle: "crisli" },
    twitch: { handle: "cristv" },
    discord: { handle: "crisdc" },
  },
});
const viewer = mkUser("qa373-viewer", "Vic Viewer", "viewer373", { audienceStack: { instagram: 1200 } });
const biz = { id: "qa373-biz", role: "business", name: "Biz Links", email: "biz@qa373.test", passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Nashville", city: "Nashville", createdAt: now, business: { businessName: "Biz Links", platformLinks: { twitch: { handle: "biztwitch" } }, instagramHandle: "bizinsta" } };
const pend = { ...mkUser("qa373-pend", "Pat Pending", "pend373", {}), status: "pending" };
const dbSeed = {};
for (const u of [cris, viewer, biz, pend]) { dbSeed[`user:${u.id}`] = u; dbSeed[`email:${u.email}`] = { userId: u.id }; }
fs.writeFileSync(DB, JSON.stringify(dbSeed));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b373.dev", ADMIN_PASSWORD: "qa-admin-pass-373" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const devServer = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -373 stamp", bootRes.headers.get("x-signl-build") === "2026.12.14-394", String(bootRes.headers.get("x-signl-build")));

  const crisHtml = await (await fetch(BASE + "/c/cris373")).text();
  check("served profile: linkedin row links from the handle, with the arrow", crisHtml.includes('href="https://www.linkedin.com/in/crisli"') && crisHtml.includes('class="k373-arrow"'));
  check("served profile: twitch row links from the handle", crisHtml.includes('href="https://www.twitch.tv/cristv"'));
  check("served profile: discord row stays plain — no discord link anywhere", !crisHtml.includes("discord.com/") && !crisHtml.includes("discord.gg/"));
  check("served profile: masthead socials include the handle-only linkedin + twitch", crisHtml.includes("bm-soc") && crisHtml.includes('href="https://www.linkedin.com/in/crisli"'));

  const apiRes = await fetch(BASE + "/api/c/cris373");
  const apiBody = await apiRes.json().catch(() => null);
  const prof = (apiBody && (apiBody.profile || apiBody)) || {};
  const chans = Array.isArray(prof.channels) ? prof.channels : [];
  check("profile payload: channels carry derived urls for linkedin + twitch", chans.some((c) => c.platform === "linkedin" && c.url === "https://www.linkedin.com/in/crisli") && chans.some((c) => c.platform === "twitch" && c.url === "https://www.twitch.tv/cristv"), JSON.stringify(chans).slice(0, 300));
  check("profile payload: discord channel keeps url null", chans.some((c) => c.platform === "discord" && !c.url), JSON.stringify(chans).slice(0, 300));
  const socials = Array.isArray(prof.socialLinks) ? prof.socialLinks : [];
  check("profile payload: socialLinks includes handle-only linkedin + twitch (creatorSocialLinks derivation)", socials.some((s) => s.platform === "linkedin" && s.url === "https://www.linkedin.com/in/crisli") && socials.some((s) => s.platform === "twitch" && s.url === "https://www.twitch.tv/cristv"), JSON.stringify(socials).slice(0, 300));

  const loginRes = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "qa373-viewer@qa373.test", password: PW }) });
  const cookies = loginRes.headers.getSetCookie ? loginRes.headers.getSetCookie() : [];
  const cookie = cookies.map((c) => c.split(";")[0]).join("; ");
  check("viewer login works for the business proof", loginRes.status === 200 && !!cookie, String(loginRes.status));
  const bizRes = await fetch(BASE + "/api/businesses/qa373-biz", { headers: { Cookie: cookie } });
  const bizBody = await bizRes.json().catch(() => null);
  const bizChans = (bizBody && bizBody.business && bizBody.business.channels) || (bizBody && bizBody.card && bizBody.card.channels) || (bizBody && bizBody.channels) || [];
  check("business profile payload: handle-only twitch social renders linked", bizChans.some((c) => c.platform === "twitch" && c.url === "https://www.twitch.tv/biztwitch"), JSON.stringify(bizBody).slice(0, 300));
  check("business profile payload: legacy instagram handle renders linked", bizChans.some((c) => c.platform === "instagram" && c.url === "https://instagram.com/bizinsta"), JSON.stringify(bizChans).slice(0, 300));

  const pendRes = await fetch(BASE + "/api/c/pend373");
  check("a pending creator stays dark (404)", pendRes.status === 404, String(pendRes.status));
} finally {
  devServer.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build373: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
