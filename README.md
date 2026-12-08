# Overprint

**A daily print-order puzzle for Reddit. Look at the proof. Work out the order. Press Print.**

Overprint is set in a small risograph print shop. Every day there is a new **proof**: a finished print made by pressing a handful of rubber stamps onto a sheet, one after another. Each stamp prints in its own fixed spot, and a later stamp covers whatever is under it.

Your job is to work out the order the stamps were pressed. You plan the whole print run first, then press **Print** and watch the stamps come down one by one. If your print matches the proof, it gets the shop's **OK TO PRINT** stamp. If it doesn't, the wrong squares are marked and you rearrange and print again. Fewer prints is better.

## How to play

1. **Study the proof.** Hold any stamp in the rack to light up exactly where it prints on the proof.
2. **Plan the run.** Tap stamps to fill the run slots in press order (slot 1 is pressed first). Tap a slot to take a stamp out.
3. **Print.** The stamps come down one after another. Matching the proof on the first print is a **First print**.
4. **Work backwards.** A stamp you can see all of was pressed late. Take it away in your head and look again.

New players get a 20-second warm-up with two stamps before the daily proof.

## Daily content

- A new proof every day at midnight UTC, posted automatically by a scheduled job, so each proof gets its own post and comment thread. Old posts keep their own proof, so the subreddit doubles as an archive.
- Difficulty follows the week: Monday is gentle (5 stamps on a 6×6 sheet) and Saturday is fiendish (8 stamps on 8×8).
- **Twin inks** (from Wednesday): two stamps share a colour, so you can't tell at a glance which one made which square.
- **Decoy stamp** (Friday and Saturday): one stamp in the rack is not in the proof at all. Pressing it would always put ink on bare paper, and you have to work out which one it is.
- Every daily proof is generated from the day number and **checked by a solver** that peels the print from the top: it has exactly one correct run.

## Player-made proofs

The **Make a proof** tab is a small stamp editor: pick a shape and an ink, tap the sheet, and stamps print in the order you place them. The editor tells you live whether only one order works or whether your design needs more overlap, and refuses designs where a stamp is completely hidden. **Test it** lets you solve your own design; **Post it** turns it into a new post in the subreddit that anyone can solve, with its own leaderboard.

## Community features

- **The drying line:** every player who matches the proof hangs their print on the day's drying line, with their name, in the order they finished.
- **How everyone did:** a histogram of how many prints players needed, with your bar highlighted.
- **Cleanest runs:** a leaderboard sorted by hints, then prints, then time.
- **Streaks** for solving the daily proof on its day.
- **Share, comment, join:** share an emoji summary, post your result as a comment (only when you tap the button), or join the subreddit.

## Built with

- Devvit Web: an inline splash card in the feed that shows the actual proof, and an expanded game view
- React 19, TypeScript, Vite, Tailwind CSS 4, Hono on the server
- Redis for results, the histogram, the drying line, leaderboards, streaks and player-made proofs
- Devvit scheduler (daily post), moderator menu actions, an install trigger, and user actions for comments and joining
- All art is CSS and SVG and all sound is synthesized with the Web Audio API; there are no image or audio files. The font is Archivo (SIL Open Font License).

## Project layout

- `src/shared/overprint.ts`: the game core used by client and server: printing, the peel solver, the seeded daily generator and the design checker.
- `src/server`: API routes (`/api/init`, `/api/solve`, `/api/hint`, `/api/publish`, `/api/comment`, `/api/subscribe`), Redis storage, the daily post job and menu actions.
- `src/client`: the feed splash (`splash.html`) and the game (`game.html`).
- `scripts/check-proofs.ts`: checks generated proofs offline (`npm run check:proofs`).

## Commands

- `npm run dev`: playtest on Reddit
- `npm run build`: build client and server
- `npm run test`: type-check, lint, unit tests and build
- `npm run deploy`: upload a new version
- `npm run login`: log the CLI into Reddit
