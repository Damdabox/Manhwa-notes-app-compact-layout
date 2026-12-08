# link-preview daily limit — safe test plan

Use a **separate test account**, not your real one. Below, `<TEST_UUID>` is that
account's id (Dashboard → Authentication → Users).

Order matters: SQL first, then the Edge Function, then the browser. The old browser
code copes with the new function (see "Rollout order" at the end).

---

## 1. Run the SQL

1. Open Dashboard → SQL editor and paste the top part of `01_link_preview_usage.sql`
   (everything above "Verification queries"). Run it.
2. Run each verification query (a–e) one at a time and check the expected answers in
   the comments:
   - (a) `true` and `0`
   - (b) only `authenticated` (and possibly `postgres`, the owner). No `anon`, no `PUBLIC`,
     no `service_role`.
   - (c) no `anon` / `authenticated` rows
   - (d) `prosecdef = true`, `proconfig = {search_path=""}`
   - (e) `confdeltype = c`

## 2. Test the SQL function alone (writes nothing: everything is rolled back)

```sql
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
         json_build_object('sub', '<TEST_UUID>', 'role', 'authenticated')::text, true);
  select public.increment_link_preview_usage(2);  -- expect true  (count 1)
  select public.increment_link_preview_usage(2);  -- expect true  (count 2)
  select public.increment_link_preview_usage(2);  -- expect false (stays 2)
  select public.increment_link_preview_usage(2);  -- expect false (stays 2)
rollback;
```

Permission checks (each should fail with "permission denied"):

```sql
begin; set local role anon;
  select public.increment_link_preview_usage(2);
rollback;

begin; set local role authenticated;
  select * from public.link_preview_usage;
rollback;
```

Check nothing was left behind: `select count(*) from public.link_preview_usage;` → `0`.

## 3. Deploy link-preview with a TINY limit

1. In `supabase/functions/link-preview/index.ts`, temporarily set
   `const DAILY_LOOKUP_LIMIT = 3;`
2. Deploy link-preview the way you normally do. Keep verify_jwt ON (the default), and
   don't add `--no-verify-jwt`.
3. Deploy delete-account too (only its import line changed), so both functions use the
   pinned 1.10.0.

Fail-closed smoke check: if `SUPABASE_PUBLISHABLE_KEYS` were somehow missing in the Edge
runtime, every lookup would come back `unavailable` and the logs would show
`"outcome":"unavailable"` for every call. If you see that in step 4, stop and tell me.

## 4. Test the limit from the app (new script.js, local copy or deployed)

1. Sign in as the test account. In DevTools → Application → Local Storage, delete the key
   `thumbnailLookups:<TEST_UUID>` so old per-URL records don't interfere.
   (The app also has its own per-device limit of 200/day. With a limit of 3 you won't
   reach it.)
2. DevTools → Network, filter on `link-preview`.
3. Bulk Add **5 Videos** with **different non-YouTube links** (5 different sites, or
   different pages on one site).
4. Expect:
   - 4 requests to link-preview (spaced out by the queue). The first 3 answer normally,
     the 4th answers `200 {"thumbnailUrl":null,"title":null,"reason":"daily_limit"}`.
     The 5th link is never sent.
   - No error popup, no banner, and no console warning for `daily_limit`.
   - Local Storage `thumbnailLookups:<TEST_UUID>` now has `stopUntil` = next 00:00 UTC
     (in ms). The two links that weren't looked up have **no** per-URL record.
   - Function logs (Dashboard → Edge Functions → link-preview → Logs): three
     `ok` / `no_image` / etc. lines and one `"outcome":"daily_limit"`. No ids, URLs or counts.
   - SQL: `select day, count from public.link_preview_usage where user_id = '<TEST_UUID>';`
     → today's UTC date, `3`.
5. Add one more non-YouTube video → **no** new link-preview request. Reload the page →
   still none. Add a **YouTube** video → its thumbnail/title still work (YouTube doesn't
   use the function).

## 5. Simulate "next UTC day"

```sql
delete from public.link_preview_usage where user_id = '<TEST_UUID>';
```

In the browser console (signed in as the test account):

```js
const k = 'thumbnailLookups:' + appSessionUserId;
const s = JSON.parse(localStorage.getItem(k)); delete s.stopUntil; localStorage.setItem(k, JSON.stringify(s));
```

Reload. The backfill sends the waiting links again (up to 3, then `daily_limit` again).

Optional, to test the in-page resume timer instead of a reload: set
`s.stopUntil = Date.now() + 30000` (and delete the SQL rows). The timer fires
between ~1.5 and ~11.5 minutes later (stopUntil + 1 minute + up to 10 minutes of
random spread) and runs the backfill once.

## 6. Test fail-closed ("unavailable")

```sql
revoke execute on function public.increment_link_preview_usage(integer) from authenticated;
```

Add a new non-YouTube video (after clearing `stopUntil` as in step 5). Expect:
- Response `200 {"thumbnailUrl":null,"title":null,"reason":"unavailable"}`; nothing fetched.
- Log `"outcome":"unavailable"`.
- Browser: one `link-preview: unavailable, pausing thumbnail lookups for 5 minutes` warning,
  the link stays queued, and **no** per-URL record is written for it.

Restore right away:

```sql
grant execute on function public.increment_link_preview_usage(integer) to authenticated;
```

Re-run verification query (b) to confirm the grants are back to `authenticated` only.

## 7. Put the real limit back

1. Set `const DAILY_LOOKUP_LIMIT = 300;` in link-preview/index.ts.
2. Redeploy link-preview.
3. Check the deployed source shows `300` (Dashboard → Edge Functions → link-preview).
4. Clean up test rows: `delete from public.link_preview_usage where user_id = '<TEST_UUID>';`

## 8. Account deletion

1. With the test account, make at least one lookup so it has a usage row (check with the
   SQL in 4.4).
2. Delete the account from the app (Settings → Account → Delete my account).
3. `select count(*) from public.link_preview_usage where user_id = '<TEST_UUID>';` → `0`
   (removed by `ON DELETE CASCADE` when the auth user is deleted).

---

## Rollout order and old cached browsers

1. SQL → 2. Edge Functions → 3. script.js.

The service worker is network-first, so most clients get the new script.js on their
next load. A client still running the **old** script.js that hits the limit sees
`reason: "daily_limit"` as an unknown reason. It treats that as a temporary failure:
a per-URL backoff (1 h, 1 day, 7 days, then it stops asking for that URL), and after
3 in a row a 5-minute queue pause. That's not ideal, but it's bounded, and the server
count can't go above the limit. With a 429 instead, the old code would requeue and
retry every 5 minutes for as long as the tab stays open.
