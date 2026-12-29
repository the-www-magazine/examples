"""Regression tests for push reconciliation, against a mocked Supabase API.

A) One account: a winning server edit, then an unrelated sync more than five
   seconds later (so the pull cursor moves past the winner), then a stale dirty
   edit injected into IndexedDB. The push must apply the server winner and clear dirty.
B) The server refuses a full batch of 200 rows (push_tasks returns none of them):
   the app must back off instead of resending the batch in a tight loop, then
   recover once the server accepts the rows.

Run:
  npm run build
  (cd dist/ionic-local-first/browser && python3 -m http.server 8090) &
  pip install playwright && playwright install chromium
  python3 tests/push_reconcile_test.py
"""
import json, time, sys
from datetime import datetime, timezone, timedelta
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

APP = "http://localhost:8090/"
server, calls, BLOCK, PAGE = {}, {"push": [] }, set(), [None]
clock = [datetime(2026, 12, 29, 10, 0, 0, tzinfo=timezone.utc)]
def tick():
    clock[0] += timedelta(milliseconds=10); return clock[0].isoformat()
def P(s): return datetime.fromisoformat(s.replace("Z", "+00:00"))

def handle(route, request):
    url = urlparse(request.url); path = url.path
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*",
            "access-control-allow-methods": "*", "content-type": "application/json"}
    if request.method == "OPTIONS": return route.fulfill(status=204, headers=cors)
    if path == "/auth/v1/signup":
        now = int(time.time())
        user = {"id": "11111111-1111-4111-8111-111111111111", "aud": "authenticated", "role": "authenticated",
                "is_anonymous": True, "app_metadata": {}, "user_metadata": {}, "created_at": "2026-12-29T10:00:00Z"}
        return route.fulfill(status=200, headers=cors, body=json.dumps({"access_token": "fake.jwt.token",
            "token_type": "bearer", "expires_in": 3600, "expires_at": now + 3600, "refresh_token": "r", "user": user}))
    if path == "/rest/v1/rpc/push_tasks":
        calls["push"].append(time.time())
        rows = json.loads(request.post_data)["rows"]; out = []
        for r in rows:   # last write wins, like the SQL function
            if r["id"] in BLOCK: continue   # e.g. refused by a row-level security rule
            cur = server.get(r["id"])
            if cur is None or P(cur["updated_at"]) < P(r["updated_at"]):
                server[r["id"]] = {**r, "server_updated_at": tick()}
            out.append(server[r["id"]])
        return route.fulfill(status=200, headers=cors, body=json.dumps(out))
    if path == "/rest/v1/tasks" and request.method == "GET":
        q = parse_qs(url.query); rows = sorted(server.values(), key=lambda r: (r["server_updated_at"], r["id"]))
        f = q.get("server_updated_at", [None])[0]
        if f:
            op, val = f.split(".", 1); v = P(val)
            rows = [r for r in rows if (P(r["server_updated_at"]) >= v if op == "gte" else P(r["server_updated_at"]) > v)]
        return route.fulfill(status=200, headers=cors, body=json.dumps(rows[:int(q.get("limit", ["1000"])[0])]))
    return route.fulfill(status=404, headers=cors, body="{}")

def wait_until(fn, msg, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn(): return
        except Exception: pass
        PAGE[0].wait_for_timeout(200)
    raise AssertionError("Timed out: " + msg)

results = []
def check(name, cond):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name)

IDB_GET = """(id) => new Promise((res, rej) => { const o = indexedDB.open('local-first-tasks');
  o.onsuccess = () => { const t = o.result.transaction('tasks').objectStore('tasks').get(id);
  t.onsuccess = () => res(t.result); t.onerror = rej; }; o.onerror = rej; })"""
IDB_META = """(k) => new Promise((res, rej) => { const o = indexedDB.open('local-first-tasks');
  o.onsuccess = () => { const t = o.result.transaction('meta').objectStore('meta').get(k);
  t.onsuccess = () => res(t.result && t.result.value); }; })"""
IDB_PUT = """(row) => new Promise((res, rej) => { const o = indexedDB.open('local-first-tasks');
  o.onsuccess = () => { const tx = o.result.transaction('tasks', 'readwrite'); tx.objectStore('tasks').put(row);
  tx.oncomplete = () => res(true); tx.onerror = rej; }; })"""

def rename(page, old, new):
    page.locator("ion-label", has_text=old).first.click()
    page.locator("ion-alert input").fill(new)
    page.locator("ion-alert button", has_text="Save").click()

def pending(page): return page.locator("ion-badge").count()

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); page = ctx.new_page(); PAGE[0] = page
    ctx.route("https://YOUR-PROJECT-REF.supabase.co/**", handle)
    page.goto(APP); page.wait_for_selector("text=No tasks yet")
    for t in ["Task X", "Task Y"]:
        page.locator("ion-input[name=title] input").fill(t)
        page.locator("form.add ion-button[type=submit]").click()
    wait_until(lambda: len(server) == 2 and pending(page) == 0, "initial sync")
    xid = [k for k, v in server.items() if v["title"] == "Task X"][0]
    yid = [k for k, v in server.items() if v["title"] == "Task Y"][0]

    # A) winning edit, then unrelated sync > 5 s later on the server clock
    rename(page, "Task X", "Server"); wait_until(lambda: server[xid]["title"] == "Server" and pending(page) == 0, "winner synced")
    winner_ts = server[xid]["server_updated_at"]
    clock[0] += timedelta(seconds=10)
    rename(page, "Task Y", "Y2"); wait_until(lambda: server[yid]["title"] == "Y2" and pending(page) == 0, "unrelated sync")
    page.locator("ion-buttons ion-button").first.click(); page.wait_for_timeout(1500)  # make sure a pull ran
    cur = json.loads(page.evaluate(IDB_META, "pullCursor"))
    check("pull cursor is more than 5 s past the winning edit", P(cur["ts"]) - P(winner_ts) > timedelta(seconds=5))

    row = page.evaluate(IDB_GET, xid)
    stale_time = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat().replace("+00:00", "Z")
    page.evaluate(IDB_PUT, {**row, "title": "Stale", "updatedAt": stale_time, "dirty": 1})
    page.locator("ion-buttons ion-button").first.click()
    wait_until(lambda: page.evaluate(IDB_GET, xid)["dirty"] == 0, "stale edit reconciled")
    after = page.evaluate(IDB_GET, xid)
    check("stale edit replaced by server winner in IndexedDB", after["title"] == "Server")
    check("row marked clean (dirty = 0)", after["dirty"] == 0)
    check("server kept the winner", server[xid]["title"] == "Server")
    page.wait_for_timeout(800)
    check("screen shows the winner, not the stale edit", any("Server" in t for t in page.locator("ion-label").all_inner_texts())
          and not any(t.strip() == "Stale" for t in page.locator("ion-label").all_inner_texts()))

    # B) the server refuses a full batch of 200 dirty rows
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    ids = [f"00000000-0000-4000-8000-{n:012d}" for n in range(200)]
    BLOCK.update(ids); calls["push"].clear()
    for k in ids:
        page.evaluate(IDB_PUT, {"id": k, "title": "Bulk " + k[-3:], "done": False, "deleted": False, "updatedAt": now, "dirty": 1})
    t0 = time.time(); page.locator("ion-buttons ion-button").first.click()
    page.wait_for_timeout(6000)
    n = len([c for c in calls["push"] if c >= t0])
    check(f"backs off when the server refuses a full batch ({n} pushes in 6 s)", 1 <= n <= 5)
    check("refused rows stay dirty", page.evaluate(IDB_GET, ids[0])["dirty"] == 1)
    check("no refused row was saved", not any(k in server for k in ids))
    BLOCK.clear()
    wait_until(lambda: page.evaluate(IDB_GET, ids[0])["dirty"] == 0, "recovers after server fixed", 70)
    check("recovers once the server accepts the rows", all(k in server for k in ids))
    b.close()
print(f"{sum(ok for _, ok in results)}/{len(results)} passed"); sys.exit(0 if all(ok for _, ok in results) else 1)
