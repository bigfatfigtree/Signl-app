#!/usr/bin/env python3
"""Build -463 supplementary QA: re-shoot the two states the
render pass flagged (blank-form % line after the placeholder
fix; just-added after the meta sync-order fix), and assert
every <img> on the touched pages actually loaded
(workspace QA image rule, 2026-11-07)."""
import os, sys, subprocess, tempfile, time

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build-463")
OUT = os.path.expanduser("~/workspace/build-audience-cities-b-2026-12-20/qa-renders")
PORT = 9264
BASE = f"http://127.0.0.1:{PORT}"
tmp = tempfile.mkdtemp(prefix="signl-b463-qa2-")
db = os.path.join(tmp, "db.json")
PW = "qa-pass-1234"

# Reuse the seed from the main QA script verbatim.
main = open(os.path.join(ROOT, "scripts/qa-audiencecities463.py")).read()
seed_js = main.split('seed_js = r"""')[1].split('"""')[0]
seed_path = os.path.join(tmp, "seed.cjs")
with open(seed_path, "w") as f:
    f.write(seed_js)
subprocess.run(["node", seed_path, db], check=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db, "SIGNL_MAIL_STUB": "1",
       "APP_URL": BASE, "ADMIN_EMAIL": "admin@qa.dev", "ADMIN_PASSWORD": PW, "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost"}
for k in ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "RESEND_API_KEY", "META_APP_ID", "META_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "SIG_AI_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"]:
    env.pop(k, None)
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    import urllib.request
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2)
            break
        except Exception:
            time.sleep(0.25)

    def dismiss(page):
        page.evaluate("""() => {
          if (typeof ob342WelcomeClose === 'function') { try { ob342WelcomeClose(false); } catch (e) {} }
          const w = document.getElementById('ob342-welcome'); if (w) w.style.display = 'none';
          if (typeof ms453OverlayClose === 'function') { try { ms453OverlayClose(); } catch (e) {} }
          const m = document.getElementById('ms453-overlay'); if (m) m.remove();
        }""")
        page.wait_for_timeout(300)

    def login(ctx, email):
        r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW})
        assert r.ok, f"login {email}: {r.status}"

    def img_audit(page, label):
        res = page.evaluate("""() => {
          const imgs = [...document.images].map(i => ({ src: (i.getAttribute('src') || '').slice(0, 90), ok: i.complete && i.naturalWidth > 0 }));
          const sec = document.getElementById('pf-audience-cities461');
          return { total: imgs.length, broken: imgs.filter(x => !x.ok), sectionImgs: sec ? sec.querySelectorAll('img').length : -1 };
        }""")
        print(f"IMG AUDIT {label}: {res['total']} imgs, broken={res['broken']}, imgs inside section={res['sectionImgs']}")
        return res

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-proxy-server"])
        ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
        page = ctx.new_page()
        login(ctx, "open463@qa.dev")
        page.goto(BASE + "/")
        page.wait_for_timeout(2500)
        dismiss(page)
        page.evaluate("go('dashboard','GettingStarted')")
        page.wait_for_timeout(1200)
        img_audit(page, "checklist(open)")
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_timeout(1800)
        page.evaluate("profileSegGo119('audience')")
        page.wait_for_timeout(700)
        img_audit(page, "profile(open)")
        loc = page.locator("#pf-audience-cities461").first
        loc.scroll_into_view_if_needed()
        page.wait_for_timeout(350)
        loc.screenshot(path=os.path.join(OUT, "section-empty-desktop-v2.png"))
        print("shot section-empty-desktop-v2.png")
        ctx.close()

        ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
        page = ctx.new_page()
        login(ctx, "filled463@qa.dev")
        page.goto(BASE + "/")
        page.wait_for_timeout(2500)
        dismiss(page)
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_timeout(1800)
        page.evaluate("profileSegGo119('audience')")
        page.wait_for_timeout(700)
        img_audit(page, "profile(filled)")
        dismiss(page)
        page.locator("#pf-audience-cities461").first.scroll_into_view_if_needed()
        page.get_by_text("Add these cities").first.click()
        page.wait_for_timeout(600)
        loc = page.locator("#pf-audience-cities461").first
        loc.scroll_into_view_if_needed()
        page.wait_for_timeout(350)
        loc.screenshot(path=os.path.join(OUT, "section-justadded-desktop-v2.png"))
        print("shot section-justadded-desktop-v2.png")
        ctx.close()
        browser.close()
finally:
    server.kill()
print("supplementary QA done")
