#!/usr/bin/env python3
"""Refresh the Jeff review renders made stale by the anti-clutter pass
(commit 77247626). Same specs as render-jeff-review-434.py: phone 390 CSS px
at 3x (1170 wide), desktop 1440 wide, full page. Text assertion per capture
so a stale or wrong-state capture fails loudly.

Usage:
  render-jeff-review-434-refresh.py tools        (toolsections seed on :9250)
  render-jeff-review-434-refresh.py creatortools (creatortools seed on :9250)
"""
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9250"
PW = "GeoProof!434"
OUT = "/home/hatch/workspace/signl-app-build434/docs/jeff-review-434"
MODE = sys.argv[1] if len(sys.argv) > 1 else "tools"
fails = []

def login(page, email):
    page.goto(BASE + "/?cb=refresh1", wait_until="domcontentloaded")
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
    bad = False
    for e in (expect or []):
        if e not in txt:
            fails.append(f"{folder}/{name}: missing '{e}'")
            print("FAIL", folder, name, "missing:", e, flush=True)
            bad = True
    for f in (forbid or []):
        if f in txt:
            fails.append(f"{folder}/{name}: forbidden '{f}' present")
            print("FAIL", folder, name, "forbidden:", f, flush=True)
            bad = True
    if bad:
        return
    page.screenshot(path=f"{OUT}/{folder}/{name}.png", full_page=True)
    print("RENDER", folder, name, flush=True)

def run_pass(pw, folder, viewport, dsf):
    b = pw.chromium.launch(channel="chromium")
    ctx = b.new_context(viewport=viewport, is_mobile=(folder == "phone"), has_touch=(folder == "phone"), device_scale_factor=dsf, service_workers="block")
    page = ctx.new_page()
    if MODE == "tools":
        # creator: home (winners card now links to the full check) + the
        # three trimmed round-2 resources (placeholder cards removed)
        login(page, "res@b434.dev")
        page.evaluate("() => go('dashboard','CreatorTools')")
        page.wait_for_timeout(1800)
        page.evaluate("() => ctGoView434('home')")
        shoot(page, folder, "creator-home", expect=["Creator Tools"])
        page.evaluate("() => ctGoView434('res2-records')")
        shoot(page, folder, "creator-res2-records", expect=["United Kingdom"],
              forbid=["being checked against the Canada Revenue Agency"])
        page.evaluate("() => ctGoView434('res2-recovery')")
        shoot(page, folder, "creator-res2-recovery", expect=["Instagram"],
              forbid=["being checked against those platforms' own help pages"])
        page.evaluate("() => ctGoView434('res2-strikes')")
        shoot(page, folder, "creator-res2-strikes",
              forbid=["being checked against TikTok's own pages"])
        # business with data: check wording fix + resources index (cut
        # 'search' page no longer listed)
        login(page, "bizdata@b434.dev")
        page.evaluate("() => go('dashboard','BusinessTools')")
        page.wait_for_timeout(2000)
        page.evaluate("() => btGo434('check')")
        shoot(page, folder, "bizdata-check", expect=["Answers naming you"],
              forbid=["Answers naming a creator"])
        page.evaluate("() => btGo434('resources')")
        shoot(page, folder, "bizdata-resources", expect=["Getting found on Google"],
              forbid=["How local search and reviews work"])
        # business empty state: same resources index change
        login(page, "biznone@b434.dev")
        page.evaluate("() => go('dashboard','BusinessTools')")
        page.wait_for_timeout(2000)
        page.evaluate("() => btGo434('resources')")
        shoot(page, folder, "biznone-resources", expect=["Getting found on Google"],
              forbid=["How local search and reviews work"])
    else:
        # creator with audit data: check page now carries the merged
        # 'On Google, search by search' section from the cut picked page
        login(page, "a-ct@b434.dev")
        page.evaluate("() => go('dashboard','CreatorTools')")
        page.wait_for_timeout(1800)
        page.evaluate("() => ctGoView434('check')")
        shoot(page, folder, "creator-check",
              expect=["On Google, search by search", "Raleigh lifestyle creator for hire"])
    b.close()

with sync_playwright() as pw:
    run_pass(pw, "phone", {"width": 390, "height": 844}, 3)
    run_pass(pw, "desktop", {"width": 1440, "height": 900}, 1)
print("FAILS:", len(fails))
for f in fails: print(" -", f)
print("DONE")
