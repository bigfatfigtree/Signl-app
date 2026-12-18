# Creator Tools: ops worker follow-up (Build -434)

Status: NOT applied anywhere. This is the exact, minimal patch for the
ops-side audit worker, to be applied on the ops side only. The app side
(Build -434) is already built and ready for it:

- `POST /.netlify/functions/audit-api/report` accepts an optional `data`
  object next to `{ id, token, fragment }`. When present, the server
  whitelist-slims it (`sanitizeDashData` in
  `netlify/functions/lib/audit-pipe.js`) and stores it on the audit
  record. When absent, nothing changes.
- The dashboard (`GET /api/me/creator-tools`) serves that stored `data`
  when a record has it.

## What changes on the ops side

Two small changes, nothing else:

1. `post_report.py` gains an optional `--data` argument carrying the
   slimmed dashboard JSON built from the audit evidence (function
   below). It is added to the POST body only when the argument is
   given.
2. The audit worker step that calls `post_report.py` builds that JSON
   from the evidence it already holds and passes `--data` on the call.

## 1. post_report.py: the --data argument

Add the argument next to the existing ones:

```python
parser.add_argument("--data", default=None,
                    help="Optional slimmed dashboard JSON (see dash_data_from_evidence)")
```

Build the dashboard shape from the evidence dict with this function
(add it to `post_report.py`, or to the worker module that calls it):

```python
import json
import re

_TAG_RE = re.compile(r"<[^>]*>")

def _strip_html(s):
    return _TAG_RE.sub("", str(s or ""))

def _int(v):
    try:
        return max(0, int(v))
    except (TypeError, ValueError):
        return 0

def dash_data_from_evidence(ev, creator_handle=""):
    ai = ev.get("ai") or {}
    google = ev.get("google") or {}
    queries = google.get("queries") or []
    prompts = ai.get("prompts") or []
    total_runs_ok = _int(ai.get("total_runs_ok"))

    # Google: page-one count over the 3 buyer queries only.
    buyer_queries = queries[:3]
    google_queries = [
        {"q": str(q.get("q") or "")[:200], "appears": bool(q.get("appears"))}
        for q in queries[:6]
    ]

    per_question = [
        {
            "prompt": str(p.get("prompt") or "")[:200],
            "namedIn": _int(p.get("named_in_runs")),
            "runs": _int(p.get("runs_ok")),
        }
        for p in prompts[:6]
    ]

    # Winners: count how often each other creator is named across
    # every prompt's runs, excluding the creator herself. Keep the
    # first-seen original handle and name per lowercased key.
    self_key = str(creator_handle or "").lstrip("@").lower()
    counts = {}
    first_seen = {}
    for p in prompts:
        for run in p.get("runs") or []:
            for hit in run.get("named") or []:
                handle = str(hit.get("handle") or "")
                key = handle.lstrip("@").lower()
                if not key or key == self_key:
                    continue
                counts[key] = counts.get(key, 0) + 1
                if key not in first_seen:
                    first_seen[key] = (handle, str(hit.get("name") or ""))
    winners = [
        {
            "handle": first_seen[key][0],
            "name": first_seen[key][1],
            "count": n,
            "of": total_runs_ok,
        }
        for key, n in sorted(counts.items(), key=lambda kv: -kv[1])[:10]
    ]

    status_map = {"pass": "pass", "fail": "todo"}
    checks = [
        {
            "label": str(c.get("label") or "")[:120],
            "status": status_map.get(str(c.get("status") or "").lower(), "unknown"),
            "note": str(c.get("note") or "")[:600],
        }
        for c in (ev.get("checks") or [])[:10]
    ]

    local = ev.get("local")
    if not (isinstance(local, dict) and isinstance(local.get("pct"), (int, float))):
        local = None
    else:
        local = {"pct": local["pct"], "basis": str(local.get("basis") or "")[:300]}

    return {
        "named": _int(ai.get("total_named")),
        "runsOk": total_runs_ok,
        "googlePageOne": sum(1 for q in buyer_queries if q.get("appears")),
        "googleSearches": len(queries),
        "perQuestion": per_question,
        "googleQueries": google_queries,
        "winners": winners,
        "patterns": [_strip_html(p)[:600] for p in (ev.get("patterns") or [])[:6]],
        "fixes": [
            {"title": _strip_html(f.get("title"))[:200], "body": _strip_html(f.get("body"))[:600]}
            for f in (ev.get("fixes") or [])[:8]
        ],
        "checks": checks,
        "local": local,
        "controlNote": str(google.get("control_note") or "")[:600],
    }
```

Then include the data in the POST body when the argument is given:

```python
body = {"id": args.id, "token": args.token, "fragment": fragment}
if args.data:
    body["data"] = json.loads(args.data)
```

## 2. The worker step: pass --data

Where the audit worker builds the report and calls `post_report.py`,
build the JSON from the same evidence dict used for the fragment and
add it to the call:

```python
dash = dash_data_from_evidence(evidence, creator_handle=req["handle"])
cmd += ["--data", json.dumps(dash)]
```

That is the whole patch. No new endpoints, no new credentials, no
change to the fragment, the token flow, or the delivery email.

## Until this lands

Until this ops patch is applied, new audit runs post no `data`, so:

- The dashboard serves the report fragment fallback for those runs
  (the same report HTML the site has always shown).
- The checkup and winners views show their honest pre-breakdown
  state: no invented numbers, counts shown as not available yet.

Nothing breaks and nothing is faked in the meantime. The first run
posted after this patch lands carries the full breakdown.
