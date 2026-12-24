#!/usr/bin/env node
// verify-stampsync.mjs — the STANDING stamp-lockstep guard.
//
// The stale-build self-heal (app.js noteServerBuild) only fires
// when the server reports a NEWER build than the tab is running.
// The server's build is lib/build.js BUILD_ID (stamped on every
// /api/* response as x-signl-build); the client's is
// public/index.html's window.__SIGNL_BUILD__ plus the ?v= asset
// stamps. When a deploy bumps the shell stamp without build.js
// — done by hand, build after build — the server keeps
// reporting the OLD build, no tab ever heals, and long-lived
// tabs (a phone left open, the signed-in admin browser) run
// stale code against the new server indefinitely. That desync
// killed the heal twice: -434 through -461 (found at -462) and
// -469 through -482 (2026-12-22, found at -488) — the window in
// which the platform health walk kept reporting Admin Stats
// Overview tiles the shipped code cannot paint (label-only
// Businesses / Saves cards, recurring since 2026-12-12).
//
// This check is stamp-AGNOSTIC: it does not pin any build's
// number, it asserts the invariant every build must hold —
// build.js BUILD_ID === index.html __SIGNL_BUILD__ === every
// build-shaped ?v= stamp in index.html. It runs FIRST in the
// package.json verify chain so a desync fails the build's own
// verification before anything ships.
//
// Run: node scripts/verify-stampsync.mjs [root]
//   root defaults to this repo; verify-build488 passes a
//   doctored fixture root to prove the check bites.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STAMP_RE = /^\d{4}\.\d{2}\.\d{2}-\d+$/;
let failed = 0;
function check(name, cond, extra) {
  if (cond) console.log(`  PASS  ${name}`);
  else { failed += 1; console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const buildJsPath = path.join(ROOT, "netlify/functions/lib/build.js");
const indexPath = path.join(ROOT, "public/index.html");
const buildJs = fs.existsSync(buildJsPath) ? fs.readFileSync(buildJsPath, "utf8") : "";
const indexHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, "utf8") : "";

const serverStamp = (buildJs.match(/exports\.BUILD_ID = "([^"]+)"/) || [])[1] || null;
const shellStamp = (indexHtml.match(/window\.__SIGNL_BUILD__ = "([^"]+)"/) || [])[1] || null;
const assetStamps = [...indexHtml.matchAll(/\?v=(\d{4}\.\d{2}\.\d{2}-\d+)/g)].map((m) => m[1]);

check("lib/build.js carries a BUILD_ID", !!serverStamp && STAMP_RE.test(serverStamp), String(serverStamp));
check("index.html carries window.__SIGNL_BUILD__", !!shellStamp && STAMP_RE.test(shellStamp), String(shellStamp));
check("index.html carries build-shaped ?v= asset stamps", assetStamps.length > 0, `${assetStamps.length} found`);
check("server stamp === shell stamp (the lockstep the self-heal lives on)",
  !!serverStamp && serverStamp === shellStamp, `build.js=${serverStamp} index.html=${shellStamp}`);
check("every ?v= asset stamp === the shell stamp",
  !!shellStamp && assetStamps.every((s) => s === shellStamp),
  [...new Set(assetStamps)].join(","));

console.log(failed
  ? `\nverify-stampsync: ${failed} check(s) FAILED — a deploy from this tree would ship a dead self-heal. Bump lib/build.js and public/index.html in the same commit.`
  : `\nverify-stampsync: all stamps in lockstep at ${shellStamp}.`);
process.exit(failed ? 1 : 0);
