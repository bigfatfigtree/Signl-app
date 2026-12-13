#!/usr/bin/env node
// One-time category fold migration runner (Build -366).
//
// WHY: Build -366 unified the three category vocabularies into
// one 19-topic + Other list. Stored records still carry retired
// strings ("Nightlife", "Restaurant", "Fitness classes & passes",
// ...). The app folds them on read, so nothing is broken, but the
// stored records should carry the new strings. This runner calls
// the sanctioned admin repair route the app ships for exactly
// this kind of pass (POST /api/admin/repairs/categories — the
// same sweep-token / admin-session discipline as the Build -151
// handle repair and the 2026-12-03 audience correction).
//
// RUN ONLY AFTER Build -366 is deployed.
//   1. Dry run first (the default) and read the report it writes:
//        node scripts/migrate-categories-366.mjs --dry-run
//      It writes MIGRATION-REPORT.json next to this script's build
//      folder (or --out <path>) with the full before/after per
//      record and writes NOTHING to production.
//   2. The real run:
//        node scripts/migrate-categories-366.mjs --apply
//      Idempotent: a second run reports changedCount 0.
//   The sweep token comes from $SIGNL_SWEEP_TOKEN or --token.
//   The pass deletes nothing and drops no record; values with no
//   fold stay stored and are listed under `unmapped`.
const args = process.argv.slice(2);
const argOf = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const BASE = argOf("--base", "https://app.magpielocal.com").replace(/\/$/, "");
const TOKEN = argOf("--token", process.env.SIGNL_SWEEP_TOKEN || "");
const APPLY = args.includes("--apply");
const OUT = argOf("--out", new URL("../MIGRATION-REPORT.json", import.meta.url).pathname);

if (!TOKEN) { console.error("Refusing to run without a sweep token ($SIGNL_SWEEP_TOKEN or --token)."); process.exit(2); }

const res = await fetch(`${BASE}/api/admin/repairs/categories`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-signl-sweep-token": TOKEN },
  body: JSON.stringify({ dryRun: !APPLY }),
});
const data = await res.json().catch(() => null);
if (!res.ok || !data || !data.migration) {
  console.error(`Migration call failed: HTTP ${res.status}`, JSON.stringify(data).slice(0, 400));
  process.exit(1);
}
const m = data.migration;
const fs = await import("node:fs");
fs.writeFileSync(OUT, JSON.stringify(m, null, 2));
console.log(`${APPLY ? "APPLIED" : "DRY RUN"}: scanned ${m.scanned} records (${m.scannedCreators} creators, ${m.scannedBusinesses} businesses), ${m.changedCount} records ${APPLY ? "rewritten" : "would change"}, unmapped values: ${JSON.stringify(m.unmapped)}`);
console.log(`Full before/after report written to ${OUT}`);
