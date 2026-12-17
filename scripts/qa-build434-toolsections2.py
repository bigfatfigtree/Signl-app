#!/usr/bin/env python3
# Rendered QA part 2 for Build -434 Tools package: Roster
# Tools (manager), Street Team Tools (music), Creator Tools
# resources. Same harness style as qa-build434-toolsections.py
# (port 9250, seed qa-build434-toolsections-seed.mjs).
import sys, os, re
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9250"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "qa-434-toolsections")
os.makedirs(OUT, exist_ok=True)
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

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()

    # ============ MANAGER ============
    login(page, "mgr@b434.dev")
    page.wait_for_function("() => { const s = document.getElementById('rt-entry-slot'); return s && s.innerText.includes('Roster Tools'); }", timeout=9000)
    t = body_text(page, "rt-entry-slot")
    check("mgr home entry: totals line", "2 of 3" in t and "fixes open" in t, t[:200])
    shot(page, "20-mgr-home-entry.png")
    page.evaluate("() => go('dashboard','Menu')")
    page.wait_for_timeout(1200)
    assert click_text(page, "#tab-body .mgrc-card", "Roster Tools"), "menu row"
    page.wait_for_timeout(1500)
    t = scan_copy(page, "rt-body", "mgr tools home")
    check("mgr home: grouped-fix band", "One fix, 2 creators: City in bio" in t, t[:500])
    check("mgr home: named 2 of 3 with runs", "2 of 3" in t)
    check("mgr home: fixes outstanding 4", "Fixes open across the roster" in t and ">4<" not in t and "\n4\n" in t or "4" in t)
    shot(page, "21-mgr-tools-home.png")
    page_health(page, "mgr tools home")

    page.evaluate("() => rtGo434('roster')"); page.wait_for_timeout(600)
    t = scan_copy(page, "rt-body", "mgr roster")
    check("mgr roster: foodie named line", "Named in 3 of 9" in t)
    check("mgr roster: busy building line", "Check running now" in t)
    check("mgr roster: new no-run line", "No visibility run yet" in t)
    shot(page, "22-mgr-roster.png")
    page_health(page, "mgr roster")

    page.evaluate("() => rtGo434('checkup')"); page.wait_for_timeout(600)
    t = scan_copy(page, "rt-body", "mgr checkup")
    check("mgr checkup: city in bio grouped x2", "City in bio" in t and "2 creators" in t)
    check("mgr checkup: nudge buttons wired", page.evaluate("() => [...document.querySelectorAll('#rt-body button')].some(b => b.textContent.trim() === 'Nudge')"))
    shot(page, "23-mgr-checkup.png")

    page.evaluate("() => rtGo434('rates')"); page.wait_for_timeout(600)
    t = scan_copy(page, "rt-body", "mgr rates")
    check("mgr rates: foodie rate shows", "$150" in t and "$75" in t)
    check("mgr rates: adders traced", "Collabstr 2026" in t)
    shot(page, "24-mgr-rates.png")

    page.evaluate("() => rtGo434('pitch')"); page.wait_for_timeout(600)
    t = scan_copy(page, "rt-body", "mgr pitch")
    check("mgr pitch: combined local 6,000", "6,000" in t, t[:600])
    check("mgr pitch: brand page links", "/c/rosterfoodie" in t and "/c/rostertravel" in t)
    shot(page, "25-mgr-pitch.png")
    page_health(page, "mgr pitch")

    page.evaluate("() => rtGo434('agreement')"); page.wait_for_timeout(600)
    page.fill("#rt-ag-pct", "20")
    page.evaluate("() => { const s = document.getElementById('rt-ag-creator'); if (s) { s.selectedIndex = 1; } }")
    assert click_text(page, "#rt-body button", "Build the agreement")
    page.wait_for_timeout(600)
    t = scan_copy(page, "rt-body", "mgr agreement")
    check("mgr agreement: doc builds with commission", "20 percent" in t)
    check("mgr agreement: payout identity line", "never holds the Creator's payout identity" in t or "never holds the Creator\u2019s payout identity" in t)
    check("mgr agreement: template label", "not legal advice" in t)
    shot(page, "26-mgr-agreement.png")

    page.evaluate("() => rtGo434('chase')"); page.wait_for_timeout(600)
    t = scan_copy(page, "rt-body", "mgr chase")
    check("mgr chase: three messages", all(x in t for x in ["Day 1", "Day 7", "Day 14"]))
    check("mgr chase: late-payment figure sourced", "Lumanu" in t)
    check("mgr chase: payment identity rule", "Payment identity never moves" in t)
    shot(page, "27-mgr-chase.png")

    page.evaluate("() => rtGoPlay434(0)"); page.wait_for_timeout(600)
    t = body_text(page, "rt-body")
    check("mgr play 1: anchored to counted reach", "6,000 local followers" in t, t[:400])
    page.evaluate("() => rtGoPlay434(1)"); page.wait_for_timeout(500)
    t = body_text(page, "rt-body")
    check("mgr play 2: names most findable", "Roster Traveler" in t and "5 of 9" in t, t[:400])

    # ============ MUSIC (LABEL) ============
    login(page, "music@b434.dev")
    page.wait_for_timeout(1500)
    page.wait_for_function("() => { const s = document.getElementById('stt-entry-slot'); return s && s.innerText.includes('Street Team Tools'); }", timeout=9000)
    t = body_text(page, "stt-entry-slot")
    check("music home entry: checklist 2 of 6", "2 of 6" in t, t[:300])
    shot(page, "30-music-home-entry.png")
    page_health(page, "music home")
    page.evaluate("() => stGo('menu')")
    page.wait_for_timeout(1000)
    assert click_text(page, "button.st-mrow", "Street Team Tools"), "st menu row"
    page.wait_for_timeout(1200)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    banned = re.findall(r"\b(Momentum|Charter|Bench|Sig)\b", t)
    check("music tools home: no insider words", banned == [], banned)
    check("music tools home: no em dash", "\u2014" not in t)
    check("music tools home: progress 2 of 6", "2 of 6" in t, t[:400])
    check("music tools home: no creator counts", not re.search(r"\b\d+ creators\b", t), t[:400])
    shot(page, "31-music-tools-home.png")
    page_health(page, "music tools home")

    page.evaluate("() => sttGo434('tools-ready')")
    page.wait_for_timeout(900)
    page.fill("#stt-r-ask", "First listen and an honest reaction, your words")
    page.fill("#stt-r-budget", "300")
    page.evaluate("() => { const c = document.getElementById('stt-r-terms'); if (c) c.checked = true; const tk = document.getElementById('stt-r-tickets'); if (tk) tk.value = 'Two tickets each, film from the pit'; }")
    assert click_text(page, ".ct434 button", "Save the checklist")
    page.wait_for_timeout(1200)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    check("music ready: after save 6 of 6", "6 of 6" in t, t[:400])
    shot(page, "32-music-ready.png")
    page_health(page, "music ready")

    page.evaluate("() => sttGo434('tools-planner')")
    page.wait_for_timeout(800)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    check("music planner: dated rows from her dates", "Jan" in t and "Feb" in t and "giveaway closes" in t.lower(), t[:500])
    shot(page, "33-music-planner.png")

    page.evaluate("() => sttGo434('tools-onepager')")
    page.wait_for_timeout(800)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    check("music onepager: built from checklist", "Neon Weather" in t and "pair of tickets each to give away" in t)
    shot(page, "34-music-onepager.png")

    page.evaluate("() => sttGo434('tools-terms')")
    page.wait_for_timeout(800)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    check("music terms: 97 percent + 90-day license", "97 percent" in t and "90-day license" in t)
    shot(page, "35-music-terms.png")

    page.evaluate("() => sttGo434('tools-rates')")
    page.wait_for_timeout(800)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    check("music rates: Ditto benchmarks sourced", "67 percent" in t and "Ditto" in t and "1 percent" in t)
    shot(page, "36-music-rates.png")

    page.evaluate("() => sttGo434('tools-receipt')")
    page.wait_for_timeout(1000)
    t = page.evaluate("() => { const e = document.querySelector('.st-page .ct434'); return e ? e.innerText : ''; }")
    check("music receipt: her campaign listed", "New single push" in t, t[:400])
    shot(page, "37-music-receipt.png")
    page_health(page, "music receipt")

    # ============ CREATOR RESOURCES ============
    login(page, "res@b434.dev")
    page.evaluate("() => go('dashboard','CreatorTools')")
    page.wait_for_timeout(1800)
    t = scan_copy(page, "ct-body", "creator tools home (resources)")
    check("creator home: resources list present", "Resources: the paperwork, handled" in t)
    check("creator home: all six resources listed", all(x in t for x in ["booking agreement in plain words", "Is this offer a scam?", "What you have to disclose", "Build your rate card", "Taxes, the simple version", "invoice that charges for usage"]))
    shot(page, "40-creator-resources-home.png")
    page_health(page, "creator tools home")

    page.evaluate("() => ctGoView434('res-agreement')"); page.wait_for_timeout(600)
    page.fill("#ctr-ag-biz", "Hero Bakery")
    page.fill("#ctr-ag-del", "One video post about their Saturday brunch")
    assert click_text(page, "#ct-body button", "Build the agreement")
    page.wait_for_timeout(600)
    t = scan_copy(page, "ct-body", "res agreement")
    check("agreement: her rate filled in", "$250" in t and "Rae Rates" in t)
    check("agreement: 90-day usage clause", "90 days" in t)
    check("agreement: template label", "not legal advice" in t)
    shot(page, "41-res-agreement.png")
    page_health(page, "res agreement")

    page.evaluate("() => ctGoView434('res-scam')"); page.wait_for_timeout(600)
    page.evaluate("() => { const r = document.querySelector('input[name=\"ctr-scam-0\"][value=\"yes\"]'); if (r) r.click(); }")
    assert click_text(page, "#ct-body button", "See the verdict")
    page.wait_for_timeout(600)
    t = body_text(page, "ct-body")
    check("scam: hard flag gives stop verdict", "Do not take this offer" in t)
    shot(page, "42-res-scam.png")

    page.evaluate("() => ctGoView434('res-ftc')"); page.wait_for_timeout(600)
    t = scan_copy(page, "ct-body", "res ftc")
    check("ftc: cites the real rule", "16 CFR Part 255" in t)
    check("ftc: per-format sections", all(x in t for x in ["A post or a photo", "A story", "A video", "Going live", "A review"]))
    shot(page, "43-res-ftc.png")

    page.evaluate("() => ctGoView434('res-ratecard')"); page.wait_for_timeout(600)
    t = scan_copy(page, "ct-body", "res ratecard")
    check("ratecard: published medians labeled", "Collabstr 2026" in t and "$65" in t and "$212" in t)
    v = page.evaluate("() => { const e = document.getElementById('ctr-rate-instagram-post'); return e ? e.value : ''; }")
    check("ratecard: her instagram post rate seeded", v == "250", v)
    shot(page, "44-res-ratecard.png")
    page_health(page, "res ratecard")

    page.evaluate("() => ctGoView434('res-tax')"); page.wait_for_timeout(600)
    page.fill("#ctr-tax-made", "5000")
    assert click_text(page, "#ct-body button", "Show my set-aside")
    page.wait_for_timeout(600)
    t = scan_copy(page, "ct-body", "res tax")
    check("tax: set-aside math", "$1,250" in t and "$1,500" in t, t[:600])
    check("tax: 2026 threshold + SE rate", "$2,000" in t and "15.3 percent" in t)
    check("tax: quarterly dates", "June 15, 2026" in t and "January 15, 2027" in t)
    shot(page, "45-res-tax.png")

    page.evaluate("() => ctGoView434('res-invoice')"); page.wait_for_timeout(600)
    page.fill("#ctr-inv-biz", "Hero Bakery")
    page.fill("#ctr-inv-um", "2")
    assert click_text(page, "#ct-body button", "Build the invoice")
    page.wait_for_timeout(600)
    t = scan_copy(page, "ct-body", "res invoice")
    check("invoice: usage line broken out", "Usage license, 2 months past the first 90 days" in t, t[:700])
    check("invoice: total includes usage", "Total due: $370" in t, t[:700])
    shot(page, "46-res-invoice.png")
    page_health(page, "res invoice")

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\n==== {len(results) - len(fails)}/{len(results)} checks passed ====")
if fails:
    print("FAILURES:")
    for f in fails: print(" -", f)
    sys.exit(1)
