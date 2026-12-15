#!/usr/bin/env node
// Seed for Build -396 local renders: pageview records for one
// partner slug (caxton, the most opens), one business slug
// (Cafe Babu) and one music slug (Dualtone), in the shape the
// beacon writes (view + session final carrying dwell seconds
// + engaged events), with a realistic residential geo so the
// -323 automated scrub keeps them in the local summary. The
// admin account itself comes from the server env
// (ADMIN_EMAIL / ADMIN_PASSWORD), like the verify suites.
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build396-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const GEO = { city: "Norfolk", region: "VA", country: "United States", org: "Comcast Cable" };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) QA396";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, rec);
}
for (let i = 0; i < 5; i += 1) {
  const sid = `cax396sid${i + 1}`;
  await seed("caxton", iso((10 + i * 30) * 60000), "view", { sid, referrer: "" });
  if (i === 0) await seed("caxton", iso(9 * 60000), "final", { sid, sec: 240 });
  if (i === 1) await seed("caxton", iso(39 * 60000), "final", { sid, sec: 45 });
}
await seed("caxton", iso(9 * 60000), "engaged", {});
await seed("caxton", iso(39 * 60000), "engaged", {});
await seed("biz-cafe-babu-9z6bxn953236", iso(120 * 60000), "view", { sid: "bab396sid1", referrer: "" });
await seed("biz-cafe-babu-9z6bxn953236", iso(119 * 60000), "final", { sid: "bab396sid1", sec: 90 });
await seed("biz-cafe-babu-9z6bxn953236", iso(180 * 60000), "view", { sid: "bab396sid2", referrer: "" });
await seed("biz-cafe-babu-9z6bxn953236", iso(119 * 60000), "engaged", {});
await seed("music-dualtone-lrc17xlysovm", iso(180 * 60000), "view", { sid: "dua396sid1", referrer: "" });
await seed("music-dualtone-lrc17xlysovm", iso(179 * 60000), "final", { sid: "dua396sid1", sec: 30 });
console.log("qa-build396 seed written to", DB_PATH);
