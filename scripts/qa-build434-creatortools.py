#!/usr/bin/env python3
# Independent rendered QA for Build -434 Creator Tools.
# Drives the real app in Chromium against the local dev server
# seeded by scripts/qa-build434-creatortools-seed.mjs (port 9248).
# Screenshots land in docs/qa-434-creatortools/.
import sys, os, re, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9248"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "qa-434-creatortools")
os.makedirs(OUT, exist_ok=True)
DB = "/tmp/qa434ct/db.json"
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

def shot(page, name, full=True):
    p = os.path.join(OUT, name)
    page.screenshot(path=p, full_page=full)
    print("SHOT", p)
    return p

def ct_text(page):
    return page.evaluate("() => { const e = document.getElementById('ct-body'); return e ? e.innerText : ''; }")

def ct_scan(page, label):
    t = ct_text(page)
    banned = re.findall(r"\b(Momentum|Charter|Bench|Sig)\b", t)
    check(f"{label}: no insider words (Momentum/Charter/Bench/Sig) in section", banned == [], banned)
    check(f"{label}: no em dash in section text", "\u2014" not in t, [ln for ln in t.split("\n") if "\u2014" in ln][:3])
    return t

def click_text(page, selector, text):
    return page.evaluate("""([sel, txt]) => {
      const els = [...document.querySelectorAll(sel)];
      const el = els.find(e => e.textContent.includes(txt) && e.offsetParent !== null) || els.find(e => e.textContent.includes(txt));
      if (!el) return false; el.click(); return true;
    }""", [selector, text])

def go_ct(page):
    page.evaluate("() => go('dashboard', 'CreatorTools')")
    page.wait_for_selector("#ct-body", timeout=15000)
    page.wait_for_timeout(1200)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()

    # ================= A: founding, full audit =================
    login(page, "a-ct@b434.dev")
    try:
        page.wait_for_selector("#ct-entry-slot .ct434-inkband", timeout=15000)
    except Exception:
        pass
    page.wait_for_timeout(800)
    entry = page.evaluate("() => { const e = document.getElementById('ct-entry-slot'); return e ? e.innerText : ''; }")
    check("A home entry: band present", "Creator Tools" in entry, entry[:200])
    check("A home entry: shows 0 of 9", "0 of 9" in entry, entry[:300])
    check("A home entry: shows 2 of 7", "2 of 7" in entry, entry[:300])
    check("A home entry: Open button present", "Open Creator Tools" in entry, entry[:300])
    check("A home entry: no em dash", "\u2014" not in entry)
    shot(page, "01-home-a.png")
    page_health(page, "A home")

    ok = click_text(page, "#ct-entry-slot button", "Open Creator Tools")
    check("A home entry: Open button click navigates", ok)
    page.wait_for_selector("#ct-body", timeout=15000); page.wait_for_timeout(1200)
    t = ct_scan(page, "A section home")
    check("A section home: next-best-move band present", "your next best move" in t.lower())
    check("A section home: next best move is fix 1 (name field)", "Add Raleigh to your name field" in t, t[:600])
    check("A section home: visibility card 0 of 9", "0 of 9" in t)
    check("A section home: checkup card 2 of 7", "2 of 7" in t)
    check("A section home: local reach About 18%", "About 18%" in t, [ln for ln in t.split("\n") if "%" in ln][:4])
    check("A section home: local estimate label present", "estimate" in t.lower())
    check("A section home: local method line present", "location signals in your public follower and engagement data" in t)
    plays = page.evaluate("() => document.querySelectorAll('#ct-body .ct434-play .ct434-thumb').length")
    check("A section home: six plays listed", plays == 6, plays)
    check("A section home: brand card present", "Your brand page" in t)
    check("A section home: checkup Next up agrees with band (City in name field)", "Next up: City in name field" in t, t[:900])
    check("A section home: What to charge card present with door to rates", "What to charge" in t and "Published ranges, and the two charges creators most often give away free." in t and "See what to charge" in t, t[:900])
    shot(page, "02-section-home-a.png")
    page_health(page, "A section home")
    # Fresh-eyes: the section-home "What to charge" card link must reach the rates view
    ok = click_text(page, "#ct-body button", "See what to charge")
    check("A section home: What to charge card link clicked", ok)
    page.wait_for_timeout(900)
    t_wtc = ct_text(page)
    check("A section home: What to charge link reaches the rates view", "What to charge" in t_wtc and "Collabstr" in t_wtc, t_wtc[:400])
    shot(page, "02b-rates-from-home-a.png")
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)

    # ---- check view ----
    ok = click_text(page, "#ct-body button", "See the full check")
    check("A: click through to check view", ok); page.wait_for_timeout(900)
    t = ct_scan(page, "A check view")
    pq = page.evaluate("() => [...document.querySelectorAll('#ct-body .ct434-score')].map(e => e.innerText)")
    check("A check: 3 per-question cards at 0 of 3", sum(1 for x in pq if "0 of 3" in x) >= 3, pq)
    check("A check: Google card 0 of 3", any("Google buyer searches" in x and "0 of 3" in x for x in pq), pq)
    check("A check: winner @raleighwanderlust 7 of 9", "@raleighwanderlust" in t and "7 of 9" in t)
    check("A check: patterns present", "Why they get named" in t and "carry Raleigh in the name field" in t)
    check("A check: 3 fixes, first is name field", "Your fix list for this week" in t and t.find("Add Raleigh to your name field") > t.find("Your fix list for this week"), t[t.find("Your fix list"):t.find("Your fix list")+200] if "Your fix list" in t else "")
    hist = page.evaluate("""() => { const hs = [...document.querySelectorAll('#ct-body h2')].find(h => h.textContent.includes('Your runs'));
      return hs ? hs.nextElementSibling.innerText : ''; }""")
    check("A check: history has 2 runs", hist.count("December") >= 2, hist)
    check("A check: history newest run shows counts", "0 of 9" in hist and "2 of 7" in hist, hist)
    check("A check: history older run shows NO null/invented counts", "null" not in hist and "December 5, 2026" in hist, hist)
    check("A check: string 'null' appears NOWHERE in the check-view section DOM text", "null" not in t, [ln for ln in t.split("\n") if "null" in ln][:3])
    print("HISTORY TEXT >>>", hist.replace("\n", " | "))
    shot(page, "03-check-a.png")
    page_health(page, "A check view")

    # ---- Google queries live on the check view (anti-clutter cut, Jeff 2026-12-17:
    # the separate picked view restated the check view's winners and patterns, so it
    # was cut and its one unique piece, the per-search Google list, moved here) ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    ok = click_text(page, "#ct-body button", "See the full check")
    check("A: winners card click reaches check view", ok); page.wait_for_timeout(900)
    t = ct_scan(page, "A check view (Google queries)")
    check("A check: Google queries listed on the check view", "On Google, search by search" in t and "Raleigh lifestyle creator for hire" in t)
    shot(page, "04-check-google-queries-a.png")
    page_health(page, "A check view (Google queries)")

    # ---- checkup view ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    ok = click_text(page, "#ct-body button", "Open your checkup")
    check("A: click through to checkup", ok); page.wait_for_timeout(900)
    t = ct_scan(page, "A checkup")
    rows = page.evaluate("""() => [...document.querySelectorAll('#ct-body .ct434-check')].map(r => ({
        label: (r.querySelector('strong')||{}).textContent || '',
        tag: (r.querySelector('.ct434-tag')||{}).textContent || '',
        guideBtn: !!r.querySelector('.ct434-howlink') }))""")
    check("A checkup: 7 checks", len(rows) == 7, rows)
    check("A checkup: 2 Done / 4 To do / 1 Not checked",
          sum(1 for r in rows if r["tag"] == "Done") == 2 and sum(1 for r in rows if r["tag"] == "To do") == 4 and sum(1 for r in rows if r["tag"] == "Not checked") == 1, rows)
    by_label = {r["label"]: r for r in rows}
    check("A checkup: name-field TODO with guide button", by_label.get("City in name field", {}).get("tag") == "To do" and by_label.get("City in name field", {}).get("guideBtn") is True, rows)
    check("A checkup: bio TODO with guide button", by_label.get("City in bio", {}).get("tag") == "To do" and by_label.get("City in bio", {}).get("guideBtn") is True, rows)
    check("A checkup: contact PASS no guide", by_label.get("Contact route under 10 seconds", {}).get("tag") == "Done", rows)
    check("A checkup: handle-search PASS", by_label.get("Handle search cleanliness", {}).get("tag") == "Done", rows)
    unk = [r for r in rows if r["tag"] == "Not checked"]
    check("A checkup: unknown check has NO guide button", len(unk) == 1 and unk[0]["guideBtn"] is False, rows)
    check("A checkup: summary 2 of 7", "2 of 7" in t)
    # open two guides (name field, bio)
    page.evaluate("""() => { const rows = [...document.querySelectorAll('#ct-body .ct434-check')];
      for (const want of ['City in name field', 'City in bio']) {
        const r = rows.find(x => x.querySelector('strong') && x.querySelector('strong').textContent === want);
        const b = r && r.querySelector('.ct434-howlink'); if (b) b.click(); } }""")
    page.wait_for_timeout(500)
    guides = page.evaluate("""() => [...document.querySelectorAll('#ct-body .ct434-howto')].filter(e => e.style.display !== 'none').map(e => e.innerText)""")
    check("A checkup: two guides open with content", len(guides) == 2 and all(len(g) > 60 for g in guides), guides)
    check("A checkup: name-field guide is specific (Edit profile / Name field)", any("Name field" in g for g in guides), guides)
    # D7: Handle consistency guide must be the specific one-handle guide, not the generic fallback
    page.evaluate("""() => { const rows = [...document.querySelectorAll('#ct-body .ct434-check')];
      const r = rows.find(x => x.querySelector('strong') && x.querySelector('strong').textContent === 'Handle consistency');
      const b = r && r.querySelector('.ct434-howlink'); if (b) b.click(); }""")
    page.wait_for_timeout(500)
    hguide = page.evaluate("""() => { const rows = [...document.querySelectorAll('#ct-body .ct434-check')];
      const r = rows.find(x => x.querySelector('strong') && x.querySelector('strong').textContent === 'Handle consistency');
      const g = r && r.querySelector('.ct434-howto'); return g ? g.innerText : ''; }""")
    check("D7 checkup: Handle consistency guide is the specific one-handle guide", "on every platform" in hguide and "One handle everywhere joins your identity" in hguide, hguide[:400])
    check("D7 checkup: Handle consistency guide is NOT the generic fallback", "Work this one on the platform where the note points" not in hguide, hguide[:400])
    shot(page, "05-checkup-a.png")
    page_health(page, "A checkup")

    # ---- play 1 ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    page.evaluate("() => { const b = document.querySelectorAll('#ct-body .ct434-play')[0]; if (b) b.click(); }")
    page.wait_for_timeout(900)
    t = ct_scan(page, "A play 1")
    check("A play1: title", "Put your city where search reads it" in t)
    check("A play1: personalized winner line (@raleighwanderlust 7 of 9)", "@raleighwanderlust" in t and "7 of 9" in t, t[:800])
    check("A play1: before/after present", "your name field today" in t.lower() and "with the fix" in t.lower())
    check("A play1: ending action button to checkup", "Open your checkup" in t)
    check("A play1: unsourced sentence cut", "Most creators only fill in the third one" not in t)
    shot(page, "06-play1-a.png")
    page_health(page, "A play 1")

    # ---- play 2 ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    page.evaluate("() => { const b = document.querySelectorAll('#ct-body .ct434-play')[1]; if (b) b.click(); }")
    page.wait_for_timeout(900)
    t = ct_scan(page, "A play 2")
    check("A play2: band line rewritten (one evidence note per check)", "one evidence note per check" in t, t[-800:])
    check("A play2: old platform-by-platform claim gone", "platform by platform" not in t)
    shot(page, "06b-play2-a.png")
    page_health(page, "A play 2")

    # ---- play 4 text, then rates view via its action ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    page.evaluate("() => { const b = document.querySelectorAll('#ct-body .ct434-play')[3]; if (b) b.click(); }")
    page.wait_for_timeout(900)
    t = ct_scan(page, "A play 4")
    check("A play4: move 1 repointed to Collabstr distribution", "Start from where deals actually land" in t and "nearly 80 percent of creator engagements cost under $300" in t, t[:1200])
    check("A play4: move 1 no longer points at published ranges", "Pick a starting number from the published ranges" not in t and "published ranges by format" not in t)
    shot(page, "06c-play4-a.png")
    page_health(page, "A play 4")

    # ---- play 5 softened example ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    page.evaluate("() => { const b = document.querySelectorAll('#ct-body .ct434-play')[4]; if (b) b.click(); }")
    page.wait_for_timeout(900)
    t = ct_text(page)
    check("A play5: illustration softened to an example", "For example, a month of use on their page sits at the low end; a year of paid ads sits at the high end." in t, t[:1500])
    check("A play5: sourced 25 to 100 percent kept", "25 to 100 percent" in t)

    # ---- rates view via play 4 ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    page.evaluate("() => { const b = document.querySelectorAll('#ct-body .ct434-play')[3]; if (b) b.click(); }")
    page.wait_for_timeout(900)
    ok = click_text(page, "#ct-body button", "See what to charge")
    check("A play4: action navigates to rates", ok); page.wait_for_timeout(900)
    t = ct_scan(page, "A rates view")
    check("A rates: title", "What to charge" in t)
    check("A rates: Collabstr sourced stat present", "Collabstr" in t and "80 percent" in t and "under $300" in t, t[:700])
    check("A rates: published labeling kept", "Published" in t)
    for band in ["$50 to $250", "$150 to $750", "$250 to $1,500", "$150 to $500"]:
        check(f"A rates: per-format band CUT [{band}]", band not in t)
    check("A rates: 'UGC' appears NOWHERE in the rates DOM", "UGC" not in t)
    check("A rates: usage adder 25 to 100 percent", "25 to 100 percent" in t)
    check("A rates: exclusivity adder 30 to 50 percent", "30 to 50 percent" in t)
    check("A rates: her own rate shown ($250)", "$250" in t and "Your rate on Magpie" in t)
    shot(page, "07-rates-a.png")
    page_health(page, "A rates view")

    # ---- brand view ----
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(700)
    ok = click_text(page, "#ct-body button", "See your brand page")
    check("A: click through to brand view", ok); page.wait_for_timeout(900)
    t = ct_scan(page, "A brand view")
    check("A brand: URL row shows her URL", "app.magpielocal.com/c/aria434" in t, t[:600])
    check("A brand: Open link present", page.evaluate("() => !!document.querySelector('#ct-body a[href*=\"/c/aria434\"]')"))
    page.evaluate("() => { const b = document.getElementById('ct-copy-btn434'); if (b) b.click(); }")
    page.wait_for_timeout(700)
    btn_txt = page.evaluate("() => { const b = document.getElementById('ct-copy-btn434'); return b ? b.textContent.trim() : ''; }")
    check("A brand: Copy button state changes to Copied", btn_txt == "Copied", btn_txt)
    check("A brand: shows her actual city (Raleigh)", "Your city:" in t and "Raleigh" in t, t[:900])
    check("A brand: shows what she posts (Lifestyle)", "What you post:" in t and "Lifestyle" in t, t[:900])
    check("A brand: shows her local reach About 18% labeled estimate", "Your local reach:" in t and "About 18%" in t and "estimate" in t, t[:900])
    check("A brand: shows her actual rate ($250)", "Your rate:" in t and "$250" in t, t[:900])
    check("A brand: generic What-is-on-it list gone", "Your rates, if you choose to show them." not in t)
    check("A brand: audits-stay-private line kept", "Your visibility check stays private" in t)
    shot(page, "08-brand-a.png")
    page_health(page, "A brand view")

    # ---- bottom bar + menu paths ----
    bar = page.evaluate("""() => { const navs = [...document.querySelectorAll('nav, [class*=bottom], [class*=tabbar], [id*=bottom]')];
      return navs.map(n => n.innerText.replace(/\\s+/g,' ').trim()).filter(x => x.includes('Home') && x.includes('Menu')).slice(0,3); }""")
    print("BOTTOM BAR CANDIDATES >>>", bar)
    check("A: bottom bar contains Home/Find/Maggie/Notifications/Menu", any(all(w in b for w in ["Home", "Find", "Maggie", "Notifications", "Menu"]) for b in bar), bar)
    # open the Menu (bottom bar) panel
    page.evaluate("() => window.scrollTo(0, 0)"); page.wait_for_timeout(400)
    clicked = page.evaluate("""() => { const els = [...document.querySelectorAll('button, a')].filter(e => e.offsetParent !== null);
      const m = els.filter(e => e.textContent.trim() === 'Menu').pop(); if (m) { m.click(); return true; } return false; }""")
    page.wait_for_timeout(900)
    shot(page, "09-menu-a.png", full=False)
    menu_txt = page.evaluate("() => document.body.innerText")
    panel_open = page.evaluate("""() => ['everything-panel125', 'hamburger137', 'bd-drawer168'].some((id) => { const e = document.getElementById(id);
      if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })""")
    check("A menu: panel opened from Menu", clicked and panel_open, {"clicked": clicked, "panel": panel_open})
    check("A menu: Creator Tools row exists in panel", "Creator Tools" in menu_txt)
    ok = click_text(page, "button, a, [onclick]", "Creator Tools")
    page.wait_for_timeout(1200)
    check("A menu: Creator Tools row navigates to section", page.evaluate("() => !!document.getElementById('ct-body')"))
    # hamburger
    page.wait_for_timeout(500)
    ham = page.evaluate("() => { const b = document.querySelector('.tb2-burger137'); if (b) { b.click(); return true; } return false; }")
    page.wait_for_timeout(900)
    shot(page, "10-hamburger-a.png", full=False)
    ham_txt = page.evaluate("() => document.body.innerText")
    check("A hamburger: opens and carries Creator Tools row", ham and "Creator Tools" in ham_txt, {"ham": ham})
    page.keyboard.press("Escape"); page.wait_for_timeout(400)

    # ================= B: no audit =================
    login(page, "b-ct@b434.dev")
    go_ct(page)
    t = ct_scan(page, "B section home (empty)")
    check("B empty: Run my free check button visible", "Run my free check" in t, t[:500])
    check("B empty: no audit numbers (no 'of 9' / 'of 7' / 'of 3')", ("of 9" not in t) and ("of 7" not in t) and ("of 3" not in t), t[:600])
    check("B empty: no local % figure", "About" not in t or "%" not in t.split("Plays")[0], t[:600])
    check("B empty: local card honest (not measured)", "not measured" in t.lower() or "have not measured" in t, t[:800])
    b_plays = page.evaluate("() => [...document.querySelectorAll('#ct-body .ct434-play')].map(e => e.innerText)")
    check("B section home: Play 1 sub does NOT say 'from your own check'", len(b_plays) >= 1 and "from your own check" not in b_plays[0], b_plays[0][:300] if b_plays else "no plays")
    shot(page, "11-section-home-b-empty.png")
    page_health(page, "B empty state")
    ok = click_text(page, "#ct-body button", "Run my free check")
    check("B: clicked Run my free check", ok)
    page.wait_for_timeout(2500)
    t2 = ct_text(page)
    check("B building: band says check is running", "Your check is running" in t2 or "check is running" in t2, t2[:600])
    check("B building: no fake results appear (no 'of 9')", "of 9" not in t2, t2[:600])
    shot(page, "12-section-home-b-building.png")
    try:
        db = json.load(open(DB))
        runs = [v for k, v in db.items() if k.startswith("auditreq:") and isinstance(v, dict) and v.get("email") == "b-ct@b434.dev"]
        check("B building: server created auditreq with source dashboard", len(runs) == 1 and runs[0].get("source") == "dashboard" and runs[0].get("status") == "building", runs)
    except Exception as e:
        check("B building: server created auditreq with source dashboard", False, str(e))

    # ================= C: fragment only =================
    login(page, "c-ct@b434.dev")
    go_ct(page)
    t = ct_scan(page, "C section home (fragment)")
    check("C home: honest pre-breakdown card", "predates the in-dashboard breakdown" in t, t[:600])
    ok = click_text(page, "#ct-body button", "See your saved check")
    check("C: click through to check view", ok); page.wait_for_timeout(900)
    t = ct_scan(page, "C check view (fragment)")
    check("C check: fragment embedded", "named you in 0 of 9 answers" in t and "Your visibility check" in t, t[:700])
    shot(page, "13-check-c-fragment.png")
    page_health(page, "C check view")
    page.evaluate("() => ctGoView434('checkup')"); page.wait_for_timeout(900)
    t = ct_text(page)
    check("C checkup: honest pre-breakdown card (no invented checks)", "predates the in-dashboard breakdown" in t and "of 7" not in t, t[:600])
    shot(page, "14-checkup-c.png")
    page.evaluate("() => ctGoView434('home')"); page.wait_for_timeout(900)
    t = ct_text(page)
    check("C home after picked cut: home still renders the honest card", "predates the in-dashboard breakdown" in t, t[:600])
    shot(page, "14b-home-c.png")
    page_health(page, "C home view")
    login(page, "a-ct@b434.dev")
    go_ct(page)
    wait_info = page.evaluate("() => { const until = new Date(Date.now() + 7*24*60*60*1000); state.ctTools434.tools.canRun = false; state.ctTools434.tools.building = false; state.ctTools434.tools.runWaitUntil = until.toISOString(); ctRender434(); const btns = [...document.querySelectorAll('#ct-body button')].filter(b => b.textContent.includes('Run it again')); return { disabled: btns.length > 0 && btns.every(b => b.disabled), expected: until.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }), text: document.getElementById('ct-body').innerText }; }")
    check("E wait: Run it again button DISABLED", wait_info["disabled"], wait_info["text"][:400])
    check("E wait: wait-until line with plain date", ("You can run it again after " + wait_info["expected"] + ".") in wait_info["text"], wait_info["text"][:600])
    shot(page, "22-wait-state-e.png")
    page_health(page, "E wait state")

    # ================= D: live market =================
    login(page, "d-ct@b434.dev")
    page.wait_for_timeout(800)
    shot(page, "15-home-d-live.png")
    go_ct(page)
    t = ct_scan(page, "D section home (live shell)")
    check("D live: section loads with her data (0 of 9)", "0 of 9" in t, t[:400])
    check("D live: local About 22%", "About 22%" in t, [ln for ln in t.split("\n") if "%" in ln][:4])
    shot(page, "16-section-home-d-live.png")
    page_health(page, "D section home")
    ctx.close()

    # ================= Desktop =================
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
    dpage = ctx2.new_page()
    login(dpage, "a-ct@b434.dev")
    dpage.wait_for_timeout(1000)
    rail = dpage.evaluate("""() => { const els = [...document.querySelectorAll('button, a')].filter(e => e.offsetParent !== null && e.textContent.trim().startsWith('Creator Tools'));
      return els.map(e => ({ tag: e.tagName, cls: e.className.slice(0, 60), x: Math.round(e.getBoundingClientRect().x), y: Math.round(e.getBoundingClientRect().y) })); }""")
    print("DESKTOP RAIL CT >>>", rail)
    check("Desktop creator: Creator Tools present in rail/nav (left side)", any(r["x"] < 400 for r in rail), rail)
    shot(dpage, "17-desktop-creator.png", full=False)
    login(dpage, "biz@b434.dev")
    dpage.wait_for_timeout(1000)
    brail = dpage.evaluate("""() => [...document.querySelectorAll('button, a')].filter(e => e.offsetParent !== null && e.textContent.trim().startsWith('Creator Tools')).length""")
    check("Desktop business: Creator Tools NOT shown", brail == 0, brail)
    shot(dpage, "18-desktop-business.png", full=False)
    ctx2.close()
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
if failed:
    print("FAILED:", "; ".join(failed))
    sys.exit(1)
