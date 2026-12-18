#!/usr/bin/env python3
# Independent rendered QA for Build -434 Tools package:
# Business Tools, Roster Tools, Street Team Tools, and the
# Creator Tools resources. Drives the real app in Chromium
# against the local dev server seeded by
# scripts/qa-build434-toolsections-seed.mjs (port 9250).
# Screenshots land in docs/qa-434-toolsections/.
import sys, os, re
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9250"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "qa-434-toolsections")
os.makedirs(OUT, exist_ok=True)
PW = "GeoProof!434"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if (extra and not cond) else ""))

def broken_imgs(page):
    return page.evaluate("""() => [...document.images]
      .filter(i => !(i.complete && i.naturalWidth > 0))
      .map(i => i.getAttribute('src'))""")

def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

def page_health(page, label):
    bi = broken_imgs(page)
    check(f"{label}: no broken images", bi == [], bi)
    ov = overflow(page)
    check(f"{label}: no horizontal overflow at 390px", ov <= 0, ov)

def dismiss_popups(page):
    for label in ["Got it", "Close", "Skip", "Not now", "Dismiss"]:
        try:
            btn = page.get_by_role("button", name=label).first
            if btn.is_visible(timeout=400):
                btn.click(); page.wait_for_timeout(300)
        except Exception:
            pass

def login(page, email):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    r = page.evaluate("""async (email) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'GeoProof!434' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    dismiss_popups(page)

def shot(page, name):
    p = os.path.join(OUT, name)
    page.screenshot(path=p, full_page=True)
    print("SHOT", p)
    return p

def body_text(page, elid):
    return page.evaluate("""(id) => { const e = document.getElementById(id); return e ? e.innerText : ''; }""", elid)

def scan_copy(page, elid, label):
    t = body_text(page, elid)
    banned = re.findall(r"\b(Momentum|Charter|Bench|Sig)\b", t)
    check(f"{label}: no insider words in section", banned == [], banned)
    check(f"{label}: no em dash in section", "\u2014" not in t, [ln for ln in t.split("\n") if "\u2014" in ln][:3])
    return t

def click_text(page, selector, text):
    return page.evaluate("""([sel, txt]) => {
      const els = [...document.querySelectorAll(sel)];
      const el = els.find(e => e.textContent.includes(txt) && e.offsetParent !== null) || els.find(e => e.textContent.includes(txt));
      if (!el) return false; el.click(); return true;
    }""", [selector, text])

def wait_for(page, fn, timeout=9000):
    page.wait_for_function(fn, timeout=timeout)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()

    # ============ BUSINESS WITH DATA ============
    login(page, "bizdata@b434.dev")
    wait_for(page, "() => !!document.getElementById('bt-entry-slot') && document.getElementById('bt-entry-slot').innerText.includes('AI answers naming you')")
    t = body_text(page, "bt-entry-slot")
    check("biz home entry: shows 7 of 9", "7 of 9" in t, t[:200])
    shot(page, "01-biz-home-entry.png")
    page_health(page, "biz home")
    assert click_text(page, "#bt-entry-slot button", "Open Business Tools"), "entry button"
    page.wait_for_timeout(1500)
    t = scan_copy(page, "bt-body", "biz tools home")
    check("biz home: next-move band names the fix", "Put words on your home page" in t)
    check("biz home: visibility 7 of 9", "7 of 9" in t)
    check("biz home: basics 2 of 4", "2 of 4" in t)
    check("biz home: landscape figures", "434,181" in t and "Verified" in t)
    check("biz home: readiness 4 of 5", "4 of 5" in t, t[:600])
    shot(page, "02-biz-tools-home.png")
    page_health(page, "biz tools home")

    assert click_text(page, "#bt-body button", "See the full check"), "to check view"
    page.wait_for_timeout(700)
    t = scan_copy(page, "bt-body", "biz check")
    check("biz check: winner with real count", "Marisol Vega" in t and "4 of 9" in t)
    check("biz check: google 3 of 4", "3 of 4" in t)
    check("biz check: control note prints", "your own name finds you first" in t)
    shot(page, "03-biz-check.png")
    page_health(page, "biz check")

    page.evaluate("() => btGo434('checkup')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz checkup")
    check("biz checkup: four basics", all(x in t for x in ["Your own name", "Your website", "Reviews and directories", "Your category"]))
    check("biz checkup: evidence note prints", "one big photo" in t)
    check("biz checkup: GBP honesty note", "takes days, not minutes" in t)
    shot(page, "04-biz-checkup.png")
    page_health(page, "biz checkup")

    page.evaluate("() => btGo434('landscape')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz landscape")
    check("biz landscape: 30 found / 7 verified", "30" in t and "7" in t and "434,181" in t)
    shot(page, "05-biz-landscape.png")

    page.evaluate("() => btGo434('ready')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz ready")
    check("biz ready: offer pre-picked paid", "Paid booking" in t)
    film_val = page.evaluate("() => { const e = document.getElementById('bt-ready-filming'); return e ? e.value : ''; }")
    check("biz ready: filming prefilled", "sourdough pull" in film_val, film_val)
    shot(page, "06-biz-ready.png")
    # toggle the day ack on and save
    page.evaluate("() => { const b = [...document.querySelectorAll('#bt-body .ct434-tick')]; if (b[1]) b[1].click(); }")
    page.wait_for_timeout(400)
    assert click_text(page, "#bt-body button", "Save my answers")
    page.wait_for_timeout(900)
    t = body_text(page, "bt-body")
    check("biz ready: after save shows 5 of 5", "5 of 5" in t, t[:400])
    page_health(page, "biz ready")

    page.evaluate("() => btGo434('rates')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz rates")
    check("biz rates: published figures named", "Collabstr 2026" in t and "$212" in t)
    check("biz rates: adders present", "25 to 100 percent" in t and "30 to 50 percent" in t)
    shot(page, "07-biz-rates.png")

    page.evaluate("() => btGoPlay434(0)"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz play 1")
    check("biz play 1: built on her winner", "Marisol Vega" in t and "4 of 9" in t)
    shot(page, "08-biz-play1.png")
    page.evaluate("() => btGoPlay434(1)"); page.wait_for_timeout(500)
    t = body_text(page, "bt-body")
    check("biz play 2: comp vs paid honest", "A comped visit costs you the cost of the visit" in t)
    page.evaluate("() => btGoPlay434(2)"); page.wait_for_timeout(500)
    t = body_text(page, "bt-body")
    check("biz play 3: day 75 step", "Day 75" in t)

    page.evaluate("() => btGo434('brief')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz brief")
    visit_val = page.evaluate("() => { const e = document.getElementById('bt-brief-visit'); return e ? e.value : ''; }")
    film_val2 = page.evaluate("() => { const e = document.getElementById('bt-brief-filming'); return e ? e.value : ''; }")
    check("biz brief: saved brief prefills the form", "Brunch for two" in visit_val and "sourdough pull" in film_val2, visit_val + " | " + film_val2)
    check("biz brief: start campaign button present", "Start the campaign" in t)
    shot(page, "09-biz-brief.png")
    page_health(page, "biz brief")

    page.evaluate("() => btGo434('terms')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz terms")
    check("biz terms: founding plans on the page", "$199" in t and "$699" in t and "97 percent" in t)
    shot(page, "10-biz-terms.png")

    page.evaluate("() => btGo434('after')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz after")
    check("biz after: last campaign shows", "Bakery visit" in t and "Roster Foodie" in t)
    check("biz after: license end date shows", "Mar 3, 2027" in t or "March 3, 2027" in t, t[:500])
    shot(page, "11-biz-after.png")
    page_health(page, "biz after")

    page.evaluate("() => btGo434('resources')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz resources")
    check("biz resources: cut search page absent (anti-clutter cut, Jeff 2026-12-17)", "How local search and reviews work" not in t)
    check("biz resources: grouped doors present", "Your Google profile, field by field" in t and "Review targets for 2026" in t)
    shot(page, "12-biz-resources.png")

    page.evaluate("() => btGo434('reviews')"); page.wait_for_timeout(600)
    t = scan_copy(page, "bt-body", "biz reviews")
    check("biz reviews: five starters", all(x in t for x in ["The happy one", "The specific one", "The short one", "The unhappy one", "The unfair one"]))
    check("biz reviews: fake review route", "report it inside your Google Business Profile" in t)
    shot(page, "13-biz-reviews.png")
    page_health(page, "biz reviews")

    # ============ BUSINESS NO AUDIT (live market) ============
    login(page, "biznone@b434.dev")
    page.wait_for_timeout(1500)
    has_slot = page.evaluate("() => !!document.getElementById('bt-entry-slot')")
    check("biznone live home: entry slot exists", has_slot)
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(1500)
    t = scan_copy(page, "bt-body", "biznone home")
    check("biznone: run offer band, no invented results", "Run my free check" in t and "of 9" not in t.replace("Run my free check", ""), t[:400])
    shot(page, "14-biznone-home.png")
    page.evaluate("() => btGo434('check')"); page.wait_for_timeout(500)
    t = body_text(page, "bt-body")
    check("biznone check: honest no-check state", "No check yet" in t)
    page.evaluate("() => btGo434('after')"); page.wait_for_timeout(500)
    t = body_text(page, "bt-body")
    check("biznone after: honest empty state", "Nothing here yet" in t)
    # run the check for real (stub mail): proves the run wiring
    page.evaluate("() => btGo434('home')"); page.wait_for_timeout(400)
    assert click_text(page, "#bt-body button", "Run my free check"), "run button"
    page.wait_for_timeout(2500)
    t = body_text(page, "bt-body")
    check("biznone: after run, building state shows", "check is running" in t.lower(), t[:300])
    shot(page, "15-biznone-building.png")
    page_health(page, "biznone building")

    # ============ BUSINESS FRAGMENT ONLY ============
    login(page, "bizfrag@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(1500)
    t = scan_copy(page, "bt-body", "bizfrag home")
    check("bizfrag: saved-check state, no breakdown claimed", "predates the in-dashboard breakdown" in t)
    page.evaluate("() => btGo434('check')"); page.wait_for_timeout(600)
    t = body_text(page, "bt-body")
    check("bizfrag check: fragment renders", "Frag report fragment" in t)
    shot(page, "16-bizfrag-check.png")
    page_health(page, "bizfrag check")

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\n==== {len(results) - len(fails)}/{len(results)} checks passed ====")
if fails:
    print("FAILURES:")
    for f in fails: print(" -", f)
    sys.exit(1)
