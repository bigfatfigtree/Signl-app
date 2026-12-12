import sys, os, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

ST = json.load(open("/home/hatch/workspace/signl-app-build335/.qa-tmp/qa335-state.json"))
BASE = ST["base"]
OUT = "/home/hatch/workspace/signl-app-build335/docs/build-335-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

def login(page, email, pw):
    r = page.evaluate("""async ([email, pw]) => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email, password: pw})}); return {status:res.status} }""", [email, pw])
    print("login", email, r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2500)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- (1) campaign report: the License this post action ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    # The report logo is referenced by absolute https origin; in
    # the local dev chain, fulfill it from the repo's real asset
    # so the loaded-image assertion stays honest.
    page.route("**/assets/logo.png", lambda route: route.fulfill(path="/home/hatch/workspace/signl-app-build335/public/assets/logo.png"))
    page.goto(BASE + "/api/reportpage/" + ST["reportToken"], wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    body = page.inner_text("body")
    check("(1) report license card: heading LICENSE THIS POST", "LICENSE THIS POST" in body, body[:600])
    check("(1) report license card: creator's listed fee $80 shown big", "$80" in body, body[:600])
    check("(1) report license card: standard terms in plain words", ("repost this post and run it as an ad for 90 days" in body) and ("never longer" in body) and ("owns this content, always" in body), body[:800])
    href = page.get_attribute(".license .act", "href")
    check("(1) report action deep-links into the app on this post", href is not None and ("licensePost=" + ST["postId"]) in href, str(href))
    imgs_ok = page.evaluate("""() => Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)""")
    check("(1) report page: every image loaded", imgs_ok, "")
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check("(1) report page at 390px: no horizontal overflow", not ov, "")
    card = page.locator(".license").first
    card.scroll_into_view_if_needed(); page.wait_for_timeout(500)
    card.screenshot(path=f"{OUT}/report-license-action-390.png")
    print("shot (1)", flush=True)
    ctx.close()

    # ---------- (2) business: deep link lands on the post, one click sends ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.on("dialog", lambda d: d.accept())
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, ST["bizEmail"], ST["bizPw"])
    page.goto(BASE + "/?licensePost=" + ST["postId"], wait_until="domcontentloaded"); page.wait_for_timeout(3500)
    body = page.inner_text("body")
    check("(2) deep link lands the business on Posts & licenses", "Posts" in body and "licenses" in body.lower(), body[:400])
    row = page.locator(f"[data-lic-post='{ST['postId']}']").first
    rowtxt = row.inner_text()
    check("(2) the post's row offers License this post at $80", "License this post" in rowtxt and "$80" in rowtxt, rowtxt[:400])
    check("(2) the row says native share only until licensed", "Native share only" in rowtxt, rowtxt[:400])
    row.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    row.screenshot(path=f"{OUT}/business-library-license-action-390.png")
    print("shot (2)", flush=True)
    row.locator("button", has_text="License this post").first.click()
    page.wait_for_timeout(2500)
    pend = page.evaluate("""async () => { const res = await fetch('/api/license-requests'); const d = await res.json(); return (d.licenseRequests || []).map(l => ({status: l.status, fee: l.fee})); }""")
    check("(2) one click sent the request: pending at $80 on the business's list", any(x["status"] == "pending" and x["fee"] == 80 for x in pend), str(pend))
    ctx.close()

    # ---------- (3) creator: one-tap approve ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.on("dialog", lambda d: d.accept())
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, ST["creatorEmail"], ST["creatorPw"])
    page.evaluate("""() => { go('dashboard', 'My Visits') }""")
    page.wait_for_timeout(3000)
    try:
        page.wait_for_selector("text=License request:", timeout=12000)
    except Exception as e:
        print("creator license request card never rendered", e, flush=True)
    body = page.inner_text("body")
    check("(3) creator sees the license request on the visit card at their $80 fee", "License request:" in body and "$80" in body, body[:800])
    notice = page.locator(".notice", has_text="License request:").first
    notice.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    notice.screenshot(path=f"{OUT}/creator-license-approval-390.png")
    print("shot (3)", flush=True)
    page.locator("button", has_text="Approve license").first.click()
    page.wait_for_timeout(2500)
    granted = page.evaluate("""async () => { const res = await fetch('/api/license-requests'); const d = await res.json(); return (d.licenseRequests || []).map(l => ({status: l.status, fee: l.fee, termsDays: l.termsDays, grantedAt: l.grantedAt})); }""")
    check("(3) one tap granted it: status granted, fee 80, termsDays 90, grantedAt stamped", any(x["status"] == "granted" and x["fee"] == 80 and x["termsDays"] == 90 and x["grantedAt"] for x in granted), str(granted))
    ctx.close()

    # ---------- (4) the granted license shows back on the report ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.route("**/assets/logo.png", lambda route: route.fulfill(path="/home/hatch/workspace/signl-app-build335/public/assets/logo.png"))
    page.goto(BASE + "/api/reportpage/" + ST["reportToken"], wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    body = page.inner_text("body")
    check("(4) report now reads Licensed, 90 days, $80 in plain words", "Licensed · 90 days · $80" in body, body[:800])
    check("(4) report states what the license covers and who owns the content", ("repost this post and run it as an ad" in body) and ("owns this content, always" in body), body[:800])
    card = page.locator(".license").first
    card.scroll_into_view_if_needed(); page.wait_for_timeout(500)
    card.screenshot(path=f"{OUT}/report-license-granted-390.png")
    print("shot (4)", flush=True)
    ctx.close()

    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"\nqa-build335: {len(results) - len(fails)}/{len(results)} passed", flush=True)
sys.exit(1 if fails else 0)
