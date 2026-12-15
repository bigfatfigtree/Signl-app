#!/usr/bin/env node
// Build -265 fixture suite: Fayetteville, NC and Milwaukee, WI
// join the roster as founding markets (Jeff's new-city rule;
// Fayetteville ruled 2026-11-29 after Holworks signed up under
// "Not listed yet", Milwaukee ordered 2026-12-01 after augieray
// signed up under "Not listed"), plus the flag-gated refile pass
// that files the two stranded unlisted records through the app's
// own data path — the Build -207 shape, narrowed to the two new
// markets. Pins: the -265 app.js stamp; both market records
// (roster, states, resolver, canonical name); the shared-name
// ties staying designed (Franklin, Glendale) and the pinned
// bare-"London" tie untouched; the refile pass's gating, claim
// race guard, narrowing, filing shape, preamble wiring and
// verify/counts diagnostic.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -265 ==");
check("app.js stamp is 2026.12.09-289", indexHtml.includes("/app.js?v=2026.12.09-289"));

console.log("== Fayetteville + Milwaukee markets ==");
const { MARKETS, MARKET_STATES, resolveTypedCity, normalizeMarketName } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 65 markets (58 when -265 shipped; Budapest, Seoul and Tokyo added in Build -268; Edmonton and Winnipeg added in Build -270; Côte d'Azur added in Build -271; Myrtle Beach added in Build -282; the five South Africa markets added in Build -318; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const fv = MARKETS.find((m) => m.id === "fayetteville");
check("Fayetteville market record exists", !!fv && fv.name === "Fayetteville" && fv.label === "Fayetteville, North Carolina" && fv.country === "United States");
check("Fayetteville city list carries the metro", !!fv && ["Fayetteville", "Fort Bragg", "Spring Lake", "Hope Mills", "Raeford"].every((c) => fv.cities.includes(c)));
check("MARKET_STATES maps fayetteville to NC", JSON.stringify(MARKET_STATES.fayetteville) === JSON.stringify(["NC"]));
check("canonicalMarketName resolves Fayetteville", canonicalMarketName("Fayetteville") === "Fayetteville");
check("normalizeMarketName keeps Fayetteville", normalizeMarketName("Fayetteville") === "Fayetteville");
const mk = MARKETS.find((m) => m.id === "milwaukee");
check("Milwaukee market record exists", !!mk && mk.name === "Milwaukee" && mk.label === "Milwaukee, Wisconsin" && mk.country === "United States");
check("Milwaukee city list carries the metro", !!mk && ["Milwaukee", "Waukesha", "Wauwatosa", "West Allis", "Racine"].every((c) => mk.cities.includes(c)));
check("MARKET_STATES maps milwaukee to WI", JSON.stringify(MARKET_STATES.milwaukee) === JSON.stringify(["WI"]));
check("canonicalMarketName resolves Milwaukee", canonicalMarketName("Milwaukee") === "Milwaukee");

console.log("== resolver: the two stranded records' own shapes ==");
const f1 = resolveTypedCity("Fayetteville", { country: "USA" });
check("typed Fayetteville + USA country resolves unique (Holworks record shape)", f1.status === "unique" && f1.market === "Fayetteville", JSON.stringify(f1));
const f2 = resolveTypedCity("Fayetteville", {});
check("bare typed Fayetteville resolves unique", f2.status === "unique" && f2.market === "Fayetteville", JSON.stringify(f2));
const f3 = resolveTypedCity("Hope Mills", { state: "NC", country: "United States" });
check("typed Hope Mills files into Fayetteville", f3.status === "unique" && f3.market === "Fayetteville", JSON.stringify(f3));
const m1 = resolveTypedCity("Milwaukee", { country: "United States" });
check("typed Milwaukee + United States resolves unique (augieray record shape)", m1.status === "unique" && m1.market === "Milwaukee", JSON.stringify(m1));
const m2 = resolveTypedCity("Milwaukee", {});
check("bare typed Milwaukee resolves unique", m2.status === "unique" && m2.market === "Milwaukee", JSON.stringify(m2));
const m3 = resolveTypedCity("Waukesha", { state: "WI", country: "United States" });
check("typed Waukesha files into Milwaukee", m3.status === "unique" && m3.market === "Milwaukee", JSON.stringify(m3));

console.log("== shared names stay designed ties; pinned outcomes untouched ==");
const s1 = resolveTypedCity("Franklin", {});
check("bare Franklin ties Nashville/Milwaukee", s1.status === "ambiguous" && s1.markets.includes("Nashville") && s1.markets.includes("Milwaukee"), JSON.stringify(s1));
const s2 = resolveTypedCity("Franklin", { state: "WI" });
check("Franklin + WI hint resolves Milwaukee", s2.status === "unique" && s2.market === "Milwaukee", JSON.stringify(s2));
const s3 = resolveTypedCity("Franklin", { state: "TN" });
check("Franklin + TN hint still resolves Nashville", s3.status === "unique" && s3.market === "Nashville", JSON.stringify(s3));
const s4 = resolveTypedCity("Glendale", { state: "CA" });
check("Glendale + CA hint still resolves Los Angeles", s4.status === "unique" && s4.market === "Los Angeles", JSON.stringify(s4));
const s5 = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", s5.status === "ambiguous", JSON.stringify(s5));
const s6 = resolveTypedCity("Fayetteville", { state: "AR", country: "United States" });
check("Fayetteville with an AR hint is vetoed, not mis-filed into NC", s6.status === "none", JSON.stringify(s6));

console.log("== refile pass (the app's own data path) ==");
check("refile pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets265()") && routerJs.includes('const REFILE265_KEY = "config:refile265";') && routerJs.includes("const claim = await store.get(REFILE265_KEY);") && routerJs.includes("if (claim && claim.done) { refile265Done = true; return; }"));
check("refile pass claims before scanning and cannot race itself", routerJs.includes("let refile265InFlight = false;") && routerJs.includes('await store.set(REFILE265_KEY, { started: true, startedAt: nowIso() });'));
check("refile pass is narrowed to the two new markets only", routerJs.includes('const REFILE265_MARKETS = ["Fayetteville", "Milwaukee"];') && routerJs.includes("if (!REFILE265_MARKETS.includes(res.market)) { diag.skippedOtherMarket += 1; continue; }"));
check("refile pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader265";') && routerJs.includes('via: "refile_loader265"'));
check("refile pass only touches still-unlisted records", routerJs.includes('target.market !== UNLISTED) continue;'));
check("refile pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets265(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile diagnostic rides /api/verify/counts", routerJs.includes("refile265 = await store.get(REFILE265_DIAG_KEY)") && routerJs.includes("refile207, refile265, refile268, refile270, refile271, refile282, byPlatform"));
check("refile pass is exported for suites", routerJs.includes("maybeRefileNewMarkets265,"));

console.log(`\nverify-build265: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
