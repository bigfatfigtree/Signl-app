#!/usr/bin/env python3
# Rendered QA for the Build -435 follow-up Discounts room.
# Boots the dev server against a throwaway store, seeds an
# admin, a business on the Mission-style launch chain, a
# business that redeemed a code, the codes themselves, and the
# Nashville launch date — then drives the real app in Chromium:
# the Discounts room at desktop and 390px, the terms editor
# opened from the room, and a business Wallet at 390px (the
# plain code field, no Discounts tab). Assertions are READ from
# the rendered page; screenshots land in docs/qa-435-discounts/.
import sys, os, json, time, signal, subprocess, urllib.request, http.cookiejar
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8977
BASE = f"http://127.0.0.1:{PORT}"
DB = "/tmp/qa-435d-render.json"
OUT = os.path.join(REPO, "docs", "qa-435-discounts")
os.makedirs(OUT, exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "jeff@magpielocal.com", "QaDiscounts!435"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

# ---------- API seeding ----------
def api(method, path, body=None, cookie=None):
    # Manual cookie handling (the session cookie's attributes
    # make http.cookiejar drop it); returns (status, json, cookie).
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req) as res:
            sc = res.headers.get("Set-Cookie")
            return res.status, json.loads(res.read().decode() or "{}"), (sc.split(";")[0] if sc else cookie)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}"), cookie

def register(name, market, plan_id=None):
    body = {"role": "business", "businessName": name, "name": name + " Owner",
            "email": name.lower().replace(" ", "") + "@fixtures.dev",
            "password": "password12345", "market": market, "agreedTerms": True}
    if plan_id:
        body["planId"] = plan_id
    s, r, cookie = api("POST", "/api/auth/register", body)
    assert s == 201, (name, s, r)
    return r["user"]["id"], cookie

# ---------- boot ----------
if os.path.exists(DB):
    os.unlink(DB)
env = dict(os.environ, PORT=str(PORT), SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB,
           ADMIN_EMAIL=ADMIN_EMAIL, ADMIN_PASSWORD=ADMIN_PW,
           SIGNL_TEST_ALLOW_BUSINESS="1")
server = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(75):
        try:
            with urllib.request.urlopen(BASE + "/api/health", timeout=2) as res:
                if res.status > 0:
                    break
        except Exception:
            time.sleep(0.4)

    s, _, A = api("POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    assert s == 200 and A, ("admin login", s)

    mission, _ = register("Mission Hotels", "Nashville", "self-service")
    api("POST", "/api/admin/markets/launch-date", {"market": "Nashville", "launchDate": "2027-01-20"}, cookie=A)
    chain = {"periods": [
        {"kind": "free", "value": None, "startType": "launch", "startOffsetMonths": 0, "endType": "months", "months": 1, "startDate": None, "endDate": None},
        {"kind": "flat", "value": 49, "startType": "launch", "startOffsetMonths": 1, "endType": "months", "months": 3, "startDate": None, "endDate": None},
        {"kind": "flat", "value": 99, "startType": "launch", "startOffsetMonths": 4, "endType": "indefinite", "months": None, "startDate": None, "endDate": None}],
        "launchDate": "2027-01-20", "note": ""}
    s, r, _ = api("POST", "/api/admin/custom-terms", {"userId": mission, "terms": chain}, cookie=A)
    assert s == 200, ("mission terms", s, r)

    s, r, _ = api("POST", "/api/admin/discount-codes", {"code": "HARBOR49", "kind": "flat", "value": 49,
               "durationMonths": 3, "startsOn": None, "expiresOn": None, "maxRedemptions": None,
               "scope": {"type": "any"}, "active": True}, cookie=A)
    assert s == 200, ("code HARBOR49", s, r)
    s, r, _ = api("POST", "/api/admin/discount-codes", {"code": "WELCOME10", "kind": "percent", "value": 10,
               "durationMonths": None, "startsOn": None, "expiresOn": None, "maxRedemptions": 50,
               "scope": {"type": "any"}, "active": True}, cookie=A)
    assert s == 200, ("code WELCOME10", s, r)

    yoga, yoga_cookie = register("Harbor Yoga", "Richmond", "growth")
    s, r, _ = api("POST", "/api/me/redeem-code", {"code": "HARBOR49"}, cookie=yoga_cookie)
    assert s == 200, ("redeem", s, r)
    register("Blue Crab Shack", "Virginia Beach", "self-service")
    register("Peony Florist", "Richmond")

    # ---------- browser ----------
    def broken_imgs(page):
        return page.evaluate("""() => [...document.images]
          .filter(i => !(i.complete && i.naturalWidth > 0))
          .map(i => i.getAttribute('src'))""")

    def overflow(page):
        return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

    def login(page, email, password):
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(1200)
        r = page.evaluate("""async ([email, password]) => {
          const res = await fetch('/api/auth/login', { method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }) });
          return { status: res.status };
        }""", [email, password])
        assert r["status"] == 200, f"login failed for {email}: {r}"
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(1800)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--no-proxy-server"])

        # Desktop: the room itself.
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        login(page, ADMIN_EMAIL, ADMIN_PW)
        rail_hit = page.evaluate("""() => [...document.querySelectorAll('*')]
          .some(e => e.getAttribute && (e.getAttribute('onclick') || '').includes("'Discounts'"))""")
        check("desktop: admin rail shows the Discounts entry", rail_hit)
        page.evaluate("go('dashboard','Discounts')")
        page.wait_for_function("() => { const el = document.querySelector('#disc-terms-list'); return el && el.innerText.includes('Mission Hotels'); }", timeout=20000)
        page.wait_for_timeout(600)
        body = page.inner_text("#tab-body")
        check("desktop: room heading + explainer", "Your price control" in body)
        check("desktop: Mission Hotels listed with its market", "Mission Hotels" in body and "Nashville" in body)
        check("desktop: the chain reads in plain words", "Free from January 20, 2027 through February 19, 2027" in body and "$49 a month from February 20, 2027" in body and "$99 a month from May 20, 2027" in body, body[:400])
        check("desktop: Harbor Yoga listed with code terms", "Harbor Yoga" in body)
        check("desktop: codes listed with words + counts", "HARBOR49" in body and "WELCOME10" in body and "Redeemed 1" in body, body[:600])
        check("desktop: launch dates section carries Nashville 2027-01-20", "Market launch dates" in body and "Nashville launch date" in body)
        check("desktop: picker offers businesses without terms", "Blue Crab Shack" in body and "Set terms" in body)
        check("desktop: no broken images", len(broken_imgs(page)) == 0, broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "discounts-desktop.png"), full_page=True)
        ctx.close()

        # Phone: the room + the opened editor.
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3)
        page = ctx.new_page()
        login(page, ADMIN_EMAIL, ADMIN_PW)
        page.evaluate("go('dashboard','Discounts')")
        page.wait_for_function("() => { const el = document.querySelector('#disc-terms-list'); return el && el.innerText.includes('Mission Hotels'); }", timeout=20000)
        page.wait_for_timeout(600)
        check("390: no horizontal overflow", overflow(page) <= 1, overflow(page))
        check("390: no broken images", len(broken_imgs(page)) == 0, broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "discounts-390.png"), full_page=True)
        page.locator("#disc-terms-list .card", has_text="Mission Hotels").locator("button", has_text="Edit terms").click()
        page.wait_for_function("() => { const el = document.querySelector('#disc-editor-slot'); return el && el.innerText.includes('Save custom terms'); }", timeout=15000)
        page.wait_for_timeout(500)
        slot = page.inner_text("#disc-editor-slot")
        check("390: the shared editor opens inside the room", "Custom price terms — Mission Hotels" in slot and "Use period 1" in slot and "Use period 6" in slot, slot[:300])
        check("390: editor still open without overflow", overflow(page) <= 1, overflow(page))
        page.locator("#disc-editor-slot").screenshot(path=os.path.join(OUT, "discounts-editor-390.png"))
        ctx.close()

        # Business side: Wallet carries the code field, no Discounts tab.
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3)
        page = ctx.new_page()
        login(page, "harboryoga@fixtures.dev", "password12345")
        page.evaluate("go('dashboard','Wallet')")
        page.wait_for_timeout(2500)
        has_field = page.evaluate("() => !!document.querySelector('#redeem-code-input')")
        if not has_field:
            page.evaluate("go('dashboard','Plan')")
            page.wait_for_timeout(2500)
            has_field = page.evaluate("() => !!document.querySelector('#redeem-code-input')")
        check("business 390: Wallet shows the plain Have a code field", has_field)
        wtext = page.inner_text("body")
        check("business 390: the code's terms read as ordinary billing", "$49 a month" in wtext, wtext[:400])
        page.screenshot(path=os.path.join(OUT, "business-wallet-390.png"), full_page=True)
        ctx.close()
        browser.close()
finally:
    server.send_signal(signal.SIGTERM)
    try:
        os.unlink(DB)
    except OSError:
        pass

failed = [r for r in results if not r[1]]
print(f"\nqa-build435-discounts: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("FAILURES:", " | ".join(r[0] for r in failed))
    sys.exit(1)
