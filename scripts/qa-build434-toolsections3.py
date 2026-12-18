#!/usr/bin/env python3
"""Build -434 Tools round 2 rendered QA (Playwright, 390px).
Covers: the grouped Resources restructure (door on home, grouped index,
resource one tap from its group), all round-2 views for the four audiences,
and the round-2 data views (winner patterns, market snapshot, onboarding).
Run after the round-2 seed + dev server on :9250 (same seed as parts 1-2)."""
import sys
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9250"
PW = "GeoProof!434"
OUT = "/home/hatch/workspace/signl-app-build434/docs/qa-434-toolsections"
fails, total = [], [0]

def check(name, cond, extra=""):
    total[0] += 1
    if cond:
        print("PASS", name)
    else:
        fails.append(name)
        print("FAIL", name, "::", str(extra)[:300])

INSIDER = ["Momentum", "Charter", "Bench", "Sig ", "Local List"]

def scan(page, root_id, label):
    t = page.evaluate("""(id) => { const e = document.getElementById(id); return e ? e.innerText : ''; }""", root_id)
    for w in INSIDER:
        check(f"{label}: no insider word '{w.strip()}'", w not in t)
    check(f"{label}: no em dash", "—" not in t)
    return t

def hygiene(page, label):
    bad = page.evaluate("""() => Array.from(document.images).filter(i => !(i.complete && i.naturalWidth > 0)).length""")
    check(f"{label}: no broken images", bad == 0, bad)
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check(f"{label}: no horizontal overflow at 390px", not ov)

def shot(page, name):
    page.wait_for_timeout(350)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=True)
    print("SHOT", name)

def dismiss_welcome(page):
    # The app's own first-run welcome overlay (Build -342) can appear over a
    # fresh account. Close it through its own close path, like the X button.
    page.evaluate("() => { if (document.getElementById('ob342-welcome') && window.ob342WelcomeClose) ob342WelcomeClose(false); }")
    page.wait_for_timeout(300)

def login(page, email):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(900)
    page.evaluate("""async (cred) => { await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(cred)}); }""",
                  {"email": email, "password": PW})
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(1800)
    dismiss_welcome(page)

with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chromium")
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    page = ctx.new_page()

    # ============ CREATOR: restructure + round 2 ============
    login(page, "res@b434.dev")
    page.evaluate("() => go('dashboard','CreatorTools')")
    page.wait_for_timeout(1800)
    t = page.evaluate("() => document.getElementById('ct-body').innerText")
    check("creator home: resources door present", "The paperwork, handled" in t)
    check("creator home: NO resource list (no tax dates row)", "Tax dates in your country" not in t and "A booking agreement in plain words" not in t)
    page.evaluate("() => ctGoView434('resources')")
    page.wait_for_timeout(600)
    t = scan(page, "ct-body", "creator resources index")
    for g in ["Getting booked", "Staying safe", "Posting well", "Money", "Taxes and records"]:
        check(f"creator index: group '{g}'", g in t)
    shot(page, "50-creator-resources-index")
    hygiene(page, "creator resources index")
    dismiss_welcome(page)
    # two-tap proof: index row click -> tax calendar
    page.get_by_text("Tax dates in your country").first.click()
    page.wait_for_timeout(700)
    t = scan(page, "ct-body", "creator taxpack")
    check("taxpack: UK 5 October", "5 October" in t)
    check("taxpack: Canada CAD 30,000", "30,000" in t and "June 15" in t)
    check("taxpack: Australia AUD 75,000", "75,000" in t)
    check("taxpack: South Africa IRP6", "IRP6" in t and "31 August" in t)
    check("taxpack: MTD 6 April 2026", "6 April 2026" in t)
    shot(page, "51-res2-taxpack")
    hygiene(page, "creator taxpack")
    views = [
        ("res2-music", ["Content ID claim", "Commercial Music Library", "Sound Collection"], "52-res2-music"),
        ("res2-takedown", ["penalty of perjury", "10 to 14 business days", "six things"], "53-res2-takedown"),
        ("res2-records", ["5 years", "January 2029", "30-minute"], "54-res2-records"),
        ("res2-recovery", ["instagram.com/hacked", "security@mail.instagram.com", "running a scam"], "55-res2-recovery"),
        ("res2-strikes", ["Strike 1", "Account Status", "no official Instagram support phone number"], "56-res2-strikes"),
        ("res2-payments", ["Wise", "Payoneer", "0.33 percent"], "57-res2-payments"),
        ("res2-w8", ["30 percent", "third calendar year", "where they are performed"], "58-res2-w8"),
        ("res2-pension", ["Solo 401(k)", "24,500", "not financial advice"], "59-res2-pension"),
        ("res2-insurance", ["Public liability", "£5 million", "certificate of insurance"], "60-res2-insurance"),
        ("res2-posting", ["Sprout Social", "Hootsuite", "Buffer", "two-week test"], "61-res2-posting"),
        ("res2-captions", ["Digiday", "Verizon", "85 percent"], "62-res2-captions"),
        ("res2-retention", ["retention curve", "could not be traced"], "63-res2-retention"),
    ]
    for view, needles, shotname in views:
        page.evaluate(f"() => ctGoView434('{view}')")
        page.wait_for_timeout(500)
        t = scan(page, "ct-body", f"creator {view}")
        for n in needles:
            check(f"creator {view}: shows '{n}'", n.lower() in t.lower(), t[:200])
        shot(page, shotname)
        hygiene(page, f"creator {view}")
    # release form builds with the parent line
    page.evaluate("() => ctGoView434('res2-release')")
    page.wait_for_timeout(500)
    page.fill("#ctr2-rel-person", "Sam Guest")
    page.fill("#ctr2-rel-shoot", "Brunch filming at Hero Bakery")
    page.get_by_role("button", name="Build the release").click()
    page.wait_for_timeout(600)
    t = page.evaluate("() => document.getElementById('ct-body').innerText")
    check("release: doc names the person", "Sam Guest" in t)
    check("release: parent or guardian line", "parent or guardian" in t)
    shot(page, "64-res2-release")

    # ============ BUSINESS: restructure + round 2 ============
    login(page, "bizdata@b434.dev")
    page.evaluate("() => go('dashboard','BusinessTools')")
    page.wait_for_timeout(2000)
    t = page.evaluate("() => document.getElementById('bt-body').innerText")
    check("biz home: resources door present", "The paperwork, handled" in t)
    check("biz home: NO resource list (no TikTok Shop row)", "TikTok Shop: the real rules" not in t and "Asking for reviews the legal way" not in t)
    page.evaluate("() => btGo434('resources')")
    page.wait_for_timeout(600)
    t = scan(page, "bt-body", "biz resources index")
    for g in ["Getting found on Google", "Reviews", "Creator campaigns", "Your market and your year"]:
        check(f"biz index: group '{g}'", g in t)
    shot(page, "70-biz-resources-index")
    hygiene(page, "biz resources index")
    page.get_by_text("Asking for reviews the legal way").first.click()
    page.wait_for_timeout(700)
    t = scan(page, "bt-body", "biz reviewask")
    check("reviewask: FTC penalty", "$53,088" in t)
    check("reviewask: no gating, no incentive", "no review gating" in t.lower() and "no incentive at all" in t.lower())
    check("reviewask: four scripts", t.count("Copy") >= 4)
    shot(page, "71-res2-reviewask")
    hygiene(page, "biz reviewask")
    bviews = [
        ("res2-gbp", ["#1 of 187", "Stop doing", "expert opinion"], "72-res2-gbp"),
        ("res2-reviewtargets", ["47%", "Twenty reviews is the floor", "89%"], "73-res2-reviewtargets"),
        ("res2-suspension", ["one appeal per decision", "Never create a new profile", "13 million"], "74-res2-suspension"),
        ("res2-rails", ["6.11", "roughly 45 dollars", "Wise Business"], "75-res2-rails"),
        ("res2-tiktokshop", ["6 percent", "wrong against TikTok", "no follower minimum"], "76-res2-tiktokshop"),
    ]
    for view, needles, shotname in bviews:
        page.evaluate(f"() => btGo434('{view}')")
        page.wait_for_timeout(500)
        t = scan(page, "bt-body", f"biz {view}")
        for n in needles:
            check(f"biz {view}: shows '{n}'", n.lower() in t.lower(), t[:200])
        shot(page, shotname)
        hygiene(page, f"biz {view}")
    # W-9 decision tree: No -> person -> outside the US
    page.evaluate("() => btGo434('res2-w9')")
    page.wait_for_timeout(500)
    page.get_by_role("button", name="No", exact=True).click()
    page.wait_for_timeout(400)
    page.get_by_role("button", name="A person").click()
    page.wait_for_timeout(400)
    page.get_by_role("button", name="Entirely outside the US").click()
    page.wait_for_timeout(400)
    t = page.evaluate("() => document.getElementById('bt-body').innerText")
    check("w9 tree: W-8BEN outcome", "W-8BEN" in t)
    check("w9 tree: foreign source, no withholding", "foreign-source" in t and "no 1042-S" in t)
    shot(page, "77-res2-w9")
    # hiring countdown
    page.evaluate("() => btGo434('res2-hiring')")
    page.wait_for_timeout(500)
    page.fill("#bt2-hire-peak", "2027-12-25")
    page.get_by_role("button", name="Build the countdown").click()
    page.wait_for_timeout(600)
    t = page.evaluate("() => document.getElementById('bt-body').innerText")
    check("hiring: countdown built", "Your countdown to December 25, 2027" in t and "Job postings live" in t)
    check("hiring: NRF figures", "265,000" in t and "442,000" in t)
    shot(page, "78-res2-hiring")
    # sponsor break-even
    page.evaluate("() => btGo434('res2-sponsor')")
    page.wait_for_timeout(500)
    page.fill("#bt2-sp-cost", "500")
    page.fill("#bt2-sp-act", "100")
    page.fill("#bt2-sp-sale", "40")
    page.fill("#bt2-sp-margin", "50")
    page.get_by_role("button", name="Do the math").click()
    page.wait_for_timeout(600)
    t = page.evaluate("() => document.getElementById('bt-body').innerText")
    check("sponsor: break-even 30 customers", "30 new customers" in t, t[-400:])
    check("sponsor: honesty line", "no formal method" in t.lower())
    shot(page, "79-res2-sponsor")
    # landscape snapshots + winner patterns (round-2 server data)
    page.evaluate("() => btGo434('res2-landscape2')")
    page.wait_for_timeout(600)
    t = scan(page, "bt-body", "biz landscape2")
    check("landscape2: first snapshot labeled", "first snapshot" in t.lower(), t[:300])
    check("landscape2: creators counted", "Creators in Raleigh" in t)
    shot(page, "80-res2-landscape2")
    hygiene(page, "biz landscape2")
    page.evaluate("() => btGo434('res2-winners')")
    page.wait_for_timeout(600)
    t = scan(page, "bt-body", "biz winners")
    check("winners: Marisol named in 2 of 2", "Marisol Vega" in t and "2 of your 2 checks" in t, t[:300])
    check("winners: 7 total mentions", "7 mentions" in t)
    shot(page, "81-res2-winners")

    # ============ MANAGER: restructure + round 2 ============
    login(page, "mgr@b434.dev")
    page.evaluate("() => go('dashboard','RosterTools')")
    page.wait_for_timeout(2000)
    t = page.evaluate("() => document.getElementById('rt-body').innerText")
    check("mgr home: resources door present", "The paperwork, handled" in t)
    check("mgr home: NO resource list (no client packet row)", "The new client packet" not in t)
    page.evaluate("() => rtGo434('resources')")
    page.wait_for_timeout(600)
    t = scan(page, "rt-body", "mgr resources index")
    for g in ["Signing creators", "Pitching and the week", "Money"]:
        check(f"mgr index: group '{g}'", g in t)
    shot(page, "85-mgr-resources-index")
    hygiene(page, "mgr resources index")
    page.get_by_text("The new client packet").first.click()
    page.wait_for_timeout(700)
    t = scan(page, "rt-body", "mgr onboarding")
    check("onboarding: 0 of 11 at start", "0 of 11" in t, t[:300])
    check("onboarding: stages present", "Before day one" in t and "Day 30" in t)
    shot(page, "86-res2-onboarding")
    page.evaluate("""() => { const b = Array.from(document.querySelectorAll('#rt-body .ct434-tick'))[0]; if (b) b.click(); }""")
    page.wait_for_timeout(800)
    t = page.evaluate("() => document.getElementById('rt-body').innerText")
    check("onboarding: tick saves (1 of 11)", "1 of 11" in t, t[:200])
    mviews = [
        ("res2-invoicing", ["Model A", "vendor setup", "$2,000"], "87-res2-invoicing"),
        ("res2-weekly", ["seven stages", "Monday", "every 6 months"], "88-res2-weekly"),
        ("res2-terms", ["15 to 20 percent", "sunset", "walk-away"], "89-res2-terms"),
    ]
    for view, needles, shotname in mviews:
        page.evaluate(f"() => rtGo434('{view}')")
        page.wait_for_timeout(500)
        t = scan(page, "rt-body", f"mgr {view}")
        for n in needles:
            check(f"mgr {view}: shows '{n}'", n.lower() in t.lower(), t[:200])
        shot(page, shotname)
        hygiene(page, f"mgr {view}")
    # onboarding persists across a reload (server round trip)
    page.evaluate("() => loadRosterTools434()")
    page.wait_for_timeout(1200)
    page.evaluate("() => rtGo434('res2-onboarding')")
    page.wait_for_timeout(600)
    t = page.evaluate("() => document.getElementById('rt-body').innerText")
    check("onboarding: persists after reload (1 of 11)", "1 of 11" in t, t[:200])

    # ============ MUSIC: restructure + round 2 ============
    login(page, "music@b434.dev")
    page.wait_for_timeout(1500)
    page.wait_for_function("() => { const s = document.getElementById('stt-entry-slot'); return s && s.innerText.includes('Street Team Tools'); }", timeout=9000)
    page.evaluate("() => sttGo434('tools')")
    page.wait_for_timeout(1500)
    t = page.evaluate("() => document.body.innerText")
    check("music home: resources door present", "Resources" in t and "Release timing, show deals" in t)
    check("music home: NO distributor row", "Distributors, side by side" not in t)
    page.evaluate("() => sttGo434('tools2')")
    page.wait_for_timeout(900)
    t = page.evaluate("() => document.body.innerText")
    for g in ["Release day", "Playing live", "Rights and sync"]:
        check(f"music index: group '{g}'", g in t)
    shot(page, "90-music-resources-index")
    page.get_by_text("Distributors, side by side").first.click()
    page.wait_for_timeout(900)
    t = page.evaluate("() => document.body.innerText")
    check("distributors: check date on screen", "Prices checked 14 and 15 December 2026" in t)
    check("distributors: CD Baby 9 percent", "9 percent commission" in t)
    check("distributors: TuneCore renamed note", "renamed its plans" in t)
    check("distributors: no em dash", "—" not in t)
    shot(page, "91-res2-distributors")
    hygiene(page, "music distributors")
    # release calculator
    page.evaluate("() => sttGo434('tools2-releasecalc')")
    page.wait_for_timeout(900)
    page.fill("#stt2-calc-date", "2027-03-01")
    page.get_by_role("button", name="Work out my dates").click()
    page.wait_for_timeout(900)
    t = page.evaluate("() => document.body.innerText")
    check("releasecalc: upload date Feb 1 2027", "February 1, 2027" in t, t[-600:])
    check("releasecalc: pitch date Feb 22 2027", "February 22, 2027" in t)
    shot(page, "92-res2-releasecalc")
    # deal worksheet
    page.evaluate("() => sttGo434('tools2-deal')")
    page.wait_for_timeout(900)
    page.fill("#stt2-d-gross", "2000")
    page.fill("#stt2-d-guarantee", "500")
    page.fill("#stt2-d-costs", "200")
    page.fill("#stt2-d-merch", "400")
    page.get_by_role("button", name="Run the four deals").click()
    page.wait_for_timeout(900)
    t = page.evaluate("() => document.body.innerText")
    check("deal: versus take-home $1,580", "$1,580" in t, t[-800:])
    check("deal: merch cut facts", "100% Venues" in t and "On the Road Again" in t)
    shot(page, "93-res2-deal")
    sviews = [
        ("tools2-rights", ["SoundExchange", "CONNECT", "Register twice"], "94-res2-rights"),
        ("tools2-sync", ["synchronization license", "cue sheet", "cannot be cleared in a day"], "95-res2-sync"),
    ]
    for view, needles, shotname in sviews:
        page.evaluate(f"() => sttGo434('{view}')")
        page.wait_for_timeout(900)
        t = page.evaluate("() => document.body.innerText")
        for n in needles:
            check(f"music {view}: shows '{n}'", n.lower() in t.lower(), t[:200])
        import re as _re
        check(f"music {view}: no creator counts", not _re.search(r"\d[\d,]*\s+(local\s+)?creators", t))
        check(f"music {view}: no em dash", "—" not in t)
        shot(page, shotname)
        hygiene(page, f"music {view}")

    print()
    print(f"==== {total[0] - len(fails)}/{total[0]} checks passed ====")
    if fails:
        print("FAILURES:")
        for f in fails:
            print(" -", f)
    b.close()
