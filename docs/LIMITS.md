# Free-tier limits and measurements

## Published limits (checked 2026-12-07)
Supabase Free (https://supabase.com/pricing, https://devhunt.org/free-tier/supabase mirrors it): 500 MB database per project, 50,000 monthly active users, 5 GB egress, 200 concurrent Realtime connections, 2 million Realtime messages per month, 2 active projects. Free projects are paused after one week of inactivity.
GitHub Pages (https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits): 1 GB site size, 100 GB per month bandwidth (soft), 10 builds per hour (soft), 10-minute deploy timeout.

## Measured
| Item | Size |
|---|---|
| index.html | 6.8 KB (2.1 KB gzip) |
| style.css | 26 KB (6.5 KB gzip) |
| app.js | 97 KB (22.8 KB gzip) |
| One page load | about 31 KB over the wire with gzip |

At 31 KB per visit, 100 GB per month is roughly 3 million page loads. Not a practical limit.

## Estimates (not measured under load)
- Each player holds 1 Realtime connection, so the 200 peak means about 200 players online at once (about 100 rooms).
- Each move is one small database write plus a Realtime update of the room row, delivered to 2 players, so about 2 Realtime messages per move. At 2 million messages per month that is roughly 1 million moves, less if chat is busy. This is arithmetic, not a load test.
- Database size: games are small rows. 500 MB is far away for this scale; old finished rooms and chat messages should be pruned if usage grows.

## Measured: anonymous sign-ups
Supabase answers 429 "over_request_rate_limit" after a burst of anonymous sign-ups from one IP, then lets about one through per minute. Many new players behind one network (a school, an internet cafe) can be refused for a while. Existing players keep their session. Measured by repeated sign-up calls on 2026-12-07.

## Risks
- The free project pauses after a week without activity. The first visit after a pause fails until the project is resumed in the Supabase dashboard.
- Hitting the Realtime cap would break live updates for the extra players, not the rules.
