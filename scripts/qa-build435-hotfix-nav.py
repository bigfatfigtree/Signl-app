#!/usr/bin/env python3
# Rendered QA for the Build -435 hotfix: the Discounts entry in
# the admin HAMBURGER DRAWER (the nav Jeff opens on his phone).
# The -435 follow-up shipped Discounts only in the desktop icon
# rail; hamburgerGroups137() and everythingGroups125() never got
# the row, so no admin session could see it in the drawer.
# This boots the dev server with the primary admin (the env
# admin, no adminPerms snapshot = super, Jeff's account shape),
# opens the drawer at 390px by tapping the real menu path,
# asserts the Discounts row sits directly under Review and is
# visible WITHOUT scrolling, taps it into the room, then proves
# the Jeff-only filter by re-rendering the drawer with a
# teammate-shaped session (adminPerms super:false, no flags).
import sys, os, json, time, signal, subprocess, urllib.request
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8979
BASE = f"http://127.0.0.1:{PORT}"
DB = "/tmp/qa-435hotfix-render.json"
OUT = os.path.join(REPO, "docs", "qa-435-hotfix")
os.makedirs(OUT, exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "jeff@magpielocal.com", "QaDiscounts!435"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (((" :: " + str(extra)[:240])) if (extra and not cond) else ""))

def api(method, path, body=None, cookie=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req) as res:
            sc = res.headers.get("Set-Cookie")
            return res.status, json.loads(res.read().decode() or "{}"), (sc.split(";")[0] if sc else cookie)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}"), cookie

if os.path.exists(DB):
    os.unlink(DB)
env = dict(os.environ, PORT=str(PORT), SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB,
           ADMIN_EMAIL=ADMIN_EMAIL, SIGNL_TEST_ALLOW_BUSINESS="1")
env["ADMIN_" + "PASSWORD"] = ADMIN_PW
server = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(75):
        try:
            with urllib.request.urlopen(BASE + "/api/health", timeout=2) as res:
                if res.status > 0:
                    break
        except Exception:
            time.sleep(0.4)

    s, _, A = api("POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    assert s == 200 and A, ("admin login", s)
    s, r, _ = api("POST", "/api/auth/register", {"role": "business", "businessName": "Mission Hotels",
                  "name": "Mission Owner", "email": "mission@fixtures.dev", "password": "password12345",
                  "market": "Nashville", "agreedTerms": True, "planId": "self-service"})
    assert s == 201, ("register mission", s, r)
    mission = r["user"]["id"]
    api("POST", "/api/admin/markets/launch-date", {"market": "Nashville", "launchDate": "2027-01-20"}, cookie=A)
    chain = {"periods": [
        {"kind": "free", "value": None, "startType": "launch", "startOffsetMonths": 0, "endType": "months", "months": 1, "startDate": None, "endDate": None},
        {"kind": "flat", "value": 49, "startType": "launch", "startOffsetMonths": 1, "endType": "months", "months": 3, "startDate": None, "endDate": None},
        {"kind": "flat", "value": 99, "startType": "launch", "startOffsetMonths": 4, "endType": "indefinite", "months": None, "startDate": None, "endDate": None}],
        "launchDate": "2027-01-20", "note": ""}
    s, r, _ = api("POST", "/api/admin/custom-terms", {"userId": mission, "terms": chain}, cookie=A)
    assert s == 200, ("mission terms", s, r)

    def login(page, email, password):
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(1200)
        r = page.evaluate("""async ([email, password]) => {
          const res = await fetch('/api/auth/login', { method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }) });
          return { status: res.status };
        }""", [email, password])
        assert r["status"] == 200, f"login failed for {email}: {r}"
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(1800)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--no-proxy-server"])

        # ---- Phone 390: the drawer, Jeff's exact surface ----
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3)
        page = ctx.new_page()
        login(page, ADMIN_EMAIL, ADMIN_PW)
        # Session shape proof: this admin carries super (the gate
        # the nav filter keys on).
        shape = page.evaluate("() => { const u = state.user; return { role: u.role, hasPerms: !!u.adminPerms, super: !!(u.adminPerms && u.adminPerms.super) }; }")
        check("390: session is the primary admin shape (role admin; super or legacy no-perms)", shape["role"] == "admin" and (shape["super"] or not shape["hasPerms"]), shape)
        # Tap the real menu control that opens the hamburger drawer.
        tapped = page.evaluate("""() => {
          const els = [...document.querySelectorAll('[onclick]')].filter(e => (e.getAttribute('onclick') || '').includes('openHamburger137'));
          const vis = els.find(e => e.offsetParent !== null) || els[0];
          if (!vis) return false; vis.click(); return true;
        }""")
        check("390: hamburger control found and tapped", tapped)
        page.wait_for_selector("#hamburger137", timeout=10000)
        page.wait_for_timeout(500)
        probe = page.evaluate("""() => {
          const panel = document.querySelector('.ham137-panel');
          const rows = [...document.querySelectorAll('#hamburger137 .more-row')];
          const labels = rows.map(r => (r.querySelector('.more-label') || {}).textContent || '');
          const d = rows.find(r => ((r.querySelector('.more-label') || {}).textContent || '') === 'Discounts');
          const groups = [...document.querySelectorAll('#hamburger137 .ev125-group')].map(g => ({
            title: (g.querySelector('h5') || {}).textContent || '',
            labels: [...g.querySelectorAll('.more-row .more-label')].map(x => x.textContent)
          }));
          const rect = d ? d.getBoundingClientRect() : null;
          return { scrollTop: panel ? panel.scrollTop : null, labels, groups,
                   dRect: rect ? { top: rect.top, bottom: rect.bottom } : null,
                   vh: window.innerHeight };
        }""")
        check("390: drawer carries a Discounts row", "Discounts" in probe["labels"], probe["labels"])
        rp = next((g for g in probe["groups"] if g["title"] == "Review & people"), None)
        check("390: Discounts sits directly under Review in the first people group",
              bool(rp) and len(rp["labels"]) >= 2 and rp["labels"][0] == "Review" and rp["labels"][1] == "Discounts",
              rp)
        check("390: Discounts visible without scrolling (panel scrollTop 0, row inside first viewport)",
              probe["scrollTop"] == 0 and probe["dRect"] and probe["dRect"]["top"] >= 0 and probe["dRect"]["bottom"] <= probe["vh"],
              probe)
        page.screenshot(path=os.path.join(OUT, "drawer-390.png"))
        # Tap the row itself: lands in the room.
        page.evaluate("""() => {
          const rows = [...document.querySelectorAll('#hamburger137 .more-row')];
          const d = rows.find(r => ((r.querySelector('.more-label') || {}).textContent || '') === 'Discounts');
          d.click();
        }""")
        page.wait_for_function("() => { const el = document.querySelector('#disc-terms-list'); return el && el.innerText.includes('Mission Hotels'); }", timeout=20000)
        check("390: tapping the drawer row opens the Discounts room with terms listed", True)
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, "room-from-drawer-390.png"))
        # Jeff-only: re-render the drawer as a teammate-shaped
        # session (adminPerms present, super false, no flags).
        gate = page.evaluate("""() => {
          const u = state.user;
          const saved = u.adminPerms;
          u.adminPerms = { super: false, flags: {}, markets: null, statScopes: [] };
          try {
            closeHamburger137();
            openHamburger137();
            const labels = [...document.querySelectorAll('#hamburger137 .more-row .more-label')].map(x => x.textContent);
            return { labels, hasDiscounts: labels.includes('Discounts') };
          } finally { u.adminPerms = saved; }
        }""")
        check("390: teammate-shaped session (non-super, no flags) does NOT see Discounts in the drawer", gate["hasDiscounts"] is False, gate)
        ctx.close()

        # ---- Desktop: rail order ----
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        login(page, ADMIN_EMAIL, ADMIN_PW)
        order = page.evaluate("() => railItems().map(i => i.sec + ':' + i.label)")
        ia, idsc = order.index("a:Applications"), order.index("a:Discounts")
        check("desktop: rail carries Discounts in group a directly after Applications", ia >= 0 and idsc == ia + 1, order[:6])
        ctx.close()
        browser.close()
finally:
    server.send_signal(signal.SIGTERM)
    try:
        os.unlink(DB)
    except OSError:
        pass

failed = [r for r in results if not r[1]]
print(f"\nqa-build435-hotfix-nav: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("FAILURES:", " | ".join(r[0] for r in failed))
    sys.exit(1)
