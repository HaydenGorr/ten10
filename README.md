# Dancing Dog

A private games site for exactly two people, Hayden and Rachel.

- **The gate.** Without the site cookie every page (and every script, word list, API call and websocket) answers with one question: "Name the hottest spice". The answer is `onions`, in any case, checked on the server (`lib/gate.js`, page in `lib/gate.html`). A right answer sets a signed, HttpOnly cookie for 400 days (the longest browsers allow). Set `GATE_SECRET` on the server: the repo is public, and changing the secret signs everyone out. `/healthz` stays open for Railway.
- **Who you are.** After the right answer the server guesses Hayden (Ealing, west London) or Rachel (Romford, east London) from the IP address, using the free [ip-api.com](https://ip-api.com) lookup: a postcode district (W5, RM1...), then a town name, then whether the point is clearly west or east of central London. Home broadband often comes back as just "London" at the city centre, and mobile data can be anywhere, so when it can't tell it simply asks. Either way you confirm it, and the name button switches person later. The cookie, not the page, sets your name and seat in every game.
- **No codes.** Each game has one standing room: `/wordle` and `/battleships`. Whoever opens it first waits, and the other is connected as soon as they open the same game. The home page shows whether the other person is in each game. "Play the bot" still makes a private bot game at `/r/CODE`, and old `/r/CODE` and `/b/CODE` links still work.

Game logic: Wordle is in `server.js` and `lib/game.js`; Battleships in `lib/battleships.js`, page in `public/battleships/`. Each game has its own websocket path (`/ws` for Wordle, `/bs/ws` for Battleships) on the same server.

## Pink City

A two-player trading card game at `/pink-city`, with the rules of the card game Jaipur and our own names, art and wording. Two players trade goods at a five-card bazaar, sell sets for rupees, and the first to two garlands wins the match.

- `public/pink-city/rules.js` holds the card and token counts and decides whether a move is legal; the page and the server share it. `lib/pink-city/engine.js` plays the moves and scores rounds, `lib/pink-city/room.js` is the table (`/pink-city/ws`).
- Saved like Monopoly (`lib/monopoly/store.js`): Postgres table `pink_city_game` when `DATABASE_URL` is set, otherwise `data/pink_city-game.json`.
- The other player's hand and bonus values are never sent to your browser until the round is scored. Camel counts are open to both players.
- The rupees left for each good are off the table, behind its "Prices" button.
- House rule: goods values are random each round (`randomPrices`, on in `room.js`). Each token lands within 2 of its standard value, never under 1, and pile lengths stay the same.
- Two things the published rules leave open: an empty bonus pile pays no bonus, and a round level after every tie-break gives nobody a garland.
- Locally, `DUELLE_GATE=off npm start`, then `/pink-city/?as=player-hayden` and `/pink-city/?as=player-rachel`.

## Doggy Paddle

A two-player tile game at `/doggy-paddle`, with the rules of Azul and our own name, art, wording and pool layout. Take matching tiles off the floats, fill your steps, and each full step slides a tile into your pool to score.

- `public/doggy-paddle/rules.js` holds the numbers, where each tile belongs and whether a move is legal; the page and the server share it. `lib/doggy-paddle/engine.js` plays the moves and scores, `lib/doggy-paddle/room.js` is the table (`/doggy-paddle/ws`).
- Saved like Monopoly: Postgres table `doggy_paddle_game`, otherwise `data/doggy_paddle-game.json`.
- The move that takes the last tiles also scores the round and deals the next, so nobody has to press anything. The saved `tally` lets each browser show that scoring once, even to someone who was away.
- The pool shifts each row by two, not by one as in the published game, so the neighbours differ. The published rules don't cover a first-player marker taken with every penalty space full: here the duck costs nothing then, but still starts the next round.
- Locally, `DUELLE_GATE=off npm start`, then `/doggy-paddle/?as=player-hayden` and `/doggy-paddle/?as=player-rachel`.

## Paw de Deux

A two-player duel at `/paw-de-deux` that plays like the board game Onitama, with our own name, art, wording and move cards. Each side has a lead and four dancers on a 5 by 5 gingham blanket in a snowy Nutcracker wood. Catch the other lead, or step your own lead onto the other player's plate.

- `public/paw-de-deux/rules.js` holds the sixteen dances and works out legal steps; the page and the server share it. `lib/paw-de-deux/engine.js` plays the moves.
- The table is `lib/table.js` (`/paw-de-deux/ws`): one standing, saved table that any two-player game can use. See the notes at the top of that file.
- Saved like Monopoly: Postgres table `paw_de_deux_game`, or `data/paw_de_deux-game.json`. The win count carries over between games until someone ends one early.
- Locally, `DUELLE_GATE=off npm start`, then `/paw-de-deux/?as=player-hayden` and `/paw-de-deux/?as=player-rachel`.

## Not the Bath!

A two-player draw-and-dodge card game at `/not-the-bath`, with the deck and rules of the original edition of Exploding Kittens (2022 rulebook, two players) and our own names, art and wording.

- `public/not-the-bath/cards.js` is the deck: how many of each card, and which published card it stands in for (`as`). The server deals from the same file. `lib/not-the-bath/engine.js` has the rules, played on the shared table in `lib/table.js` and saved as `not_the_bath`.
- Anything a Leave It! could stop waits up to 8 seconds for the other player. It waits whether or not they hold one, so the pause gives nothing away. If they aren't on the page, whoever played the card can wait or carry on.
- The other player's hand, the order of the deck and where the Bath was hidden are never sent to your browser.
- The older printings' "five different cards" combo isn't in the 2022 rulebook, so it isn't here.

## Wordle

A two-player Wordle duel. Each player secretly picks a word for the other, then you race to crack it.

- **Endless rematches.** "Play again" resets the round in the same room and keeps the score.
- **Shared guesses, personal colours.** You see both players' guesses, and every letter is coloured against *your* target word, so your opponent's guesses reveal clues to you (and the on-screen keyboard uses them too).
- **Word lists.** Like the real game there are two kinds: `public/words.txt` (14,855 words you may *guess*, from the public Wordle lists) and `public/targets.txt` (words you may *set as a secret word*: the guess list minus plurals). `public/answers.txt` is the original 2,309 answers used for "Surprise me" and the bot. Build a personal list of words to use later; only valid words are accepted. Your name and list live in browser storage.
- **5 or 6 letters.** A lobby setting (default 5). Changing it clears both secret words. The 6-letter lists are `words6.txt` (15,548 guessable words: ENABLE, which is public domain, plus SCOWL up to size 70), `targets6.txt` (minus plurals) and `answers6.txt` (2,732 everyday words from SCOWL's common sizes, without verb forms like "bashed"/"aiming", for "Surprise me" and the bot).
- **Plurals.** A word ending in a single "s" is a plural if the shorter word left after taking off "s", "es" or "ies"→"y" exists ("plants"→"plant", "boxes"→"box", "cities"→"city"), so singulars like "lotus", "nexus" and "rictus" can be set. The shared logic is in `scripts/plurals.js`. Regenerate with `node scripts/build-targets.js <enable1.txt> <scowl final dir>` and `node scripts/build-six.js <enable1.txt> <scowl final dir>`; the download links are at the top of `scripts/plurals.js`.
- **Timer** defaults to 120 seconds (60 / 90 / 120 / 180 / 300 / none), set in the lobby.

## Rules
Both players have 6 guesses. First to crack the other's word wins the round. If the timer runs out, or both run out of guesses, it's a draw.

## Run
```
npm install
npm start      # http://localhost:3000
npm test       # runs with the gate off, plus test/gate.js with it on
```
Locally the gate is on too; run `DUELLE_GATE=off npm start` to skip it.

Server is Node + Express + `ws` with in-memory rooms (the secret word never leaves the server until the round ends). Deployed on Railway; the start command and health check are in `railway.json`.

## How a game flows (v2)
- A **game** is one pair of secret words. It is played in **rounds**.
- Each round both players lock in one guess. Guesses stay hidden until both are locked in, then both flip together and the round clock restarts. The clock is **per round** (default 120s; 60/90/120/180/300/none).
- If your clock runs out, a valid word on your board is locked in automatically; otherwise you skip that round. If neither player locks in, the clock just starts again.
- Rounds are unlimited. First to crack the other's word wins; cracking each other's word in the same round is a draw.
- Words you lock in are remembered in a browser **history**; the saved **word list** is optional and only holds valid words. Saved words show as a scrollable row under "Lock it in"; the dice button picks a random word.
- The word you set for your opponent sits under their board. The eye button hides it so you can show your screen without giving it away.

## Play the bot
The home page has a "Play the bot" button. It opens a room with a built-in bot ("Bot") already seated. The bot picks its own word, locks in a guess every round, accepts rematches, and plays only from what its seat can see: the colours of every revealed guess against the word it is trying to guess.

## Monopoly seats and bots
The lobby sets who plays: either person can sit out (they can still watch), and up to three bots can join, for 2 to 5 players. Each game deals the bots' names at random from Benj, JJ and Lorelai. `lib/monopoly/bots.js` runs the bots on the server. People sit together in turn order and the bots all play after them in one go, with no dice or hops to watch: the page gets the result and a short recap. They only slow down for an auction a person is still in. Bots only move while someone has the page open, and a trade offer to a person stays open while play carries on. How a bot decides is `chooseAction(state, playerId, memory)` in `lib/monopoly/bot.js`; without that file they play a simple stand-in. The lobby's bot intelligence slider is saved as `skill` (0 to 1) on each bot's seat: at 1 a bot always takes its best idea, and lower down it slides towards worse ones.
