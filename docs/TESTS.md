# Test report

Date: 2026-12-07. API tests are Python scripts that sign up anonymous users and call the live Supabase REST API. They live in `/downloads/playora/t5.py` to `t17.py` and `tsec.py` in the working folder (copy them to the repo `tests/` folder if needed).

| Area | What was tested | Result |
|---|---|---|
| Rooms | create, join, full room, bad code, unknown game, SQL-looking game name | Pass |
| Turn rules (all games) | outsider move, wrong turn, move in wrong phase, move after game over | Rejected with the right error |
| Win detection | XO, Connect Four, Battleship (all sunk), Backgammon (15 off) | Pass |
| Backgammon | full random game on server: 345 steps, 31 hits, 4 forced passes, winner with 15 off; 15 checkers per side at every step; illegal move from point 99 rejected | Pass |
| Backgammon dice rule (m18) | self-tests in the migration (larger die forced, order that allows both dice forced); full random game again: 304 steps, 32 hits, 6 passes, 15 off | Pass |
| Battleship | overlap, wrapped ship, wrong fleet, outsider, early shot, duplicate shot, secrets not in state until game over | Pass |
| Hidden data | secrets tables not readable by members or outsiders | Pass |
| Phone UI (393px, Android UA) | all lobby and game screens, no horizontal overflow, Battleship v2 ships, Backgammon roll/select/move | Pass, against a bot opponent |

## Regression of older games (2026-12-07, after Backgammon changes)
Re-ran the API tests for Checkers, Mancala, Guess Who, Mastermind, ABJ, Word challenge, Higher/Lower, Proverb (2-player and solo), Dots (t5 dots), Battleship (t16): all passed. Not re-run: the XO/RPS/Connect Four/SOS/Nim parts of t5 (its other modes need an argument) and t9 (only its secrets check ran).
Two real browsers (config-h and config-b, 393px): Backgammon, about 20 turns, both screens stayed identical.
Supabase limits anonymous sign-ups (429 over_request_rate_limit, about one per minute after a burst). The test helper now reuses a pool of 3 accounts.

## Not covered
- Two real browsers playing at the same time (second test browser could not reach Supabase once). Guess Who, Battleship, Backgammon and proverb solo have only had a bot as the second player.
- Backgammon bar entry and bearing off through the UI (the API test covered them).
- Load tests beyond a few rooms, and slow-network behaviour.
- iOS Safari and desktop browsers other than Chrome.

## Load test (read path, 7 Dec 2026)
Script load.py. Read of rooms with one anonymous account, up to 20 concurrent simulated users for 8 s each, 0.2 s think time.
| Users | Requests | Errors | p50 | p95 |
|---|---|---|---|---|
| 2 | 22 | 0 | 0.56 s | 0.63 s |
| 5 | 69 | 0 | 0.51 s | 0.58 s |
| 10 | 164 | 0 | 0.22 s | 0.57 s |
| 20 | 376 | 0 | 0.21 s | 0.53 s |
Limits of this test: reads only, one account, one client location, short duration. It is not a test of realtime connections or of write-heavy play. Free plan limits were not approached.

## Group-play tests, 8 Dec 2026 (two real phone-size browsers, host and guest, one account each)
- Backgammon: full game to the end. Bar entry and bearing off exercised. Both screens showed the same result (15 vs 9), dice and board.
- Battleship: full game to the end, matching results and reveal on both screens.
- Guess Who: both players picked secret characters, 4 questions each, then a wrong guess. Both screens showed the correct result and revealed both secret characters identically.
- Proverb (two-player): all 8 rounds, both answering. Both screens showed the same per-round points and the same final score (45 vs 10).
- Nim, SOS (API, t18.py): outsider, wrong turn, bad move and occupied cell are rejected. A random full game ends with the right winner. SOS score total equals the number of lines. A move after the end is rejected.
- XO, Connect Four, Rock Paper Scissors (API, e2e2.py): start, outsider, wrong turn, win detection, full column, hidden choice until both choose, rematch. All as expected.
Limits: one machine, scripted moves with random choices, two players per room. Not a test of three or more rooms at once or of poor networks.
