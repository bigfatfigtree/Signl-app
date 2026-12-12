import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8951"
OUT = "/home/hatch/workspace/signl-app-land326/docs/build-328-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

def hide_fixed(page):
    page.evaluate("""() => { document.querySelectorAll('body *').forEach((n) => { if (['fixed','sticky'].includes(getComputedStyle(n).position)) { n.dataset.qaHidden = '1'; n.style.display = 'none'; } }); }""")

def show_fixed(page):
    page.evaluate("""() => { document.querySelectorAll('[data-qa-hidden]').forEach((n) => { n.style.display = ''; delete n.dataset.qaHidden; }); }""")

def login(page, email):
    r = page.evaluate("""async (email) => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email, password:'AudProof!327'})}); return {status:res.status} }""", email)
    print("login", email, r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2000)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- (a) creator audience card EMPTY state, 390px ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "emma@proof.test")
    page.evaluate("""() => { go('dashboard', 'Profile') }""")
    page.wait_for_timeout(2000)
    try:
        page.wait_for_selector("text=Show businesses where your followers live", timeout=12000)
    except Exception as e:
        print("audience empty-state card never rendered", e, flush=True)
    panel = page.locator(".aud-shot-panel").first
    txt = panel.inner_text()
    check("(a) empty state: heading 'Show businesses where your followers live'", "Show businesses where your followers live" in txt, txt[:400])
    check("(a) empty state: where-to-find line (Insights, Audience, Top cities)", "Insights" in txt and "Audience" in txt and "Top cities" in txt, txt[:400])
    check("(a) empty state: payoff line (businesses see your real local percentage)", "businesses see your real local percentage" in txt, txt[:400])
    check("(a) empty state: self-reported state named plainly", "self-reported" in txt and "typed in yourself" in txt, txt[:400])
    btns = panel.locator("button").all_inner_texts()
    check("(a) empty state: exactly one upload button, labeled 'Upload a screenshot'", btns == ["Upload a screenshot"], str(btns))
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check("(a) profile at 390px: no horizontal overflow", not ov, "")
    panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    panel.screenshot(path=f"{OUT}/creator-audience-empty-state-390.png")
    show_fixed(page)
    print("shot (a) 390", flush=True)
    ctx.close()

    # ---------- (a-desktop) same card at desktop width ----------
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "emma@proof.test")
    page.evaluate("""() => { go('dashboard', 'Profile') }""")
    page.wait_for_timeout(2000)
    page.wait_for_selector("text=Show businesses where your followers live", timeout=12000)
    panel = page.locator(".aud-shot-panel").first
    panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    panel.screenshot(path=f"{OUT}/creator-audience-empty-state-desktop.png")
    print("shot (a) desktop", flush=True)
    ctx.close()

    # ---------- (b) creator audience CONFIRM card + landed state ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "maya@proof.test")
    page.evaluate("""() => { go('dashboard', 'Profile') }""")
    page.wait_for_timeout(2000)
    try:
        page.wait_for_selector("text=We read your audience screenshot", timeout=12000)
    except Exception as e:
        print("confirm card never rendered", e, flush=True)
    panel = page.locator(".aud-shot-panel").first
    check("(b) confirm card: read cities prefilled (Virginia Beach 41.2, Nashville 6.8)",
          page.input_value("#aud-city-0") == "Virginia Beach" and page.input_value("#aud-pct-0") == "41.2"
          and page.input_value("#aud-city-3") == "Nashville" and page.input_value("#aud-pct-3") == "6.8",
          panel.inner_text()[:400])
    check("(b) confirm card: follower count from the screenshot rides along",
          page.input_value("#aud-followers") == "12480", "")
    panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    panel.screenshot(path=f"{OUT}/creator-audience-confirm-card-390.png")
    show_fixed(page)
    print("shot (b) confirm", flush=True)

    page.fill("#aud-pct-1", "20")
    page.click("text=These numbers count")
    page.wait_for_timeout(2500)
    panel = page.locator(".aud-shot-panel").first
    txt = panel.inner_text()
    check("(b) after confirm: big local number is the corrected 75.6%", "75.6%" in txt, txt[:400])
    check("(b) after confirm: source badge reads Instagram screenshot", "Instagram screenshot" in txt, txt[:400])
    check("(b) after confirm: market lines landed (Nashville 6.8%, everywhere else 14.5%)",
          "Nashville" in txt and "6.8%" in txt and "14.5%" in txt, txt[:500])
    panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    panel.screenshot(path=f"{OUT}/creator-audience-landed-390.png")
    show_fixed(page)
    print("shot (b) landed", flush=True)

    # ---------- (c) post-insights upload card on completed booking ----------
    page.evaluate("""() => { state.visitsSeg = 'done'; go('dashboard', 'My Visits') }""")
    page.wait_for_timeout(2500)
    body = page.inner_text("body")
    card = page.locator(".shot-upload-card").first
    ctxt = ""
    try:
        ctxt = card.inner_text()
    except Exception as e:
        print("shot-upload-card missing", e, flush=True)
    check("(c) post card: heading 'Skip the typing: use a screenshot'", "Skip the typing" in ctxt, body[:600])
    check("(c) post card: why line (report fills in by itself, no typing numbers)", "the report fills in by itself" in ctxt and "no typing numbers" in ctxt, ctxt[:400])
    cbtns = card.locator("button").all_inner_texts() if ctxt else []
    check("(c) post card: exactly one upload button, labeled 'Upload a screenshot'", cbtns == ["Upload a screenshot"], str(cbtns))
    if ctxt:
        card.scroll_into_view_if_needed(); page.wait_for_timeout(600)
        hide_fixed(page)
        card.screenshot(path=f"{OUT}/creator-post-insights-upload-390.png")
        show_fixed(page)
    print("shot (c)", flush=True)
    ctx.close()

    # ---------- (d) anonymous business public profile ----------
    for label, vp, suffix in [("390", {"width": 390, "height": 844}, "390"), ("desktop", {"width": 1280, "height": 800}, "desktop")]:
        ctx2 = browser.new_context(viewport=vp, device_scale_factor=3 if label == "390" else 1)
        page = ctx2.new_page()
        page.goto(BASE + "/c/mayabites757", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
        body = page.inner_text("body")
        check(f"(d-{label}) public profile: 75.6% local is the number businesses see", "75.6%" in body, body[:600])
        check(f"(d-{label}) public profile: source sentence present",
              "From the creator's Instagram audience screenshot, confirmed by the creator." in body, body[:1200])
        check(f"(d-{label}) public profile: hero source line names the screenshot", "Instagram screenshot" in body, body[:800])
        ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
        check(f"(d-{label}) public profile: no horizontal overflow", not ov, "")
        imgs = page.evaluate("""() => [...document.querySelectorAll('img')].filter(i=>!(i.complete&&i.naturalWidth>0)).length""")
        check(f"(d-{label}) public profile: no broken images", imgs == 0, str(imgs))
        page.screenshot(path=f"{OUT}/business-public-profile-{suffix}.png", full_page=True)
        print(f"shot (d) {label}", flush=True)
        ctx2.close()

    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"qa-build328: {len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
