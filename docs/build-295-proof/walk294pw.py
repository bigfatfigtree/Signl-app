#!/usr/bin/env python3
"""Build -294pw rendered walk (fixture store): Admin -> Partners
-> Pattison Media card -> "Set login password" sets Paul Kaye's
password through the NEW admin action (no email), then Paul signs
in through the real sign-in flow and lands in the Pattison
partner console. Screenshots: the admin partner card with the
new field, and Paul's signed-in Pattison Home at desktop + 390px.
Also asserts every <img> on the signed-in Home actually loaded
(workspace QA image rule)."""
import json, os, subprocess, sys, time, urllib.request, urllib.error, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build294pw")
OUT = os.path.join(ROOT, "docs/build-295-proof/shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8934
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
NEW_PW = "NorthPeak-2026"
DB = f"/tmp/signl-walk294pw-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open("/tmp/walk294pw-server.log", "w")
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
    st, seeded = api(jar, "POST", "/api/admin/partners/demo-pattison")
    check("pattison seed created", st == 200 and seeded.get("created") is True, seeded)
    uid = seeded["partner"]["id"]
    db_before = json.load(open(DB))
    emails_before = sum(1 for v in db_before.values() if isinstance(v, dict) and "email" in str(v.get("type", "")))
    st, setres = api(jar, "POST", f"/api/admin/partners/{uid}/set-password", {"password": NEW_PW})
    check("NEW admin action sets Paul's password", st == 200 and setres.get("ok") is True and setres.get("email") == "pk@pattisonmedia.com", setres)
    db_after = json.load(open(DB))
    emails_after = sum(1 for v in db_after.values() if isinstance(v, dict) and "email" in str(v.get("type", "")))
    check("no email events emitted by the set", emails_before == emails_after, f"{emails_before} -> {emails_after}")
    jar2 = http.cookiejar.CookieJar()
    st, loginres = api(jar2, "POST", "/api/auth/login", {"email": "pk@pattisonmedia.com", "password": NEW_PW})
    check("Paul signs in with the set password", st == 200, loginres)
    st, summ = api(jar2, "GET", "/api/partner/summary")
    check("Pattison console summary answers", st == 200 and summ.get("partner", {}).get("code") == "demo-pattison", str(summ)[:200])

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        # Admin view: Partners tab card shows the new action.
        actx = browser.new_context(viewport={"width": 1280, "height": 1000})
        apage = actx.new_page()
        r = apage.request.post(BASE + "/api/auth/login", data={"email": ADMIN_EMAIL, "password": ADMIN_PW})
        check("admin login (browser)", r.ok)
        apage.goto(BASE + "/", wait_until="domcontentloaded")
        apage.evaluate("() => { try { localStorage.clear(); } catch(e){} }")
        apage.goto(BASE + "/", wait_until="domcontentloaded")
        apage.wait_for_timeout(1500)
        apage.get_by_text("Partners", exact=True).first.click()
        apage.wait_for_timeout(2500)
        field = apage.locator(f"#pt-pw-{uid}")
        check("admin Partners card shows 'Set login password'", field.count() == 1)
        if field.count() == 1:
            field.scroll_into_view_if_needed()
            apage.wait_for_timeout(600)
        apage.screenshot(path=os.path.join(OUT, "01-admin-partners-set-password-1280.png"), full_page=False)
        actx.close()
        # Paul's signed-in console.
        for width, wname in [(1280, "1280"), (390, "390")]:
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            page = ctx.new_page()
            r = page.request.post(BASE + "/api/auth/login", data={"email": "pk@pattisonmedia.com", "password": NEW_PW})
            check(f"{wname}: Paul login (browser)", r.ok)
            page.goto(BASE + "/", wait_until="domcontentloaded")
            page.wait_for_timeout(1500)
            text = page.inner_text("body")
            check(f"{wname}: Pattison Home renders (partner name visible)", "Pattison" in text, text[:200])
            imgs = page.evaluate("() => [...document.images].map(i => ({src: i.src.slice(0,80), ok: i.complete && i.naturalWidth > 0}))")
            bad = [i for i in imgs if not i["ok"]]
            check(f"{wname}: every <img> loaded", len(bad) == 0, bad[:3])
            page.screenshot(path=os.path.join(OUT, f"02-pattison-home-{wname}.png"), full_page=False)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    try: server.wait(timeout=5)
    except Exception: server.kill()

json.dump(RESULTS, open(os.path.join(ROOT, "docs/build-295-proof/walk-results.json"), "w"), indent=2)
failed = [r for r in RESULTS if not r["ok"]]
print(f"\nwalk294pw: {len(RESULTS) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)
