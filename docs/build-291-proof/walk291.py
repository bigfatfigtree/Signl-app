#!/usr/bin/env python3
"""Build -291 rendered walk: the Canada demo partner console at
390px and 1280px. Seeds demo-ca through the real admin route on
a fixture store, signs in through the real send-signin-link ->
reset -> login loop, then walks every partner tab, asserting
the seeded math renders on screen and every visible image loads.
Output: ./shots + walk-results.json beside this script."""
import json, os, subprocess, sys, time, urllib.request, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build291")
OUT = os.path.join(ROOT, "docs/build-291-proof/shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8931
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-walk291-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open("/tmp/walk291-server.log", "w")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=15) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

try:
    up = False
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r: up = r.status == 200
            if up: break
        except Exception: time.sleep(0.25)
    check("server up", up)
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, seeded = api(jar, "POST", "/api/admin/partners/demo-ca")
    check("demo-ca seeded via admin route", st == 200 and seeded.get("created") is True, seeded)
    ca_id = seeded["partner"]["id"]
    st, link = api(jar, "POST", f"/api/admin/users/{ca_id}/send-signin-link", {})
    check("sign-in link sent (test token returned)", st == 200 and bool(link.get("devResetToken")), link)
    jar2 = http.cookiejar.CookieJar()
    st, _ = api(jar2, "POST", "/api/auth/reset", {"token": link["devResetToken"], "password": "canada-demo-pass-291"})
    check("reset sets password", st == 200)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width, wname in [(390, "390"), (1280, "1280")]:
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            page = ctx.new_page()
            r = page.request.post(BASE + "/api/auth/login", data={"email": "jeff+partnerdemoca@magpielocal.com", "password": "canada-demo-pass-291"})
            check(f"{wname}: demo-ca login via reset password", r.ok)
            page.goto(BASE + "/", wait_until="networkidle")
            page.wait_for_timeout(1200)
            def goto_tab(tab):
                page.evaluate(f"go('dashboard','{tab}')")
                page.wait_for_timeout(900)
            def shot(name):
                page.screenshot(path=os.path.join(OUT, f"{name}-{wname}.png"), full_page=True)
                txt = page.inner_text("body")
                open(os.path.join(OUT, f"{name}-{wname}.txt"), "w").write(txt)
                imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => ({ok: i.complete && i.naturalWidth > 0, src: (i.src||'').slice(0,80)}))")
                bad = [i for i in imgs if not i["ok"]]
                check(f"{wname}: {name} images loaded", len(bad) == 0, bad[:3])
                return txt
            goto_tab("Home")
            t = shot("partner-home")
            check(f"{wname}: Home shows sales team card", "Your sales team" in t)
            check(f"{wname}: Home shows recent activity", "Recent activity" in t)
            check(f"{wname}: Home shows an upgrade activity", "Plan upgrade" in t)
            goto_tab("Sales")
            t = shot("partner-sales")
            for needle in ["Vancouver team", "Calgary team", "Edmonton team", "Winnipeg team", "Victoria team", "Kelowna team", "Maya Chen", "Olivia Hart", "Inbound / direct, credited to you", "Paying businesses"]:
                check(f"{wname}: Sales shows '{needle}'", needle in t)
            check(f"{wname}: Sales shows CA$28,906 revenue", "CA$28,906" in t, t[:200])
            goto_tab("Earnings")
            t = shot("partner-wallet")
            check(f"{wname}: Wallet shows By market", "By market" in t)
            check(f"{wname}: Wallet shows By channel", "By channel" in t)
            check(f"{wname}: Wallet shows CA$18,788.90 share in channel split", "CA$18,788.90" in t or "18,788.90" in t)
            goto_tab("Markets")
            t = shot("partner-markets")
            for m in ["Vancouver", "Calgary", "Edmonton", "Winnipeg", "Victoria", "Kelowna"]:
                check(f"{wname}: Markets shows {m}", m in t)
            goto_tab("Businesses")
            try:
                page.get_by_text("Show all").first.click(timeout=1500)
                page.wait_for_timeout(600)
            except Exception: pass
            t = shot("partner-businesses")
            check(f"{wname}: Businesses shows upgrade trail", "Started on Self-Service, now on" in t)
            check(f"{wname}: Businesses shows the chain group", "Northlight Coffee Group" in t)
            goto_tab("Creators")
            t = shot("partner-creators")
            check(f"{wname}: Creators roster populated", "Sample" in t and "@" in t)
            goto_tab("Performance")
            t = shot("partner-performance")
            check(f"{wname}: Performance populated", "posts live" in t.lower() and "visits booked" in t.lower())
            goto_tab("Links")
            t = shot("partner-links")
            check(f"{wname}: Links populated", "partner-demo-ca" in t or "demo-ca" in t or "Vancouver" in t, t[:200])
            goto_tab("Account")
            t = shot("partner-account")
            check(f"{wname}: Account shows partner name", "Demo Media Group" in t, t[:200])
            ctx.close()
        browser.close()
finally:
    server.terminate()
    with open(os.path.join(ROOT, "docs/build-291-proof/walk-results.json"), "w") as f:
        json.dump({"passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "results": RESULTS}, f, indent=2)
    print(f"\nwalk291: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
