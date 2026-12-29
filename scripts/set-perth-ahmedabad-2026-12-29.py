#!/usr/bin/env python3
"""One-time market correction runner: @uv_down_under -> Perth,
@umar_actor_fitness (pending record) -> Ahmedabad.

WHY: Jeff's create-the-city rule (2026-12-28): a ready creator in a
place that is not a market yet gets the market created (listed,
never live) and their record set to it. @uv_down_under signed up
from Perth, Australia and filed "Not listed yet"; Build -502 added
the Perth market to the roster. @umar_actor_fitness's PENDING
record (musmastan@gmail.com) typed his city "Ahemdabad" (sic), so
it never resolved to the Ahmedabad market that already exists; the
sanctioned POST /api/admin/repairs/market endpoint sets its market
(it writes ONLY market + filing stamps + updatedAt by design — the
typed city string stays exactly as the creator typed it; no admin
route rewrites a filed record's city, and none is improvised here).

Both corrections are pinned by userId (the endpoint's handle scan
would 409 on @umar_actor_fitness: he holds two records; the
approved one, us229861@gmail.com, is NOT touched). No status is
changed by the endpoint or this runner; nothing is merged or
deleted.

PROD OUTCOME (2026-12-29, after the -502 deploy 6b343810):
both corrections landed and verified in the endpoint's read-back.
@uv_down_under: market "Not listed yet" -> "Perth", city "Perth",
status pending (unchanged). @umar_actor_fitness record
fbeb29a9: market "Not listed yet" -> "Ahmedabad", city stays
"Ahemdabad" (the endpoint writes market only, by design; no admin
route rewrites a filed record's typed city), status read APPROVED
at dry-run time — the 2026-12-26 register snapshot said pending,
but the live record had already been approved before this write;
the write did not touch the status either way. A second run
confirmed both idempotent (before == after == target). His other
record (61c02762, us229861@gmail.com) was never addressed: both
calls were pinned by userId.

AUTH: the app sweep token travels through the custom.magpie-app
connection surrogate (add_surrogate_to_request), exactly like
scripts/set-baghada-malta-2026-12-28.py — the real token is never
readable here.

USAGE:
  python3 scripts/set-perth-ahmedabad-2026-12-29.py --dry-run
  python3 scripts/set-perth-ahmedabad-2026-12-29.py
"""
import json
import sys
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

BASE = "https://app.magpielocal.com"
HOSTS = ["app.magpielocal.com"]
DRY = "--dry-run" in sys.argv

JOBS = [
    {
        "label": "@uv_down_under -> Perth",
        "userId": "cee48ec9-df6a-47df-a68f-afda668e0bfe",
        "email": "utkarshaa.287@gmail.com",
        "market": "Perth",
        "expect_status": "pending",
    },
    {
        "label": "@umar_actor_fitness (pending) -> Ahmedabad",
        "userId": "fbeb29a9-2cea-49e4-9a0f-3b569988922c",
        "email": "musmastan@gmail.com",
        "market": "Ahmedabad",
        # The 2026-12-26 signup register snapshot carried this
        # record as pending, but the live record read APPROVED at
        # dry-run time (2026-12-29, before any write here). The
        # invariant this runner enforces is that the write leaves
        # the status exactly as found.
        "expect_status": "approved",
    },
]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def run_one(job):
    payload = {"userId": job["userId"], "market": job["market"], "dryRun": DRY}
    body = json.dumps(payload)
    req = urllib.request.Request(
        BASE + "/api/admin/repairs/market",
        data=body.encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    add_surrogate_to_request(req, "custom.magpie-app", allowed_hosts=HOSTS)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=120) as resp:
            status, data = resp.status, read_json_response(resp)
    except urllib.error.HTTPError as e:
        try:
            status, data = e.code, read_json_response(e)
        except Exception:
            status, data = e.code, {"error": "unreadable error body"}
    print(f"== {job['label']} {'(DRY RUN)' if DRY else ''}")
    print(f"POST {BASE}/api/admin/repairs/market -> {status}")
    print(json.dumps(data, indent=2))
    if status != 200 or not data or data.get("ok") is not True:
        print("Correction did not land; see the response above.")
        return 1
    rb = data.get("readBack") or {}
    if data.get("userId") != job["userId"]:
        print(f"ABORT: response userId {data.get('userId')!r} != pinned {job['userId']!r}")
        return 1
    if not DRY and rb.get("market") != job["market"]:
        print(f"ABORT: read-back market {rb.get('market')!r} != expected {job['market']!r}")
        return 1
    if rb.get("status") != job["expect_status"]:
        print(f"ABORT: read-back status {rb.get('status')!r} != expected {job['expect_status']!r} (statuses must not change)")
        return 1
    print("OK: read-back verified (market + status).")
    return 0


def main():
    rc = 0
    for job in JOBS:
        rc |= run_one(job)
    return rc


if __name__ == "__main__":
    sys.exit(main())
