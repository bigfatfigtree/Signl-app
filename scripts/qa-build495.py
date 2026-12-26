#!/usr/bin/env python3
# Rendered QA for Build -495: creator rate display (show / quote /
# flexible). Boots the dev server against a throwaway store, seeds
# three approved creators (one per display mode, all at a $150
# rate) and one business, then drives the real app in Chromium:
#   - creator Profile: the three-choice radio group renders with
#     "show" checked, the (i) toggle reveals Jeff's disclaimer
#     verbatim, choosing quote saves and persists across reload;
#   - business Find creators: the three cards print $150 /
#     Contact for quote (no $150) / $150 + Flexible; the $100-$200
#     price band drops the quote creator and keeps the other two;
#     "Any rate" brings all three back;
#   - the public /c/ page for the quote creator prints Contact
#     for quote and never $150.
# Every image is asserted loaded on every screen. Screenshots land
# in docs/qa-495/.
import sys, os, json, time, subprocess, urllib.request, urllib.error
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8981
BASE = f"http://127.0.0.1:{PORT}"
DB = "/tmp/qa-495.json"
OUT = os.path.join(REPO, "docs", "qa-495")
os.makedirs(OUT, exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "admin@signl.test", "test-admin-password-495"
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
        with urllib.request.urlopen(req) as res:
            sc = res.headers.get("Set-Cookie")
            return res.status, json.loads(res.read().decode() or "{}"), (sc.split(";")[0] if sc else cookie)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}"), cookie

def register_creator(handle, email):
    body = {"role": "creator", "name": "RD " + handle, "email": email, "password": PW,
            "market": "Hampton Roads", "city": "Norfolk", "handle": handle,
            "categories": ["Food & Drink"], "compCategories": ["Restaurant meals"], "tierBand": "Locals",
            "followerCount": 3000, "avgViews": 900, "localAudiencePct": 62, "bio": "",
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
    modes = {"show": "rdshowx", "quote": "rdquotex", "flexible": "rdflexx"}
    ids = {}
    for mode, handle in modes.items():
        email = handle + "@gmail.com"
        uid = register_creator(handle, email)
        ids[mode] = uid
        s, r, _ = api("POST", "/api/admin/review", {"userId": uid, "decision": "approve"}, cookie=A)
        assert s == 200, ("approve", handle, s, r)
        ck = login_cookie(email)
        s, r, _ = api("PATCH", "/api/me/profile", {"paidRate": 150}, cookie=ck)
        assert s == 200, ("rate", handle, s, r)
        s, r, _ = api("PATCH", "/api/me/profile", {"publicPage": True}, cookie=ck)
        assert s == 200, ("page", handle, s, r)
        if mode != "show":
            s, r, _ = api("PATCH", "/api/me/profile", {"rateDisplay": mode}, cookie=ck)
            assert s == 200 and r["user"]["creator"]["rateDisplay"] == mode, ("mode", handle, s, r)

    bemail = "rdbizx@gmail.com"
    body = {"role": "business", "name": "Biz Owner", "email": bemail, "password": PW,
            "market": "Hampton Roads", "city": "Norfolk", "businessName": "RD Diner",
            "category": "Restaurant", "planId": "growth", "agreedTerms": True, "agreedPostCompliance": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("business", s, r)

    def dismiss_welcome(page):
        # The ob342 welcome scrim ("You're in.") intercepts clicks;
        # close it through the app's own handler whenever it is up.
        page.evaluate("""() => {
          if (document.getElementById('ob342-welcome') && typeof ob342WelcomeClose === 'function') ob342WelcomeClose(false);
        }""")
        page.wait_for_timeout(300)

    def broken_imgs(page):
        return page.evaluate("""() => [...document.images]
          .filter(i => !(i.complete && i.naturalWidth > 0))
          .map(i => i.getAttribute('src'))""")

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
        # Wait until the signed-in shell is really up before driving
        # go(): an early go() lands on the sign-in screen and the
        # dashboard never renders.
        page.wait_for_selector("text=Sign out", timeout=20000, state="attached")
        page.wait_for_timeout(1200)
        dismiss_welcome(page)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--no-proxy-server"])

        # ---- Creator settings: radio group + info popup ----
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        ui_login(page, "rdshowx@gmail.com", PW)
        page.evaluate("() => { go('dashboard', 'Profile'); }")
        page.wait_for_selector("#lane-controls", timeout=20000, state="attached")
        # The lane panel lives inside the "How businesses can book
        # you" details; open it the way a creator does.
        page.evaluate("""() => {
          const ctl = document.getElementById('lane-controls');
          const d = ctl && ctl.closest('details');
          if (d && !d.open) { const sum = d.querySelector('summary'); if (sum) sum.click(); }
        }""")
        page.wait_for_selector("input[name='lane-ratedisplay']", timeout=15000)
        page.wait_for_timeout(600)
        dismiss_welcome(page)
        page.evaluate("() => { const el = document.getElementById('lane-rate-row'); if (el) el.scrollIntoView({ block: 'center' }); }")
        page.wait_for_timeout(400)
        checked = page.evaluate("() => { const el = document.querySelector(\"input[name='lane-ratedisplay']:checked\"); return el ? el.value : null; }")
        check("settings: three choices render, 'show' checked by default", checked == "show", checked)
        note_display = page.evaluate("() => { const el = document.getElementById('lane-ratedisplay-note'); return el ? getComputedStyle(el).display : 'missing'; }")
        check("settings: disclaimer hidden until the (i) tap", note_display == "none", note_display)
        dismiss_welcome(page)
        page.click(".lane-info-i")
        page.wait_for_timeout(300)
        note = page.evaluate("() => { const el = document.getElementById('lane-ratedisplay-note'); return el ? { d: getComputedStyle(el).display, t: el.textContent.trim() } : null; }")
        check("settings: (i) reveals the disclaimer verbatim",
              note and note["d"] != "none" and note["t"] == "Without a rate listed, most businesses won't find you when they search by a specific price point.",
              note)
        dismiss_welcome(page)
        page.click("input[name='lane-ratedisplay'][value='quote']")
        page.wait_for_timeout(1500)
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector("text=Sign out", timeout=20000, state="attached")
        page.wait_for_timeout(1000)
        page.evaluate("() => { go('dashboard', 'Profile'); }")
        page.wait_for_selector("#lane-controls", timeout=20000, state="attached")
        page.evaluate("""() => {
          const ctl = document.getElementById('lane-controls');
          const d = ctl && ctl.closest('details');
          if (d && !d.open) { const sum = d.querySelector('summary'); if (sum) sum.click(); }
        }""")
        page.wait_for_selector("input[name='lane-ratedisplay']", timeout=15000)
        page.wait_for_timeout(600)
        checked2 = page.evaluate("() => { const el = document.querySelector(\"input[name='lane-ratedisplay']:checked\"); return el ? el.value : null; }")
        check("settings: choosing Contact for quote saves and persists", checked2 == "quote", checked2)
        check("settings: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "settings-desktop.png"), full_page=True)
        # restore show mode for the discover pass
        ck = login_cookie("rdshowx@gmail.com")
        api("PATCH", "/api/me/profile", {"rateDisplay": "show"}, cookie=ck)
        ctx.close()

        # ---- Business Find creators: the three modes + price band ----
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        ui_login(page, bemail, PW)
        page.evaluate("() => { go('dashboard', 'Discover'); }")
        page.wait_for_selector("[data-u226='creator-card']", timeout=20000)
        page.wait_for_timeout(1200)

        def card_texts():
            return page.evaluate("""() => [...document.querySelectorAll("[data-u226='creator-card']")]
              .map(el => el.textContent.replace(/\\s+/g, ' '))""")

        texts = card_texts()
        quote_cards = [t for t in texts if "RD rdquotex" in t]
        flex_cards = [t for t in texts if "RD rdflexx" in t]
        show_cards = [t for t in texts if "RD rdshowx" in t]
        check("discover: all three seeded creators listed", len(quote_cards) == 1 and len(flex_cards) == 1 and len(show_cards) == 1,
              [t[:60] for t in texts])
        check("discover: quote card prints Contact for quote and never $150",
              quote_cards and "Contact for quote" in quote_cards[0] and "$150" not in quote_cards[0], quote_cards)
        check("discover: flexible card prints $150 with the Flexible marker",
              flex_cards and "$150" in flex_cards[0] and "Flexible" in flex_cards[0], flex_cards)
        check("discover: show card prints $150 plainly",
              show_cards and "$150" in show_cards[0] and "Flexible" not in show_cards[0] and "Contact for quote" not in show_cards[0], show_cards)
        check("discover: every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "discover-desktop.png"), full_page=True)

        def lineup_texts():
            return page.evaluate("""() => [...document.querySelectorAll("[data-u226='lineup-card']")]
              .map(el => el.textContent.replace(/\\s+/g, ' '))""")

        lts = lineup_texts()
        lq = [t for t in lts if "RD rdquotex" in t]
        lf = [t for t in lts if "RD rdflexx" in t]
        check("lineup: quote member card prints Contact for quote and never $150",
              lq and "Contact for quote" in lq[0] and "$150" not in lq[0], lq)
        check("lineup: flexible member card prints $150 with the Flexible marker",
              lf and "$150" in lf[0] and "Flexible" in lf[0], lf)
        lineup_block = page.evaluate("""() => { const el = document.getElementById('lineup-card'); return el ? el.textContent.replace(/\\s+/g, ' ') : ''; }""")
        check("lineup: combined listed-rates line counts only listed rates ($300, not $450)",
              "adding up to $300" in lineup_block, lineup_block[-320:])

        page.evaluate("() => { const el = document.querySelector(\"input[name='disc-rate'][value='m100']\"); if (el) { el.click(); } }")
        page.wait_for_timeout(900)
        texts = card_texts()
        check("price band $100-$200: quote creator drops out",
              not any("RD rdquotex" in t for t in texts), [t[:60] for t in texts])
        check("price band $100-$200: show + flexible stay at their stated rate",
              any("RD rdshowx" in t for t in texts) and any("RD rdflexx" in t for t in texts), [t[:60] for t in texts])
        page.screenshot(path=os.path.join(OUT, "discover-band-desktop.png"), full_page=True)
        page.evaluate("() => { const el = document.querySelector(\"input[name='disc-rate'][value='any']\"); if (el) { el.click(); } }")
        page.wait_for_timeout(900)
        texts = card_texts()
        check("back to Any rate: quote creator returns to browse",
              any("RD rdquotex" in t for t in texts), [t[:60] for t in texts])
        ctx.close()

        # ---- Public /c/ page, quote creator, phone width ----
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        page.goto(BASE + "/c/rdquotex", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        body_text = page.evaluate("() => document.body.textContent.replace(/\\s+/g, ' ')")
        check("public page (390px): Contact for quote prints", "Contact for quote" in body_text, body_text[:200])
        check("public page (390px): $150 never prints", "$150" not in body_text, "")
        check("public page (390px): every image loaded", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "public-quote-390.png"), full_page=True)
        ctx.close()
        browser.close()
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except Exception:
        server.kill()

failed = [n for n, ok in results if not ok]
print(f"\nqa-build495: {len(results) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)
