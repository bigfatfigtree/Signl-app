#!/usr/bin/env python3
# Rendered QA for Build -351 (affiliate toggle + national brief /
# matches / book-a-set). Drives the real app in Chromium against
# the local dev server seeded by qa-build351-seed.mjs:
#   creator lane toggle (framing line, on state) -> brand brief
#   composer -> publish -> matches panel (ranked, reasons, totals)
#   -> book the set (invitation alert) -> creator accepts (code +
#   link card) -> brand enters sales -> creator sees the numbers
#   -> Discover affiliate facet.
# Every surface gets content assertions, a broken-image sweep
# (house rule) and a 390px overflow check. Screenshots land in
# ~/workspace/build-affiliate-national-2026-12-12/qa/.
# The server must already be running on BASE with the seed DB.
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8952"
OUT = os.path.expanduser("~/workspace/build-affiliate-national-2026-12-12/qa")
os.makedirs(OUT, exist_ok=True)
results = []
dialogs = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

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

def dismiss_popups(page):
    for label in ["Got it", "Close", "Skip", "Not now", "Dismiss"]:
        try:
            btn = page.get_by_role("button", name=label).first
            if btn.is_visible(timeout=400):
                btn.click()
                page.wait_for_timeout(300)
        except Exception:
            pass

def login(page, email, password):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    r = page.evaluate("""async ([email, password]) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }) });
      return { status: res.status };
    }""", [email, password])
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    dismiss_popups(page)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    browser.on("dialog", lambda d: None)  # dialogs are per-page; noop guard

    # ---------- creator: the affiliate lane toggle ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "maya351@fixtures.dev", "CreatorPass!351")
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("#lane-affiliate", timeout=15000)
    page.evaluate("document.getElementById('lane-affiliate').scrollIntoView({block:'center'})")
    page.wait_for_timeout(500)
    lane_text = page.inner_text("#lane-controls")
    check("creator lanes: affiliate row present, ON for Maya", page.is_checked("#lane-affiliate"))
    check("creator lanes: framing says extra door, never replaces paid/comp",
          "never replaces them" in lane_text and "paid rate and comp settings stay exactly as they are" in lane_text, lane_text[:300])
    shot(page, "creator-lane-toggle-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    page.evaluate("document.getElementById('lane-affiliate').scrollIntoView({block:'center'})")
    page.wait_for_timeout(400)
    shot(page, "creator-lane-toggle-390")
    check("creator lanes 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- brand: brief composer -> publish -> matches -> book ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "brand351@fixtures.dev", "BrandPass!351")
    page.evaluate("go('dashboard','NatNew')")
    page.wait_for_selector("#nc-brief-commission", timeout=15000)
    brief_text = page.inner_text(".camp-form189")
    check("composer: brief section present with plain-words framing",
          "Your brief: who this is for" in brief_text and "book a matched set in one action" in brief_text, brief_text[:300])
    page.fill("#nc-title", "Try our liquid vitamins, free")
    page.fill("#nc-get", "3 products of your choice, free")
    page.fill("#nc-ask", "Post 1 video and 1 story about your honest experience, and tag the brand")
    page.fill("#nc-picks", "3")
    page.fill("#nc-deadline", "2999-01-01T00:00")
    page.fill("#nc-brief-selling", "Liquid vitamins, sold from our own online store")
    page.fill("#nc-brief-budget", "5000")
    page.fill("#nc-brief-commission", "20")
    # The app's checkrow pattern hides the input inside its label;
    # a user's tap lands on the label, so the driver clicks it too.
    page.evaluate("document.querySelector(\".nc-age[value='25-34']\").closest('label').click()")
    page.select_option("#nc-brief-gender", "women")
    page.evaluate("document.querySelector(\".nc-plat[value='instagram']\").closest('label').click()")
    page.select_option("#nc-brief-size", "10000-50000")
    shot(page, "brand-brief-composer-desktop")
    page.click("button[type=submit].btn")
    page.wait_for_selector("text=See your matches", timeout=15000)
    page.wait_for_timeout(800)
    # publish from the list
    page.get_by_role("button", name="Publish").first.click()
    page.wait_for_timeout(1500)
    body = page.inner_text("#tab-body")
    check("campaign list: published and open", "Open" in body and "creators can raise a hand" in body, body[:300])
    page.get_by_role("button", name="See your matches").first.click()
    page.wait_for_selector(".nat-match-pick", timeout=15000)
    page.wait_for_timeout(800)
    panel = page.inner_text("#tab-body")
    check("matches: Maya first with reasons and combined totals",
          "Your matches" in panel and "Maya Sol" in panel and "age bands" in panel and "followers combined" in panel, panel[:400])
    check("matches: affiliate facet badge rides Maya's card", "Open to affiliate deals" in panel)
    shot(page, "brand-matches-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(600)
    shot(page, "brand-matches-390")
    check("brand matches 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.set_viewport_size({"width": 1440, "height": 1000})
    page.wait_for_timeout(400)
    dialogs.clear()
    page.get_by_role("button", name="Book the ticked creators").first.click()
    page.wait_for_timeout(1800)
    check("book-set: invitation alert confirms the sends", any("invitation" in d for d in dialogs), dialogs)
    ctx.close()

    # ---------- creator: invitation -> accept -> code card ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "maya351@fixtures.dev", "CreatorPass!351")
    camp = page.evaluate("""async () => {
      const res = await fetch('/api/national/feed');
      const d = await res.json();
      return (d.campaigns || [])[0] || null;
    }""")
    check("creator feed: the invited campaign is there with the invitation state",
          bool(camp) and camp["myHand"]["status"] == "invited", camp)
    camp_id = camp["id"]
    page.evaluate(f"openNationalCampaign('{camp['id']}')")
    page.wait_for_selector("text=Accept the invitation", timeout=15000)
    page.wait_for_timeout(600)
    ptxt = page.inner_text(".wrap")
    check("campaign page: invitation explained in plain words", "inviting you directly" in ptxt and "Accept and the product is on its way" in ptxt, ptxt[:300])
    check("campaign page: the affiliate line names the commission", "earn 20%" in ptxt, ptxt[:300])
    shot(page, "creator-invitation-desktop")
    page.get_by_role("button", name="Accept the invitation").click()
    page.wait_for_selector("text=Your code and link", timeout=15000)
    page.wait_for_timeout(600)
    ptxt = page.inner_text(".wrap")
    check("after accept: code + link card with her own code", "Your discount code:" in ptxt and "MAYASOL-" in ptxt and "ref=MAYASOL-" in ptxt, ptxt[:400])
    shot(page, "creator-code-card-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "creator-code-card-390")
    check("creator campaign 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- brand: enter sales; creator sees them ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "brand351@fixtures.dev", "BrandPass!351")
    page.evaluate("go('dashboard','NatCampaigns')")
    page.wait_for_selector("text=See who raised a hand", timeout=15000)
    page.get_by_role("button", name="See who raised a hand").first.click()
    page.wait_for_selector("input[id^='nf-orders-']", timeout=15000)
    page.wait_for_timeout(600)
    row = page.inner_text("#tab-body")
    check("raisers: the pick row carries her code beside the gift state", "Their code:" in row and "MAYASOL-" in row, row[:400])
    page.fill("input[id^='nf-orders-']", "12")
    page.fill("input[id^='nf-revenue-']", "340")
    shot(page, "brand-sales-entry-desktop")
    page.get_by_role("button", name="Save sales").first.click()
    page.wait_for_timeout(1500)
    row = page.inner_text("#tab-body")
    check("raisers: saved sales read back on the row", "12 orders, $340" in row and "reported by your store" in row, row[:400])
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "maya351@fixtures.dev", "CreatorPass!351")
    # Once she is picked, the campaign leaves her feed (it is no
    # longer something she can act on) and lives on her campaign
    # page, opened here by the id captured in the invitation step.
    page.evaluate(f"openNationalCampaign('{camp_id}')")
    page.wait_for_selector("text=Your code and link", timeout=15000)
    page.wait_for_timeout(500)
    ptxt = page.inner_text(".wrap")
    check("creator sees her own sales numbers", "So far: 12 orders, $340 in sales" in ptxt, ptxt[:400])
    ctx.close()

    # ---------- brand: Discover affiliate facet ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "brand351@fixtures.dev", "BrandPass!351")
    page.evaluate("go('dashboard','NatDiscover')")
    page.wait_for_selector("text=Ben Cole", timeout=15000)
    page.wait_for_timeout(600)
    page.check("text=Open to affiliate deals only >> input[type=checkbox]")
    page.wait_for_timeout(1500)
    dtxt = page.inner_text("#nat-discover")
    check("discover facet: Ben (closed) drops out, Maya (open) stays", "Ben Cole" not in dtxt and "Maya Sol" in dtxt, dtxt[:300])
    shot(page, "brand-discover-affiliate-desktop")
    ctx.close()

    # ---------- premium set: the remaining national surfaces ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "brand351@fixtures.dev", "BrandPass!351")
    page.evaluate("go('dashboard','Home')")
    page.wait_for_selector("text=Your campaigns", timeout=15000)
    page.wait_for_timeout(800)
    home_txt = page.inner_text("#tab-body")
    check("home: the multi-market framing line is on the national home", "National means multi-market" in home_txt, home_txt[:300])
    shot(page, "brand-home-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "brand-home-390")
    check("brand home 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.set_viewport_size({"width": 1440, "height": 1000})
    page.evaluate("go('dashboard','NatReports')")
    page.wait_for_selector("text=not live-synced", timeout=15000)
    page.wait_for_timeout(600)
    shot(page, "brand-reports-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "brand-reports-390")
    check("brand reports 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.set_viewport_size({"width": 1440, "height": 1000})
    page.evaluate("go('dashboard','NatBrand')")
    page.wait_for_selector("#nat-seats", timeout=15000)
    page.wait_for_selector("text=Your team", timeout=15000)
    page.wait_for_timeout(600)
    shot(page, "brand-profile-seats-desktop")

    # ---------- seats walk: invite -> join -> shared dashboard -> remove ----------
    page.fill("#nat-seat-email", "member351@fixtures.dev")
    page.get_by_role("button", name="Send the invitation").click()
    page.wait_for_selector("#nat-seats >> text=member351@fixtures.dev", timeout=15000)
    page.wait_for_timeout(500)
    seats_txt = page.inner_text("#nat-seats")
    check("seats: the invited row reads back in the owner's panel", "Invited" in seats_txt and "member351@fixtures.dev" in seats_txt, seats_txt[:300])
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "brand-profile-seats-390")
    check("brand profile 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    page.goto(BASE + "/", wait_until="domcontentloaded")
    reg = page.evaluate("""async () => {
      const res = await fetch('/api/auth/register', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'business', scope: 'national', email: 'member351@fixtures.dev',
          password: 'MemberPass!351', name: 'Team Member', businessName: 'Member Shell LLC', agreedTerms: true }) });
      const d = await res.json().catch(() => ({}));
      return { status: res.status, id: d.user ? d.user.id : null };
    }""")
    check("seats: the invitee's own signup succeeds", reg["status"] in (200, 201), reg)
    # A fresh business account sits behind the same human review
    # as every business: Brenda approves + activates it (the
    # standing flip list), and only then does the dashboard, and
    # the waiting invitation, open. Driven here through the real
    # admin routes in a throwaway context.
    actx = browser.new_context(viewport={"width": 1280, "height": 900})
    apage = actx.new_page()
    apage.goto(BASE + "/", wait_until="domcontentloaded")
    import re as _re
    _batt = open(os.path.join(os.path.dirname(__file__), "verify-build351.mjs")).read()
    _admin_pw = _re.search(r'const ADMIN_PASSWORD = "([^"]+)"', _batt).group(1)
    flips = apage.evaluate("""async ([memberId, pw]) => {
      const loginRes = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'jeff@joinsignl.com', password: pw }) });
      if (loginRes.status !== 200) return { login: loginRes.status };
      const a = await fetch('/api/admin/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: memberId, decision: 'approve' }) });
      const b = await fetch('/api/admin/businesses/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: memberId }) });
      return { approve: a.status, activate: b.status };
    }""", [reg["id"], _admin_pw])
    check("seats: Brenda's flips land for the member (approve + activate)", flips.get("approve") == 200 and flips.get("activate") == 200, flips)
    actx.close()
    login(page, "member351@fixtures.dev", "MemberPass!351")
    page.evaluate("go('dashboard','Home')")
    page.wait_for_selector("text=invited you to join their team", timeout=15000)
    page.wait_for_timeout(500)
    shot(page, "member-invite-card-desktop")
    page.get_by_role("button", name="Join the team").click()
    page.wait_for_timeout(3000)
    dismiss_popups(page)
    page.evaluate("go('dashboard','NatCampaigns')")
    page.wait_for_selector("text=Try our liquid vitamins, free", timeout=15000)
    page.wait_for_timeout(600)
    mtxt = page.inner_text("#tab-body")
    check("seats: after joining, the member works the owner's campaigns", "Try our liquid vitamins, free" in mtxt, mtxt[:300])
    shot(page, "member-shared-dashboard-desktop")
    page.evaluate("go('dashboard','NatBrand')")
    page.wait_for_selector("text=You are on the", timeout=15000)
    page.wait_for_timeout(500)
    btxt = page.inner_text("#tab-body")
    check("seats: the member's brand tab is the read-only team view", "account owner manages this brand profile" in btxt, btxt[:300])
    shot(page, "member-brand-view-desktop")
    ctx.close()

    # owner removes the seat; the member's access ends
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "brand351@fixtures.dev", "BrandPass!351")
    page.evaluate("go('dashboard','NatBrand')")
    page.wait_for_selector("#nat-seats >> text=member351@fixtures.dev", timeout=15000)
    page.get_by_role("button", name="Remove").first.click()
    page.wait_for_timeout(1800)
    seats_txt = page.inner_text("#nat-seats")
    check("seats: removal reads back in the owner's panel", "member351@fixtures.dev" not in seats_txt, seats_txt[:300])
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "member351@fixtures.dev", "MemberPass!351")
    page.evaluate("go('dashboard','NatCampaigns')")
    page.wait_for_timeout(2500)
    mtxt = page.inner_text("body")
    check("seats: after removal the shared campaign is gone for the member", "Try our liquid vitamins, free" not in mtxt, mtxt[:300])
    ctx.close()

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\nqa-build351: {len(results) - len(fails)} passed, {len(fails)} failed")
if fails:
    print("FAILURES:\n - " + "\n - ".join(fails))
    sys.exit(1)
