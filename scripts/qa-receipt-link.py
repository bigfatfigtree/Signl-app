#!/usr/bin/env python3
"""Build -455 receipt QA renders (for Jeff's visual review).

Seeds a throwaway DB with one business, two creators, and two
COMPLETED bookings (one paid, one comped) that carry audience
snapshots but NO receipts — then opens the bookings through the
real API, so the receipts in the screenshots are issued by the
engine itself (the payload self-heal), never hand-written.

Renders, from the real built surface:
  - business receipt view (paid visit), phone + desktop
  - business receipt view (comped visit), phone
  - creator receipt view (paid visit), phone + desktop
  - business Results tab (receipt roll-up + list), phone + desktop
Phone shots are 390x844 at 3x = 1170x2532, plus full-page
1170-wide captures so the whole card can be read.
"""
import os, sys, subprocess, tempfile, time, json, urllib.request

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/receipt-engine-build-2026-12-19")
OUT = os.environ.get("QA_OUT") or os.path.join(ROOT, "qa-renders-numbers-first")
os.makedirs(OUT, exist_ok=True)
PORT = 8955
BASE = f"http://127.0.0.1:{PORT}"
PW = "qa-pass-1234"

tmp = tempfile.mkdtemp(prefix="signl-455-qa-")
db = os.path.join(tmp, "db.json")

seed_js = r"""
const crypto = require("crypto");
const fs = require("fs");
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("qa-pass-1234", salt, 64).toString("hex");
const DAY = 86400000, now0 = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const data = {};
const putUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };

putUser({ id: "biz-harbor", role: "business", email: "owner@harborqa.dev", name: "Sam Rivera", passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Virginia Beach", city: "Virginia Beach", createdAt: iso(now0 - 40 * DAY), updatedAt: iso(now0 - 40 * DAY),
  business: { businessName: "Harbor Table", category: "Restaurant", plan: "growth", planId: "growth", about: "Seafood kitchen on the oceanfront.", billingStatus: "active" } });

const C = (id, email, name, handle, total, pct, rate) => putUser({ id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Virginia Beach", city: "Virginia Beach", createdAt: iso(now0 - 60 * DAY), updatedAt: iso(now0 - 60 * DAY),
  creator: { handle, localAudiencePct: pct, totalAudience: total, followerCount: total, paidRate: rate, categories: ["Food & Drink"], compCategories: ["Restaurant meals"], localAudienceSource: "Self-reported" } });
C("cr-maya", "maya@harborqa.dev", "Maya Chen", "mayaeatsvb", 12400, 58, 120);
C("cr-devon", "devon@harborqa.dev", "Devon Price", "devoneatsvb", 8600, 44, 120);

const snap = (total, pct, days) => ({ totalAudience: total, marketSharePct: pct, localAudience: Math.round(total * pct / 100), source: "Self-reported", market: "Virginia Beach", basis: "at_booking", at: iso(now0 - days * DAY) });
const BK = (b) => { data[`booking:${b.id}`] = b; data[`code:${b.code}`] = { bookingId: b.id }; data[`ccode:${b.creatorCode}`] = { bookingId: b.id }; };
BK({ id: "bk-paid", offerId: null, businessId: "biz-harbor", businessName: "Harbor Table", creatorId: "cr-maya", creatorName: "Maya Chen", creatorHandle: "mayaeatsvb",
  market: "Virginia Beach", category: "Restaurant", title: "Dinner for two at Harbor Table", whatComped: "Dinner for two", kind: "paid",
  compCostActual: 123.6, paidLane: { rate: 120, businessTotal: 123.6, creatorNet: 114.6, platformFee: 9, escrowState: "released", bookedAt: iso(now0 - 6 * DAY), proofAt: iso(now0 - 4 * DAY), releasedAt: iso(now0 - 2 * DAY) },
  dollarCap: 120, code: "SGNL-PAID455", codeStatus: "burned", status: "completed", creatorCode: "MAYAEATSVB-455A", discountPct: 0, redemptions: null,
  createdAt: iso(now0 - 6 * DAY), updatedAt: iso(now0 - 4 * DAY), redeemedAt: iso(now0 - 4 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 2 * DAY),
  boosts: [{ spend: 40, reach: 2600, platform: "Spark Ads", reportedAt: iso(now0 - 1 * DAY), reportedBy: "business" }],
  audienceSnapshot: snap(12400, 58, 6) });
BK({ id: "bk-comp", offerId: null, businessId: "biz-harbor", businessName: "Harbor Table", creatorId: "cr-devon", creatorName: "Devon Price", creatorHandle: "devoneatsvb",
  market: "Virginia Beach", category: "Restaurant", title: "Weekend brunch tasting", whatComped: "Brunch for two", kind: "comp",
  compCostActual: 75, dollarCap: 75, covers: 2, code: "SGNL-COMP455", codeStatus: "burned", status: "completed", creatorCode: "DEVONEATSVB-455B", discountPct: 0, redemptions: null,
  createdAt: iso(now0 - 9 * DAY), updatedAt: iso(now0 - 7 * DAY), redeemedAt: iso(now0 - 7 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 5 * DAY),
  reshares: [{ at: iso(now0 - 2 * DAY), channel: "in_app" }],
  audienceSnapshot: snap(8600, 44, 9) });
const P = (p) => { data[`post:${p.id}`] = p; };
P({ id: "post-paid", bookingId: "bk-paid", creatorId: "cr-maya", businessId: "biz-harbor", url: "https://www.instagram.com/p/HARBOR455/", platform: "Instagram",
  submittedAt: iso(now0 - 4 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 4 * DAY), verifiedBy: "auto_window", caption: "#ad Dinner at Harbor Table was unreal. Mention code MAYAEATSVB-455A at the counter.",
  views: 4213, likes: 386, comments: 41, shares: 63, saves: 128, reportedAt: iso(now0 - 2 * DAY), lastSnapshotAt: iso(now0 - 1 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator" },
  snapshots: [
    { at: iso(now0 - 2 * DAY), views: 2400, likes: 210, comments: 18, shares: 30, saves: 64, source: "creator_report" },
    { at: iso(now0 - 1 * DAY), views: 4213, likes: 386, comments: 41, shares: 63, saves: 128, source: "creator_report" } ] });
P({ id: "post-comp", bookingId: "bk-comp", creatorId: "cr-devon", businessId: "biz-harbor", url: "https://www.instagram.com/p/BRUNCH455/", platform: "Instagram",
  submittedAt: iso(now0 - 7 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 7 * DAY), verifiedBy: "auto_window", caption: "#ad Brunch at Harbor Table. Mention code DEVONEATSVB-455B so it counts.",
  views: 1150, likes: 96, comments: 9, shares: 21, saves: 33, reportedAt: iso(now0 - 4 * DAY), lastSnapshotAt: iso(now0 - 4 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator" },
  snapshots: [
    { at: iso(now0 - 4 * DAY), views: 1150, likes: 96, comments: 9, shares: 21, saves: 33, source: "creator_report" } ] });
fs.writeFileSync(process.argv[2], JSON.stringify(data));
"""
seed_file = os.path.join(tmp, "seed.cjs")
open(seed_file, "w").write(seed_js)
subprocess.run(["node", seed_file, db], check=True)

env = dict(os.environ, SIGNL_LOCAL="1", SIGNL_LOCAL_DB=db, SIGNL_TEST_ALLOW_BUSINESS="1", APP_URL=BASE,
           ADMIN_EMAIL="admin@signl.test", ADMIN_PASSWORD="test-admin-password-123")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2); break
        except Exception:
            time.sleep(0.25)
    else:
        raise RuntimeError("server did not come up")

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-proxy-server"])

        def login(email):
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
            r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW})
            assert r.status == 200, f"login {email}: {r.status}"
            return ctx

        def dismiss_welcome(page):
            # Current production shows the Build -342 welcome popup
            # on first Home load; close it the way a member does so
            # the receipt surface underneath is what gets rendered.
            page.evaluate("() => { if (typeof ob342WelcomeClose === 'function') ob342WelcomeClose(false); }")
            page.wait_for_timeout(400)

        def hide_fixed(page):
            # Element captures paint the fixed top/bottom bars over
            # the card; hide fixed chrome so card shots read clean.
            page.evaluate("""() => { for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.position === 'fixed' || cs.position === 'sticky') el.style.visibility = 'hidden'; } }""")

        def shot(page, name, full=False):
            page.screenshot(path=os.path.join(OUT, name), full_page=full)
            print("shot", name)

        def imgcheck(page, label):
            # Workspace QA rule: every <img> on the page must
            # actually have loaded (complete && naturalWidth > 0).
            bad = page.evaluate("""() => [...document.images].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
            print(f"IMGCHECK {label}: {'OK all images loaded' if not bad else 'BROKEN ' + json.dumps(bad)}")
            return bad

        # --- activate the business (founding gate), as the verify suites do ---
        adm = browser.new_context()
        r = adm.request.post(BASE + "/api/auth/login", data={"email": "admin@signl.test", "password": "test-admin-password-123"})
        assert r.status == 200, f"admin login: {r.status}"
        r = adm.request.post(BASE + "/api/admin/businesses/activate", data={"userId": "biz-harbor"})
        assert r.status == 200, f"activate: {r.status} {r.text()[:200]}"
        adm.close()

        # --- LINK PROOF: counterparty names on receipts are tap
        # targets to the in-app Magpie profiles (Jeff,
        # 2026-12-19 12:33). ---
        # Fallback unit proof in-page: a receipt record with NO
        # counterparty id renders the name as plain text, and
        # one with ids renders the anchors.
        biz = login("owner@harborqa.dev")
        r = biz.request.get(BASE + "/api/bookings")
        bookings = r.json().get("bookings", [])
        got = {b["id"]: b.get("receipt") for b in bookings}
        assert got.get("bk-paid") and got.get("bk-comp"), f"engine did not issue receipts: {got}"
        print("engine issued receipts:", {k: (v or {}).get("creatorId") for k, v in got.items()})

        page = biz.new_page()
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1200)
        dismiss_welcome(page)
        fb = page.evaluate("""() => {
          const base = { market: 'Virginia Beach', localAudience: 100, totalPaid: 0, amountPaid: 0,
            kind: 'comp', compValue: 50, addons: [], addonsCost: 0, delivery: null, adBenchmark: null,
            title: 'Test visit', completedAt: null, postUrl: null, postPlatform: null };
          const noId = receiptCardHtml455({ id: 'x1', receipt: { ...base, creatorName: 'Ghost Creator', creatorHandle: 'ghost', businessName: 'Ghost Biz', creatorId: null, businessId: null } }, 'business');
          const noIdC = receiptCardHtml455({ id: 'x2', receipt: { ...base, creatorName: 'Ghost Creator', businessName: 'Ghost Biz', creatorId: null, businessId: null } }, 'creator');
          const withId = receiptCardHtml455({ id: 'x3', receipt: { ...base, creatorName: 'Real Creator', creatorHandle: 'real', businessName: 'Real Biz', creatorId: 'cr-real', businessId: 'biz-real' } }, 'business');
          const withIdC = receiptCardHtml455({ id: 'x4', receipt: { ...base, creatorName: 'Real Creator', businessName: 'Real Biz', creatorId: 'cr-real', businessId: 'biz-real' } }, 'creator');
          return {
            noIdBizLink: noId.includes('rc455d-who'), noIdBizText: noId.includes('Ghost Creator'),
            noIdCreatorLink: noIdC.includes('rc455d-who'), noIdCreatorText: noIdC.includes('Ghost Biz'),
            bizLink: withId.includes("openReceiptCreator455('cr-real'"), bizLinkClass: withId.includes('rc455d-who'),
            creatorLink: withIdC.includes("openBusiness226('biz-real'"), creatorLinkClass: withIdC.includes('rc455d-who'),
          };
        }""")
        print("FALLBACK proof:", json.dumps(fb))
        assert fb["noIdBizLink"] is False and fb["noIdBizText"], "id-less business receipt must render the creator name as plain text"
        assert fb["noIdCreatorLink"] is False and fb["noIdCreatorText"], "id-less creator receipt must render the business name as plain text"
        assert fb["bizLink"] and fb["bizLinkClass"], "business receipt creator anchor missing"
        assert fb["creatorLink"] and fb["creatorLinkClass"], "creator receipt business anchor missing"

        # Business receipt: link is rendered, styled, and the tap
        # lands on Maya's in-app creator profile.
        page.evaluate("openBizComplete226('bk-paid')")
        page.wait_for_selector(".rc455", timeout=10000)
        page.wait_for_timeout(600)
        link = page.evaluate("""() => {
          const a = document.querySelector('.rc455 a.rc455d-who');
          if (!a) return null;
          const cs = getComputedStyle(a);
          const row = a.closest('.rc455d-row');
          return { text: a.textContent.trim(), onclick: a.getAttribute('onclick'), color: cs.color,
                   rowLabel: row ? row.querySelector('.rc455d-rk').textContent : '' };
        }""")
        print("BIZ receipt creator link:", json.dumps(link))
        assert link and "openReceiptCreator455('cr-maya'" in link["onclick"], "creator link does not call the profile route"
        assert link["rowLabel"] == "Creator" and "Maya Chen" in link["text"], "link is not on the Creator row name"
        imgcheck(page, "business-receipt-linked-phone")
        hide_fixed(page)
        page.locator(".rc455").first.screenshot(path=os.path.join(OUT, "business-receipt-card-phone-linked.png"))
        print("shot business-receipt-card-phone-linked.png")
        page.locator(".rc455 a.rc455d-who").first.click()
        page.wait_for_selector(".pdp356", timeout=15000)
        page.wait_for_timeout(800)
        prof = page.evaluate("""() => {
          const el = document.querySelector('.pdp356');
          return { hasName: el.textContent.includes('Maya Chen'), hasBack: el.textContent.includes('Back to') };
        }""")
        print("PROFILE after tap:", json.dumps(prof))
        assert prof["hasName"], "tap did not land on Maya Chen's creator profile"
        shot(page, "business-receipt-creator-profile-phone.png")
        print("shot business-receipt-creator-profile-phone.png")

        # Results: the name span is its own tap target (opens the
        # profile), while the rest of the row still opens the
        # visit's completion view.
        page.evaluate("go('dashboard','Analytics')")
        page.wait_for_selector("text=Visit receipts", timeout=10000)
        page.wait_for_timeout(800)
        rlink = page.evaluate("""() => {
          const s = document.querySelector('.rc455d-results .rc455d-who');
          if (!s) return null;
          return { text: s.textContent.trim(), onclick: s.getAttribute('onclick'),
                   nameColor: getComputedStyle(s.querySelector('b')).color };
        }""")
        print("RESULTS creator link:", json.dumps(rlink))
        assert rlink and "openReceiptCreator455('cr-maya'" in rlink["onclick"], "Results name is not a profile tap target"
        assert "Maya Chen" in rlink["text"], "Results link is not on Maya's name"
        imgcheck(page, "business-results-linked-phone")
        hide_fixed(page)
        page.locator(".wcard", has_text="Visit receipts").first.screenshot(path=os.path.join(OUT, "business-results-receipts-phone-linked.png"))
        print("shot business-results-receipts-phone-linked.png")
        page.locator(".rc455d-results .rc455d-who").first.click()
        page.wait_for_selector(".pdp356", timeout=15000)
        page.wait_for_timeout(600)
        assert page.evaluate("() => document.querySelector('.pdp356').textContent.includes('Maya Chen')"), "Results name tap did not open Maya's profile"
        print("RESULTS name tap -> Maya profile OK")
        page.evaluate("go('dashboard','Analytics')")
        page.wait_for_selector("text=Visit receipts", timeout=10000)
        page.wait_for_timeout(800)
        page.locator(".rc455d-vrow .rc455d-vn").first.click()
        page.wait_for_selector(".rc455", timeout=10000)
        page.wait_for_timeout(600)
        assert page.evaluate("() => !!document.querySelector('.rc455')"), "Results row tap no longer opens the visit view"
        print("RESULTS row tap -> visit view OK")
        biz.close()

        # Creator receipt: the business name taps through to the
        # business's in-app Magpie page.
        crc = login("maya@harborqa.dev")
        page = crc.new_page()
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1200)
        dismiss_welcome(page)
        page.evaluate("openTracked226('bk-paid')")
        page.wait_for_selector(".rc455", timeout=10000)
        page.wait_for_timeout(600)
        clink = page.evaluate("""() => {
          const a = document.querySelector('.rc455 a.rc455d-who');
          if (!a) return null;
          const row = a.closest('.rc455d-row');
          return { text: a.textContent.trim(), onclick: a.getAttribute('onclick'),
                   rowLabel: row ? row.querySelector('.rc455d-rk').textContent : '' };
        }""")
        print("CREATOR receipt business link:", json.dumps(clink))
        assert clink and "openBusiness226('biz-harbor')" in clink["onclick"], "business link does not call the in-app business page route"
        assert clink["rowLabel"] == "Business" and "Harbor Table" in clink["text"], "link is not on the Business row name"
        imgcheck(page, "creator-receipt-linked-phone")
        hide_fixed(page)
        page.locator(".rc455").first.screenshot(path=os.path.join(OUT, "creator-receipt-card-phone-linked.png"))
        print("shot creator-receipt-card-phone-linked.png")
        page.locator(".rc455 a.rc455d-who").first.click()
        page.wait_for_selector('[data-u226="business-profile"]', timeout=15000)
        page.wait_for_timeout(800)
        assert page.evaluate("""() => {
          const el = document.querySelector('[data-u226="business-profile"]');
          return el && el.textContent.includes('Harbor Table');
        }"""), "tap did not land on Harbor Table's in-app business page"
        print("CREATOR receipt business tap -> Harbor Table page OK")
        shot(page, "creator-receipt-business-profile-phone.png")
        print("shot creator-receipt-business-profile-phone.png")
        crc.close()

        browser.close()
    print("QA link renders done ->", OUT)
finally:
    server.terminate()
    try: server.wait(timeout=5)
    except Exception: server.kill()
