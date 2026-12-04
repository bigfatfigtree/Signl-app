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
const { parseHumanCount: serverParse, normalizeAudienceStack } = require("../netlify/functions/lib/router.js");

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

// --- static guards: the shrink-prone reads stay gone ---
check("add-side form no longer strips non-digits into a count", !appJs.includes('getElementById("as180-followers").value || "").replace(/[^0-9]/g, "")'));
const routerJs = readFileSync(new URL("../netlify/functions/lib/router.js", import.meta.url), "utf8");
check("router no longer parseInts b.followerCount", !routerJs.includes("parseInt(b.followerCount"));
check("router no longer parseInts b.avgViews", !routerJs.includes("parseInt(b.avgViews"));
for (const id of ["jc-followers", "p-followers", "nb-plat-count", "c85-stack-"]) {
  check(`app.js still carries the ${id} field`, appJs.includes(id));
}

console.log(`\nverify-count-parsing: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
