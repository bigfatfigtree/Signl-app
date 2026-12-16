#!/usr/bin/env python3
"""Build -421 choice proof: Salt Lake City files correctly end to end.

Three production fixtures, all @mailinator.com so Build -420's
classifier stamps them tester:true at creation and the public
totals must NOT move:
  A slc421proof  — quick-claim signup choosing Salt Lake City
  B slc421aud    — Denver signup, then adds Salt Lake City as a
                   profile audience market (PATCH /api/me/profile)
  C slc421move   — Denver signup, then moves its home market to
                   Salt Lake City (POST /api/me/market)
Each step is read back through GET /api/auth/me.
Usage: python3 scripts/prove-market-choice-421.py
"""
import json, sys, urllib.request, urllib.error

BASE = "https://app.magpielocal.com"
PW = "proof-pass-421-x"

def call(method, path, body=None, cookie=None):
    req = urllib.request.Request(BASE + path, method=method)
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        req.add_header("Content-Type", "application/json")
    if cookie:
        req.add_header("Cookie", cookie)
    try:
        with urllib.request.urlopen(req, data=data, timeout=30) as r:
            return r.status, dict(r.headers), json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, dict(e.headers), json.loads(raw or "{}")
        except Exception:
            return e.code, dict(e.headers), {"raw": raw[:400]}

def totals():
    with urllib.request.urlopen(BASE + "/api/public/totals", timeout=30) as r:
        return json.loads(r.read().decode())

def register(handle, market, city):
    body = {
        "role": "creator", "quickClaim": True,
        "handle": handle, "primaryPlatform": "instagram",
        "email": handle + "@mailinator.com", "password": PW,
        "name": "Proof " + handle,
        "market": market, "city": city,
        "followerCount": 4321, "localAudiencePct": 50,
        "agreedTerms": True, "agreedPostCompliance": True, "agreedFtcDisclosure": True,
    }
    status, headers, payload = call("POST", "/api/auth/register", body)
    cookie = headers.get("Set-Cookie", "").split(";")[0]
    return status, cookie, payload

def me(cookie):
    status, _, payload = call("GET", "/api/auth/me", cookie=cookie)
    return status, payload.get("user") or payload

fails = []
def check(name, ok, detail=""):
    print(("  PASS  " if ok else "  FAIL  ") + name + ((" :: " + str(detail)) if (detail and not ok) else ""))
    if not ok:
        fails.append(name)

before = totals()
print("totals before:", json.dumps(before))

# --- Fixture A: signup choosing Salt Lake City ---
st, cookie, payload = register("slc421proof", "Salt Lake City", "Salt Lake City")
check("A register 201", st == 201, st)
u = payload.get("user") or {}
check("A filed market Salt Lake City", u.get("market") == "Salt Lake City", u.get("market"))
check("A filed country United States", u.get("country") == "United States", u.get("country"))
check("A tester-flagged at creation (Build -420)", u.get("tester") is True and u.get("testExcluded") is True,
      json.dumps({k: u.get(k) for k in ("tester", "testExcluded", "testExcludedReason")}))
st, me_u = me(cookie)
check("A /auth/me readback market", me_u.get("market") == "Salt Lake City", me_u.get("market"))
print("  A record:", json.dumps({k: me_u.get(k) for k in ("id", "market", "city", "country", "status", "tester", "testExcluded")}))

# --- Fixture B: audience-market add ---
st, cookie_b, payload_b = register("slc421aud", "Denver", "Denver")
check("B register 201 (Denver)", st == 201, st)
st, _, resp = call("PATCH", "/api/me/profile", {"audienceMarkets": [{"market": "Salt Lake City", "pct": 25}]}, cookie_b)
check("B profile PATCH ok", st == 200, str(st) + " " + json.dumps(resp)[:200])
st, me_b = me(cookie_b)
am = (me_b.get("creator") or {}).get("audienceMarkets") or []
check("B audienceMarkets carries Salt Lake City", any(e.get("market") == "Salt Lake City" for e in am), json.dumps(am))
check("B home market still Denver", me_b.get("market") == "Denver", me_b.get("market"))
print("  B record:", json.dumps({"id": me_b.get("id"), "market": me_b.get("market"), "audienceMarkets": am}))

# --- Fixture C: home-market move ---
st, cookie_c, payload_c = register("slc421move", "Denver", "Denver")
check("C register 201 (Denver)", st == 201, st)
st, _, resp = call("POST", "/api/me/market", {"market": "Salt Lake City", "city": "Sandy"}, cookie_c)
check("C market move ok", st == 200, str(st) + " " + json.dumps(resp)[:200])
st, me_c = me(cookie_c)
check("C home market now Salt Lake City", me_c.get("market") == "Salt Lake City", me_c.get("market"))
check("C home city Sandy", me_c.get("city") == "Sandy", me_c.get("city"))
print("  C record:", json.dumps({k: me_c.get(k) for k in ("id", "market", "city", "country", "status")}))

after = totals()
print("totals after: ", json.dumps(after))
check("public totals unchanged by tester fixtures",
      before["creators"] == after["creators"] and before["totalFollowers"] == after["totalFollowers"] and before["localFollowers"] == after["localFollowers"],
      json.dumps({"before": before, "after": after}))

print("prove-market-choice-421:", "ALL PASS" if not fails else ("FAILURES: " + ", ".join(fails)))
sys.exit(1 if fails else 0)
