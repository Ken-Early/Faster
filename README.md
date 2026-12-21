# Faster

Open [Faster.html](Faster.html) for offline solo play. Choose Hollow Pines or Breakwater Works, pick a vehicle and press Enter.

## Ranked multiplayer

1. On one PC, run **Play Multiplayer.cmd** or **node server.mjs --lan** from the project folder. Keep the server running. For a fresh checkout install Node.js 24 and run **pnpm install --frozen-lockfile** first.
2. Open the same LAN address printed by the server on each computer. The host can also use [localhost](http://127.0.0.1:8787/). The standalone file connects to the server on its own PC.
3. Select Multiplayer, edit the suggested name, choose the same course, then select Find match. To test on one PC, open the same localhost URL in two tabs of one browser. The second connection automatically uses a separate local racer with its own name and ratings. Both profiles participate in ranked races.

The browser stores a private racer token for this server address. Keep using the same browser profile and address to retain your ratings. Renaming does not reset them. Clearing site data loses access to that profile. The server saves names and ratings in **.faster-data/profiles.sqlite**.

Each race takes two to four people. The queue starts with nearby Elo and OpenSkill ratings and widens over 30 seconds. The first pair gets a four-second window for additional racers. No bots fill ranked races. The server simulates driving, time pickups, collisions and results. Ranked races use stock settings with manual steering and your steering sensitivity.

Three laps, adjusted for collected stopwatches, decide the order. The race closes 30 seconds after the first finish or at six minutes. Unfinished drivers rank by distance behind finishers. Leaving during the countdown cancels the match. Leaving after the start forfeits the race. A lone remaining racer wins. Each driver starts at 1200 Elo. Pairwise Elo changes use K=32 averaged over opponents. OpenSkill tracks a skill estimate and uncertainty separately.

Use the LAN launcher on trusted networks. For internet play, open [Faster](https://outplayed.io/faster) and choose Multiplayer. Both players must select the same course. The hosted game has its own ratings, separate from LAN profiles.

## Cloudflare deployment

The `faster` Worker serves the standalone bundle at `/faster` and `/faster/`. Only `dist/` is uploaded as static assets. The client connects to `wss://outplayed.io/faster/race`. The Lobby Durable Object reserves profiles, matches racers and forwards inputs to a Race Durable Object per match. Each race runs at 60 Hz and publishes snapshots at 30 Hz. D1 stores names and ratings under hashed racer tokens and commits results in a single batch. Deployments can interrupt live races. Reconnect to join a new one.

- Install Node 24 and run `pnpm install --frozen-lockfile`. Run `pnpm run cf:dev` and open http://127.0.0.1:8790/faster. Local D1 data stays in `.wrangler/`.
- Run `node cloudflare.test.mjs` in another terminal for a two-client Hollow Pines race with rating and reconnect checks. For a public smoke check, set the environment variable `PROBE=1` and run `node cloudflare.test.mjs https://outplayed.io/faster` to connect without entering matchmaking.
- Workers Builds uses the root of Ken-Early/Faster on main, `pnpm run build` and `npx wrangler deploy`. Wrangler also runs the build for manual deployment. The existing D1 table is initialized from `schema.sql`. Apply future schema changes separately before releasing code that needs them.
- To bootstrap another environment, create its D1 database and update the database ID, routes and Worker name in `wrangler.jsonc` before running `pnpm run deploy` with a Cloudflare login. Keep credentials outside the repository.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Throttle / brake and reverse | W / S or Up / Down | Right / left trigger |
| Turn | A / D or Left / Right | Left stick |
| Handbrake and drift | Space | West button (X) |
| Turbo | Shift | South button |
| Recover off course | R | North button |
| Pause / resume | Esc or P | Start |
| Release mouse | L | Left stick click |

Click the race view or press L to capture the mouse again. Use the D-pad or left stick to navigate, A to select, B to go back and Start to race. In solo, View opens tuning. Adjust sliders with left/right and press A to save. Select the racer name with A, move with left/right, change letters with up/down, delete with X and confirm with A.

Esc pauses solo play or opens the multiplayer forfeit menu while the race continues. M toggles sound. In solo, use F2 for tuning. Gold winged watches deduct one second from your final time.

## Racing tips

- Try the Bike for quick acceleration and a narrow line. It leans into turns and slides farther when a heavier racer hits it.
- Follow a moving rival on the same route from 3–27 m behind. Stay close to their line to earn 27 turbo points per second while DRAFT appears.
- Impacts bend and detach six body assemblies per machine. Loose parts bounce and can be kicked away. They clear on rematch. At maximum damage your top speed drops 5%.
- Watch for crabs near the racing line. They scuttle to the shoulder or tumble away if struck.
- F2 includes Base speed in km/h and Auto-steer. Switch assistance off to take responsibility for unwinding the steering after each turn. Vehicle speed differences scale with the base setting.

## Development

Run `node multiplayer.test.cjs` with Playwright and Edge available to drive two independent browser profiles through a complete ranked race. Build Faster.html first. The check uses a private server on port 18937 and a separate database under .faster-data/test. It checks course separation, matchmaking, three laps, finish times, both rating systems and persistence after a server restart. Allow about three minutes.

Edit the source modules and run `node build.mjs` from this folder to regenerate Faster.html. Alternatively serve index.html with `python -m http.server 8000 --bind 127.0.0.1`. Run `node --test sim.test.mjs` and `node balance.mjs` with Node 24 for physics and pacing checks. The optional smoke.cjs and views.cjs browser checks use Playwright and installed Edge. Three.js r170 and Barlow Condensed are bundled with their licenses under vendor.

The prototype uses steering assisted along a course spline and simplified collision responses. Tire vehicles use a Cannon-es suspension rig with three wheel contacts for visible wheel travel over bumps.

## Design notebook

**Art direction** — Modern, high-quality 3D graphics with an edgy, inked comic-book style.

**First prototype question** — When a friend takes the easy line, can you beat them by letting the tide carry you through a flooded shortcut? Can you recover quickly enough to laugh about it if you miss?

1. [Big Red Racing field notes](docs/research.md) — historical evidence, seven linked video observations, source conflicts and limits.
2. [Faster design brief](docs/design.md) — proposed original game, first course, controls, feedback and scope.
3. [Prototype and playtest plan](docs/prototype.md) — simulation rules, data, build order, tests and tuning decisions.

Start with the fork in the course. Drive both branches with both vehicles before spending time on a wider championship. If the same route always wins, fix the route choice first.

Faster is a working title taken from the workspace. Only the field notes describe the historical game. All new tuning values are starting hypotheses. The playable build takes precedence over the initial tuning proposals.
