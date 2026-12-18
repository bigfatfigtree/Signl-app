#!/usr/bin/env python3
# Rendered QA for Build -439: Magpie Merch menu entry.
# Drives the real app in Chromium against the local dev server
# seeded by scripts/qa-build439-merch-seed.mjs (port 9251).
# TRUE viewport screenshots only (no stitched full-page shots).
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9251"
OUT = "/home/hatch/workspace/merch-menu-439-proof"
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
        body: JSON.stringify({ email, password: 'GeoProof!439' }) });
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
      const last = rows[rows.length - 1];
      const imgs = [...panel.querySelectorAll('img')];
      return {
        rowCount: rows.length,
        lastLabel: last ? last.textContent.trim() : '',
        lastTag: last ? last.tagName : '',
        lastHref: last ? (last.getAttribute('href') || '') : '',
        lastTarget: last ? (last.getAttribute('target') || '') : '',
        merchCount: rows.filter(r => r.textContent.includes('Magpie Merch')).length,
        imgsOk: imgs.every(i => i.complete && i.naturalWidth > 0),
        imgCount: imgs.length,
      };
    }""")

def scroll_menu_bottom(page):
    page.evaluate("""() => {
      const panel = document.querySelector('#hamburger137 .ham137-panel');
      const rows = [...panel.querySelectorAll('.more-row')];
      const last = rows[rows.length - 1];
      if (last) last.scrollIntoView({ block: 'end' });
      if (panel) panel.scrollTop = panel.scrollHeight;
    }""")
    page.wait_for_timeout(500)

ROLES = [
    ("creator", "creator@b439.dev"),
    ("business", "biz@b439.dev"),
    ("partner", "partner@b439.dev"),
    ("admin", "admin@b439.dev"),
]

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")

    # ---- phone: 390x844 @3x = 1170x2532 ----
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    for role, email in ROLES:
        login(page, email)
        dismiss_popups(page)
        open_menu(page)
        f = menu_facts(page)
        check(f"phone {role}: Magpie Merch present exactly once", f["merchCount"] == 1, f)
        check(f"phone {role}: Magpie Merch is the LAST menu row", f["lastLabel"] == "Magpie Merch", f)
        check(f"phone {role}: row is a link to the shop, new tab", f["lastTag"] == "A" and f["lastHref"] == "https://magpielocal.com/shop/" and f["lastTarget"] == "_blank", f)
        check(f"phone {role}: menu images loaded", f["imgsOk"], f)
        scroll_menu_bottom(page)
        p = os.path.join(OUT, f"menu-{role}-phone.png")
        page.screenshot(path=p)  # viewport only
        print("SHOT", p)
        page.evaluate("() => closeHamburger137()")
        page.wait_for_timeout(500)
    ctx.close()

    # ---- desktop: 1440x900 @2x ----
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page = ctx.new_page()
    for role, email in ROLES:
        login(page, email)
        dismiss_popups(page)
        if role == "admin":
            rail = page.evaluate("""() => {
              const foot = document.querySelector('.rail-foot');
              if (!foot) return { found: false };
              const btns = [...foot.querySelectorAll('button')];
              const labels = btns.map(b => b.textContent.trim());
              return { found: true, labels };
            }""")
            check("desktop admin: rail foot carries Magpie Merch above Sign out",
                  rail.get("found") and rail.get("labels", [])[:2] == ["Magpie Merch", "Sign out"], rail)
            p = os.path.join(OUT, "rail-admin-desktop.png")
            page.screenshot(path=p)
            print("SHOT", p)
        open_menu(page)
        f = menu_facts(page)
        check(f"desktop {role}: Magpie Merch is the LAST menu row", f["lastLabel"] == "Magpie Merch" and f["merchCount"] == 1, f)
        check(f"desktop {role}: row is a link to the shop, new tab", f["lastTag"] == "A" and f["lastHref"] == "https://magpielocal.com/shop/" and f["lastTarget"] == "_blank", f)
        check(f"desktop {role}: menu images loaded", f["imgsOk"], f)
        scroll_menu_bottom(page)
        p = os.path.join(OUT, f"menu-{role}-desktop.png")
        page.screenshot(path=p)
        print("SHOT", p)
        page.evaluate("() => closeHamburger137()")
        page.wait_for_timeout(500)
    ctx.close()
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\nqa-build439-merch: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("FAILURES:", " | ".join(failed))
    sys.exit(1)
