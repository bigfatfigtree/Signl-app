import sys, os, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8952"
OUT = "/home/hatch/workspace/signl-app-build334/docs/build-334-proof"
os.makedirs(OUT, exist_ok=True)
META = json.load(open("/tmp/qa334/db.json.walkin.json"))
CODE = META["code"]
TOKEN = META["reportToken"]
BOOKING = "booking-proof-334"
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

def hide_fixed(page):
    page.evaluate("""() => { document.querySelectorAll('body *').forEach((n) => { if (['fixed','sticky'].includes(getComputedStyle(n).position)) { n.dataset.qaHidden = '1'; n.style.display = 'none'; } }); }""")

def show_fixed(page):
    page.evaluate("""() => { document.querySelectorAll('[data-qa-hidden]').forEach((n) => { n.style.display = ''; delete n.dataset.qaHidden; }); }""")

def login(page, email):
    r = page.evaluate("""async (email) => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email, password:'WalkProof!334'})}); return {status:res.status} }""", email)
    print("login", email, r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2500)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- (a) creator booking card: walk-in QR + big code, 390px ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "maya@proof.test")
    page.evaluate("""() => { go('dashboard', 'My Visits') }""")
    page.wait_for_timeout(2500)
    try:
        page.wait_for_selector("text=Your walk-in code", timeout=12000)
    except Exception as e:
        print("walk-in block never rendered (creator)", e, flush=True)
    block = page.locator(".j334-walkin").first
    txt = block.inner_text()
    check("(a) creator card: walk-in code in big type matches the minted code", CODE in txt, txt[:300])
    check("(a) creator card: the one line (show it at the business)", "Show it at the business" in txt, txt[:300])
    check("(a) creator card: counted line starts at 0 walk-ins", "0 walk-ins counted so far" in txt, txt[:300])
    img_ok = page.evaluate("""async () => { const img = document.querySelector('.j334-walkin .qr-box img'); if (!img) return {ok:false, why:'no img'}; const res = await fetch(img.src); return { ok: res.status === 200, status: res.status, complete: img.complete, nw: img.naturalWidth, box: img.getBoundingClientRect().width }; }""")
    check("(a) creator card: walk-in QR image loads (200, rendered box)", img_ok.get("ok") and img_ok.get("box", 0) > 40, str(img_ok))
    imgs_ok = page.evaluate("""() => Array.from(document.images).every((i) => i.complete && (i.naturalWidth > 0 || i.getBoundingClientRect().width > 0))""")
    check("(a) creator visits at 390px: every image loaded", imgs_ok, "")
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check("(a) creator visits at 390px: no horizontal overflow", not ov, "")
    block.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    block.screenshot(path=f"{OUT}/creator-walkin-card-390.png")
    show_fixed(page)
    print("shot (a) creator 390", flush=True)
    ctx.close()

    # ---------- (b) business booking view: redeem the typed code ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "owner@proof.test")
    page.evaluate("""() => { go('dashboard', 'Visits & Posts') }""")
    page.wait_for_timeout(2500)
    try:
        page.wait_for_selector(".j334-walkin", timeout=12000)
    except Exception as e:
        print("walk-in block never rendered (business)", e, flush=True)
    block = page.locator(".j334-walkin").first
    txt = block.inner_text()
    check("(b) business card: Walk-ins heading + big count at 0", "WALK-INS" in txt.upper() and "customers have shown" in txt and CODE in txt, txt[:300])
    count0 = page.inner_text(f"#walkin-count-{BOOKING}")
    check("(b) business card: big count starts at 0", count0.strip() == "0", count0)
    block.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    block.screenshot(path=f"{OUT}/business-walkin-before-390.png")
    show_fixed(page)
    page.fill(f"#walkin-code-{BOOKING}", CODE)
    page.click("text=Redeem walk-in code")
    page.wait_for_timeout(2500)
    note = page.inner_text(f"#walkin-note-{BOOKING}")
    count1 = page.inner_text(f"#walkin-count-{BOOKING}")
    check("(b) redeem: note counts it in plain words", "Counted. 1 walk-in for this visit." in note, note)
    check("(b) redeem: big count is now 1", count1.strip() == "1", count1)
    block.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    block.screenshot(path=f"{OUT}/business-walkin-after-390.png")
    show_fixed(page)
    print("shot (b) business redeem", flush=True)

    # a fast second submit is the double tap: still one
    page.fill(f"#walkin-code-{BOOKING}", CODE)
    page.click("text=Redeem walk-in code")
    page.wait_for_timeout(2500)
    note2 = page.inner_text(f"#walkin-note-{BOOKING}")
    count2 = page.inner_text(f"#walkin-count-{BOOKING}")
    check("(b) double tap: note says it counts once, count stays 1",
          "counts once" in note2 and count2.strip() == "1", note2 + " | " + count2)
    ctx.close()

    # ---------- (c) the campaign report shows the counted walk-in ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    # The dev server does not mirror the netlify /report/*
    # rewrite, so the proof loads the function's own path for
    # the same page (the -326 battery's shape).
    page.goto(BASE + f"/api/reportpage/{TOKEN}", wait_until="domcontentloaded"); page.wait_for_timeout(2000)
    body = page.inner_text("body")
    check("(c) report page: shows Walk-ins: 1", "Walk-ins: 1" in body, body[:400])
    card = page.locator(".card.walkins").first
    card.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    card.screenshot(path=f"{OUT}/report-walkins-card-390.png")
    page.screenshot(path=f"{OUT}/report-walkins-full-390.png", full_page=True)
    print("shot (c) report 390", flush=True)
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.goto(BASE + f"/api/reportpage/{TOKEN}", wait_until="domcontentloaded"); page.wait_for_timeout(2000)
    card = page.locator(".card.walkins").first
    card.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    card.screenshot(path=f"{OUT}/report-walkins-card-desktop.png")
    print("shot (c) report desktop", flush=True)
    ctx.close()

    browser.close()

passed = sum(1 for r in results if r["pass"])
print(f"\nqa-build334: {passed} passed, {len(results) - passed} failed")
for r in results:
    if not r["pass"]:
        print("FAILED:", r["name"])
sys.exit(0 if passed == len(results) else 1)
