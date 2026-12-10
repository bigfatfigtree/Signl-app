#!/usr/bin/env python3
"""Targeted smoke for the post-review fixes (Markets note copy,
dead-code removals, bcard CSS) at 390px. Full contract was proven
by walk301 MODE=full: 738/738 and 581/581 (0 failed) runs."""
import http.cookiejar, json, os, subprocess, sys, time, urllib.request, urllib.error
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build301")
PORT = 8951
BASE = f"http://127.0.0.1:{PORT}"
DB = f"/tmp/smoke301-{int(time.time())}.json"
ADMIN_EMAIL, ADMIN_PW = "admin@signl.test", "smoke-admin-pass"
env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL,
       "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)
    if not ok: fails.append(name)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=20) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b"{}")
        except Exception: return e.code, {}

server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=open("/tmp/smoke301-server.log", "w"), stderr=subprocess.STDOUT)
try:
    up = False
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200: up = True; break
        except Exception: time.sleep(0.25)
    check("server up", up)
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, seeded = api(jar, "POST", "/api/admin/partners/demo-pattison")
    check("seed", st == 200 and seeded.get("created") is True, seeded)
    uid = seeded["partner"]["id"]
    st, link = api(jar, "POST", f"/api/admin/users/{uid}/send-signin-link", {})
    jar2 = http.cookiejar.CookieJar()
    st, _ = api(jar2, "POST", "/api/auth/reset", {"token": link["devResetToken"], "password": "smoke-paul-pass"})
    check("paul password set", st == 200)

    FORBIDDEN = ["65%", "Your share", "your share", "share / mo", "% share", "revenue share",
                 "the split", "How your share works", "Paid & packs", "month pack", "8 markets",
                 "eight anchor markets"]
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chromium")
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE)
        pg.wait_for_timeout(1200)
        pg.fill("input[type=email]", "pk@pattisonmedia.com")
        pg.fill("input[type=password]", "smoke-paul-pass")
        pg.click("button[type=submit], .entry-signin-btn")
        pg.wait_for_timeout(2500)
        def tab(name):
            pg.evaluate(f"go('dashboard','{name}')")
            pg.wait_for_timeout(1100)
            return pg.inner_text("body")
        t = tab("Home")
        check("390 Home hero totals", "CA$55,095" in t and "CA$202,783" in t)
        check("390 Home Maggie line", "Hi, I'm Maggie, I'm here to help you with anything you need." in t)
        t = tab("Markets")
        check("390 Markets exclusivity headline", "Canada is yours." in t)
        check("390 Markets note has no count framing", "The money pages count the markets that are live today" in t, t[:300])
        check("390 Markets 16 cards", pg.evaluate("() => document.querySelectorAll('.ga292-mkt-card').length") == 16)
        for f in FORBIDDEN:
            check(f"390 Markets free of '{f}'", f not in t)
        t = tab("Businesses")
        n = pg.evaluate("() => document.querySelectorAll('.pt301-bcard').length")
        check("390 Businesses card grid renders (153)", n == 153, n)
        t = tab("Creators")
        n = pg.evaluate("() => document.querySelectorAll('.pt301-ccard').length")
        check("390 Creators card grid renders (279)", n == 279, n)
        t = tab("Marketing")
        deck = pg.evaluate("() => [...document.querySelectorAll('.ga292-deck-page img')].map(i => i.getAttribute('src'))")
        check("Marketing deck gallery is the Canada v4 set", len(deck) == 6 and any('deck-p22' in (x or '') for x in deck) and any('deck-p01' in (x or '') for x in deck), deck)
        loaded = pg.evaluate("() => [...document.querySelectorAll('.ga292-deck-page img')].every(i => i.complete && i.naturalWidth > 0)")
        check("Marketing deck images all load", loaded)
        check("no page errors", len(errors) == 0, errors[:3])
        b.close()
finally:
    server.terminate()
print(f"smoke301: {'ALL PASS' if not fails else 'FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
