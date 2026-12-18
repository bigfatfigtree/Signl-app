#!/usr/bin/env python3
# Rendered QA for Build -437 Share Card (Creator Tools).
# Drives the real app in Chromium against the local dev server
# seeded by scripts/qa-build437-sharecard-seed.mjs (port 9249).
# Screenshots + exported PNGs land in /tmp/qa437sc/shots/.
import sys, os, json, base64
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright
from PIL import Image
import io

BASE = "http://127.0.0.1:9249"
OUT = "/tmp/qa437sc/shots"
os.makedirs(OUT, exist_ok=True)
DB = "/tmp/qa437sc/db.json"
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
        body: JSON.stringify({ email, password: 'GeoProof!437' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)

def dismiss_popups(page):
    page.evaluate("""() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent !== null);
      const x = btns.find(b => b.textContent.trim() === '\u00d7' || b.getAttribute('aria-label') === 'Close');
      if (x) x.click();
    }""")
    page.wait_for_timeout(400)

def shot(page, name, full=True):
    p = os.path.join(OUT, name)
    page.screenshot(path=p, full_page=full)
    print("SHOT", p)
    return p

def save_dataurl(page, expr, name):
    url = page.evaluate(expr)
    assert url and url.startswith("data:image/png"), f"no png data url for {name}"
    raw = base64.b64decode(url.split(",", 1)[1])
    p = os.path.join(OUT, name)
    open(p, "wb").write(raw)
    im = Image.open(io.BytesIO(raw))
    print("PNG", p, im.size)
    return p, im.size

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    login(page, "maya@b437.dev")
    page.evaluate("() => go('dashboard', 'CreatorTools')")
    page.wait_for_selector("#ct-body", timeout=15000)
    page.wait_for_function("() => { const e = document.getElementById('ct-body'); return e && e.innerText.includes('Share Card'); }", timeout=30000)
    page.wait_for_timeout(800)
    home_txt = page.evaluate("() => document.getElementById('ct-body').innerText")
    check("home: Share Card entry present", "Share Card" in home_txt, home_txt[:400])
    shot(page, "01-ct-home-phone.png")
    ok = page.evaluate("""() => { const b = [...document.querySelectorAll('#ct-body button')].find(e => e.textContent.includes('Share Card')); if (b) { b.click(); return true; } return false; }""")
    check("home: Share Card entry click opens tool", ok)
    page.wait_for_selector("#sc437-canvas .sccv", timeout=15000)
    page.wait_for_timeout(1200)
    dismiss_popups(page)
    facts = page.evaluate("() => document.getElementById('sc437-facts').innerText")
    check("facts: total 21,300", "21,300" in facts, facts)
    check("facts: local reach 8,392", "8,392" in facts, facts)
    check("facts: founding #12", "#12" in facts, facts)
    check("facts: handle + city", "mayacreates" in facts and "Nashville" in facts, facts)
    card_txt = page.evaluate("() => document.getElementById('sc437-canvas').innerText")
    check("card: hero is total followers 21,300", "21,300" in card_txt, card_txt[:300])
    check("card: founding #12 on card", "#12" in card_txt, card_txt[:300])
    check("card: no countdown text", "countdown" not in card_txt.lower() and "opens in" not in card_txt.lower(), card_txt[:300])
    shot(page, "02-tool-default-phone.png")
    ov = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    check("phone: no horizontal overflow", ov <= 0, ov)

    # ---- mid-edit: Wrapped + Sunset + hero=reach + add YouTube ----
    page.evaluate("() => { sc437Set('template','wrapped'); sc437Set('theme','sunset'); sc437Set('hero','reach'); }")
    page.wait_for_timeout(600)
    page.evaluate("() => sc437Plat('youtube')")
    page.wait_for_timeout(1500)
    card_txt = page.evaluate("() => document.getElementById('sc437-canvas').innerText")
    check("edit: wrapped hero is local reach 8,392", "8,392" in card_txt, card_txt[:300])
    check("edit: YouTube on card platforms", "YT" in card_txt, card_txt[:400])
    dismiss_popups(page)
    shot(page, "03-tool-midedit-phone.png")

    # ---- persistence on the server record ----
    try:
        db = json.load(open(DB))
        rec = db.get("user:sc-maya", {})
        st = (rec.get("creator") or {}).get("shareCardSettings") or {}
        check("persist: settings saved server-side", st.get("template") == "wrapped" and st.get("theme") == "sunset" and st.get("hero") == "reach", st)
        check("persist: youtube in platforms", "youtube" in (st.get("platforms") or []), st)
        check("persist: no founding key accepted", "foundingNumber" not in json.dumps(st) and "foundingRank" not in json.dumps(st), st)
    except Exception as e:
        check("persist: settings saved server-side", False, str(e))

    # ---- POST sanitizer: hostile payload ----
    r = page.evaluate("""async () => {
      const res = await fetch('/api/me/creator-tools/share-card', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: { template: 'bogus', theme: 'bogus', format: 'bogus', hero: 'bogus',
          platforms: ['bogus', 'youtube', 'youtube'], niche: 'x'.repeat(200), pos: 999, zoom: 5,
          foundingNumber: 999, show: { founding: true } } }) });
      return { status: res.status, body: await res.json() };
    }""")
    bs = (r.get("body") or {}).get("settings") or {}
    check("sanitize: status 200", r.get("status") == 200, r)
    check("sanitize: template falls back", bs.get("template") == "headliner", bs)
    check("sanitize: platforms filtered+deduped", bs.get("platforms") == ["youtube"], bs)
    check("sanitize: niche capped at 80", len(bs.get("niche") or "") == 80, bs.get("niche"))
    check("sanitize: pos clamped 60 / zoom clamped 100", bs.get("pos") == 60 and bs.get("zoom") == 100, bs)
    check("sanitize: foundingNumber NOT in settings", "foundingNumber" not in bs, bs)
    # restore a clean state for the export shots
    page.evaluate("() => { sc437Set('template','wrapped'); sc437Set('theme','sunset'); }")
    page.wait_for_timeout(900)

    # ---- PNG exports: every template, story; headliner feed too ----
    for tpl in ["headliner", "baseball", "nineties", "wrapped", "sixties"]:
        page.evaluate(f"() => sc437Set('template','{tpl}')")
        page.wait_for_timeout(400)
        _, size = save_dataurl(page, "async () => await window.__sc437.dataUrl('story')", f"png-{tpl}-story.png")
        check(f"png {tpl} story is 1080x1920", size == (1080, 1920), size)
    page.evaluate("() => sc437Set('template','headliner')")
    page.wait_for_timeout(400)
    _, size = save_dataurl(page, "async () => await window.__sc437.dataUrl('feed')", "png-headliner-feed.png")
    check("png headliner feed is 1080x1350", size == (1080, 1350), size)

    # ---- copy link really copies the profile URL ----
    facts2 = page.evaluate("() => window.__sc437.facts()")
    check("facts: profileUrl is her brand page", facts2.get("profileUrl") == "https://app.magpielocal.com/c/mayacreates", facts2.get("profileUrl"))
    ctx.close()

    # ---- desktop ----
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
    dpage = ctx2.new_page()
    login(dpage, "maya@b437.dev")
    dpage.evaluate("() => go('dashboard', 'CreatorTools')")
    dpage.wait_for_selector("#ct-body", timeout=15000)
    dpage.wait_for_timeout(1200)
    dpage.evaluate("""() => { const b = [...document.querySelectorAll('#ct-body button')].find(e => e.textContent.includes('Share Card')); if (b) b.click(); }""")
    dpage.wait_for_selector("#sc437-canvas .sccv", timeout=15000)
    dpage.wait_for_timeout(1200)
    check("desktop: tool renders", dpage.evaluate("() => !!document.querySelector('#sc437-canvas .sccv')"))
    dismiss_popups(dpage)
    shot(dpage, "04-tool-desktop.png", full=False)
    ctx2.close()
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
if failed:
    print("FAILED:", "; ".join(failed))
    sys.exit(1)
