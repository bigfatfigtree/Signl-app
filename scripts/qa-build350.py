#!/usr/bin/env python3
# Rendered QA for Build -350 (audience demographics lane).
# Drives the real app in Chromium against the local dev server:
# Emma's empty panel, Maya's pending confirm card landed live
# (25-34 corrected 41.2 to 40), the business profile strip
# (minimal + expanded), the no-demographics profile (no card),
# the creator peek at phone width, and the campaign report.
# Every surface gets content assertions, a broken-image sweep
# (house rule: every <img> complete && naturalWidth > 0) and a
# phone-width overflow check. Screenshots land in
# ~/workspace/build-demographics-bridge-2026-12-12/qa/.
import sys, os, time
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8951"
OUT = os.path.expanduser("~/workspace/build-demographics-bridge-2026-12-12/qa")
os.makedirs(OUT, exist_ok=True)
PW = "AudProof!327"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:200]) if (extra and not cond) else ""))

def broken_imgs(page):
    return page.evaluate("""() => [...document.images]
      .filter(i => !(i.complete && i.naturalWidth > 0))
      .map(i => i.getAttribute('src'))""")

def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + ".png"), full_page=True)
    bad = broken_imgs(page)
    check(name + ": no broken images", len(bad) == 0, bad)

def report_shot(page, name):
    # The report page builds absolute asset URLs from the
    # request host with an https scheme (correct in production,
    # where the host is genuinely https). The local rig serves
    # plain http, so an https://127.0.0.1 image can never load
    # here; for those, verify the same asset over http instead
    # of waiving the broken-image rule.
    import urllib.request
    page.screenshot(path=os.path.join(OUT, name + ".png"), full_page=True)
    real = []
    for src in broken_imgs(page):
        if src.startswith("https://127.0.0.1:8951/"):
            try:
                with urllib.request.urlopen(
                        "http://127.0.0.1:8951/" + src.split("/", 3)[3],
                        timeout=5) as r:
                    if r.status == 200:
                        continue
            except Exception:
                pass
        real.append(src)
    check(name + ": no broken images", len(real) == 0, real)

def dismiss_popups(page):
    for label in ["Got it", "Close", "Skip", "Not now", "Dismiss"]:
        try:
            btn = page.get_by_role("button", name=label).first
            if btn.is_visible(timeout=400):
                btn.click()
                page.wait_for_timeout(300)
        except Exception:
            pass

def login(page, email):
    # The -328 driver's route: sign in through the API, then
    # reload into the signed-in app (the form flow is brittle
    # under automation; the session cookie is what matters).
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    r = page.evaluate("""async (email) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'AudProof!327' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    dismiss_popups(page)

def go_profile(page):
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector(".dem-shot-panel", timeout=15000)
    page.wait_for_timeout(600)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")

    # ---- Emma: the empty state --------------------------------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    login(page, "emma@proof.test")
    go_profile(page)
    panel = page.inner_text(".dem-shot-panel")
    check("emma panel: empty state invites the upload",
          "Show businesses who your followers are" in panel
          and "open Insights, then Audience" in panel
          and "Upload a screenshot" in panel, panel[:200])
    shot(page, "creator-demographics-empty-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "creator-demographics-empty-390")
    check("emma 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---- Maya: pending confirm card, landed live ---------------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    login(page, "maya@proof.test")
    go_profile(page)
    panel = page.inner_text(".dem-shot-panel")
    check("maya panel: pending confirm card with the read",
          "We read your audience screenshot" in panel
          and "they count only when you confirm" in panel, panel[:200])
    check("maya panel: band inputs prefilled from the read",
          page.input_value("#dem-band-2") == "41.2", page.input_value("#dem-band-2"))
    check("maya panel: the windows-not-numbers line is present",
          "We read your busiest times as windows, not numbers" in panel)
    shot(page, "creator-demographics-confirm-desktop")
    page.fill("#dem-band-2", "40")
    page.locator(".dem-shot-panel").get_by_role("button", name="These numbers count").click()
    page.wait_for_function(
        "() => document.querySelector('.dem-shot-panel').innerText.includes('From your audience screenshot, confirmed')",
        timeout=15000)
    panel = page.inner_text(".dem-shot-panel")
    check("maya panel: landed state shows the corrected headline band",
          "Ages 25-34, the biggest group" in panel and "40%" in panel
          and "68% women" in panel, panel[:200])
    shot(page, "creator-demographics-landed-desktop")

    # Maya at phone width + the peek (what businesses see).
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "creator-demographics-landed-390")
    check("maya 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.locator("label.tgl-row", has_text="See how businesses view you").click()
    page.wait_for_function(
        "() => { const p = document.querySelector('#profile-peek'); return p && p.innerText.includes('Who their followers are'); }",
        timeout=15000)
    peek = page.inner_text("#profile-peek")
    check("peek: the strip rides the business view of her card",
          "40%" in peek and "68%" in peek and "32% men" in peek and "Tue-Thu" in peek
          and "From their Instagram audience" in peek, peek[:300])
    page.locator("#profile-peek").screenshot(
        path=os.path.join(OUT, "creator-peek-demographics-390.png"))
    check("peek 390: no broken images", len(broken_imgs(page)) == 0, broken_imgs(page))
    ctx.close()

    # ---- Business: the profile strip, minimal + expanded -------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    login(page, "owner@proof.test")
    page.evaluate("go('dashboard','Discover')")
    page.wait_for_function(
        "() => (state.discover || []).some((x) => x.userId === 'creator-proof')",
        timeout=20000)
    page.evaluate("openCreatorProfile('creator-proof')")
    page.wait_for_function(
        "() => document.body.innerText.includes('Who their followers are')", timeout=20000)
    page.wait_for_timeout(600)
    body = page.inner_text("body")
    check("business profile: minimal strip stats (band, gender, peak)",
          "40%" in body and "68%" in body and "32% men" in body and "Tue-Thu" in body, body[:200])
    check("business profile: source + rough-guide lines ride the strip",
          "From their Instagram audience" in body
          and "treat it as a guide, not a measurement" in body)
    check("business profile: full band list starts folded away",
          page.evaluate("() => { const m = document.querySelector('.demo350-more'); return !!m && m.offsetParent === null; }"))
    shot(page, "business-profile-demographics-desktop")
    page.get_by_role("button", name="See the full breakdown").first.click()
    page.wait_for_timeout(400)
    check("business profile: one tap down shows every band",
          page.evaluate("() => { const m = document.querySelector('.demo350-more'); return !!m && m.offsetParent !== null && m.innerText.includes('Ages 13-17') && m.innerText.includes('Ages 65+'); }"))
    shot(page, "business-profile-demographics-expanded-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.evaluate("openCreatorProfile('creator-proof')")
    page.wait_for_function(
        "() => document.body.innerText.includes('Who their followers are')", timeout=20000)
    page.wait_for_timeout(500)
    shot(page, "business-profile-demographics-390")
    check("business profile 390: no horizontal overflow", overflow(page) <= 1, overflow(page))

    # Emma's profile for the same business: no card, no gap talk.
    page.wait_for_function(
        "() => (state.discover || []).some((x) => x.userId === 'creator-proof2')",
        timeout=20000)
    page.evaluate("openCreatorProfile('creator-proof2')")
    page.wait_for_function(
        "() => document.body.innerText.includes('Book Emma')", timeout=20000)
    page.wait_for_timeout(500)
    check("no-demographics profile: no strip card renders at all",
          page.evaluate("() => !document.querySelector('.demo350-card')"))
    shot(page, "business-profile-nodemographics-390")
    ctx.close()

    # ---- Campaign report: the full strip ------------------------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    # Production rewrites /report/<token> to the api function
    # (netlify.toml, seg "reportpage"); the dev server has no
    # /report mirror, so the local drive uses the function path
    # directly, which the router accepts identically.
    page.goto(BASE + "/api/reportpage/qa350reporttoken", wait_until="domcontentloaded")
    page.wait_for_function(
        "() => document.body.innerText.includes('Who follows Maya')", timeout=20000)
    body = page.inner_text("body")
    check("report: full strip with every band, gender, window, source line",
          "Ages 25-34" in body and "40%" in body and "68% women" in body
          and "Tue-Thu" in body and "From their Instagram audience" in body
          and "Ages 65+" in body, body[:200])
    report_shot(page, "campaign-report-demographics-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    report_shot(page, "campaign-report-demographics-390")
    check("report 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\nqa-build350: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("FAILURES:", " | ".join(r[0] for r in failed))
    sys.exit(1)
