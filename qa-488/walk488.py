# 390px walk of the creator claim signup, before/after modes.
# Usage: PYTHONPATH=~/workspace/xmedium-qa/pylibs python3 /tmp/walk488.py <before|after> <outdir> <port>
import sys, os, time, json, subprocess, signal
from playwright.sync_api import sync_playwright

MODE = sys.argv[1]
OUT = sys.argv[2]
PORT = sys.argv[3] if len(sys.argv) > 3 else "8951"
BASE = f"http://localhost:{PORT}"
os.makedirs(OUT, exist_ok=True)

errors = []

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name), full_page=True)
    print("shot", name)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                              is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

    # ---- Claim flow, London link (reproduces the Shoreditch question) ----
    page.goto(BASE + "/?handle=londonfoodie&market=London", wait_until="load")
    page.wait_for_selector(".c85-wrap", timeout=20000)
    page.wait_for_timeout(1200)
    shot(page, "01-claim-welcome.png")

    page.get_by_role("button", name="Claim my page").click()
    page.wait_for_selector("#c85-localpct", timeout=15000)
    page.wait_for_timeout(600)

    if MODE == "before":
        # native select holds London already; pick Shoreditch in the area select
        page.select_option("#c85-area", "Shoreditch")
        page.wait_for_timeout(300)
        q = page.inner_text("#c85-local-q")
        print("BEFORE local question:", q)
        shot(page, "02-facts-shoreditch-question.png")
    else:
        # type-to-find: a member area name finds the metro
        page.fill("#c85-market-search", "")
        page.click("#c85-market-search")
        page.type("#c85-market-search", "Shored", delay=60)
        page.wait_for_selector("#c85-market-results .c85-mresult", timeout=8000)
        shot(page, "02a-picker-typing-shoreditch.png")
        # a member city of another market finds that market too
        page.fill("#c85-market-search", "")
        page.type("#c85-market-search", "Norfolk", delay=60)
        page.wait_for_timeout(400)
        results = page.inner_text("#c85-market-results")
        print("AFTER results for 'Norfolk':", results.replace("\n", " | "))
        shot(page, "02b-picker-typing-norfolk.png")
        page.click("#c85-market-results .c85-mresult >> nth=0")
        page.wait_for_timeout(300)
        # back to London
        page.fill("#c85-market-search", "")
        page.type("#c85-market-search", "London", delay=60)
        page.wait_for_selector("#c85-market-results .c85-mresult", timeout=8000)
        page.click("#c85-market-results .c85-mresult[data-market='London']")
        page.wait_for_timeout(300)
        page.select_option("#c85-area", "Shoreditch")
        page.wait_for_timeout(300)
        q = page.inner_text("#c85-local-q")
        print("AFTER local question:", q)
        shot(page, "02c-facts-metro-question.png")

    # fill the facts
    page.click("#c85-cats input[data-cat] >> nth=0")
    page.fill("#c85-localpct", "55")
    page.fill("#c85-stack-instagram", "8000")
    page.get_by_role("button", name="Continue").click()
    page.wait_for_timeout(900)

    if MODE == "before":
        shot(page, "03-step3-another-market.png")
        page.click("text=Skip — just my home market")
        page.wait_for_timeout(700)
    else:
        page.wait_for_selector("#c85-remote", timeout=10000)
        shot(page, "03-step3-remote-offers.png")
        page.click("#c85-remote")
        page.wait_for_timeout(200)
        page.get_by_role("button", name="Continue").click()
        page.wait_for_timeout(700)

    # account step
    page.wait_for_selector("#c85-email", timeout=15000)
    shot(page, "04-account.png")
    page.fill("#c85-email", f"walk{MODE}@fixtures.dev")
    page.fill("#c85-password", "walkpassword1")
    page.check("#c85-agree-post")
    page.check("#c85-agree-ftc")
    page.check("#c85-agree-terms")
    t0 = time.time()
    page.click("button[type=submit]")
    page.wait_for_selector("text=You've applied", timeout=30000)
    submit_ms = int((time.time() - t0) * 1000)
    print(f"SUBMIT-TO-DONE ({MODE}): {submit_ms}ms")
    page.wait_for_timeout(800)
    shot(page, "05-done.png")

    me = page.evaluate("async () => { const r = await fetch('/api/auth/me'); const j = await r.json(); return j.user && j.user.creator ? j.user.creator.openToRemoteOffers : 'NO-CREATOR'; }")
    print("openToRemoteOffers on record after signup:", me)

    if MODE == "after":
        # Approve the walk creator via the admin API (own cookie jar),
        # so My Profile renders the full profile form.
        import urllib.request, http.cookiejar
        uid = page.evaluate("async () => { const r = await fetch('/api/auth/me'); const j = await r.json(); return j.user.id; }")
        jar = http.cookiejar.CookieJar()
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        def admin_call(method, path, body=None):
            req = urllib.request.Request(BASE + path, method=method,
                data=json.dumps(body).encode() if body is not None else None,
                headers={"Content-Type": "application/json"})
            with op.open(req) as resp:
                return resp.status, json.loads(resp.read().decode())
        st, _ = admin_call("POST", "/api/auth/login", {"email": "jeff@joinsignl.com", "password": "WalkPass!488x"})
        st2, r2 = admin_call("POST", "/api/admin/review", {"userId": uid, "decision": "approve"})
        print("admin approve walk creator:", st, st2, r2.get("user", {}).get("status"))
        page.reload(wait_until="load")
        page.wait_for_timeout(1500)
        # My Profile: flip it off, save, verify; flip on, save, verify
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_selector("#p-remote-offers", timeout=20000)
        page.wait_for_timeout(500)
        # dismiss any first-run overlay scrim before touching the toggle
        page.evaluate("""() => { if (document.getElementById('ms453-overlay') && typeof ms453OverlayClose === 'function') ms453OverlayClose(); }""")
        page.wait_for_timeout(400)
        el = page.query_selector("#p-remote-offers")
        el.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        shot(page, "06-profile-remote-toggle.png")
        page.evaluate("""() => { const el = document.getElementById('p-remote-offers'); el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); }""")
        page.evaluate("""() => { const f = document.getElementById('p-remote-offers').closest('form'); const b = f.querySelector('button[type=submit]'); if (b) b.click(); }""")
        page.wait_for_timeout(2500)
        me2 = page.evaluate("async () => { const r = await fetch('/api/auth/me'); const j = await r.json(); return j.user.creator.openToRemoteOffers; }")
        print("openToRemoteOffers after profile save OFF:", me2)
        page.evaluate("""() => { const el = document.getElementById('p-remote-offers'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }""")
        page.evaluate("""() => { const f = document.getElementById('p-remote-offers').closest('form'); const b = f.querySelector('button[type=submit]'); if (b) b.click(); }""")
        page.wait_for_timeout(2500)
        me3 = page.evaluate("async () => { const r = await fetch('/api/auth/me'); const j = await r.json(); return j.user.creator.openToRemoteOffers; }")
        print("openToRemoteOffers after profile save ON:", me3)

    # ---- Sign-in entry screen + fourth door (fresh logged-out context) ----
    ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                               user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                               is_mobile=True, has_touch=True)
    p2 = ctx2.new_page()
    p2.on("pageerror", lambda e: errors.append(f"pageerror(signin): {e}"))
    p2.on("console", lambda m: errors.append(f"console.{m.type}(signin): {m.text}") if m.type == "error" else None)
    p2.goto(BASE + "/", wait_until="load")
    p2.wait_for_timeout(1500)
    p2.evaluate("go('signin')")
    p2.wait_for_selector(".signin-join-actions", timeout=15000)
    p2.wait_for_timeout(600)
    shot(p2, "07-signin-doors.png")
    if MODE == "after":
        p2.click("text=Musician, label or music manager? Start here")
        p2.wait_for_selector("text=Just you, a roster, or shows?", timeout=15000)
        p2.wait_for_timeout(500)
        shot(p2, "08-music-split.png")
        print("music door landed on music split: OK")

    browser.close()

print("CONSOLE/PAGE ERRORS:", json.dumps(errors, indent=1) if errors else "none")
