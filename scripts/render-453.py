#!/usr/bin/env python3
"""Build -453 visual proof: seeded creator + business in Richmond
(a listed, not-live market) against the -453 dev server, plus a
BEFORE shot of the same creator home on the -451 base server
(the old -395 box the overlay replaces).
Phone 390 + desktop 1280. Every page also gets the QA image
assertion: every <img> must be complete with naturalWidth > 0.
Output: docs/jeff-review-453/{phone,desktop}/ + summary prints."""
import sys, os, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

NEW = "http://127.0.0.1:9453"
OLD = "http://127.0.0.1:9451"
PW = "FixturePass!453"
OUT = "/home/hatch/workspace/signl-app-build-453/docs/jeff-review-453"
os.makedirs(OUT + "/phone", exist_ok=True)
os.makedirs(OUT + "/desktop", exist_ok=True)
results = []

def note(name, ok, extra=""):
    results.append((name, ok, extra))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(extra)) if extra and not ok else ""), flush=True)

def login(page, base, email):
    # Log in through the context request API (cookies land in the
    # browser context directly — no in-page fetch race with the
    # app's intro film), then load the app and wait for a real
    # signed-in surface.
    resp = page.context.request.post(base + "/api/auth/login", data={"email": email, "password": PW})
    assert resp.ok, f"login failed for {email}: {resp.status}"
    page.goto(base + "/", wait_until="domcontentloaded")
    for _ in range(24):
        page.wait_for_timeout(500)
        signed = page.evaluate("() => !!document.querySelector('.ms453-modal, .flb395, .pd453, #pending-home, .ntf-pending-head383, .wcard')")
        if signed: break
    # The -342 welcome modal, if it appears, closes first; the
    # -453 market overlay is the surface under proof here.
    page.evaluate("() => { if (document.getElementById('ob342-welcome') && window.ob342WelcomeClose) ob342WelcomeClose(false); }")
    page.wait_for_timeout(400)

def logout(page, base):
    page.context.request.post(base + "/api/auth/logout", data={})
    page.wait_for_timeout(300)

def imgcheck(page, label):
    bad = page.evaluate("""() => Array.from(document.images).filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
    note(f"images loaded: {label}", len(bad) == 0, bad)

def shoot(page, folder, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f"{OUT}/{folder}/{name}.png", full_page=True)
    print("RENDER", folder, name, flush=True)

def run(pw_, folder, viewport):
    b = pw_.chromium.launch(channel="chromium")
    ctx = b.new_context(viewport=viewport)
    page = ctx.new_page()

    # BEFORE: the -451 base, same approved creator, old -395 box.
    if folder == "phone":
        login(page, OLD, "approved453@fixtures.dev")
        old_box = page.evaluate("() => !!document.querySelector('.flb395')")
        old_new = page.evaluate("() => !!document.querySelector('.ms453-modal')")
        note("BEFORE (base -451): old -395 box present, no -453 overlay", old_box and not old_new)
        shoot(page, folder, "00-before-base451-creator-home")
        imgcheck(page, "base home")
        logout(page, OLD)

    # Creator, approved: overlay on login.
    login(page, NEW, "approved453@fixtures.dev")
    has_overlay = page.evaluate("() => !!document.querySelector('.ms453-modal')")
    head = page.evaluate("() => { const h = document.querySelector('.ms453-modal h2'); return h ? h.textContent : ''; }")
    human = page.evaluate("() => { const a = document.querySelector('.ms453-human'); return a ? a.getAttribute('href') : ''; }")
    note(f"[{folder}] creator overlay shows on login", has_overlay)
    note(f"[{folder}] overlay headline is the member's market", head == "Richmond is not live yet", head)
    note(f"[{folder}] overlay human link goes to creators@", human == "mailto:creators@magpielocal.com", human)
    shoot(page, folder, "01-creator-login-overlay")
    imgcheck(page, "creator overlay")
    page.evaluate("() => { const b = document.querySelector('.ms453-cta'); if (b) b.click(); }")
    page.wait_for_timeout(500)
    note(f"[{folder}] overlay closes on Got it", page.evaluate("() => !document.querySelector('.ms453-modal')"))
    banner = page.evaluate("() => { const s = document.querySelector('.flb395'); return s ? s.textContent.replace(/\\s+/g,' ').trim() : ''; }")
    note(f"[{folder}] home banner: Richmond launching soon + founding creator", "Richmond launching soon" in banner and "You are a founding creator." in banner, banner[:120])
    rows = page.evaluate("() => Array.from(document.querySelectorAll('.ms453-row')).map(a => a.textContent.replace(/\\s+/g,' ').trim() + '|' + (a.getAttribute('href') || 'go'))")
    note(f"[{folder}] banner rows: finish profile, Share Kit, talk to a human (creators@)", any("Finish your profile" in r for r in rows) and any("Open your Share Kit" in r for r in rows) and any("Talk to a human" in r and "mailto:creators@magpielocal.com" in r for r in rows), rows)
    firststeps = page.evaluate("() => { const el = document.getElementById('ob342-banner'); return el ? el.textContent.replace(/\\s+/g,' ').trim() : ''; }")
    note(f"[{folder}] First steps card leads with the market line", "Richmond is not live yet. Here is what to do while you wait." in firststeps, firststeps[:120])
    shoot(page, folder, "02-creator-home-banner")
    imgcheck(page, "creator home")

    # Sign out and back in: the overlay returns (per-session).
    logout(page, NEW)
    login(page, NEW, "approved453@fixtures.dev")
    note(f"[{folder}] overlay returns on the next login", page.evaluate("() => !!document.querySelector('.ms453-modal')"))
    page.evaluate("() => { const b = document.querySelector('.ms453-cta'); if (b) b.click(); }")
    page.wait_for_timeout(300)
    logout(page, NEW)

    # Pending creator: overlay, rebuilt pending home, locked checklist.
    login(page, NEW, "pending453@fixtures.dev")
    note(f"[{folder}] pending creator also gets the overlay", page.evaluate("() => !!document.querySelector('.ms453-modal')"))
    page.evaluate("() => { const b = document.querySelector('.ms453-cta'); if (b) b.click(); }")
    page.wait_for_timeout(500)
    home_txt = page.evaluate("() => document.body.textContent.replace(/\\s+/g,' ')")
    note(f"[{folder}] pending home: status + market card + numbered next steps + can-do-now",
         "Founding profile received" in home_txt and "Richmond is not live yet" in home_txt and "What happens next" in home_txt and "What you can do now" in home_txt and "Nothing more is required." in home_txt)
    badge = page.evaluate("() => !!document.querySelector('#ntf-pending-bell383 .tr-bell-badge383')")
    note(f"[{folder}] pending bell carries NO badge with zero notifications", not badge)
    shoot(page, folder, "03-pending-creator-home")
    imgcheck(page, "pending home")
    page.evaluate("() => { const b = document.getElementById('ntf-pending-bell383'); if (b) b.click(); }")
    page.wait_for_timeout(900)
    steps = page.evaluate("""() => Array.from(document.querySelectorAll('.ntf-step383')).map(el => ({tag: el.tagName, locked: el.classList.contains('locked453'), done: el.classList.contains('done'), text: el.textContent.replace(/\\s+/g,' ').trim()}))""")
    note(f"[{folder}] pending checklist: every step is a locked non-button row", len(steps) >= 6 and all(s["locked"] and s["tag"] == "DIV" for s in steps), steps[:2])
    note(f"[{folder}] pending checklist: unfinished rows carry the unlock line, done rows carry the check instead", all("Unlocks when your application is approved." in s["text"] for s in steps if not s["done"]) and all("Unlocks" not in s["text"] for s in steps if s["done"]), steps)
    shoot(page, folder, "04-pending-checklist-locked")
    imgcheck(page, "pending checklist")
    logout(page, NEW)

    # Business, approved: overlay (hello@) + home banner.
    login(page, NEW, "biz453@fixtures.dev")
    bhuman = page.evaluate("() => { const a = document.querySelector('.ms453-human'); return a ? a.getAttribute('href') : ''; }")
    note(f"[{folder}] business overlay human link goes to hello@", bhuman == "mailto:hello@magpielocal.com", bhuman)
    shoot(page, folder, "05-business-login-overlay")
    page.evaluate("() => { const b = document.querySelector('.ms453-cta'); if (b) b.click(); }")
    page.wait_for_timeout(500)
    bbanner = page.evaluate("() => { const s = document.querySelector('.flb395'); return s ? s.textContent.replace(/\\s+/g,' ').trim() : ''; }")
    note(f"[{folder}] business home banner: launching soon + founding business", "Richmond launching soon" in bbanner and "You are a founding business." in bbanner, bbanner[:120])
    shoot(page, folder, "06-business-home-banner")
    imgcheck(page, "business home")
    logout(page, NEW)

    # Business, pending: rebuilt pending home with market card.
    login(page, NEW, "bizpending453@fixtures.dev")
    page.evaluate("() => { const b = document.querySelector('.ms453-cta'); if (b) b.click(); }")
    page.wait_for_timeout(400)
    bhome = page.evaluate("() => document.body.textContent.replace(/\\s+/g,' ')")
    note(f"[{folder}] business pending home: market card present", "Richmond is not live yet" in bhome and "What happens next" in bhome)
    shoot(page, folder, "07-business-pending-home")
    imgcheck(page, "business pending home")
    logout(page, NEW)
    ctx.close(); b.close()

with sync_playwright() as pw_:
    run(pw_, "phone", {"width": 390, "height": 844})
    run(pw_, "desktop", {"width": 1280, "height": 900})

fails = [r for r in results if not r[1]]
print(f"\nRENDER-453 SUMMARY: {len(results) - len(fails)} passed, {len(fails)} failed")
for n, ok, x in fails: print("FAILED:", n, x)
sys.exit(1 if fails else 0)
