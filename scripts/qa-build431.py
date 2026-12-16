#!/usr/bin/env python3
# Rendered QA for Build -431 (unified audience-data section).
# Drives the real app in Chromium at 390px against the local
# dev server: Maya (Instagram connected, cities verified,
# demographics measured) sees the Connect side with the
# measured lines and a Report side of two grey cards with no
# upload ask; Emma (nothing) sees the gate states on Connect
# and the normal screenshot panels on Report. Content
# assertions are READ from the rendered page, plus the house
# broken-image sweep and a phone-width overflow check.
# Screenshots land in docs/qa-431/.
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8952"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs", "qa-431")
os.makedirs(OUT, exist_ok=True)
PW = "AudProof!431"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:200]) if (extra and not cond) else ""))

def broken_imgs(page):
    return page.evaluate("""() => [...document.images]
      .filter(i => !(i.complete && i.naturalWidth > 0))
      .map(i => i.getAttribute('src'))""")

def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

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
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    r = page.evaluate("""async (email) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'AudProof!431' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    dismiss_popups(page)

def go_profile(page):
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("#aud-data431", timeout=15000)
    page.wait_for_timeout(800)

def shot(page, name):
    el = page.locator("#aud-data431")
    el.scroll_into_view_if_needed()
    page.wait_for_timeout(400)
    el.screenshot(path=os.path.join(OUT, name + ".png"))
    bad = broken_imgs(page)
    check(name + ": no broken images", len(bad) == 0, bad)
    check(name + ": no horizontal overflow at 390px", overflow(page) <= 1, overflow(page))

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")

    # ---- Maya: connected + measured -------------------------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3)
    page = ctx.new_page()
    login(page, "maya431@proof.test")
    go_profile(page)
    page.wait_for_function(
        "() => { const h = document.querySelector('#aud431-rows'); return h && h.innerText.includes('Instagram'); }",
        timeout=15000)
    sec = page.inner_text("#aud-data431")
    check("maya section: heading + both toggle labels visible",
          "Your audience data" in sec and "Connect my accounts" in sec and "Report it myself" in sec, sec[:200])
    check("maya connect: Instagram row Connected with sync buttons",
          "Connected" in sec and "Sync now" in sec and "Disconnect" in sec, sec[:300])
    check("maya connect: rows ordered Instagram, Facebook, TikTok",
          sec.index("Instagram") < sec.index("Facebook") < sec.index("TikTok"), sec[:300])
    check("maya connect: cities outcome line names the verified market",
          "Verified from Instagram in Virginia Beach" in sec, sec[:400])
    check("maya connect: age and gender measured line with the update date",
          "Age and gender: measured from your Instagram, updated" in sec, sec[:400])
    check("maya connect: TikTok (not connected) carries its honest gate copy",
          "TikTok connect is being prepared" in sec, sec[:400])
    shot(page, "maya-connect-390")
    page.locator("#aud-data431 .ws-tab", has_text="Report it myself").click()
    page.wait_for_timeout(800)
    sec = page.inner_text("#aud-data431")
    grey = page.evaluate("() => document.querySelectorAll('#aud-data431 .aud431-greyed').length")
    check("maya report: both cards greyed", grey == 2, grey)
    check("maya report: greyed cards carry the measured notes",
          sec.count("Already measured from your") >= 2 and "no screenshot is needed" in sec, sec[:400])
    check("maya report: greyed demographics card shows the measured summary",
          "Ages 25-34 are the biggest group" in sec and "65%" in sec, sec[:400])
    check("maya report: no upload ask anywhere in the section",
          "Upload a screenshot" not in sec, sec[:400])
    op = page.evaluate("() => getComputedStyle(document.querySelector('#aud-data431 .aud431-greyed')).opacity")
    check("maya report: grey card computed opacity is .55", op == "0.55", op)
    shot(page, "maya-report-390")
    ctx.close()

    # ---- Emma: nothing connected or measured -----------------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3)
    page = ctx.new_page()
    login(page, "emma431@proof.test")
    go_profile(page)
    page.wait_for_function(
        "() => { const h = document.querySelector('#aud431-rows'); return h && h.innerText.includes('Instagram'); }",
        timeout=15000)
    sec = page.inner_text("#aud-data431")
    check("emma connect: Instagram available with a Connect button",
          "Not connected" in sec and "Connect Instagram" in sec, sec[:300])
    check("emma connect: Facebook gate word and TikTok gate word are honest",
          "In review with Meta" in sec and "Being prepared" in sec, sec[:400])
    shot(page, "emma-connect-390")
    page.locator("#aud-data431 .ws-tab", has_text="Report it myself").click()
    page.wait_for_timeout(800)
    sec = page.inner_text("#aud-data431")
    check("emma report: both screenshot panels render normally with upload buttons",
          sec.count("Upload a screenshot") == 2
          and "Show businesses where your followers live" in sec
          and "Show businesses who your followers are" in sec, sec[:400])
    check("emma report: nothing greyed", page.evaluate("() => document.querySelectorAll('#aud-data431 .aud431-greyed').length") == 0)
    shot(page, "emma-report-390")
    ctx.close()
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\nqa-build431: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("FAILURES:", " | ".join(r[0] for r in failed))
    sys.exit(1)
