#!/usr/bin/env python3
# Rendered QA for Build -500: Find my match (Jeff, 2026-12-29).
# Boots the dev server against a throwaway store, seeds one
# business and three approved creators in its market, then drives
# the real app in Chromium:
#   - business Home (desktop + 390px): the two doors render front
#     and center (Browse creators / Find my match);
#   - the match flow: category prefilled from the business
#     profile, Anytime the default when;
#   - results: the three cards rank by local reach (8,000 / 6,000
#     / 4,500 local followers) and print the rate per each
#     creator's rate-display setting ($150 plain / Contact for
#     quote, never $150 / $150 + Flexible);
#   - Book on a match card opens the existing booking flow;
#   - the Under $100 budget sorts the over-band listed rate last
#     (the quote creator is never over: its rate is unknown);
#   - Find creators carries a Find my match link that opens the
#     flow;
#   - a business in a market with no creators gets the honest
#     joining state, never a dead end.
# Every image is asserted loaded on every screen. Screenshots in
# docs/qa-500/.
import sys, os, json, time, subprocess, urllib.request, urllib.error
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8986
BASE = f"http://127.0.0.1:{PORT}"
DB = "/home/hatch/workspace/qa500-tmp/qa-500.json"
OUT = os.path.join(REPO, "docs", "qa-500")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(DB), exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "admin@signl.test", "test-admin-password-500"
PW = "password123"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

def api(method, path, body=None, cookie=""):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            sc = res.headers.get("Set-Cookie")
            return res.status, json.loads(res.read().decode() or "{}"), (sc.split(";")[0] if sc else cookie)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or "{}"), cookie
        except Exception:
            return e.code, {}, cookie

def register_creator(handle, email, followers, local_pct, categories):
    body = {"role": "creator", "name": "MT " + handle, "email": email, "password": PW,
            "market": "Hampton Roads", "city": "Norfolk", "handle": handle,
            "categories": categories, "compCategories": ["Restaurant meals"], "tierBand": "Locals",
            "followerCount": followers, "avgViews": 900, "localAudiencePct": local_pct, "bio": "",
            "agreedHonestPosts": True, "agreedFtcDisclosure": True, "agreedPostCompliance": True, "agreedTerms": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("creator", handle, s, r)
    return r["user"]["id"]

def login_cookie(email):
    s, r, c = api("POST", "/api/auth/login", {"email": email, "password": PW})
    assert s == 200, ("login", email, s, r)
    return c

if os.path.exists(DB):
    os.unlink(DB)
env = dict(os.environ, PORT=str(PORT), SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB,
           ADMIN_EMAIL=ADMIN_EMAIL, ADMIN_PASSWORD=ADMIN_PW, SIGNL_TEST_ALLOW_BUSINESS="1", APP_URL=BASE)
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

    _, _, A = api("POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    # alpha: 10,000 followers, 80% local = 8,000 local; Food & Drink; $150 shown.
    # beta:  20,000 followers, 30% local = 6,000 local; Fitness; $150 by quote.
    # gamma: 5,000 followers, 90% local = 4,500 local; Food & Drink; $80 flexible.
    seed = [
        ("matchalpha", 10000, 80, ["Food & Drink"], 150, None),
        ("matchbeta", 20000, 30, ["Fitness"], 150, "quote"),
        ("matchgamma", 5000, 90, ["Food & Drink"], 80, "flexible"),
    ]
    for handle, followers, pct, cats, rate, mode in seed:
        email = handle + "@gmail.com"
        uid = register_creator(handle, email, followers, pct, cats)
        s, r, _ = api("POST", "/api/admin/review", {"userId": uid, "decision": "approve"}, cookie=A)
        assert s == 200, ("approve", handle, s, r)
        ck = login_cookie(email)
        s, r, _ = api("PATCH", "/api/me/profile", {"paidRate": rate}, cookie=ck)
        assert s == 200, ("rate", handle, s, r)
        s, r, _ = api("PATCH", "/api/me/profile", {"publicPage": True}, cookie=ck)
        assert s == 200, ("page", handle, s, r)
        if mode:
            s, r, _ = api("PATCH", "/api/me/profile", {"rateDisplay": mode}, cookie=ck)
            assert s == 200 and r["user"]["creator"]["rateDisplay"] == mode, ("mode", handle, s, r)

    bemail = "matchbiz@gmail.com"
    body = {"role": "business", "name": "Biz Owner", "email": bemail, "password": PW,
            "market": "Hampton Roads", "city": "Norfolk", "businessName": "Match Diner",
            "category": "Food & Drink", "planId": "growth", "agreedTerms": True, "agreedPostCompliance": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("business", s, r)

    memail = "matchmtbiz@gmail.com"
    body = {"role": "business", "name": "Malta Owner", "email": memail, "password": PW,
            "market": "Malta", "city": "Valletta", "businessName": "Empty Bay",
            "category": "Food & Drink", "planId": "growth", "agreedTerms": True, "agreedPostCompliance": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("malta business", s, r)

    def dismiss_welcome(page):
        page.evaluate("""() => {
          if (document.getElementById('ob342-welcome') && typeof ob342WelcomeClose === 'function') ob342WelcomeClose(false);
        }""")
        page.wait_for_timeout(300)

    def broken_imgs(page):
        return page.evaluate("""() => [...document.images]
          .filter(i => !(i.complete && i.naturalWidth > 0))
          .map(i => i.getAttribute('src'))""")

    def no_h_overflow(page):
        return page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")

    def ui_login(page, email, password):
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(1000)
        r = page.evaluate("""async ([email, password]) => {
          const res = await fetch('/api/auth/login', { method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }) });
          return { status: res.status };
        }""", [email, password])
        assert r["status"] == 200, f"ui login failed for {email}: {r}"
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector("text=Sign out", timeout=20000, state="attached")
        page.wait_for_timeout(1200)
        dismiss_welcome(page)

    def card_texts(page):
        return page.evaluate("""() => [...document.querySelectorAll("#match500-results [data-u226='creator-card']")]
          .map(el => el.textContent.replace(/\\s+/g, ' '))""")

    def order_of(texts):
        out = []
        for h in ("matchalpha", "matchbeta", "matchgamma"):
            idx = next((i for i, t in enumerate(texts) if h in t), -1)
            out.append(idx)
        return out

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--no-proxy-server"])

        # ---- Desktop: Home doors, the flow, the ranking ----
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        ui_login(page, bemail, PW)
        page.wait_for_selector(".match-doors500", timeout=20000, state="attached")
        page.wait_for_timeout(600)
        doors = page.evaluate("""() => { const d = document.querySelector('.match-doors500');
          return d ? d.textContent.replace(/\\s+/g, ' ') : ''; }""")
        check("home: both doors render (Browse creators / Find my match)",
              "Browse creators" in doors and "Find my match" in doors, doors[:200])
        check("home: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "home-desktop.png"), full_page=True)

        page.click(".match-door500-primary")
        page.wait_for_selector(".match500-panel", timeout=20000, state="attached")
        page.wait_for_timeout(500)
        prefill = page.evaluate("""() => { const el = [...document.querySelectorAll('.match500-chip')]
          .find(c => c.textContent.trim() === 'Food & Drink'); return el ? el.className : 'missing'; }""")
        check("flow: business category prefilled from the profile", "on" in prefill, prefill)
        anytime = page.evaluate("""() => { const el = [...document.querySelectorAll('.match500-chip')]
          .find(c => c.textContent.trim() === 'Anytime'); return el ? el.className : 'missing'; }""")
        check("flow: Anytime is the default when", "on" in anytime, anytime)
        check("flow: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "match-form-desktop.png"), full_page=True)

        page.click("text=See my matches")
        page.wait_for_selector("#match500-results [data-u226='creator-card']", timeout=20000, state="attached")
        page.wait_for_timeout(800)
        texts = card_texts(page)
        check("results: all three seeded creators matched", len(texts) == 3, [t[:50] for t in texts])
        o = order_of(texts)
        check("results: ranked by local reach (alpha 8,000 > beta 6,000 > gamma 4,500)",
              o == [0, 1, 2], o)
        alpha = next((t for t in texts if "matchalpha" in t), "")
        beta = next((t for t in texts if "matchbeta" in t), "")
        gamma = next((t for t in texts if "matchgamma" in t), "")
        check("results: alpha card prints 8,000 local followers and $150 plainly",
              "8,000" in alpha and "$150" in alpha and "Flexible" not in alpha and "Contact for quote" not in alpha, alpha[:220])
        check("results: beta card prints 6,000 local and Contact for quote, never $150",
              "6,000" in beta and "Contact for quote" in beta and "$150" not in beta, beta[:220])
        check("results: gamma card prints 4,500 local and $80 with Flexible",
              "4,500" in gamma and "$80" in gamma and "Flexible" in gamma, gamma[:220])
        check("results: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "match-results-desktop.png"), full_page=True)

        # Book on the first card opens the existing booking flow.
        page.locator("#match500-results [data-u226='creator-card']").first.locator("button", has_text="Book").first.click()
        page.wait_for_selector("input[name='bk-lane']", timeout=20000, state="attached")
        check("book: the existing booking flow opens from a match card", True)
        page.screenshot(path=os.path.join(OUT, "match-book-desktop.png"), full_page=True)

        # Budget: Under $100 sorts the over-band listed rate last;
        # the quote creator is never over (its rate is unknown).
        page.evaluate("() => { go('dashboard', 'Match'); }")
        page.wait_for_selector(".match500-panel", timeout=20000, state="attached")
        page.evaluate("""() => { const el = [...document.querySelectorAll('.match500-chip')]
          .find(c => c.textContent.trim().startsWith('Under')); if (el) el.click(); }""")
        page.wait_for_timeout(400)
        page.click("text=See my matches")
        page.wait_for_selector("#match500-results [data-u226='creator-card']", timeout=20000, state="attached")
        page.wait_for_timeout(800)
        texts = card_texts(page)
        o = order_of(texts)
        check("budget Under $100: quote first, in-band next, over-band listed rate last",
              o[1] == 0 and o[2] == 1 and o[0] == 2, o)

        # Find creators carries the door too.
        page.evaluate("() => { go('dashboard', 'Discover'); }")
        page.wait_for_selector(".takeover-bar", timeout=20000, state="attached")
        page.wait_for_timeout(600)
        has_link = page.evaluate("""() => [...document.querySelectorAll('.takeover-bar button')]
          .some(b => b.textContent.trim() === 'Find my match')""")
        check("discover: Find my match link present", has_link)
        page.evaluate("""() => { const b = [...document.querySelectorAll('.takeover-bar button')]
          .find(x => x.textContent.trim() === 'Find my match'); if (b) b.click(); }""")
        page.wait_for_selector(".match500-panel", timeout=20000, state="attached")
        check("discover: the link opens the match flow", True)
        ctx.close()

        # ---- Empty market: Malta business, honest joining state ----
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        ui_login(page, memail, PW)
        page.wait_for_selector(".match-doors500", timeout=20000, state="attached")
        page.click(".match-door500-primary")
        page.wait_for_selector(".match500-panel", timeout=20000, state="attached")
        page.click("text=See my matches")
        page.wait_for_selector("#match500-results .empty-state", timeout=20000, state="attached")
        page.wait_for_timeout(500)
        empty_txt = page.evaluate("""() => { const el = document.querySelector('#match500-results');
          return el ? el.textContent.replace(/\\s+/g, ' ') : ''; }""")
        check("empty market: honest joining state, no dead end",
              "on their way" in empty_txt and "Browse Find creators" in empty_txt, empty_txt[:240])
        check("empty market: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "match-empty-desktop.png"), full_page=True)
        ctx.close()

        # ---- Phone width: doors, flow, results ----
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        ui_login(page, bemail, PW)
        page.wait_for_selector(".match-doors500", timeout=20000, state="attached")
        page.wait_for_timeout(600)
        check("390px home: doors render, no horizontal overflow", no_h_overflow(page))
        check("390px home: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "home-390.png"), full_page=True)
        page.click(".match-door500-primary")
        page.wait_for_selector(".match500-panel", timeout=20000, state="attached")
        page.click("text=See my matches")
        page.wait_for_selector("#match500-results [data-u226='creator-card']", timeout=20000, state="attached")
        page.wait_for_timeout(800)
        texts = card_texts(page)
        check("390px results: the three matches render", len(texts) == 3, [t[:50] for t in texts])
        check("390px results: no horizontal overflow", no_h_overflow(page))
        check("390px results: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "match-results-390.png"), full_page=True)
        ctx.close()
        browser.close()
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except Exception:
        server.kill()

failed = [n for n, ok in results if not ok]
print(f"\nqa-build500: {len(results) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)
