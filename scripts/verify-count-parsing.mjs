#!/usr/bin/env node
// verify-count-parsing — the human-count parser guard (2026-12-03).
//
// Creator-entered follower/view counts used to be read with
// parseInt / strip-non-digits per field, which silently SHRANK
// the way creators actually type counts: "32.6k" was stored as
// 326 by the add-side form and as 32 by the profile editor
// (Alessandra Mayr, 2026-12-03). Both the client (public/app.js)
// and the server (netlify/functions/lib/router.js) now carry one
// identical parseHumanCount; this script runs the SAME case table
// against both implementations, checks they agree, exercises the
// server's normalizeAudienceStack with human-typed values, and
// statically guards that the old shrink-prone reads are gone from
// the creator count fields.
//
// Run: node scripts/verify-count-parsing.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const { parseHumanCount: serverParse, normalizeAudienceStack, normalizeAudienceAccounts, audienceCorrectionPlan } = require("../netlify/functions/lib/router.js");

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name); }
}

// --- extract the client's parser verbatim from public/app.js ---
const appJs = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const cStart = appJs.indexOf("function parseHumanCount(raw) {");
check("client parseHumanCount present in public/app.js", cStart > 0);
const cEnd = appJs.indexOf("\n}\n", cStart);
const clientSrc = appJs.slice(cStart, cEnd + 3);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(clientSrc + "\nthis.parseHumanCount = parseHumanCount;", sandbox);
const clientParse = sandbox.parseHumanCount;
check("client parseHumanCount extracted and callable", typeof clientParse === "function");
check("server parseHumanCount exported from router.js", typeof serverParse === "function");

// --- the case table (brief, 2026-12-03) ---
const CASES = [
  ["32600", 32600],
  ["32,600", 32600],
  ["1,200,000", 1200000],
  ["32.6k", 32600],
  ["32.6K", 32600],
  ["134k", 134000],
  ["0.5k", 500],
  ["1.2m", 1200000],
  ["2.5M", 2500000],
  ["3b", 3000000000],
  ["32.6", 33],        // no suffix: round, never 326 or 32
  ["  12k  ", 12000],  // surrounding whitespace forgiven
  ["0", 0],
  [32600, 32600],      // numbers pass through
  [32600.4, 32600],
  ["", NaN],           // empty -> caller's required-field error path
  ["   ", NaN],
  ["abc", NaN],        // garbage -> NaN, never a silent wrong number
  ["k", NaN],
  ["32.6kk", NaN],
  ["-50", NaN],
  ["1.2.3", NaN],
  [null, NaN],
  [undefined, NaN],
];
const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || a === b;
for (const [input, expected] of CASES) {
  const label = `parse(${JSON.stringify(input)}) === ${String(expected)}`;
  check(`server ${label}`, same(serverParse(input), expected));
  check(`client ${label}`, same(clientParse(input), expected));
}

// --- the Alessandra regression, end to end through the stack ---
const stack = normalizeAudienceStack({ instagram: "32.6k", tiktok: "134k" });
check("normalizeAudienceStack reads human stack values", stack.instagram === 32600 && stack.tiktok === 134000);
check("normalizeAudienceStack still drops garbage", Object.keys(normalizeAudienceStack({ instagram: "garbage" })).length === 0);
check("normalizeAudienceStack passes stored numbers through", normalizeAudienceStack({ instagram: 326 }).instagram === 326);

// --- the admin correction plan (the repair path for records
// the bug already shrank). Alessandra's live record, verified in
// the admin console 2026-12-03: instagram 32, tiktok 134. ---
check("audienceCorrectionPlan exported from router.js", typeof audienceCorrectionPlan === "function");
const alessandra = { followerCount: 32, audienceStack: { instagram: 32, tiktok: 134 } };
const plan = audienceCorrectionPlan(alessandra, { audienceStack: { instagram: "32.6k", tiktok: "134k" }, followerCount: "32.6k" });
check("correction plan: human strings land at true counts", !plan.error && plan.stack.instagram === 32600 && plan.stack.tiktok === 134000);
check("correction plan: followerCount follows the instagram row", plan.followerCount === 32600);
check("correction plan: total is the stacked sum", plan.totalAudience === 166600);
const partial = audienceCorrectionPlan(alessandra, { audienceStack: { tiktok: 134000 } });
check("correction plan: unmentioned platforms keep stored values", !partial.error && partial.stack.instagram === 32 && partial.stack.tiktok === 134000);
const fcOnly = audienceCorrectionPlan({ followerCount: 900, audienceStack: { tiktok: 5000 } }, { followerCount: "12k" });
check("correction plan: followerCount-only patch sets the instagram row", !fcOnly.error && fcOnly.stack.instagram === 12000 && fcOnly.stack.tiktok === 5000 && fcOnly.totalAudience === 17000);
const legacy = audienceCorrectionPlan({ followerCount: 8400 }, { audienceStack: { tiktok: "2k" } });
check("correction plan: legacy followerCount-only record keeps its instagram count", !legacy.error && legacy.stack.instagram === 8400 && legacy.stack.tiktok === 2000);
check("correction plan: unknown platform refused", !!audienceCorrectionPlan(alessandra, { audienceStack: { myspace: 100 } }).error);
check("correction plan: garbage count refused", !!audienceCorrectionPlan(alessandra, { audienceStack: { instagram: "lots" } }).error);
check("correction plan: zero count refused", !!audienceCorrectionPlan(alessandra, { followerCount: 0 }).error);
check("correction plan: empty patch refused", !!audienceCorrectionPlan(alessandra, {}).error);
const routerSrc = readFileSync(new URL("../netlify/functions/lib/router.js", import.meta.url), "utf8");
check("route registered: POST admin/repairs/audience", routerSrc.includes('seg[1] === "repairs" && seg[2] === "audience"'));
check("route is audit-logged", routerSrc.includes("admin_audience_correction"));

// --- static guards: the shrink-prone reads stay gone ---
check("add-side form no longer strips non-digits into a count", !appJs.includes('getElementById("as180-followers").value || "").replace(/[^0-9]/g, "")'));
const routerJs = readFileSync(new URL("../netlify/functions/lib/router.js", import.meta.url), "utf8");
check("router no longer parseInts b.followerCount", !routerJs.includes("parseInt(b.followerCount"));
check("router no longer parseInts b.avgViews", !routerJs.includes("parseInt(b.avgViews"));
for (const id of ["jc-followers", "p-followers", "nb-plat-count", "c85-stack-"]) {
  check(`app.js still carries the ${id} field`, appJs.includes(id));
}

// --- Build -269: the multi-account + custom platform shapes ---
// Every count in the new shapes runs through the same parser:
// human strings in account entries land at their true counts.
check("normalizeAudienceAccounts exported from router.js", typeof normalizeAudienceAccounts === "function");
const multi = normalizeAudienceAccounts([
  { platform: "instagram", handle: "@main", count: "32.6k" },
  { platform: "instagram", handle: "@second", count: "2k" },
  { platform: "custom", label: "Weibo", handle: "@wb", count: "1.2k" },
]);
check("multi-account: two Instagram accounts stack", multi.stack.instagram === 34600);
check("multi-account: custom platform stacks under its key", multi.stack["custom:weibo"] === 1200);
check("multi-account: entries keep handles and the typed label", multi.accounts.length === 3 && multi.accounts[2].label === "Weibo" && multi.accounts[0].handle === "@main");
check("normalizeAudienceStack accepts the accounts array", normalizeAudienceStack([{ platform: "tiktok", count: "134k" }]).tiktok === 134000);
check("normalizeAudienceStack sums entry-form map values", normalizeAudienceStack({ instagram: [{ handle: "a", count: "1k" }, { handle: "b", count: 500 }] }).instagram === 1500);
check("correction plan: audienceAccounts patch lands", (() => { const p = audienceCorrectionPlan(alessandra, { audienceAccounts: [{ platform: "instagram", handle: "x", count: "32.6k" }, { platform: "custom", label: "Weibo", count: 500 }] }); return !p.error && p.stack.instagram === 32600 && p.stack["custom:weibo"] === 500 && p.totalAudience === 33100 && Array.isArray(p.accounts) && p.accounts.length === 2; })());
check("correction plan: custom-key stack patch lands", (() => { const p = audienceCorrectionPlan(alessandra, { audienceStack: { "custom:weibo": "2k" } }); return !p.error && p.stack["custom:weibo"] === 2000 && p.stack.instagram === 32; })());
check("correction plan: bad account count refused", !!audienceCorrectionPlan(alessandra, { audienceAccounts: [{ platform: "instagram", count: "lots" }] }).error);
check("correction plan: custom entry without a label refused", !!audienceCorrectionPlan(alessandra, { audienceAccounts: [{ platform: "custom", count: 100 }] }).error);

console.log(`\nverify-count-parsing: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
