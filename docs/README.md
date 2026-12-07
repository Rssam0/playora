# Playora (بلايورا)

Arabic, RTL, dark-luxury multiplayer games site. Two players join a room by a 6-letter code.

- Live: https://rssam0.github.io/playora/
- Repo: https://github.com/Rssam0/playora
- Owner name used in the project: Humid Mohammed Hamid Abdelrahman

## Architecture
- Front end: static `index.html`, `style.css`, `app.js`, `config.js` (no build step), hosted on GitHub Pages (free).
- Back end: Supabase (free plan), project `dtwdjxxgtboirbxhomfn`: Postgres, anonymous auth, Realtime.
- The server is the source of truth. Every move goes through a `security definer` SQL function that checks the room, the turn, the phase and the rules. Clients cannot write to tables.
- Hidden information (Battleship ships, Guess Who characters, word and proverb answers, secret codes) lives in tables that clients cannot read. Clients get only what the rules allow, and the server reveals everything at game over.
- Each game has `init_<game>(host, guest, first)`. `create_room` accepts any game that has such a function. The functions themselves are not callable by clients.
- SQL migrations: `supabase/schema.sql`, then `m2.sql` to `m17.sql`, applied in order.

## Games (16)
XO, Rock Paper Scissors, Connect Four, SOS, Nim, Dots and Boxes, Othello, Checkers, Mancala, Mastermind, Animal-Plant-Object (ABJ), Word challenge, Higher/Lower, Sudanese proverb (with solo mode), Guess Who, Battleship, Backgammon.

### Backgammon rules as implemented
- 15 checkers each, standard start. The server rolls two dice (four moves on doubles).
- A point with 2 or more enemy checkers is blocked. A single enemy checker is hit and goes to the bar. Checkers on the bar enter first.
- Bearing off starts when all checkers are in the home board. A larger die may bear off the farthest checker if none is higher.
- A turn with no legal move is skipped by the server. First to bear off 15 wins.
- Dice rule: the server forces you to play as many dice as possible, and the larger die if only one can be played. Doubles give four moves. Self-tests inside migration m18 check this. No doubling cube, no gammon or backgammon scoring.

### Battleship rules as implemented
8x8 board, fleet of 4, 3, 3 and 2. Ships are placed in secret and stored server side. Turns alternate every shot. Server answers hit, miss or sunk.

### ABJ scoring
Unique correct answer 10, matching answer 5, wrong or empty 0. Disputes use a 10-second objection window.

## Known gaps
- Hosting is GitHub Pages, not Cloudflare Pages.
- No profile page or leaderboard.
- Two-real-browser tests are still owed for Guess Who, Battleship, Backgammon and proverb solo.
