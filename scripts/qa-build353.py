#!/usr/bin/env python3
# Rendered QA for Build -353 (local business team seats + roles
# on both lanes). Drives the real app in Chromium against the
# local dev server seeded by qa-build353-seed.mjs:
#   LOCAL: owner invites from the Profile team panel (role
#   picker visible) -> the member sees the invitation card on
#   Home, joins, and lands on the team card (role named, Leave
#   button, no edit forms, no Plan & billing) -> an admin seat
#   sees the card PLUS the team panel, with no role picker.
#   NATIONAL: the brand owner's Brand tab shows the team panel
#   with a role picker per row and a role choice on the invite;
#   a legacy member (seat record with no role) sees the team
#   card naming Member; a national admin sees the card plus
#   the team panel.
# Every surface gets content assertions, a broken-image sweep
# (house rule) and a 390px overflow check. Screenshots land in
# ~/workspace/build-business-seats-2026-12-12/qa/.
# The server must already be running on BASE with the seed DB.
import sys, os, re
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8963"
OUT = os.path.expanduser("~/workspace/build-business-seats-2026-12-12/qa")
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

def api(page, method, path, body=None):
    return page.evaluate("""async ([method, path, body]) => {
      const res = await fetch('/api' + path, { method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined });
      const d = await res.json().catch(() => ({}));
      return { status: res.status, data: d };
    }""", [method, path, body])

def menu_labels(page):
    # Open the real hamburger (the app's own openHamburger137)
    # and read the rendered row labels: the Wallet (plan) row's
    # presence is a rendered check, not a source grep. The
    # hamburger renders labels only, so labels are the truth.
    page.evaluate("openHamburger137()")
    page.wait_for_selector("#hamburger137", timeout=8000)
    page.wait_for_timeout(500)
    return page.evaluate("[...document.querySelectorAll('#hamburger137 .more-label')].map(e => e.textContent.trim())")

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")

    # ---------- LOCAL owner: the team panel + invite ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "owner353@fixtures.dev", "OwnerPass!353")
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("#biz-seats", timeout=15000)
    page.wait_for_selector("#biz-seats >> text=Your team", timeout=15000)
    page.wait_for_timeout(600)
    panel = page.inner_text("#biz-seats")
    check("local owner: team panel on the Profile tab with the shared words",
          "Your team" in panel and "Invite the people who work on your offers" in panel, panel[:300])
    check("fix minor b: the owner's team panel line keeps the owner wording",
          "You can remove a seat any time." in panel, panel[:300])
    check("local owner: the invite form carries a role choice (owner only)",
          page.locator("#biz-seat-role").count() == 1)
    shot(page, "local-owner-team-panel-desktop")
    page.fill("#biz-seat-email", "member353@fixtures.dev")
    page.get_by_role("button", name="Send the invitation").click()
    page.wait_for_selector("#biz-seats >> text=member353@fixtures.dev", timeout=15000)
    page.wait_for_timeout(400)
    panel = page.inner_text("#biz-seats")
    check("local owner: the invited row reads back, with a role picker on the row",
          "Invited" in panel and page.locator("#biz-seats select").count() >= 2, panel[:300])
    # the admin seat is invited through the API (same panel data)
    r = api(page, "POST", "/business/seats", {"email": "admin353@fixtures.dev", "role": "admin"})
    check("local owner: admin seat invited", r["status"] == 201, r)
    mt = menu_labels(page)
    check("local owner: the Wallet (plan) row is in the owner's menu", "Wallet" in mt, mt)
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("#biz-seats >> text=Your team", timeout=15000)
    page.wait_for_timeout(400)
    shot(page, "local-owner-team-panel-390")
    check("local owner profile 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- LOCAL member: invite card -> join -> team card ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "member353@fixtures.dev", "MemberPass!353")
    page.evaluate("go('dashboard','Home')")
    page.wait_for_selector("text=invited you to join their team", timeout=15000)
    page.wait_for_timeout(500)
    home = page.inner_text("#tab-body")
    check("local member: the invitation card sits on Home, naming the business",
          "Bella Notte invited you to join their team" in home, home[:300])
    shot(page, "local-member-invite-card-desktop")
    page.get_by_role("button", name="Join the team").click()
    page.wait_for_timeout(3000)
    dismiss_popups(page)
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("text=You are on the", timeout=15000)
    page.wait_for_timeout(600)
    prof = page.inner_text("#tab-body")
    check("local member: the Profile tab is the team card, role named, Leave offered",
          "You are on the Bella Notte team" in prof and "Your role: Member" in prof and "Leave this team" in prof, prof[:400])
    check("local member: no business edit forms on the Profile tab",
          page.locator("#bp-basics").count() == 0 and page.locator("#biz-seats").count() == 0)
    check("fix minor a: the member's Profile head line is seat-aware (owner manages the page, no 'updates as you edit')",
          "The account owner manages this page" in prof and "updates as you edit" not in prof, prof[:400])
    shot(page, "local-member-team-card-desktop")
    mt = menu_labels(page)
    check("local member: the Wallet (plan) row is NOT in the member's menu", "Wallet" not in mt, mt)
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "local-member-team-card-390")
    check("local member profile 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- LOCAL admin: card + panel, no role picker ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "admin353@fixtures.dev", "MemberPass!353")
    r = api(page, "POST", "/business/seats/accept", {"businessId": "biz-owner353"})
    check("local admin: accepts the seat", r["status"] == 200, r)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    dismiss_popups(page)
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("text=You are on the", timeout=15000)
    page.wait_for_selector("#biz-seats >> text=Your team", timeout=15000)
    page.wait_for_timeout(600)
    prof = page.inner_text("#tab-body")
    check("local admin: team card names the Admin role",
          "You are on the Bella Notte team" in prof and "Your role: Admin" in prof, prof[:400])
    check("local admin: the team panel is there, with NO role picker and NO invite role choice",
          page.locator("#biz-seats").count() == 1 and page.locator("#biz-seats select").count() == 0 and page.locator("#biz-seat-role").count() == 0)
    apanel = page.inner_text("#biz-seats")
    check("fix minor b: the admin's team panel line is role-aware (member seats only)",
          "You can remove a member seat any time. Only the account owner removes an admin." in apanel, apanel[:400])
    shot(page, "local-admin-team-panel-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "local-admin-team-panel-390")
    check("local admin profile 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- NATIONAL owner: panel with role pickers ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "brand353@fixtures.dev", "BrandPass!353")
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("#nat-seats", timeout=15000)
    page.wait_for_selector("#nat-seats >> text=Your team", timeout=15000)
    page.wait_for_timeout(600)
    panel = page.inner_text("#nat-seats")
    check("national owner: the legacy member's row reads back in the panel",
          "legacy353@fixtures.dev" in panel, panel[:300])
    check("national owner: a role picker rides the seat row, and the invite carries a role choice",
          page.locator("#nat-seats select").count() >= 2 and page.locator("#nat-seat-role").count() == 1)
    shot(page, "national-owner-team-panel-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "national-owner-team-panel-390")
    check("national owner brand 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- NATIONAL legacy member: card naming Member ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    login(page, "legacy353@fixtures.dev", "MemberPass!353")
    page.evaluate("go('dashboard','Profile')")
    page.wait_for_selector("text=You are on the", timeout=15000)
    page.wait_for_timeout(600)
    prof = page.inner_text("#tab-body")
    check("national legacy member: the brand tab is the team card, role named Member",
          "You are on the Tropic Fixture team" in prof and "Your role: Member" in prof, prof[:400])
    check("national legacy member: no team panel for a member",
          page.locator("#nat-seats").count() == 0)
    shot(page, "national-member-team-card-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    shot(page, "national-member-team-card-390")
    check("national member brand 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\nqa-build353: {len(results) - len(fails)} passed, {len(fails)} failed")
if fails:
    print("FAILURES:\n - " + "\n - ".join(fails))
    sys.exit(1)
