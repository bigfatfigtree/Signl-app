#!/usr/bin/env python3
# Rendered QA for Build -443: Share Card phone fix + magpielocal.com
# on every card + a "Share Card" row in the creator drawer.
# Drives the real app in Chromium against the local dev server
# seeded by scripts/qa-build437-sharecard-seed.mjs (port 9249).
# TRUE viewport screenshots only (1170x2532 at DSF 3), never
# stitched full-page captures; popups dismissed before shots;
# every <img> in the shot asserted loaded.
import sys, os, json, base64, io
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = "http://127.0.0.1:9249"
OUT = "/home/hatch/workspace/share-card-fix-443-proof"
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
        body: JSON.stringify({ email, password: 'GeoProof!437' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)

def dismiss_popups(page):
    page.evaluate("""() => {
      if (typeof ob342WelcomeClose === 'function') { try { ob342WelcomeClose(false); } catch (e) {} }
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent !== null);
      const x = btns.find(b => b.getAttribute('aria-label') === 'Close');
      if (x) x.click();
    }""")
    page.wait_for_timeout(400)

OVERFLOW_JS = """() => {
  const iw = window.innerWidth;
  const out = { innerWidth: iw, docSW: document.documentElement.scrollWidth,
                bodySW: document.body ? document.body.scrollWidth : null, wide: [] };
  // An element clipped by an in-bounds scroll/hidden ancestor
  // (e.g. the template thumbnail row, overflow-x:auto by design)
  // does not widen the page; only unclipped spill counts.
  const clipped = (el) => {
    let n = el.parentElement;
    while (n && n !== document.body) {
      const cs = getComputedStyle(n);
      if (['auto', 'scroll', 'hidden'].includes(cs.overflowX)) {
        const nr = n.getBoundingClientRect();
        if (nr.left >= -1 && nr.right <= iw + 1) return true;
      }
      n = n.parentElement;
    }
    return false;
  };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (r.right > iw + 1 || r.left < -1)) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed') continue;
      if (clipped(el)) continue;
      out.wide.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), right: Math.round(r.right), w: Math.round(r.width) });
      if (out.wide.length > 12) break;
    }
  }
  return out;
}"""

def imgs_ok(page, scope="body"):
    return page.evaluate("""(scope) => {
      const root = scope === 'body' ? document.body : document.querySelector(scope);
      if (!root) return { ok: false, n: -1 };
      const imgs = [...root.querySelectorAll('img')].filter(i => i.getBoundingClientRect().height > 0);
      return { ok: imgs.every(i => i.complete && i.naturalWidth > 0), n: imgs.length,
               bad: imgs.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')) };
    }""", scope)

def shot(page, name):
    p = os.path.join(OUT, name)
    page.screenshot(path=p)  # viewport only, never full_page
    print("SHOT", p)
    return p

def stage_shot(page, name):
    page.evaluate("() => document.getElementById('sc437-stage').scrollIntoView({block:'start'})")
    page.wait_for_timeout(600)
    return shot(page, name)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    login(page, "maya@b437.dev")

    # ---- Creator Tools home: no overflow ----
    page.evaluate("() => go('dashboard', 'CreatorTools')")
    page.wait_for_selector("#ct-body", timeout=15000)
    page.wait_for_function("() => { const e = document.getElementById('ct-body'); return e && e.innerText.includes('Share Card'); }", timeout=30000)
    page.wait_for_timeout(800)
    dismiss_popups(page)
    ov = page.evaluate(OVERFLOW_JS)
    check("ct home: no horizontal overflow", ov["docSW"] <= ov["innerWidth"] and ov["bodySW"] <= ov["innerWidth"] and not ov["wide"], ov)

    # ---- Drawer: Share Card row directly under Creator Tools ----
    page.evaluate("() => openHamburger137()")
    page.wait_for_selector("#hamburger137 .more-row", timeout=15000)
    page.wait_for_timeout(600)
    dismiss_popups(page)
    rows = page.evaluate("""() => {
      const groups = [...document.querySelectorAll('#hamburger137 .ev125-group')];
      const g0 = groups[0];
      const labels = g0 ? [...g0.querySelectorAll('.more-row .more-label')].map(e => e.textContent.trim()) : [];
      const title = g0 ? (g0.querySelector('h5') || {}).textContent : '';
      return { title, labels };
    }""")
    check("drawer: first group is 'Your work'", rows["title"] == "Your work", rows)
    i_ct = rows["labels"].index("Creator Tools") if "Creator Tools" in rows["labels"] else -1
    i_sc = rows["labels"].index("Share Card") if "Share Card" in rows["labels"] else -1
    check("drawer: Share Card row directly under Creator Tools", i_ct >= 0 and i_sc == i_ct + 1, rows["labels"])
    io_ = imgs_ok(page, "#hamburger137")
    check("drawer: every img loaded", io_["ok"], io_)
    shot(page, "01-drawer-sharecard-row.png")
    # click the Share Card row -> lands in the editor
    page.evaluate("""() => { const r = [...document.querySelectorAll('#hamburger137 .more-row')].find(e => e.textContent.includes('Share Card')); if (r) r.click(); }""")
    page.wait_for_selector("#sc437-canvas .sccv", timeout=15000)
    page.wait_for_timeout(1200)
    dismiss_popups(page)
    check("drawer: Share Card row opens the editor", page.evaluate("() => !!document.querySelector('#sc437-canvas .sccv')"))

    # ---- Editor, default state: no overflow anywhere ----
    ov = page.evaluate(OVERFLOW_JS)
    check("editor: no horizontal overflow (document)", ov["docSW"] <= ov["innerWidth"], ov)
    check("editor: no horizontal overflow (body)", ov["bodySW"] <= ov["innerWidth"], ov)
    check("editor: no element wider than the phone", not ov["wide"], ov["wide"])
    io_ = imgs_ok(page)
    check("editor: every img loaded", io_["ok"], io_)
    shot(page, "02-editor-top-phone.png")
    stage_shot(page, "03-stage-headliner-story.png")

    # ---- Every template preview at phone width ----
    for tpl in ["baseball", "nineties", "wrapped", "sixties"]:
        page.evaluate(f"() => sc437Set('template','{tpl}')")
        page.wait_for_timeout(700)
        dismiss_popups(page)
        ov = page.evaluate(OVERFLOW_JS)
        check(f"preview {tpl}: no element wider than the phone", not ov["wide"], ov["wide"][:4])
        stage_shot(page, f"04-stage-{tpl}-story.png")
    page.evaluate("() => sc437Set('template','headliner')")
    page.wait_for_timeout(500)

    # ---- Wrapped + Sunset + hero=reach: the named parity bug ----
    page.evaluate("() => { sc437Set('template','wrapped'); sc437Set('theme','sunset'); sc437Set('hero','reach'); }")
    page.wait_for_timeout(900)
    dismiss_popups(page)
    geo = page.evaluate("""() => {
      const st = document.getElementById('sc437-stage').getBoundingClientRect();
      const f = st.width / 1080;
      const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect();
        return { top: Math.round((r.top - st.top) / f), bottom: Math.round((r.bottom - st.top) / f),
                 left: Math.round((r.left - st.left) / f), w: Math.round(r.width / f) }; };
      // The photocard is rotated -1.6deg (as is the export), so
      // its bounding box reads ~18px wide/high; offset* gives the
      // true layout box to compare with the export's numbers.
      const pcEl = document.querySelector('.sccv-wr-photocard');
      const pcOff = pcEl ? { top: pcEl.offsetTop, left: pcEl.offsetLeft, w: pcEl.offsetWidth, bottom: pcEl.offsetTop + pcEl.offsetHeight } : null;
      return { photocard: pcOff, pname: q('.sccv-wr-pname'), body: q('.sccv-wr-body'), bignum: q('.sccv-wr-bignum') };
    }""")
    pc, bd = geo["photocard"], geo["body"]
    check("wrapped preview: photocard at top 150 (export: 150)", pc and abs(pc["top"] - 150) <= 12, geo)
    check("wrapped preview: photocard width 952 (export: 952)", pc and abs(pc["w"] - 952) <= 14, geo)
    check("wrapped preview: body at top 1038 (export: 1038)", bd and abs(bd["top"] - 1038) <= 12, geo)
    check("wrapped preview: name bottom clears the big number", geo["pname"] and geo["bignum"] and geo["pname"]["bottom"] <= geo["bignum"]["top"] + 4, geo)
    stage_shot(page, "05-wrapped-sunset-midedit.png")
    # feed format too
    page.evaluate("() => sc437Set('format','feed')")
    page.wait_for_timeout(700)
    ov = page.evaluate(OVERFLOW_JS)
    check("editor feed format: no element wider than the phone", not ov["wide"], ov["wide"][:4])
    stage_shot(page, "06-stage-wrapped-feed.png")
    page.evaluate("() => { sc437Set('format','story'); sc437Set('theme','magpie'); sc437Set('hero','followers'); }")
    page.wait_for_timeout(600)

    # ---- Exports: every template x both sizes ----
    for tpl in ["headliner", "baseball", "nineties", "wrapped", "sixties"]:
        page.evaluate(f"() => sc437Set('template','{tpl}')")
        page.wait_for_timeout(400)
        for fmt, want in [("story", (1080, 1920)), ("feed", (1080, 1350))]:
            url = page.evaluate(f"async () => await window.__sc437.dataUrl('{fmt}')")
            assert url and url.startswith("data:image/png"), f"no png for {tpl}/{fmt}"
            raw = base64.b64decode(url.split(",", 1)[1])
            p = os.path.join(OUT, f"png-{tpl}-{fmt}.png")
            open(p, "wb").write(raw)
            size = Image.open(io.BytesIO(raw)).size
            check(f"png {tpl} {fmt} is {want[0]}x{want[1]}", size == want, size)
            print("PNG", p, size)
    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} passed")
if fails:
    print("FAILURES:", fails)
    sys.exit(1)
print("ALL PASS")
