#!/usr/bin/env python3
# Rendered QA for Build -450: Share Kit edit round trip + load speed.
# Drives the real app in Chromium against two local dev servers:
#   BEFORE (pristine -449) on :9449, AFTER (-450) on :9450,
# each seeded by scripts/qa-build450-kit-seed.mjs with the same two
# fixture creators (Kit Alpha / Miami, Kit Beta / Austin).
# Load timing runs throttled (Fast-3G-ish + 4x CPU, phone viewport,
# cold cache per run). Screenshots land in ~/workspace/share-kit-450-proof/.
import sys, os, json, time, hashlib, statistics
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright
from PIL import Image
import io

BEFORE = "http://127.0.0.1:9449"
AFTER = "http://127.0.0.1:9450"
OUT = os.path.expanduser("~/workspace/share-kit-450-proof")
os.makedirs(OUT, exist_ok=True)
PW = "KitProof!450"
ALPHA = "alpha@kit450.dev"
BETA = "beta@kit450.dev"
MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if (extra and not cond) else ""))

def sha(b): return hashlib.sha256(b).hexdigest()[:16]

def mobile_ctx(browser, dsf=3):
    return browser.new_context(viewport={"width": 390, "height": 844},
                               device_scale_factor=dsf, is_mobile=True, has_touch=True,
                               user_agent=MOBILE_UA, accept_downloads=True)

def login_fetch(page, base, email):
    r = page.evaluate("""async ([email, pw]) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw }) });
      return { status: res.status };
    }""", [email, PW])
    assert r["status"] == 200, f"login failed for {email}: {r}"

def wait_save(page, timeout=20000):
    page.wait_for_function(
        "() => { const el = document.getElementById('sc437-savestate'); return el && el.textContent.includes('Saved to your account'); }",
        timeout=timeout)

def feed_html(page):
    return page.eval_on_selector("#kit-canvas-feed", "el => el.innerHTML")

def measure(browser, base, runs=3, shell_probe=False):
    times, photo_times, shell_ms = [], [], None
    for i in range(runs):
        ctx = mobile_ctx(browser, dsf=2)
        page = ctx.new_page()
        cdp = ctx.new_cdp_session(page)
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions",
                 {"offline": False, "latency": 150,
                  "downloadThroughput": 1.6 * 1024 * 1024 / 8,
                  "uploadThroughput": 750 * 1024 / 8})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        t0 = time.time()
        page.goto(base + "/kit/kitalpha", wait_until="commit")
        if shell_probe and i == 0:
            deadline = time.time() + 30
            while time.time() < deadline:
                seen = page.evaluate("""() => {
                  const h = document.querySelector('.claim-shell-invite h1');
                  const card = document.querySelector('#kit-canvas-feed .sccv');
                  return { shell: h ? h.textContent : null, card: !!card };
                }""")
                if seen["shell"] == "Your share kit" and shell_ms is None:
                    shell_ms = round((time.time() - t0) * 1000)
                if seen["card"]:
                    break
                time.sleep(0.1)
        page.wait_for_selector("#kit-canvas-feed .sccv", timeout=90000)
        times.append(round((time.time() - t0) * 1000))
        try:
            page.wait_for_function(
                "() => { const img = document.querySelector('#kit-canvas-feed img'); return !img || (img.complete && img.naturalWidth > 0); }",
                timeout=30000)
            photo_times.append(round((time.time() - t0) * 1000))
        except Exception:
            photo_times.append(None)
        ctx.close()
    return times, photo_times, shell_ms

with sync_playwright() as pw:
    browser = pw.chromium.launch()

    # ---------- (d) load measurements, before vs after ----------
    b_times, b_photo, _ = measure(browser, BEFORE)
    a_times, a_photo, shell_ms = measure(browser, AFTER, shell_probe=True)
    print(f"LOAD before (-449): card-visible {b_times} median {statistics.median(b_times)}ms; photo {b_photo}")
    print(f"LOAD after  (-450): card-visible {a_times} median {statistics.median(a_times)}ms; photo {a_photo}; shell paint {shell_ms}ms")
    check("load: after median <= before median",
          statistics.median(a_times) <= statistics.median(b_times),
          f"before {statistics.median(b_times)} after {statistics.median(a_times)}")
    check("load: kit shell is in the first paint (after)", shell_ms is not None and shell_ms < statistics.median(a_times),
          f"shell {shell_ms}")

    # ---------- kit top, signed out ----------
    ctx = mobile_ctx(browser)
    page = ctx.new_page()
    page.goto(AFTER + "/kit/kitalpha", wait_until="domcontentloaded")
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    page.wait_for_timeout(600)
    edit_btn = page.locator(".kit449-editbtn")
    check("kit top (signed out): Edit your card button present at top", edit_btn.count() == 1 and edit_btn.is_visible())
    page.screenshot(path=f"{OUT}/kit-top-edit-signedout.png")
    orig_html = feed_html(page)
    check("kit initial design is default (headliner/magpie)",
          "sccv-bb-stage" not in orig_html and "--g1: #2f6bff" in orig_html, orig_html[:200])

    # (b) signed-out edit path: Edit -> sign-in -> editor -> Done -> kit
    edit_btn.click()
    page.wait_for_selector("#si-email", timeout=30000)
    check("signed-out Edit lands on the sign-in form", True)
    page.fill("#si-email", ALPHA)
    page.fill("#si-password", PW)
    page.evaluate("""() => { const f = document.getElementById('si-email').closest('form'); if (f) f.requestSubmit(); }""")
    page.wait_for_selector("#sc437-canvas .sccv", timeout=60000)
    retbar = page.locator(".kit450-retbar")
    check("after sign-in the editor opens on its own, return bar showing",
          retbar.count() == 1 and "back to my share kit" in retbar.inner_text())
    page.locator(".kit450-retbar button").click()
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    check("Done from the post-sign-in editor returns to the kit", True)
    ctx.close()

    # ---------- (a) signed-in owner round trip ----------
    ctx = mobile_ctx(browser)
    page = ctx.new_page()
    page.goto(AFTER + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(800)
    login_fetch(page, AFTER, ALPHA)
    page.goto(AFTER + "/kit/kitalpha", wait_until="domcontentloaded")
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    page.wait_for_timeout(600)
    check("kit top (signed in): Edit your card button present",
          page.locator(".kit449-editbtn").count() == 1)
    page.screenshot(path=f"{OUT}/kit-top-edit-signedin.png")
    with page.expect_download(timeout=30000) as dl:
        page.click("button:has-text('Download Feed PNG')")
    orig_path = f"{OUT}/alpha-feed-before.png"
    dl.value.save_as(orig_path)
    orig_bytes = open(orig_path, "rb").read()
    im = Image.open(io.BytesIO(orig_bytes))
    check("original kit Feed PNG is 1080x1350", im.size == (1080, 1350), im.size)

    page.click(".kit449-editbtn")
    page.wait_for_selector("#sc437-canvas .sccv", timeout=60000)
    check("owner Edit opens the Share Card editor with the return bar",
          page.locator(".kit450-retbar").count() == 1)
    page.wait_for_timeout(500)
    page.screenshot(path=f"{OUT}/editor-return-bar.png")
    page.click('.sc437-tpl[data-tpl="baseball"]')
    page.click('.sc437-theme[data-theme="sunset"]')
    wait_save(page)
    page.click('#sc437-fmtseg button[data-fmt="feed"]')
    wait_save(page)
    with page.expect_download(timeout=30000) as dl2:
        page.click("button.sc437-sharebtn.primary")
    dl2.value.save_as(f"{OUT}/alpha-feed-editor.png")
    editor_bytes = open(f"{OUT}/alpha-feed-editor.png", "rb").read()

    page.locator(".kit450-retbar button").click()
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    page.wait_for_timeout(800)
    new_html = feed_html(page)
    check("returned kit shows the NEW template (baseball)", "sccv-bb-stage" in new_html, new_html[:200])
    check("returned kit shows the NEW gradient (sunset)", "--g1: #ff5f6d" in new_html, new_html[:300])
    page.screenshot(path=f"{OUT}/kit-returned-new-design.png")
    with page.expect_download(timeout=30000) as dl3:
        page.click("button:has-text('Download Feed PNG')")
    dl3.value.save_as(f"{OUT}/alpha-feed-after.png")
    new_bytes = open(f"{OUT}/alpha-feed-after.png", "rb").read()
    im2 = Image.open(io.BytesIO(new_bytes))
    check("returned kit Feed PNG is 1080x1350", im2.size == (1080, 1350), im2.size)
    check("returned kit PNG differs from the pre-edit PNG", sha(new_bytes) != sha(orig_bytes),
          f"orig {sha(orig_bytes)} new {sha(new_bytes)}")
    a = Image.open(io.BytesIO(editor_bytes)).convert("RGB")
    b = Image.open(io.BytesIO(new_bytes)).convert("RGB")
    if a.size == b.size:
        import numpy as np
        diff = float(np.abs(np.asarray(a, dtype=int) - np.asarray(b, dtype=int)).mean())
    else:
        diff = -1
    print(f"PNG editor-vs-kit mean abs pixel diff: {diff}")
    check("returned kit PNG matches the editor PNG (mean abs diff < 2)", 0 <= diff < 2, diff)
    ctx.close()

    # ---------- signed-in NON-owner ----------
    ctx = mobile_ctx(browser)
    page = ctx.new_page()
    page.goto(AFTER + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(800)
    login_fetch(page, AFTER, BETA)
    page.goto(AFTER + "/kit/kitalpha", wait_until="domcontentloaded")
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    page.click(".kit449-editbtn")
    page.wait_for_timeout(1200)
    note = page.locator("#kit449-note").inner_text()
    check("non-owner Edit does not open the editor; note names whose kit it is",
          "This is @kitalpha" in note and page.locator("#sc437-canvas").count() == 0, note[:200])
    page.click("button:has-text('Open my share kit')")
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    caps = page.locator(".kit448-cap").first.inner_text()
    check("non-owner can fan to their own kit from the note", "ref=kitbeta" in caps, caps[:200])
    tools = page.evaluate("""async () => {
      const r = await fetch('/api/me/creator-tools');
      const d = await r.json();
      const sc = (d && d.tools && d.tools.shareCard) || (d && d.shareCard) || null;
      return sc ? (sc.settings || null) : null;
    }""")
    check("Beta's saved card settings are untouched (null)", tools is None, json.dumps(tools)[:200])
    ctx.close()

    # ---------- (c) second fixture untouched ----------
    ctx = mobile_ctx(browser)
    page = ctx.new_page()
    page.goto(AFTER + "/kit/kitbeta", wait_until="domcontentloaded")
    page.wait_for_selector("#kit-canvas-feed .sccv", timeout=60000)
    beta_html = feed_html(page)
    check("Beta kit still shows the default design",
          "sccv-bb-stage" not in beta_html and "--g1: #2f6bff" in beta_html, beta_html[:200])
    with page.expect_download(timeout=30000) as dl4:
        page.click("button:has-text('Download Feed PNG')")
    dl4.value.save_as(f"{OUT}/beta-feed-untouched.png")
    imb = Image.open(io.BytesIO(open(f"{OUT}/beta-feed-untouched.png", "rb").read()))
    check("Beta Feed PNG is 1080x1350", imb.size == (1080, 1350), imb.size)
    ctx.close()

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} checks pass" + (f"; FAILURES: {fails}" if fails else ""))
sys.exit(1 if fails else 0)
