# Playora (بلايورا)

An Arabic-first web app for playing two-player games online with a friend. You type a name, get a room code, send the code to your friend, and play. No account needed.

**Live: https://rssam0.github.io/playora/**

## the games

18 of them, all two-player. Tic-tac-toe, connect four, battleship, dots and boxes, SOS, Nim, Othello, mancala, Mastermind, backgammon, checkers, rock paper scissors, a word challenge, higher-or-lower, "who is it?", animal/plant/object, and a "finish the Sudanese proverb" game.

The whole interface is Arabic and right-to-left.

## how it works

- `index.html`, `app.js`, `style.css`, `config.js` - a plain static site, no build step
- Supabase (Postgres) stores the rooms and the moves, and realtime channels keep both players in sync
- `supabase/` has `schema.sql` plus the migration files I added as I built it

## how it was built

Built with substantial AI assistance - the design and much of the code came out of that collaboration. The method was threat-driven prompting with a human-in-the-loop security review: I described the threat I wanted to defend against before asking for code, then reviewed and tested every security decision myself instead of accepting the output.

I'm studying cybersecurity, so I used this project as my practical training ground. What I applied, and where it lives in the code:

- least privilege: row level security on the tables means a player can only read their own profile and the rooms they're actually in, and nothing else
- defence in depth: the database function checks the caller, the room, whose turn it is and whether the move is legal, and the client refuses to send a move that isn't yours or that targets a cell already taken
- input validation and output encoding: display names are bounded to 1-20 characters in the database and again in the client, and names, room codes and chat messages are escaped before they reach the page
- no accounts, no passwords: each player is an anonymous session, so there's no password to store or leak

I also tested the games for ways to cheat and closed what I found.

## threat model

What the design is defending against, and where each part lives in the code:

- forged moves. A client cannot claim a move happened. It can only call a function such as `xo_move`, and that function checks the caller is signed in, is one of the two players in that room, that the game is still playing, that it is their turn, and that the target cell is empty, before it writes anything.
- peeking at other rooms. Row level security is on for `rooms` and `messages`. `rooms_members_read` returns a room row only to its host or guest, and `messages_read` checks the same thing through the room row, so another player's room and chat do not come back at all.
- guessing into a room. A room code is 6 characters from a 32 character alphabet with the lookalike letters removed, and `join_room` only seats you if the code exists, the room is still waiting, has no second player yet, and was active in the last hour.
- flooding. `send_message` refuses a sixth message inside 10 seconds from the same player, and `create_room` refuses more than 6 unfinished rooms per player in 10 minutes (that cap came in `m7.sql`).

## known limitations

- the functions are the guard. The secret tables (`game_secrets`, `bs_secrets`, `abj_answers`, `wch_answers` and the others) have row level security on and zero policies, because every read and write goes through a security definer function. Security definer runs as the table owner, so those functions bypass row level security from the inside, and each one has to check the caller itself. The move functions do: they check the caller, the room, the turn and the legality of the move before anything is written. That is the part I keep reviewing, because one loose function would undo what the policies do.
- the app does not slow an attacker down by itself. Apart from the counters above, the only throttling is Supabase's own per-IP rate limits, which are fixed windows and not something the app controls.
- no captcha, and no email step. Players are anonymous sessions, so another account costs nothing to make.
- a session lives in the browser. Clearing site data loses the seat and there is no account to recover it with, so an unfinished game is gone.
- room codes have no attempt counter. `join_room` can be called over and over, so a code can be found by trying enough of them.
- moves are not rate limited. Chat and room creation are capped, a move is not.

## running it yourself

It needs a Supabase project of its own. `config.js` points at mine, so the easiest way to try it is the live link above. To run your own copy you'd create a Supabase project, run the SQL in `supabase/`, and put your own project URL and anon key in `config.js`.
