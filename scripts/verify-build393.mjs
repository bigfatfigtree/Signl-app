#!/usr/bin/env node
// Build -393 verification: STREET TEAM GREY-OUT for not-yet-available
// items. Muted treatment + a small info button whose popover says
// "Coming soon" plus one honest line. Nothing removed; everything
// that genuinely works stays live. Client-only: no router changes.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const PORT = 8954; const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com"; const ADMIN_PASSWORD = "AdminPass!393x";
const DB = path.join(os.tmpdir(), `signl-verify-build393-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); } }
console.log("== static ==");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const stBlock = appJs.slice(appJs.indexOf("const ST_CSS"), appJs.indexOf("function renderSignin()", appJs.indexOf("const ST_CSS")));
check("stamp is 2026.12.15-404 in build.js", buildSrc.includes('exports.BUILD_ID = "2026.12.15-404"'));
check("stamp is 2026.12.15-404 in the shell", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-404"') && (indexHtml.match(/2026\.12\.15-404/g) || []).length >= 5);
check("LOADER RULE: router store.get( count still 610", (routerSrc.match(/store\.get\(/g) || []).length === 610, String((routerSrc.match(/store\.get\(/g) || []).length));
check("grey treatment CSS present (st-soon, st-info, st-soonwrap, st-soonpop)", [".st-soon{", ".st-info{", ".st-soonwrap{", ".st-soonpop{", ".st-soonpop[hidden]"].every((x) => appJs.includes(x)));
check("ST_SOON copy table carries all six keys", ["fit", "eventbrite", "bandsintown", "shopify", "chartmetric", "fanlist"].every((k) => new RegExp(`\\b${k}: "`).test(appJs.slice(appJs.indexOf("const ST_SOON"), appJs.indexOf("function stSoonHtml")))));
check("popover copy verbatim for all six keys", [
  "Music fit is not live yet. It turns on once Magpie is reading what creators post.",
  "Eventbrite is not set up on Magpie yet, so ticket sales cannot read back until it is.",
  "Bandsintown lookup is not set up on Magpie yet.",
  "Your store cannot connect yet. Merch drops still run on tracked store links.",
  "Magpie does not read Chartmetric or Soundcharts yet.",
  "Fan signups start landing here once giveaways and drops run through Magpie.",
].every((x) => appJs.includes(x)));
check("helpers present: stSoonHtml, stSoonInfo, stSoonGate", ["function stSoonHtml(key", "function stSoonInfo(ev, btn)", "function stSoonGate(containerId, available, soonSpanId)"].every((x) => appJs.includes(x)));
check("stSoonInfo mirrors the badge pattern (closes other popovers, toggles this one)", (() => { const seg = appJs.slice(appJs.indexOf("function stSoonInfo"), appJs.indexOf("function stSoonGate")); return seg.includes('querySelectorAll(".st-soonpop")') && seg.includes("pop.hidden = !open") && seg.includes('closest(".st-soonwrap")'); })());
check("stSoonGate exempts the info button from disabling", (() => { const seg = appJs.slice(appJs.indexOf("function stSoonGate"), appJs.indexOf("function stTick")); return seg.includes('classList.contains("st-info")') && seg.includes("el.disabled = true") && seg.includes("el.disabled = false"); })());
check("fit: Find select is disabled and muted, info beside the label", appJs.includes('<label class="st-lab">Music fit ${stSoonHtml("fit")}</label><select id="st-find-fit" class="st-in st-soon" disabled>'));
check("fit: card fitLine renders muted with the fit info button", appJs.includes('class="st-fitmuted"') && appJs.includes('stSoonHtml("fit")'));
check("fit: the not-right row is greyed and opens the fit popover, never stFlagFit", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadFind"), appJs.indexOf("function stPickToggle")); return seg.includes('st-mrow st-soon st-soonwrap') && seg.includes("stSoonInfo(event,this)") && seg.includes("This fit is not right") && !seg.includes("stFlagFit("); })());
check("fit: Pick checkbox stays live in stLoadFind", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadFind"), appJs.indexOf("function stPickToggle")); return seg.includes('onchange="stPickToggle(') && !seg.includes("disabled onchange"); })());
check("eventbrite: connections card greyed by default with container + soon span ids", appJs.includes('class="st-card st-soon" id="st-eb-conn"') && appJs.includes('stSoonHtml("eventbrite", "st-eb-soon")'));
check("eventbrite: gate wired to configured OR connected in stLoadConnections", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadConnections"), appJs.indexOf("async function stEbStart")); return seg.includes('stSoonGate("st-eb-conn", !!(eb.connected || eb.configured), "st-eb-soon")'); })());
check("eventbrite: embedded card not-configured content is a muted line + info button", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadConnections"), appJs.indexOf("async function stEbStart")); return seg.includes("Eventbrite is not set up yet.") && seg.includes('stSoonHtml("eventbrite")') && seg.includes("eb.configured ?") && seg.includes("Connect Eventbrite"); })());
check("bandsintown: connections card greyed by default with container + soon span ids", appJs.includes('class="st-card st-soon" id="st-bt-conn"') && appJs.includes('stSoonHtml("bandsintown", "st-bt-soon")'));
check("bandsintown: controls disabled in source (input, lookup, import, roster approve)", (() => { const seg = appJs.slice(appJs.indexOf('id="st-bt-conn"'), appJs.indexOf("Your Spotify artist page", appJs.indexOf('id="st-bt-conn"'))); return seg.includes('<input id="st-bt-name" class="st-in" disabled>') && (seg.match(/class="st-btn" disabled/g) || []).length >= 3; })());
check("bandsintown: gate wired to connections.bandsintown.available", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadConnections"), appJs.indexOf("async function stEbStart")); return seg.includes('stSoonGate("st-bt-conn", btAvail, "st-bt-soon")') && seg.includes("d.connections.bandsintown.available") || seg.includes("bandsintown && d.connections.bandsintown.available"); })());
check("shopify: connections card greyed by default with container + soon span ids", appJs.includes('class="st-card st-soon" id="st-shop-conn"') && appJs.includes('stSoonHtml("shopify", "st-shop-soon")'));
check("shopify: gate wired to connected only", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadConnections"), appJs.indexOf("async function stEbStart")); return seg.includes('stSoonGate("st-shop-conn", !!d.connections.shopify.connected, "st-shop-soon")'); })());
check("shopify: embedded card not-connected content is a short muted line + info button", (() => { const seg = appJs.slice(appJs.indexOf("async function stLoadConnections"), appJs.indexOf("async function stEbStart")); return seg.includes('<span class="st-fitmuted">Not connected.</span>') && seg.includes('stSoonHtml("shopify")') && !seg.includes("Not connected. Merch drops still run"); })());
check("chartmetric: card greyed unconditionally with its info button, honest sentence kept", appJs.includes('Chartmetric and Soundcharts ${stSoonHtml("chartmetric")}') && appJs.includes("Magpie does not read them yet. No connection") && (() => { const i = appJs.indexOf('Chartmetric and Soundcharts ${stSoonHtml("chartmetric")}'); return appJs.slice(Math.max(0, i - 120), i).includes("st-card st-soon"); })());
check("fanlist: menu rows for label and artist are greyed soon rows, still counted as fanlist rows", (appJs.match(/"fanlist", "fanlist"\)/g) || []).length === 2 && appJs.includes('soonKey ? `<button type="button" class="st-mrow st-soon st-soonwrap" onclick="return stSoonInfo(event,this)"'));
check("fanlist: greyed menu rows never call stGo('fanlist')", !appJs.includes(`stGo('fanlist')`));
check("fanlist: the fanlist screen itself is greyed with its info button", appJs.includes('if (view === "fanlist") return P("Fan list", `<div class="st-card st-soon">') && appJs.includes('stSoonHtml("fanlist")'));
check("menu routing still passes the -392 counting shape", (() => { const seg = appJs.slice(appJs.indexOf("function renderMusicMenu"), appJs.indexOf("function renderSignin()", appJs.indexOf("function renderMusicMenu"))); const rows = (seg.match(/row\("/g) || []).length; const viewed = (seg.match(/", "(roster|dates|campaigns|find|saved|reports|connections|wallet|team|grow|fanlist|moments|proof|settings|help|rooms|settlement|profile)"/g) || []).length; return rows > 30 && viewed >= 30; })());
check("id counts intact: st-eb-card and st-shop-card each appear at least twice", (appJs.match(/id="st-eb-card"/g) || []).length >= 2 && (appJs.match(/id="st-shop-card"/g) || []).length >= 2);
check("ticket wording verbatim", appJs.includes("Just tickets to your show for them to post about."));
check("terms anchors in client", appJs.includes("Creators keep 97%") && appJs.includes("one 90-day license") && appJs.includes("You still pay or comp the creator"));
check("no em dashes in the Street Team block", !stBlock.includes("—"));
check("no UK spelling (labelled) in the Street Team block", !stBlock.includes("labelled"));
check("no item removed: all six surfaces still present in source", ["Eventbrite", "Bandsintown", "Your store, Shopify", "Chartmetric and Soundcharts", "Fan list", "Music fit"].every((x) => stBlock.includes(x) || appJs.includes(x)));
function client() { const jar = new Map(); async function call(method, p, body, raw) { const headers = {}; if (body) headers["Content-Type"] = "application/json"; const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" }); for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } } const text = await res.text(); if (raw) return { status: res.status, headers: res.headers, text }; let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; } return { status: res.status, data, headers: res.headers }; } return call; }
let server = null;
function startServer() { server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1", SIGNL_TOKEN_ENC_KEY: "verify-393-key", SIGNL_SWEEP_TOKEN: "sweep-393" }, stdio: ["ignore", "pipe", "pipe"] }); server.stderr.on("data", (d) => process.stderr.write("[server] " + d)); }
async function waitUp() { for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return r; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); } return null; }
try {
  execFileSync("node", ["scripts/qa-build392-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer(); const bootRes = await waitUp(); check("dev server boots", !!bootRes);
  check("bootstrap carries the -393 stamp", !!bootRes && bootRes.headers.get("x-signl-build") === "2026.12.15-404", bootRes && String(bootRes.headers.get("x-signl-build")));
  const hat = client();
  await hat("POST", "/api/auth/login", { email: "hat390@fixtures.dev", password: "FixturePass!390" });
  const sw = await hat("POST", "/api/auth/switch-side", {});
  check("dual-hat switch to music business side", sw.status === 200 || sw.status === 201, String(sw.status));
  const conns = await hat("GET", "/api/streetteam/connections");
  check("live payload supports grey defaults: eventbrite not configured, shopify not connected, bandsintown unavailable, chartmetric no connection", conns.status === 200 && conns.data.connections.eventbrite.configured === false && conns.data.connections.eventbrite.connected === false && conns.data.connections.shopify.connected === false && conns.data.connections.bandsintown.available === false && conns.data.connections.chartmetric.note === "No connection", JSON.stringify(conns.data && conns.data.connections).slice(0, 240));
  const disc = await hat("GET", "/api/discover?market=Nashville&genre=Americana");
  const none = (disc.data.creators || []).find((c) => c.userId === "creator-none390");
  check("no-evidence creator carries fitLine null (fit can never display live data in this state)", !!none && !!none.music && none.music.fitLine === null, JSON.stringify(none && none.music));
  const bootRes2 = await fetch(BASE + "/api/bootstrap"); const boot2 = await bootRes2.json();
  check("zero markets live at the end", !!boot2.launch && !!boot2.launch.marketLive && Object.values(boot2.launch.marketLive).every((v) => v === false));
} catch (e) { check("suite completed without exception", false, String(e && e.stack || e)); }
finally { if (server) { server.kill("SIGTERM"); } }
console.log(`\nverify-build393: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
