#!/usr/bin/env python3
"""Build -410 rendered QA: passive "Leave us a review" presence.

Dev server + three seeded accounts (creator, business, music /
Street Team artist), each at phone 390px and desktop 1280px:
  - the bottom bar is unchanged (Home / Find / Maggie /
    Notifications / Menu, no Review stop);
  - the Menu (hamburger) for creator + business, and the Street
    Team menu for music, carry a "Leave us a review" row, and the
    hamburger still carries Wallet;
  - tapping the row renders the Review view (heading + the one
    line), whose Trustpilot anchor carries the exact evaluate URL
    and target _blank;
  - screenshots land in ~/workspace/review-tab-build-2026-12-15/qa
    together with a JSON verdict.
Playwright chain per the xmedium-qa convention: full Chromium
(channel="chromium"), ignore_https_errors, the local relay as
proxy with a localhost bypass so the dev server stays direct.
"""
import json, os, subprocess as sp, sys, tempfile, time

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.expanduser("~/workspace/review-tab-build-2026-12-15/qa")
os.makedirs(OUT, exist_ok=True)
PORT = 9150
BASE = f"http://127.0.0.1:{PORT}"
PW = "fixture-pass-410"
SALT = "qa410salt"
HASH = sp.run(["node", "-e",
    "const c=require('crypto');process.stdout.write(c.scryptSync(process.argv[1],process.argv[2],64).toString('hex'))",
    PW, SALT], capture_output=True, text=True, check=True).stdout.strip()
D1 = "2026-09-01T00:00:00.000Z"
TP = "https://www.trustpilot.com/evaluate/magpielocal.com"

def seed():
    data = {}
    data["user:cr-410"] = {
        "id": "cr-410", "role": "creator", "email": "cr-410@b410.dev", "name": "Review Fixture Creator",
        "passwordSalt": SALT, "passwordHash": HASH, "status": "approved", "market": "Singapore",
        "city": "Singapore", "createdAt": D1, "updatedAt": D1,
        "creator": {"handle": "reviewfixture410", "categories": ["Food & Drink"], "localAudiencePct": 62,
                    "audienceStack": {"instagram": 640}, "totalAudience": 640, "followerCount": 640,
                    "tierBand": "Neighbors", "publicPage": True, "bio": "Fixture creator for the review build.",
                    "neighborhood": "Tiong Bahru", "hasPhoto": True, "audienceMarketsAsOf": "2026-12-12"}}
    data["email:cr-410@b410.dev"] = {"userId": "cr-410"}
    data["user:biz-410"] = {
        "id": "biz-410", "role": "business", "email": "biz-410@b410.dev", "name": "Review Fixture Business",
        "passwordSalt": SALT, "passwordHash": HASH, "status": "approved", "market": "Singapore",
        "city": "Singapore", "createdAt": D1, "updatedAt": D1,
        "business": {"businessName": "Fixture Biz 410", "category": "Cafe", "accessState": "active"}}
    data["email:biz-410@b410.dev"] = {"userId": "biz-410"}
    data["user:mus-410"] = {
        "id": "mus-410", "role": "business", "email": "mus-410@b410.dev", "name": "June Fixture",
        "passwordSalt": SALT, "passwordHash": HASH, "status": "approved", "market": "Singapore",
        "city": "Singapore", "createdAt": D1, "updatedAt": D1,
        "business": {"businessName": "June Fixture Music", "accessState": "active",
                     "musicSetting": True, "musicKind": "artist",
                     "musicProfile": {"displayName": "June Fixture", "contactName": "June Fixture",
                                      "homeBase": "Singapore", "genre": "Americana", "musicLinks": "",
                                      "roster": [], "rooms": [], "dates": []}}}
    data["email:mus-410@b410.dev"] = {"userId": "mus-410"}
    tmp = tempfile.mkdtemp(prefix="signl-qa410-")
    dbpath = os.path.join(tmp, "db.json")
    with open(dbpath, "w") as f:
        json.dump(data, f)
    return dbpath

def boot(dbpath):
    env = {k: v for k, v in os.environ.items() if "TWILIO" not in k and "RESEND" not in k}
    env.update({"SIGNL_LOCAL": "1", "SIGNL_MAIL_STUB": "1", "SIGNL_LOCAL_DB": dbpath,
                "SIGNL_TEST_ALLOW_BUSINESS": "1", "APP_URL": BASE,
                "ADMIN_EMAIL": "admin@b410.dev", "ADMIN_PASSWORD": "fixture-admin-410"})
    srv = sp.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=APP, env=env,
                   stdout=sp.DEVNULL, stderr=sp.DEVNULL)
    import urllib.request
    for _ in range(80):
        try:
            urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2)
            return srv
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("server did not boot")

results = []
def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond), "extra": str(extra)[:240]})
    print(("  ok - " if cond else "FAIL - ") + name + ("" if cond else f" :: {extra}"))

def login(ctx, email):
    r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW},
                         headers={"Content-Type": "application/json"})
    assert r.ok, f"login {email}: {r.status}"

def close_welcome(page):
    try:
        x = page.locator("#ob342-welcome .ob342-x")
        if x.count():
            x.click(timeout=1500)
            page.wait_for_timeout(300)
    except Exception:
        pass

def bar_check(page, tag, desktop=False):
    bar = page.locator("#tabbar")
    txt = bar.inner_text() if bar.count() else ""
    if desktop:
        # At desktop widths #tabbar renders the left rail (the full
        # destination set), not the phone bar. The rail must carry
        # the daily destinations and Wallet, and no review row.
        check(f"{tag}: desktop rail carries Home/Maggie/Wallet, no review row",
              all(w in txt for w in ["Home", "Maggie", "Wallet"]) and "Leave us a review" not in txt,
              txt.replace("\n", " ")[:160])
    else:
        check(f"{tag}: bottom bar carries Home/Find/Maggie/Notifications/Menu",
              all(w in txt for w in ["Home", "Find", "Maggie", "Notifications", "Menu"]), txt.replace("\n", " ")[:160])
        check(f"{tag}: bottom bar has NO review stop", "Leave us a review" not in txt, txt.replace("\n", " ")[:160])
    imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => ({src: (i.getAttribute('src')||'').slice(0,60), ok: i.complete && i.naturalWidth > 0}))")
    bad = [i for i in imgs if not i["ok"]]
    check(f"{tag}: every visible image actually loaded", not bad, json.dumps(bad)[:200])

def run_role(pw, email, tag, music=False):
    for vp, suffix in [({"width": 390, "height": 844}, "390"), ({"width": 1280, "height": 900}, "desktop")]:
        ctx = pw.chromium.launch(channel="chromium", proxy={"server": "http://127.0.0.1:8899", "bypass": "127.0.0.1,localhost"}).new_context(
            viewport=vp, ignore_https_errors=True)
        login(ctx, email)
        page = ctx.new_page()
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1400)
        close_welcome(page)
        t = f"{tag}/{suffix}"
        bar_check(page, t, desktop=(suffix == "desktop"))
        if music:
            page.evaluate("stGo('menu')")
            page.wait_for_timeout(700)
            body = page.locator("body").inner_text()
            check(f"{t}: Street Team menu carries Leave us a review", "Leave us a review" in body)
            page.screenshot(path=os.path.join(OUT, f"{tag}-menu-{suffix}.png"))
            page.locator(".st-mrow", has_text="Leave us a review").first.click()
            page.wait_for_timeout(700)
        else:
            page.evaluate("openHamburger137()")
            page.wait_for_timeout(700)
            panel = page.locator("#hamburger137")
            ptxt = panel.inner_text() if panel.count() else ""
            check(f"{t}: hamburger Menu carries Leave us a review", "Leave us a review" in ptxt, ptxt.replace("\n", " ")[:200])
            check(f"{t}: hamburger Menu still carries Wallet (Wallet presence intact)", "Wallet" in ptxt)
            check(f"{t}: hamburger Menu still carries Maggie/Sig reachability", ("Maggie" in ptxt) or ("Sig" in ptxt))
            page.screenshot(path=os.path.join(OUT, f"{tag}-menu-{suffix}.png"))
            page.locator("#hamburger137 .ev125-row", has_text="Leave us a review").first.click()
            page.wait_for_timeout(900)
        body = page.locator("body").inner_text()
        check(f"{t}: review view heading renders", "Leave us a review" in body)
        check(f"{t}: review view carries the one honest line",
              "If Magpie has been useful to you, a few words on Trustpilot help other local businesses and creators find us." in body)
        a = page.locator(f"a[href='{TP}']")
        check(f"{t}: Trustpilot anchor present exactly once", a.count() == 1, f"count={a.count()}")
        if a.count():
            check(f"{t}: Trustpilot anchor opens external (target _blank)", a.first.get_attribute("target") == "_blank",
                  str(a.first.get_attribute("target")))
        check(f"{t}: no G2 link on the review view", page.locator("a[href*='g2.com']").count() == 0)
        check(f"{t}: review view carries no incentive wording", not any(w in body for w in ["Momentum points for", "earn points by reviewing", "reward for reviewing"]))
        page.screenshot(path=os.path.join(OUT, f"{tag}-review-{suffix}.png"))
        ctx.close()

srv = boot(seed())
try:
    with sync_playwright() as pw:
        run_role(pw, "cr-410@b410.dev", "creator")
        run_role(pw, "biz-410@b410.dev", "business")
        run_role(pw, "mus-410@b410.dev", "music", music=True)
finally:
    srv.terminate()

failed = [r for r in results if not r["pass"]]
print(f"\nqa-build410: {len(results) - len(failed)} passed, {len(failed)} failed")
with open(os.path.join(OUT, "qa-results.json"), "w") as f:
    json.dump(results, f, indent=2)
sys.exit(1 if failed else 0)
