#!/usr/bin/env python3
"""Re-capture the Jeff review renders affected by post-render fixes, with a
text assertion per capture so a stale or wrong-state capture fails loudly."""
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9250"
PW = "GeoProof!434"
OUT = "/home/hatch/workspace/signl-app-build434/docs/jeff-review-434"
fails = []

def login(page, email):
    page.goto(BASE + "/?cb=fix1", wait_until="domcontentloaded")
    page.wait_for_timeout(900)
    page.evaluate("""async (cred) => { await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(cred)}); }""",
                  {"email": email, "password": PW})
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(1800)
    page.evaluate("() => { if (document.getElementById('ob342-welcome') && window.ob342WelcomeClose) ob342WelcomeClose(false); }")
    page.wait_for_timeout(300)

def shoot(page, folder, name, expect=None, forbid=None):
    page.wait_for_timeout(500)
    txt = page.evaluate("() => document.body.innerText")
    if expect and expect not in txt:
        fails.append(f"{folder}/{name}: missing '{expect}'")
        print("FAIL", folder, name, "missing:", expect, flush=True)
        return
    if forbid and forbid in txt:
        fails.append(f"{folder}/{name}: forbidden '{forbid}' present")
        print("FAIL", folder, name, "forbidden:", forbid, flush=True)
        return
    page.screenshot(path=f"{OUT}/{folder}/{name}.png", full_page=True)
    print("RENDER", folder, name, flush=True)

def run_pass(pw, folder, viewport, dsf):
    b = pw.chromium.launch(channel="chromium")
    ctx = b.new_context(viewport=viewport, is_mobile=(folder == "phone"), has_touch=(folder == "phone"), device_scale_factor=dsf, service_workers="block")
    page = ctx.new_page()
    # creator label + niche fixes
    login(page, "res@b434.dev")
    page.evaluate("() => go('dashboard','CreatorTools')")
    page.wait_for_timeout(1800)
    page.evaluate("() => ctGoView434('check')")
    shoot(page, folder, "creator-check", expect="No check yet", forbid="Run it again")
    page.evaluate("() => ctGoView434('checkup')")
    shoot(page, folder, "creator-checkup", expect="Nothing to check yet", forbid="Run it again")
    page.evaluate("() => ctGoView434('picked')")
    shoot(page, folder, "creator-picked", expect="Nothing here yet", forbid="Run it again")
    page.evaluate("() => { state.ctPlay434 = 0; ctGoView434('play'); }")
    shoot(page, folder, "creator-play1", expect="creators in", forbid="creators creators")
    # business alert-card + snapshot fixes
    login(page, "bizdata@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    page.evaluate("() => btGo434('res2-w9')")
    shoot(page, folder, "bizdata-res2-w9", expect="Is the creator a US citizen")
    page.evaluate("() => btGo434('res2-sponsor')")
    shoot(page, folder, "bizdata-res2-sponsor", expect="Your break-even line")
    page.evaluate("() => btGo434('res2-landscape2')")
    shoot(page, folder, "bizdata-res2-landscape2", expect="under every kind they post about")
    # biznone full set (stale-capture suspicion + run-label fix)
    login(page, "biznone@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    page.evaluate("() => btGo434('home')")
    shoot(page, folder, "biznone-home", expect="Grouped by job", forbid="starts from your own check")
    page.evaluate("() => btGo434('check')")
    shoot(page, folder, "biznone-check", expect="No check yet", forbid="Run it again")
    page.evaluate("() => btGo434('landscape')")
    shoot(page, folder, "biznone-landscape", expect="Local creators near you")
    page.evaluate("() => btGo434('after')")
    shoot(page, folder, "biznone-after", expect="After your campaign")
    page.evaluate("() => btGo434('resources')")
    shoot(page, folder, "biznone-resources", expect="Getting found on Google")
    page.evaluate("() => btGo434('res2-landscape2')")
    shoot(page, folder, "biznone-res2-landscape2", expect="Your market, quarter by quarter")
    page.evaluate("() => btGo434('res2-winners')")
    shoot(page, folder, "biznone-res2-winners", expect="two comparable checks")
    # bizfrag set
    login(page, "bizfrag@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    page.evaluate("() => btGo434('home')")
    shoot(page, folder, "bizfrag-home", expect="Grouped by job")
    page.evaluate("() => btGo434('check')")
    shoot(page, folder, "bizfrag-check", expect="About this run")
    b.close()

with sync_playwright() as pw:
    run_pass(pw, "phone", {"width": 390, "height": 844}, 3)
    run_pass(pw, "desktop", {"width": 1440, "height": 900}, 1)
print("FAILS:", len(fails))
for f in fails: print(" -", f)
print("DONE")
