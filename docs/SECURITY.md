# Security review

Scope: Supabase schema, functions and the static client. Date: 2026-12-07. This is a self-review plus live probes (`tsec.py`). It is not an independent audit and two-session tests are not proof of security.

## Model
- Anonymous sign-in only. Browser holds the public publishable key. No secret key is in the repo.
- Row level security is on for rooms, profiles and messages. Members can select only their own rooms. Users can select only their own profile.
- Insert, update and delete are revoked on all tables for the browser roles. All writes go through `security definer` functions with `search_path = public`.
- Game secrets are in tables with all privileges revoked from the browser roles. Only the functions read them.
- Helper functions (`init_*`, rule checkers, `bg_legal`, `bs_valid`) are not executable by browser roles.

## Live probe results (all as expected)
- No-login calls to create_room and to select on rooms, profiles, messages and secrets tables: denied (401).
- Outsider: sees no rooms or messages, cannot read secrets tables (403), `bs_mine` and `gw_mine` return nothing.
- Member: cannot read secrets, cannot update or delete rooms directly (403), cannot insert rooms, cannot edit profiles directly.
- Calling `init_xo`, `init_bg`, `bg_legal`, `bs_valid` directly: permission denied.
- Game name injection attempt and the reserved name `state`: unknown_game.
- Join with a bad code or a full room: rejected. Over-long display name: rejected.

## Other controls
- Chat is rate limited (5 messages per 10 seconds per user) and written only through `send_message`.
- Dice are rolled on the server with `random()`. Postgres `random()` is not cryptographic. That is fine for a casual game, and not for money.

## Open items
1. Anonymous accounts are cheap, so one person can create many accounts. Supabase rate limits sign-ups per IP, and `create_room` allows at most 6 unfinished rooms per user within 10 minutes (migration m7). There is no limit on moves per second. Add a per-user room cap if the site is shared widely.
2. Room codes are 6 characters. Guessing a code only lets someone join a waiting room, which is by design.
3. Old rooms are purged hourly by `purge_rooms()` (migration m19, pg_cron job exists): waiting rooms after 3 hours, finished after 2 days, playing rooms idle for more than 1 day. A game updated in the last 24 hours is never deleted. Chat and secrets are removed with the room.
4. A player can leave mid-game by closing the tab. Resign exists, and there is no timeout to end abandoned games.
5. Not tested: two real concurrent clients racing the same move (functions lock the room row with `for update`, so this should be safe), and a load test.
6. The Supabase publishable key is public by design. Security depends on the policies and grants above. Review them after every migration.
