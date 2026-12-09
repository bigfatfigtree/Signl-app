#!/usr/bin/env python3
"""Build -295 rendered walk (claims-fix follow-up to -294): Admin Home "Claims & signups" section
at 1280px and 390px against a local fixture store with realistic
data (29 claims, 28 signups, 1.75M followers). The fixture records
are placed relative to the real America/New_York day (computed
here with zoneinfo, independent of the server's Intl math):
one pending claim today (plus one rejected record today, which counts nowhere under the corrected definition: the claim IS the signup, approved|pending only), two approved claims
yesterday evening ET, one tester today (excluded everywhere),
25 older approved creators. Asserts: the section renders under
the ah288 grid, all five numbers equal the /api/admin/home-summary
claims294 block AND the block's totals equal /api/public/totals,
the grid's Claims today card equals the section's Claims today,
cells non-empty with no overflow, images loaded.
Production admin auth is not available to the builder, so this is
the local-fixture route; the live payload is verified separately
against /api/public/totals in the proof README."""
import json, os, subprocess, sys, time, urllib.request, urllib.error, http.cookiejar
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build295")
OUT = os.path.join(ROOT, "docs/build-295-proof/claims-fix/shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8945
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-walk295-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

ET = ZoneInfo("America/New_York")
now_et = datetime.now(ET)
start_et = now_et.replace(hour=0, minute=0, second=0, microsecond=0)
def iso(dt): return dt.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%dT%H:%M:%S.000Z")

def user(uid, role, status, created, stack=None, pct=None, tester=False):
    u = {"id": uid, "role": role, "status": status, "tester": tester, "market": "Virginia Beach",
         "createdAt": created, "updatedAt": created, "name": uid, "email": f"{uid}@fixtures.dev",
         "creator": None, "business": None, "partner": None}
    if role == "creator":
        u["creator"] = {"handle": uid, "audienceStack": stack or {}, "platformLocalPct": pct or {}}
    if role == "business":
        u["business"] = {"businessName": uid}
    return u

seed = {}
def add(u): seed[f"user:{u['id']}"] = u; seed[f"email:{u['email']}"] = {"userId": u["id"]}
for i in range(25):
    add(user(f"old-{i:02d}", "creator", "approved", iso(start_et - timedelta(days=3 + i)),
             {"instagram": 40000, "tiktok": 30000}, {"instagram": 40, "tiktok": 30}))
add(user("today-pending", "creator", "pending", iso(start_et + timedelta(minutes=30)), {"instagram": 200}, {"instagram": 50}))
add(user("today-rejected", "creator", "rejected", iso(start_et + timedelta(hours=10)), {"instagram": 300}, {"instagram": 50}))
add(user("yday-late", "creator", "approved", iso(start_et - timedelta(minutes=30)), {"instagram": 100}, {"instagram": 50}))
add(user("yday-eve", "creator", "approved", iso(start_et - timedelta(hours=5, minutes=30)), {"instagram": 400}, {"instagram": 25}))
add(user("today-tester", "creator", "approved", iso(start_et + timedelta(hours=1)), {"instagram": 999}, {"instagram": 50}, tester=True))
add(user("today-biz", "business", "approved", iso(start_et + timedelta(hours=1))))
with open(DB, "w") as f: json.dump(seed, f)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open("/tmp/walk295-server.log", "w")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=15) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

def wait_up():
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200: return True
        except Exception: time.sleep(0.25)
    return False

try:
    check("server up", wait_up())
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, hs = api(jar, "GET", "/api/admin/home-summary")
    cs = hs.get("claims294") or {}
    check("home-summary carries claims294", st == 200 and bool(cs), hs)
    check("claims294 = {claimsToday:1, signupsToday:1, totalClaims:28, totalSignups:28} (claim IS the signup; rejected counts nowhere)",
          cs.get("claimsToday") == 1 and cs.get("signupsToday") == 1 and cs.get("totalClaims") == 28 and cs.get("totalSignups") == 28, cs)
    st, totals = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    check("public totals = {creators:28,totalFollowers:1750700,localFollowers:625250}",
          totals.get("creators") == 28 and totals.get("totalFollowers") == 1750700 and totals.get("localFollowers") == 625250, totals)
    check("block totals == public totals", cs.get("totalSignups") == totals.get("creators") and cs.get("totalFollowers") == totals.get("totalFollowers") and cs.get("localFollowers") == totals.get("localFollowers"))
    check("claimsTodayByMarket == {'Virginia Beach': 1} and sums to claimsToday",
          cs.get("claimsTodayByMarket") == {"Virginia Beach": 1} and sum((cs.get("claimsTodayByMarket") or {}).values()) == cs.get("claimsToday"), cs)

    fmt = lambda n: f"{n:,}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width, wname in [(1280, "1280"), (390, "390")]:
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            page = ctx.new_page()
            r = page.request.post(BASE + "/api/auth/login", data={"email": ADMIN_EMAIL, "password": ADMIN_PW})
            check(f"{wname}: admin login (browser)", r.ok)
            page.goto(BASE + "/", wait_until="load")
            page.wait_for_timeout(1500)
            page.wait_for_selector("[data-ah294='claimsToday']", timeout=15000)
            vals = page.evaluate("""() => {
              const g = (sel) => { const e = document.querySelector(sel); return e ? e.textContent.trim() : null; };
              const cells = [...document.querySelectorAll('.ah294-grid .ah294-cell')].map(c => ({label: c.querySelector('.ah288-label').textContent.trim(), num: c.querySelector('.ah288-num').textContent.trim(), sub: c.querySelector('.ah288-sub').textContent.trim(), sw: c.querySelector('.ah288-num').scrollWidth, cw: c.querySelector('.ah288-num').clientWidth}));
              return { gridClaims: g("[data-ah288='claimsToday']"), sectionTitle: g('.ah288-section .ah288-h'), cells,
                       imgs: [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => i.complete && i.naturalWidth > 0) };
            }""")
            check(f"{wname}: grid Claims today == section Claims today == API ({fmt(cs['claimsToday'])})",
                  vals["gridClaims"] == fmt(cs["claimsToday"]) and vals["cells"][0]["num"] == fmt(cs["claimsToday"]), vals)
            expect = [("Claims today", fmt(cs["claimsToday"])), ("Signups today", fmt(cs["signupsToday"])), ("Total claims", fmt(cs["totalClaims"])), ("Total signups", fmt(cs["totalSignups"])), ("Total followers", fmt(cs["totalFollowers"]))]
            got = [(c["label"], c["num"]) for c in vals["cells"]]
            check(f"{wname}: five cells match the API block exactly", got == expect, {"got": got, "expect": expect})
            check(f"{wname}: Total followers sub-line is the local count", vals["cells"][4]["sub"] == f"{fmt(cs['localFollowers'])} local followers", vals["cells"][4])
            body_txt = page.inner_text("body")
            import re as _re
            mline = _re.search(r"Claims today: [^\n]*", body_txt)
            check(f"{wname}: Next Steps line == grid == section == 1 with the server breakdown",
                  bool(mline) and mline.group(0).strip() == "Claims today: 1 (Virginia Beach (Hampton Roads) 1).", mline.group(0) if mline else body_txt[-500:])
            ns = page.locator("text=Claims today: 1 (Virginia Beach").first
            ns.scroll_into_view_if_needed(); page.wait_for_timeout(400)
            ns.screenshot(path=os.path.join(OUT, f"next-steps-{wname}.png"))
            check(f"{wname}: all five numbers non-empty, no overflow", all(c["num"] and c["sw"] <= c["cw"] + 1 for c in vals["cells"]), vals["cells"])
            check(f"{wname}: visible images loaded", all(vals["imgs"]) and len(vals["imgs"]) > 0, vals["imgs"])
            page.screenshot(path=os.path.join(OUT, f"admin-home-claims-{wname}.png"), full_page=True)
            sec = page.locator(".ah288-section", has_text="Claims & signups")
            sec.scroll_into_view_if_needed(); page.wait_for_timeout(400)
            sec.screenshot(path=os.path.join(OUT, f"claims-section-{wname}.png"))
            txt = page.inner_text("body")
            open(os.path.join(OUT, f"admin-home-claims-{wname}.txt"), "w").write(txt)
            ctx.close()
        browser.close()
finally:
    server.terminate()

fails = [r for r in RESULTS if not r["ok"]]
print(f"\nwalk295: {len(RESULTS) - len(fails)} passed, {len(fails)} failed")
with open(os.path.join(ROOT, "docs/build-295-proof/claims-fix/walk-results.json"), "w") as f: json.dump(RESULTS, f, indent=1)
sys.exit(1 if fails else 0)
