#!/usr/bin/env python3
# Rendered QA for Build -494: the Admin Team room (Directory +
# Command dashboard + the preserved People & permissions view).
# Boots the dev server against a throwaway store, seeds an admin,
# two pending creators and a pending business, then drives the
# real app in Chromium at desktop and 390px. Assertions are READ
# from the rendered page and cross-checked against the live API
# (home-summary claims today). Screenshots land in
# docs/qa-494-team/.
import sys, os, json, time, subprocess, urllib.request
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8979
BASE = f"http://127.0.0.1:{PORT}"
DB = "/tmp/qa-494-team.json"
OUT = os.path.join(REPO, "docs", "qa-494-team")
os.makedirs(OUT, exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "jeff@magpielocal.com", "QaTeam!494"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

def api(method, path, body=None, cookie=''):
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

def register_creator(handle, market, city):
    body = {"role": "creator", "quickClaim": True, "handle": handle, "primaryPlatform": "instagram",
            "email": handle + "@fixtures.dev", "password": "password12345", "name": "QA " + handle,
            "market": market, "city": city, "followerCount": 4321, "localAudiencePct": 50,
            "agreedTerms": True, "agreedPostCompliance": True, "agreedFtcDisclosure": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("creator", handle, s, r)
    return r

def register_business(name, market):
    body = {"role": "business", "businessName": name, "name": name + " Owner",
            "email": name.lower().replace(" ", "") + "@fixtures.dev",
            "password": "password12345", "market": market, "agreedTerms": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("business", name, s, r)
    return r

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

    register_creator("qa494alpha", "Nashville", "Nashville")
    register_creator("qa494beta", "Nashville", "Franklin")
    register_business("QA 494 Bakery", "Nashville")

    s, summary, _ = api("GET", "/api/admin/home-summary", cookie=A)
    assert s == 200, ("home-summary", s, summary)
    claims_today = (summary.get("claims294") or {}).get("claimsToday")
    pend_creators = summary.get("pendingReviewCount")
    pend_biz = summary.get("pendingBusinessCount")
    print("API summary:", {"claimsToday": claims_today, "pendingReviewCount": pend_creators,
                           "pendingBusinessCount": pend_biz, "pendingRows": len(summary.get("pending") or [])})

    def broken_imgs(page):
        return page.evaluate("""() => [...document.images]
          .filter(i => !(i.complete && i.naturalWidth > 0))
          .map(i => i.getAttribute('src'))""")

    def overflow(page):
        return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

    def login(page):
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(1200)
        r = page.evaluate("""async ([email, password]) => {
          const res = await fetch('/api/auth/login', { method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }) });
          return { status: res.status };
        }""", [ADMIN_EMAIL, ADMIN_PW])
        assert r["status"] == 200, f"login failed: {r}"
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(1800)

    def open_team(page):
        page.evaluate("() => { go('dashboard', 'Team'); }")
        page.wait_for_selector("#team494-body .t494-card", timeout=15000)
        page.wait_for_timeout(600)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--no-proxy-server"])

        # ---- Desktop: Directory ----
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        login(page)
        open_team(page)
        cards = page.evaluate("() => document.querySelectorAll('#team494-body .t494-card').length")
        check("directory: 14 people cards", cards == 14, cards)
        names = page.evaluate("() => [...document.querySelectorAll('#team494-body .t494-name')].map(e => e.textContent)")
        check("directory: Jeff first, all 14 named",
              names[0] == "Jeff Rimmer" and "Nina Alvarez" in names and "Jake Morrison" in names, names)
        seats = page.evaluate("() => [...document.querySelectorAll('#team494-body .t494-seat')].map(e => e.textContent)")
        check("directory: Nina's seat is Creative", "Creative" in seats, seats)
        check("directory: Jeff's seat is Founder & CEO", "Founder & CEO" in seats, seats)
        broken = broken_imgs(page)
        check("directory: every image loaded", broken == [], broken)
        statuses = page.evaluate("() => [...document.querySelectorAll('#team494-body .t494-status')].map(e => e.textContent)")
        check("directory: Maggie carries a live waiting count", any("waiting" in t and "creator" in t for t in statuses), statuses)
        check("directory: unwired statuses are labeled", any("not wired yet" in t for t in statuses), statuses)
        page.screenshot(path=os.path.join(OUT, "directory-desktop.png"), full_page=True)

        # ---- Desktop: Command ----
        page.click("button[data-t494='command']")
        page.wait_for_selector("#team494-body .t494-stat", timeout=15000)
        page.wait_for_timeout(800)
        tiles = page.evaluate("""() => [...document.querySelectorAll('#team494-body .t494-stat')]
          .map(e => ({ num: e.querySelector('.t494-num').textContent, lbl: e.querySelector('.t494-lbl').textContent }))""")
        by_lbl = {t["lbl"].strip().lower(): t["num"].strip() for t in tiles}
        check("command: 8 header stat tiles", len(tiles) == 8, tiles)
        if claims_today is not None:
            check("command: claims today matches the API", by_lbl.get("claims today") == f"{claims_today:,}", (by_lbl, claims_today))
        if pend_creators is not None:
            check("command: creator waiting matches the API", by_lbl.get("creator applications waiting") == f"{pend_creators:,}", (by_lbl, pend_creators))
        if pend_biz is not None:
            check("command: business waiting matches the API", by_lbl.get("business applications waiting") == f"{pend_biz:,}", (by_lbl, pend_biz))
        body_text = page.evaluate("() => document.getElementById('team494-body').innerText").lower()
        check("command: off-plan flags labeled not wired", "off-plan flags" in body_text and "not wired yet" in body_text)
        qrows = page.evaluate("() => document.querySelectorAll('#team494-body .t494-qrow').length")
        check("command: approval queue shows the summary's pending rows",
              qrows == len(summary.get("pending") or []) and qrows >= 1, (qrows, len(summary.get("pending") or [])))
        evrows = page.evaluate("() => document.querySelectorAll('#team494-body .t494-evrow').length")
        check("command: activity log shows real events", evrows >= 3, evrows)
        grid = page.evaluate("() => document.querySelectorAll('#team494-body .t494-grid .t494-card').length")
        check("command: agent grid carries all 14", grid == 14, grid)
        broken = broken_imgs(page)
        check("command: every image loaded", broken == [], broken)
        page.screenshot(path=os.path.join(OUT, "command-desktop.png"), full_page=True)

        # ---- Desktop: People & permissions preserved ----
        page.click("button[data-t494='perms']")
        page.wait_for_selector("text=Team & permissions", timeout=15000)
        page.wait_for_timeout(600)
        check("perms: the pre-494 room still renders", page.evaluate("() => document.body.innerText.includes('Team & permissions')"))
        check("perms: back bar present", page.evaluate("() => document.body.innerText.includes('Back to the team')"))
        page.screenshot(path=os.path.join(OUT, "perms-desktop.png"), full_page=True)
        page.click("text=Back to the team")
        page.wait_for_selector("#team494-body .t494-card", timeout=15000)
        check("perms: back returns to the directory", page.evaluate("() => document.querySelectorAll('#team494-body .t494-card').length") == 14)
        ctx.close()

        # ---- Phone 390px ----
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        login(page)
        open_team(page)
        check("phone: directory renders 14 cards", page.evaluate("() => document.querySelectorAll('#team494-body .t494-card').length") == 14)
        check("phone: directory no horizontal overflow", overflow(page) <= 1, overflow(page))
        # Faces are loading="lazy": scroll the whole page so every
        # one is fetched before the loaded check (the AGENTS.md
        # image rule is about broken images, not un-fetched ones).
        page.evaluate("""async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
          window.scrollTo(0, 0);
        }""")
        page.wait_for_timeout(1200)
        broken = broken_imgs(page)
        check("phone: directory images loaded", broken == [], broken)
        page.screenshot(path=os.path.join(OUT, "directory-phone.png"), full_page=True)
        page.click("button[data-t494='command']")
        page.wait_for_selector("#team494-body .t494-stat", timeout=15000)
        page.wait_for_timeout(800)
        check("phone: command renders stats", page.evaluate("() => document.querySelectorAll('#team494-body .t494-stat').length") == 8)
        check("phone: command no horizontal overflow", overflow(page) <= 1, overflow(page))
        page.screenshot(path=os.path.join(OUT, "command-phone.png"), full_page=True)
        ctx.close()
        browser.close()
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except Exception:
        server.kill()

failed = [n for n, ok in results if not ok]
print(f"\nqa-build494-team: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("failures:", *failed, sep="\n - ")
    sys.exit(1)
