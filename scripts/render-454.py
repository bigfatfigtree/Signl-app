#!/usr/bin/env python3
"""Build -454 visual proof: the pending-home text cut.
Seeded pending creator + pending business in Richmond (listed,
not live) against the -454 dev server on :9454. The pending
creator fixture was created 2026-12-01, so it is PAST the
2-business-day promise: its home carries the server review
status line, which -454 shortens (router reviewStatusLine226).
Phone 390 + desktop 1280. Every page also gets the QA image
assertion: every <img> complete with naturalWidth > 0.
Output: ~/workspace/build-454-visuals/01..05 + word counts."""
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

NEW = "http://127.0.0.1:9454"
PW = "FixturePass!453"
OUT = "/home/hatch/workspace/build-454-visuals"
os.makedirs(OUT, exist_ok=True)
results = []

def note(name, ok, extra=""):
    results.append((name, ok, extra))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(extra)) if extra and not ok else ""), flush=True)

def login(page, base, email):
    resp = page.context.request.post(base + "/api/auth/login", data={"email": email, "password": PW})
    assert resp.ok, f"login failed for {email}: {resp.status}"
    page.goto(base + "/", wait_until="domcontentloaded")
    for _ in range(24):
        page.wait_for_timeout(500)
        signed = page.evaluate("() => !!document.querySelector('.ms453-modal, .pd453, #pending-home, .wcard')")
        if signed: break
    page.evaluate("() => { if (document.getElementById('ob342-welcome') && window.ob342WelcomeClose) ob342WelcomeClose(false); }")
    page.wait_for_timeout(400)
    # Dismiss the -453 market overlay so the pending home is bare.
    page.evaluate("() => { const b = document.querySelector('.ms453-cta'); if (b) b.click(); }")
    page.wait_for_timeout(500)

def logout(page, base):
    page.context.request.post(base + "/api/auth/logout", data={})
    page.wait_for_timeout(300)

def imgcheck(page, label):
    bad = page.evaluate("""() => Array.from(document.images).filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
    note(f"images loaded: {label}", len(bad) == 0, bad)

def shoot(page, name):
    page.wait_for_timeout(450)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=True)
    print("RENDER", name, flush=True)

def words(page, selector):
    return page.evaluate("""(sel) => { const el = document.querySelector(sel); if (!el) return -1; const t = (el.innerText || '').replace(/\\s+/g,' ').trim(); return t ? t.split(' ').length : 0; }""", selector)

def run(pw_, folder, viewport):
    b = pw_.chromium.launch(channel="chromium")
    ctx = b.new_context(viewport=viewport)
    page = ctx.new_page()

    # Pending creator (overdue fixture: created 2026-12-01).
    login(page, NEW, "pending453@fixtures.dev")
    txt = page.evaluate("() => document.body.innerText.replace(/\\s+/g,' ')")
    note(f"[{folder}] creator: short overdue line, old paragraph gone",
         "Still in review. We email you the moment it is decided." in txt and "needs a little more time" not in txt, txt[:200])
    note(f"[{folder}] creator: can-do-now block gone", "What you can do now" not in txt)
    note(f"[{folder}] creator: three short rows verbatim",
         all(s in txt for s in ["We review applications by hand.", "Approval opens your full home.", "Businesses book finished profiles first."]))
    note(f"[{folder}] creator: market card one-liner", "You are in early. Your founding place is held." in txt)
    note(f"[{folder}] creator: status card is heading + chip only",
         "Founding profile received" in txt and "Decision or a clear status within 2 business days" in txt and "Welcome to Magpie" not in txt and "Thanks, Peyton" not in txt)
    photo = page.evaluate("""() => { const i = document.getElementById('pending-photo'); const l = document.querySelector('label[for="pending-photo"]');
      return { inputHidden: !!i && (i.offsetParent === null), labelBtn: !!l && l.classList.contains('btn'), labelText: l ? l.textContent.trim() : '' }; }""")
    note(f"[{folder}] creator: Add your photo is a designed label button, raw file control hidden",
         photo["inputHidden"] and photo["labelBtn"] and photo["labelText"] == "Add your photo", photo)
    wc = words(page, "section.pd453")
    print(f"WORDCOUNT creator {folder}: {wc}", flush=True)
    note(f"[{folder}] creator word count in the -454 band (100-140)", 100 <= wc <= 140, wc)
    if folder == "phone":
        shoot(page, "01-pending-creator-phone")
        shoot(page, "05-pending-creator-overdue-phone")
    else:
        shoot(page, "03-pending-creator-desktop")
    imgcheck(page, f"pending creator {folder}")
    logout(page, NEW)

    # Pending business.
    login(page, NEW, "bizpending453@fixtures.dev")
    btxt = page.evaluate("() => document.body.innerText.replace(/\\s+/g,' ')")
    note(f"[{folder}] business: can-do-now block gone", "What you can do now" not in btxt)
    note(f"[{folder}] business: short panel values verbatim",
         all(s in btxt for s in ["None picked. First campaign free.", "Held in application order", "Free. We take nothing.", "Nothing due now. Handled at activation."]))
    note(f"[{folder}] business: short rows verbatim",
         all(s in btxt for s in ["Decision within 2 business days.", "Approval opens your full home.", "Activation in application order."]))
    note(f"[{folder}] business: intro + account line cut to labels",
         "Founding business list, Richmond." in btxt and "Signed in as bizpending453@fixtures.dev." in btxt and "Password and account settings" not in btxt)
    bw = words(page, ".wrap")
    print(f"WORDCOUNT business {folder}: {bw}", flush=True)
    note(f"[{folder}] business word count in the -454 band (85-115)", 85 <= bw <= 115, bw)
    if folder == "phone":
        shoot(page, "02-pending-business-phone")
    else:
        shoot(page, "04-pending-business-desktop")
    imgcheck(page, f"pending business {folder}")
    logout(page, NEW)
    ctx.close(); b.close()

with sync_playwright() as pw_:
    run(pw_, "phone", {"width": 390, "height": 844})
    run(pw_, "desktop", {"width": 1280, "height": 900})

fails = [r for r in results if not r[1]]
print(f"\nRENDER-454 SUMMARY: {len(results) - len(fails)} passed, {len(fails)} failed")
for n, ok, x in fails: print("FAILED:", n, x)
sys.exit(1 if fails else 0)
