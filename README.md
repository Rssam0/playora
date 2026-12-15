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

Built with substantial AI assistance - the design and much of the code came out of that collaboration.

I'm studying cybersecurity, so I used this project as my practical training ground. What I applied, and where it lives in the code:

- least privilege: row level security on the tables means a player can only read their own profile and the rooms they're actually in, and nothing else
- defence in depth: the database function checks the caller, the room, whose turn it is and whether the move is legal, and the client refuses to send a move that isn't yours or that targets a cell already taken
- input validation and output encoding: display names are bounded to 1-20 characters in the database and again in the client, and names, room codes and chat messages are escaped before they reach the page
- no accounts, no passwords: each player is an anonymous session, so there's no password to store or leak

I also tested the games for ways to cheat and closed what I found.

## running it yourself

It needs a Supabase project of its own. `config.js` points at mine, so the easiest way to try it is the live link above. To run your own copy you'd create a Supabase project, run the SQL in `supabase/`, and put your own project URL and anon key in `config.js`.
