#!/usr/bin/env python3
"""Build -434 Tools: Jeff's pre-push review render set.
Full-page renders of every Tools page for the four dashboards, phone size
(390 CSS px at 3x = 1170 wide) and desktop (1440 wide), with-data and empty
states. Output: docs/jeff-review-434/phone|desktop/<persona>-<view>.png"""
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9250"
PW = "GeoProof!434"
OUT = "/home/hatch/workspace/signl-app-build434/docs/jeff-review-434"
os.makedirs(OUT + "/phone", exist_ok=True)
os.makedirs(OUT + "/desktop", exist_ok=True)

CREATOR_VIEWS = ["home", "check", "checkup", "picked", "rates", "brand", "resources",
                 "res-agreement", "res-scam", "res-ftc", "res-ratecard", "res-tax", "res-invoice",
                 "res2-music", "res2-takedown", "res2-records", "res2-taxpack", "res2-release",
                 "res2-recovery", "res2-strikes", "res2-payments", "res2-w8", "res2-pension",
                 "res2-insurance", "res2-posting", "res2-captions", "res2-retention"]
CREATOR_PLAYS = 7
BIZ_VIEWS = ["home", "check", "checkup", "landscape", "ready", "rates", "brief", "terms",
             "after", "search", "reviews", "resources", "res2-gbp", "res2-reviewask",
             "res2-reviewtargets", "res2-suspension", "res2-w9", "res2-rails", "res2-tiktokshop",
             "res2-hiring", "res2-sponsor", "res2-landscape2", "res2-winners"]
BIZNONE_VIEWS = ["home", "check", "landscape", "after", "resources", "res2-landscape2", "res2-winners"]
BIZFRAG_VIEWS = ["home", "check"]
MGR_VIEWS = ["home", "roster", "checkup", "rates", "pitch", "agreement", "chase", "resources",
             "res2-onboarding", "res2-invoicing", "res2-weekly", "res2-terms"]
MUSIC_VIEWS = ["tools", "tools-ready", "tools-rates", "tools-play", "tools-onepager", "tools-terms",
               "tools-planner", "tools-receipt", "tools2", "tools2-releasecalc", "tools2-deal",
               "tools2-rights", "tools2-sync", "tools2-distributors"]

def login(page, email):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(900)
    page.evaluate("""async (cred) => { await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(cred)}); }""",
                  {"email": email, "password": PW})
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(1800)
    page.evaluate("() => { if (document.getElementById('ob342-welcome') && window.ob342WelcomeClose) ob342WelcomeClose(false); }")
    page.wait_for_timeout(300)

def shoot(page, folder, name):
    page.wait_for_timeout(500)
    page.screenshot(path=f"{OUT}/{folder}/{name}.png", full_page=True)
    print("RENDER", folder, name, flush=True)

def run_pass(pw, folder, viewport, dsf):
    b = pw.chromium.launch(channel="chromium")
    ctx = b.new_context(viewport=viewport, is_mobile=(folder == "phone"), has_touch=(folder == "phone"), device_scale_factor=dsf)
    page = ctx.new_page()
    # creator
    login(page, "res@b434.dev")
    page.evaluate("() => go('dashboard','CreatorTools')")
    page.wait_for_timeout(1800)
    for v in CREATOR_VIEWS:
        page.evaluate(f"() => ctGoView434('{v}')")
        shoot(page, folder, f"creator-{v}")
    for i in range(CREATOR_PLAYS):
        page.evaluate(f"() => {{ state.ctPlay434 = {i}; ctGoView434('play'); }}")
        shoot(page, folder, f"creator-play{i + 1}")
    # business with data
    login(page, "bizdata@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    for v in BIZ_VIEWS:
        page.evaluate(f"() => btGo434('{v}')")
        shoot(page, folder, f"bizdata-{v}")
    for i in range(3):
        page.evaluate(f"() => btGoPlay434({i})")
        shoot(page, folder, f"bizdata-play{i + 1}")
    # business empty
    login(page, "biznone@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    for v in BIZNONE_VIEWS:
        page.evaluate(f"() => btGo434('{v}')")
        shoot(page, folder, f"biznone-{v}")
    # business fragment
    login(page, "bizfrag@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    for v in BIZFRAG_VIEWS:
        page.evaluate(f"() => btGo434('{v}')")
        shoot(page, folder, f"bizfrag-{v}")
    # manager
    login(page, "mgr@b434.dev")
    page.evaluate("() => go('dashboard','RosterTools')")
    page.wait_for_timeout(2000)
    for v in MGR_VIEWS:
        page.evaluate(f"() => rtGo434('{v}')")
        shoot(page, folder, f"manager-{v}")
    for i in range(3):
        page.evaluate(f"() => rtGoPlay434({i})")
        shoot(page, folder, f"manager-play{i + 1}")
    # music
    login(page, "music@b434.dev")
    page.wait_for_timeout(1500)
    try:
        page.wait_for_function("() => { const s = document.getElementById('stt-entry-slot'); return s && s.innerText.includes('Street Team Tools'); }", timeout=9000)
    except Exception:
        print("WARN music home slow", flush=True)
    for v in MUSIC_VIEWS:
        page.evaluate(f"() => sttGo434('{v}')")
        page.wait_for_timeout(700)
        shoot(page, folder, f"music-{v}")
    b.close()

with sync_playwright() as pw:
    run_pass(pw, "phone", {"width": 390, "height": 844}, 3)
    run_pass(pw, "desktop", {"width": 1440, "height": 900}, 1)
print("DONE")
