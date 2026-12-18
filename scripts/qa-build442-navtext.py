#!/usr/bin/env python3
# Rendered QA for Build -442: blue status TEXT (.ev125-status) removal from nav menus.
# Drives the real app in Chromium against the local dev server
# seeded by scripts/qa-build441-navchips-seed.mjs (port 9253).
# TRUE viewport screenshots only (no stitched full-page shots).
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9253"
OUT = "/home/hatch/workspace/navtext-442-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if (extra and not cond) else ""))

def login(page, email):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    r = page.evaluate("""async (email) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'GeoProof!441' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2500)

def dismiss_popups(page):
    page.evaluate("""() => {
      if (typeof ob342WelcomeClose === 'function') { try { ob342WelcomeClose(false); } catch (e) {} }
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent !== null);
      const x = btns.find(b => b.getAttribute('aria-label') === 'Close');
      if (x) x.click();
    }""")
    page.wait_for_timeout(400)

def open_menu(page):
    dismiss_popups(page)
    page.evaluate("() => openHamburger137()")
    page.wait_for_selector("#hamburger137 .more-row", timeout=15000)
    page.wait_for_timeout(600)
    dismiss_popups(page)

def menu_facts(page):
    return page.evaluate("""() => {
      const panel = document.querySelector('#hamburger137 .ham137-panel');
      const rows = [...panel.querySelectorAll('.more-row')];
      const labels = rows.map(r => { const l = r.querySelector('.more-label'); return l ? l.textContent.trim() : ''; });
      const statuses = [...panel.querySelectorAll('.ev125-status')].map(s => s.textContent.trim());
      const imgs = [...panel.querySelectorAll('img')];
      return {
        rowCount: rows.length,
        labels,
        statuses,
        pillCount: panel.querySelectorAll('.ev219-tag').length,
        imgsOk: imgs.every(i => i.complete && i.naturalWidth > 0),
        imgCount: imgs.length,
      };
    }""")

def scroll_row_into_view(page, label):
    page.evaluate("""(label) => {
      const rows = [...document.querySelectorAll('#hamburger137 .more-row')];
      const row = rows.find(r => { const l = r.querySelector('.more-label'); return l && l.textContent.trim() === label; });
      if (row) row.scrollIntoView({ block: 'center' });
    }""", label)
    page.wait_for_timeout(500)

CHIPS = ["Founding only", "Email", "Seat holders", "In Your campaigns", "Pilot", "In Wallet", "Team admins", "Scoped partners"]
EXPECT = {
    "creator":  {"rows": ["Momentum", "Bench", "Help", "Founding status", "Talk to support"], "shot_row": "Bench"},
    "business": {"rows": ["Book the Block", "Counter", "Applicants"], "shot_row": "Book the Block"},
    "partner":  {"rows": ["Fund terms", "Payout schedule", "Team"], "shot_row": "Fund terms"},
    "admin":    {"rows": ["Preview as business", "Business dashboard", "Preview as creator", "Preview as partner"], "shot_row": "Preview as business"},
}
ROLES = [
    ("creator", "creator@b441.dev"),
    ("business", "biz@b441.dev"),
    ("partner", "partner@b441.dev"),
    ("admin", "admin@b441.dev"),
]

def run_role(page, role, email, tag):
    login(page, email)
    dismiss_popups(page)
    open_menu(page)
    f = menu_facts(page)
    exp = EXPECT[role]
    check(f"{tag} {role}: menu renders rows", f["rowCount"] > 0, f)
    check(f"{tag} {role}: ZERO pill chips (.ev219-tag) in menu", f["pillCount"] == 0, f)
    leaked = [s for s in f["statuses"] if s in CHIPS]
    check(f"{tag} {role}: no chip text rendered as status", leaked == [], {"leaked": leaked, "statuses": f["statuses"]})
    check(f"{tag} {role}: ZERO status annotations (.ev125-status) in menu", f["statuses"] == [], f["statuses"])
    for lbl in exp["rows"]:
        check(f"{tag} {role}: previously-annotated row still present: {lbl}", lbl in f["labels"], f["labels"])
    check(f"{tag} {role}: menu images loaded", f["imgsOk"], f)
    if exp["shot_row"]:
        scroll_row_into_view(page, exp["shot_row"])
    else:
        page.evaluate("() => { const p = document.querySelector('#hamburger137 .ham137-panel'); if (p) p.scrollTop = 0; }")
        page.wait_for_timeout(400)
    p = os.path.join(OUT, f"menu-{role}-{tag}.png")
    page.screenshot(path=p)
    print("SHOT", p)
    page.evaluate("() => closeHamburger137()")
    page.wait_for_timeout(500)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    # phone: 390x844 @3x = 1170x2532 true viewport
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    for role, email in ROLES:
        run_role(page, role, email, "phone")
    ctx.close()
    # desktop: 1440x900 @2x
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page = ctx.new_page()
    for role, email in ROLES:
        run_role(page, role, email, "desktop")
    ctx.close()
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\nqa-build442-navtext: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("FAILURES:", " | ".join(failed))
    sys.exit(1)
