# H Village Wrap

寮「H Village」の1年を振り返る、プロジェクター＋スマホ参加型のライブショー。
A live "wrapped"-style show for the projector, with phones for quizzes and polls.

## The Wrap (what people open from LINE)

`/` is a self-paced, Spotify Wrapped-style page: tap through, answer quizzes and votes, see everyone's totals. No names, no login, Starts in Japanese; English can be picked on the cover or any card.

- Text, questions and answers: `public/wrap/content.json` (every text needs `ja` and `en`). Page: `public/wrap/`.
- Totals: `GET` / `POST /api/wrap`, logic in `src/wrap.js`. One set of answers per device; the first answer counts.
- `/?again`: the phone that opens it forgets its building, name and answers, here and on the server, and is back at the entrance. Nobody else is touched.
- Two numbers before the start: 「○人が視聴中」 at the top is how many phones are connected now (one phone counts once, however many tabs), and 「合計○人」 is everyone who has come in, at the entrance, on the waiting screen and in `/admin`.
- Raise `live.v` in `content.json` with every release: phones that are open reload themselves when the server has a higher one. A phone with music on the waiting screen does it when its owner comes back to the page, or ten minutes before the start, because it is silent afterwards until it is touched.
- The shared show: at `live.startAt` in `content.json` every open phone moves through the cards at the same moment, for about `live.secs` seconds. Before that people see a countdown, afterwards everyone can go at their own pace. Timing: `public/wrap/timeline.js`. Server side: `src/show-clock.js`.
- `/admin#<key>`: change the start time on the day, start now, and add photos and short videos (kept in storage, not in git; `src/media.js`). The key works when its SHA-256 is set as `KEY_HASH`; without it `/admin` can change nothing.
- Preview URLs run with `WRAP_TRIAL=1`: a start button on the cover, `/admin` without a key, and every start clears the votes. Production must never have it.
- Coming in: people pick a building (stored as the answer `bld`, as before) and an optional nickname. `public/wrap/crowd.js`, server side `src/crowd.js`. Both are stored on the server (`guest:` keys), so whoever closes the page stays on the others' screens as a ball; `/?again` takes one's own away, and `/admin` can remove a nickname or hide them all. A phone that came in without a nickname is asked for it once, while waiting.
- Cards of type `write` (`id`, `title`, optional `ideas`, optional `lead`: words that every idea starts with, such as イータ全員で): people tap ideas or write their own, which appears on every phone. `public/wrap/write.js`, server side `src/writes.js`. `also` holds a second question for the same card, with its own `id`, `title` and `ideas`. `/admin` can take a phrase away. `poll` cards show a dot per person in their building's colour afterwards; people who pick a choice with `"write": true` can say it in their own words, kept like the rest of the writing.
- A card of type `map`: tap Japan and a dot lights up in your building's colour (`public/wrap/map.js`). It is drawn as dots about 36 km apart and an answer is the number of a dot, so nothing finer is ever sent. `places` are buttons for those who are not on it; one with `"write": true` asks for words, one with `"at"` (the number of a dot) is a pin in the map instead: the dorm, and one with `"world": true` turns Japan into a world map to tap. Afterwards the map shows Japan for four seconds and then the world. Until the time is up people can move.
- `how` on a map, number or shared write card is what to do, in a word (地図をタップ), on a yellow label.
- After choosing in a quiz during the show, the others pop up on what they chose, a small ball each in their building's colour, until the time is up (`peers` in `public/wrap/wrap.js`). Not in the number game. `talk` is a LINE chat above the question and `reply` what came back, shown with the answer.
- A card of type `slam`: a few big words that fill the screen, only in the live show.
- A card of type `dig`: everyone taps and digs one hole in the courtyard, back from December, a month every two seconds (`months`: the words and which drawing of `public/wrap/dig-art.js` lies there; nothing that another card already has), then the hard rock (`rock`, in the month `rockMonth`), and then the hot spring comes up and everyone who has come in sits in it. How deep it is follows the clock, so nobody can hold it up and it works for one person as well as for 130; the taps are counted for everyone (`src/dig.js`). In the hot spring they splash, and whoever taps jumps on every phone. `secs` is title, digging, spring: digging needs two seconds per month and about four for the rock. It is only part of the live show. `public/wrap/dig.js`, `dig.css`. New drawings need their earth and size in `GROUND` there.
- A `farewell` card with `"photo": "onsen"` shows one photo beside its last line. It is put in with 「足湯の写真」 in `/admin`, so it is never in git; without it the card is as before.
- A card of type `draw`: everyone draws with a finger, and all drawings appear at once when the time is up. `public/wrap/strokes.js` (a drawing as short text), `public/wrap/draw.js`, server side `src/draws.js`. From the end of the show until ten seconds before midnight the drawings jump a fence and are counted, `public/wrap/fence.js`. `/admin` can take a drawing away.
- A card of type `unsent`: messages being taken back, one after another and faster and faster, then what people wrote back. How many and when is in `runs`; without `replies` it stops at the last one. `public/wrap/unsent.js`. No names.
- A quiz with `shouts` (remarks to tap, such as 早すぎる) has a chat under its result: people tap one or write their own (20 letters), and it runs past on every phone. `public/wrap/shout.js`, server side `src/shouts.js`. Words are checked by `src/rude.js`; `/admin` can take a remark away. Give such a card a longer result in its `secs`.
- A card of type `champ`, right after the number game: the winner's number and name on every phone, 20 seconds for them to say something, which comes up large everywhere, and the same chat below it for everyone else. `says` are remarks only the winner can tap, `chars` how long theirs may be, and an optional `"prize": { "ja", "en" }` adds a line about what they get. Who won is settled once per show, 2.5 seconds after the time to pick is up (`src/champ.js`); without a unique number the card says 全員失格です。 Nobody can pick after that. It is only part of the live show. `public/wrap/champ.js`.
- Translation: what people write (ideas, chat, the text to a match) is shown in the reader's language about two seconds later, by a Workers AI model (`src/words.js`, the `ai` line in `wrangler.jsonc`). It stays inside Cloudflare and within the free 10,000 neurons a day: at most 500 calls. When it is slow, fails or has used up its calls, people see the text as it was written. To turn it off, remove both `ai` lines. The local server has no translator.
- Matches, switched off for now with `"match": false` under `live` in `content.json` (take it out to bring them back): when the show is over, a screen says ちょっと待った！ and everyone on the results gets a random other person and can send them one text (`src/pairs.js` keeps it to one). It sits at the top of the results, `public/wrap/pair.js`. An odd one out makes a group of three. `/admin` can stop and hide all texts but never shows them. Matches and texts are deleted 24 hours after the start (`alarm()` in `worker/index.js`).
- Stamps: your building's and a few for everyone float up on every open phone. `public/wrap/stamps.js`, server side in `src/room.js`. Taps are not stored. One person can send 8 at once and then 3 a second (`SHARE` in both files).
- Stamp maker: the + in the stamp row. Up to 8 letters, a shape and a colour; three per phone. Everyone can press them. Stored (`src/made.js`); `/admin` can take one away or stop all of them. Obscene words are refused here, in nicknames and in written answers (`src/rude.js`); the list is only here as hashes, and `scripts/rude-words.js` rebuilds it from a text file that must stay out of this repository.
- Realtime: the page keeps one WebSocket, `/api/wrap/ws` (`window.WRAP_LIVE`). Add new events to it with `room.on` / `room.broadcast`.
- On Cloudflare the answers live in their own Durable Object. To start again from zero, change `WRAP_ROOM` in `worker/index.js`.
- Every branch push gets its own preview URL (see the Cloudflare comment on the pull request). Previews do not share answers with production.
- After changing text, run `scripts/wrap-font.sh <NotoSansJP-Black.ttf>` and `scripts/look-font.py` (how is written in it) so the heading fonts have the new characters.
- The look sits on top of the page and can be taken off: `look.css`, `fx.js` (what happens when), `powder.js` (the spice powder, WebGL), `sound.js` with `fx.mp3` and `music.mp3`, `dela.woff2` (headings) and `phrase.js` (keeps Japanese phrases together at a line's end in Safari). They only listen to the page's `wrap:…` events. Take their lines out of `public/index.html` and everything works as before.
- Most cards are calm on purpose. The big effects are for Start, a right answer, the title of the number game, the last card and midnight. Never more than two flashes in a second.
- Stamps make a crowd rise at the bottom of the screen and cheer: the more people stamp, the bigger and louder. Sound starts after the first touch, and the button at the top turns it off. An iPhone on silent stays silent until its owner taps 「マナーモードでも鳴らす」 on the waiting screen (only phones where that can work show it). The music never ends by itself: it only rests where the show wants silence (countdown, drumroll, the unsent messages), and it comes back after a call or a locked screen, with a touch if the phone insists. The closing video is heard over the music, which goes on softly under it (`public/wrap/finale.js`); one without a sound track leaves the music as it is. All music and sounds are made by the scripts in `sound/`, to be run in this order: `cheer.py`, `music.py`, `build.py`, `pack_music.py` (they need numpy, scipy, soundfile and ffmpeg).

## The live show

The projector show below is still here. Phones for it join at `/live`.

- **Screen** (`/host`): Wrapped-style visuals on the projector. Japanese and English shown together.
- **Phones** (`/live`): scan the QR, enter a nickname, pick your building, answer quizzes. JA / EN toggle.
- **Remote** (`/remote`): control the show from your phone (next/back, lock, reveal, +10s, jump to step).
- **Building battle**: パプリカ / バジル / ローズマリー / ターメリック, ranked by average score per member.

## 本番: Cloudflare で動かす / Run on Cloudflare (no laptop server needed)

The app runs on Cloudflare Workers. All realtime state lives in one Durable Object (`ShowRoom`), static pages are served from `public/`.

- Code: `worker/index.js` (Worker + Durable Object), `wrangler.jsonc` (config).
- Deploys automatically on every push to `main` (Cloudflare Workers Builds connected to this repo).
- **Secret `HOST_KEY`** must be set in the Cloudflare dashboard (Worker → Settings → Variables and Secrets). Projector: `https://<worker-url>/host?key=<HOST_KEY>`, remote: `/remote?key=<HOST_KEY>`.
- Players, scores and the current step are saved to Durable Object storage, so a redeploy mid-show does not lose them (phones reconnect by themselves).
- The show script is `content/show.json`, bundled at deploy time: edit it, push to `main`, wait ~1 min.
- `content/media/` is not uploaded (kept private). For photos/videos on Cloudflare, use `https://` URLs in `src`.

Manual deploy from a computer: `npm install && npx wrangler login && npx wrangler deploy` (then `npx wrangler secret put HOST_KEY`).

Load test a deployed copy: `node scripts/loadtest.js https://<worker-url> <HOST_KEY> 120 --reset` (resets the show!).

## Local (laptop) quick start

Needs Node.js 20+.

```bash
npm install
npm start
```

The terminal prints the URLs:

```
Projector screen : http://192.168.x.x:3000/host?key=xxxx
Remote control   : http://192.168.x.x:3000/remote?key=xxxx
Players join at  : http://192.168.x.x:3000/
```

Set a fixed key with `HOST_KEY=yourkey npm start` so the URLs don't change between restarts.

## On the day: getting phones connected

Phones must be able to reach the laptop. Two options:

1. **Same Wi-Fi** (simplest): works if the venue Wi-Fi lets devices see each other. Test this beforehand; dorm/university Wi-Fi often blocks it.
2. **Public tunnel** (works on any network, incl. mobile data): install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) and run
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
   It prints an `https://….trycloudflare.com` URL. Open **`<that URL>/host?key=…`** on the projector; the QR code then points to the tunnel automatically. (Or start the server with `PUBLIC_URL=https://….trycloudflare.com`.)

## Controls (projector keyboard)

| Key | Action |
| --- | --- |
| → / Space / Enter | Next. On a quiz: first press reveals the answer |
| ← | Back |
| F | Fullscreen |
| L | Close answers now |
| T | +10 seconds |
| R | Replay this question (undo its points) |
| Q | Show/hide the small corner QR |
| H | Help |

Answers close automatically when time runs out or everyone has answered. Reveal is always manual, for the drama.

## Writing the show

Edit `content/show.json` (or create `content/show.local.json`, which is git-ignored and takes priority). Reload from the remote ("台本再読込") without restarting.

Every text can be a plain string or `{ "ja": "…", "en": "…" }`.

| type | fields |
| --- | --- |
| `lobby` | `kicker`, `title` — big QR and join counter by building |
| `title` | `kicker`, `title`, `subtitle` |
| `stat` | `label`, `value` (number counts up), `unit`, `caption` |
| `ranking` | `title`, `items: [{name, note, value}]`, `reveal: "bottom-up"` |
| `chat` | LINE-style replay: `title`, `messages: [{from, time, text}]`, `interval` (sec) |
| `media` | `src` (`/media/file.jpg` from `content/media/`, or https URL), `caption`, `loop`, `muted` |
| `quiz` | `question`, `choices` (2–6), `answer` (index from 0), `time` (sec), `explain` |
| `poll` | `question`, `choices`, `time` — no correct answer, no points |
| `leaderboard` | `top`, `reveal` |
| `buildings` | building battle result |
| `end` | thanks + MVP + winning building |

Any step can set `theme`: `green`, `pink`, `yellow`, `blue`, `purple`, `red`.

Photos/videos go in `content/media/` (git-ignored, so private photos never get pushed).

Scoring: correct = 500 + up to 500 speed bonus.

## Results

`/api/results?key=…` (or "結果DL" on the remote) downloads every player and answer as JSON.

## Development

```bash
npm test          # unit tests + 120-player end-to-end test
npm run dev       # auto-restart on change
```

Code map: `src/game.js` (all game rules, no I/O), `src/hub.js` (realtime protocol, shared by both servers), `src/server.js` (local Node server: Express + ws), `worker/index.js` (Cloudflare), `public/shared/socket.js` (browser client), `public/host`, `public/play`, `public/remote`.

`npx wrangler dev` runs the Cloudflare version locally (put `HOST_KEY=devkey` in `.dev.vars`).
