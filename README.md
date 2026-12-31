# Dung Beetle: Origins

A nature documentary about Gary, a dung beetle who took "think bigger" literally.

**[Play it in your browser](https://toastydoc.github.io/dung-beetle-origins/)** (desktop, about ten minutes, sound on)

![A ball of garden furniture, hedges and a pickup truck, larger than the garden it came from](docs/backyard.jpg)

| | | |
| --- | --- | --- |
| ![The magnet pulling a picnic onto the ball](docs/magnet.jpg) | ![The pause screen, with the ball taken apart](docs/exploded.jpg) | ![The ball rolling over a small planet](docs/world.jpg) |

**Status: all eight tiers.** The picnic blanket, the backyard, Main Street, the whole town, the Metropolis, the Country, the World and Space
play as one continuous run, from title to the credits. There is also a three-minute mode, an endless mode, a collection log and saved records.

## Run

Needs Node 20.19 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5179. Add `?tier=2` to start in the backyard, `?tier=3` on Main Street, `?tier=4` in the town,
`?tier=5` in the Metropolis, `?tier=6` in the Country, `?tier=7` in the World, or `?tier=8` in Space.

## Build and deploy

```
npm run build
```

This type-checks and writes a static site to `dist/`. All paths are relative, so it works from any folder.

- **GitHub Pages:** every push to `main` builds and publishes the site (`.github/workflows/pages.yml`).
- **itch.io:** zip the *contents* of `dist/`, upload it, and tick "This file will be played in the browser".
- **Any web server:** copy `dist/` anywhere. It must be served over http; opening `index.html` from disk will not work.

`node tools/serve-sub.mjs` serves the build from a subfolder to check this.

## Controls

| | Keyboard and mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Roll | WASD or arrows | Left stick | Drag on the left half |
| Look | Drag, or Q and E | Right stick | Drag on the right half |
| Dash, skip a shot | Space | A | Dash button |
| Pause | Esc or P | Start | Pause button |

## Modes, log and records

- **Begin** plays the whole programme once.
- **Three minutes** starts in any place he has already reached and scores the size of the ball when time runs out. Picking up everything
  early scores the seconds left instead. The best is kept for each place. `TIME_LIMIT` in `src/save.ts` sets the length.
- **Endless** has no clock and no credits. After the last star, the ball turns out to be a crumb at another picnic, and he starts again there with
  his item count. Each later universe has different colours and one twist (`TWISTS` in `src/save.ts`): nervous locals, more coffee, low gravity, or a
  stickier ball. It saves each time he reaches a new place.
- **The log** lists all 542 things, characters, states, countries and powerups. Anything not found yet is a silhouette. The pictures are taken by the game's
  own renderer when a page is opened (`src/stamps.ts`), so new items and characters appear by themselves.
- Everything is kept in the browser's `localStorage` under `gary.save.v1`, so clearing site data clears it. Starting with `?tier=` never counts as a record.
- A new run reloads the page behind a title card (`handOver` and `takeOver` in `src/save.ts`), which is how a used-up universe is put back.

## The pause screen

Pausing takes the ball apart: one of each thing in it, on a line from where it was, with how many there are. The list on the right has every kind,
most first, and the menu above it shows one place at a time. Drag to turn it, scroll to zoom, click a piece or a row to bring it forward.
It is `src/exploded.ts`. The counts are `Game.pieces`, which goes down when something is knocked off, and carries over between endless universes.

## Play counts

The published site counts plays anonymously with [GoatCounter](https://www.goatcounter.com): visits, which places each mode reaches, finished runs and
roughly how long they took, and errors by browser. No cookies, no ids. Players can switch it off on the pause screen. It is all in `src/stats.ts`, which
only counts on the host named there, and never for `?test`, `?tier=` or automated browsers. A copy hosted elsewhere sends nothing until `HOST` and `COUNTER`
are changed. To leave your own browser out, open the site once with
`#dont-count-me` on the end of the address; `#count-me` puts it back. Add `?stats=log` to print what would be sent without sending it. `node tools/stats.mjs` checks all of this against `dist/`.

## Powerups

One appears ahead of the ball every 11 to 16 seconds, under a beam of light. They are sized to the ball and stack.

| | Effect | Lasts |
| --- | --- | --- |
| Espresso | Rolls faster, dashes recharge quickly, music speeds up | 9 s |
| Magnet | Pulls in anything small enough to stick | 8 s |
| Growth Mindset | Grabs things up to 1.5 times the usual size limit | 9 s |

Names, text and durations are in `POWERS` in `src/powerups.ts`. Strengths are in `src/game.ts`, and the magnet's range is in `Props.pull`.

## How it fits together

- **Gary never grows.** His length is the constant `GARY` in `src/gary.ts`. Only the ball changes size.
  Once the ball passes 30 cm across, `Game.spotlight` draws a small telephoto inset so he stays visible.
- **Tiers.** `TIERS` in `src/game.ts` sets the ball size that ends each one. `limits()` in `src/world.ts` sets how far he can
  roll: the blanket, then the fence, then Main Street, then the whole town. Layouts are `picnic()` and `yard()` in the same file, `street()` in
  `src/street.ts` and `town()` in `src/town.ts`. Items with `lock` in `src/catalog.ts` cannot be moved before their tier: the fence is one.
- **Scale.** Game state is kept in metres. Physics and rendering run in "sim units", and `Phys.S` is changed so the ball
  always has a radius of 0.5 to 2 units. Speeds, gravity, fog, shadows and focus all follow the ball radius, so a rescale
  is not visible.
- **The ball** is one sphere collider. Absorbed items lose their physics body and become instances inside the ball's group.
  `Props.press` flattens whatever is underneath a little more each time round, until it is part of the crust. The surface
  between items (`src/mash.ts`) starts as dung and becomes broken pieces coloured from the items he has actually collected.
  Items swallowed by the core stop being drawn.
- **Ragdolls** (`src/physics.ts`) have 11 bodies. On the ball, one part is driven by the ball and the rest simulate against
  a "ghost" copy of it, so limbs can never affect steering. At most 12 are active; the oldest freezes in its pose.
- **Traffic** (`src/traffic.ts`) brakes for the ball while it is small, and reverses away once he can lift a car.
- **The mime** is the one character who never goes limp. `Critters.takeStage` stands him on the ball and he keeps miming.
- **The town** is made of real items, visible from the first minute: `lock: 3` keeps them still until the last tier. Past house
  size the ball gets heavier (`heavy` in `Game.fixed`), so the map takes a while to cross.
- **The ending.** At 27 m, or when little is left, `Game.openStudio` unlocks the narrator's studio and shows an arrow to it.
  Collecting it calls `Game.finale`; from then on the narrator only speaks from inside the ball.
- **The Metropolis.** The narrator signs off from inside the ball while `Game.enterMetro` spreads the city out round him
  (`src/metro.ts` lays it out, `src/geo5.ts` builds the shapes). `lock: 5` items stay hidden and still until then. Streets, traffic, river and sea are one shader on one ground mesh.
- **The Think Bigger Tower.** At 185 m, or when little is left, `Game.openTower` unlocks it. `Game.finaleMetro` plays the podcast's
  scene while `Game.enterCountry` spreads the country out.
- **No cuts between tiers.** `Game.spread` runs every change of place. A front grows out from under the ball: behind it the old
  ground dissolves and new things grow, the hills sink, and the haze, sky and curve of the horizon ease across. The ball, camera
  and game speed are never touched. The shared state is in `src/sweep.ts`. Ground meshes
  need `sweepable`, called in `buildWorld`. `Game.prime` puts every hidden place on the graphics card while loading.
- **The Country** (`src/country.ts`, shapes in `src/geo6.ts`) is 20 separate states with shared, jigsaw-like borders. Farms, towns,
  mountains, clouds and giants are ordinary items and characters. From about 4 km wide the ball can lift a state: `Country.lift`
  peels it off the map, and the vertex shader of `state-land` bends it round the ball with everything on it. Map paper is underneath.
  With three states left the Capital opens; `Game.finaleCountry` plays its scene, and `Game.enterWorld` curls the horizon into a planet.
- **The World** (`src/globe.ts`, shapes in `src/geo7.ts`) is 49 countries in eight continents, five oceans and the Moon. It reuses the
  country's peeling code (`Sheets` in `src/country.ts`), one country at a time, then whole continents, then the oceans.
- **The round horizon is only drawn.** Physics stays flat. `toGlobe` in `src/materials.ts` wraps every vertex round a sphere, and `seenAt`
  does the same for a single point. Any new `ShaderMaterial` placed out in the world needs `BEND`. The sky is `src/heavens.ts`.
- **Leaving the World.** With the oceans gone the Moon comes down, and `Game.enterSpace` shrinks what is left of the planet (its cardboard box)
  under the ball. The planet has its own copy of the wrap uniforms (`uPB`, `uPR`), so it can shrink while everything else stays put.
- **Space** (`src/space.ts`, shapes in `src/geo8.ts`, surfaces in `src/orbs.ts`) stands on one sheet of cloth that follows the ball and dips under
  anything heavy. Things get bigger the further out they are, so there is always something ahead he can just manage. `Game.watchSpace` runs the order:
  planets, the Sun (which takes its light with it), stars and galaxies, then everything left comes to him, then one last star.
- **The real ending** (`src/ending.ts`) rebuilds the first picnic around the ball, scaled so that the ball is a crumb. Space, Enter or Esc skips each part.
  The credits are in `src/credits.ts`.
- **Pace.** The whole programme is tuned to about ten minutes for the test bot. `PACE` at the top of `src/game.ts` holds one number per tier: bigger means
  the ball grows faster there and the tier is shorter. `TIER=5 node tools/shoot.mjs tempo` times one tier and shows where the ball stops growing.
- **Very near and very far.** With the camera millimetres from Gary and mountains behind him, `Render.tune` limits the ratio of
  the far to the near plane. Beyond it, 32-bit depth divides by zero and the whole picture goes black.
- **The local legends** (`src/folk.ts`) are ordinary rigs too: the ladybird, the headless horseman, the ape, the dragon, the kraken, the constellations.
  `RigDef.base` lets one move like another (the dragon walks like the dog), and `buildFolk` lists them all. Who lives where is set in each
  tier's own file, names and jokes in `src/catalog.ts`, and what the narrator says about them in `src/narrator.ts`.
- **The crew** camp behind the garden fence from the start. Camera and boom operators keep working on the ball, like the mime.
- **Moving parts** (`Movers` in `src/town.ts`): the helicopter that follows him, the blimp, windmill sails and the big wheel.
- **Getting stuck.** If the player steers for five seconds without getting anywhere, the ball slips through whatever has it
  towards open ground (`GROUPS.slip`).
- **Assets** are baked by `npm run bake` from `assets-src/` into `public/assets/props.bin`.

## Checks

With the dev server running, `node tools/shoot.mjs <scenario> [chrome|msedge]` drives the real game with a bot and saves
screenshots to `shots/`. Scenarios: `basic`, `run`, `rag`, `pace` (`R=`, proves there is no slow motion), `rescale`, `perf`, `menus`, `power`, `finish`, `link`
(blanket to backyard), `yard`, `folk`, `cast`, `lineup`, `load` (frame times with 12 ragdolls), `end`,
and for Main Street `link3` (garden to street), `street`, `views`, `cast3`, `folk3`, `wedge` (he can always get out) and `tris`,
and for the town `link4`, `town`, `views4`, `crew`, `folk4`, `fin4` (the ending), `stall` (pacing and memory) and `tris4`,
and for the Metropolis `metro`, `views5`, `folk5`, and `jam5` (wedged between towers),
and for the Country `country` (`R=` sets the starting radius), `views6`, `folk6`, `peel` and `fin6`; for the World `world` (`R=`), `views7`, `folk7` and `fin7`; for Space `space` (`R=`), `views8`, `folk8`, `skip8` (skipping the ending) and `fin8` (the ending). `full` plays the whole programme and takes about 18 minutes. `seam` with `SEAM=1` to `7` films one change of tier and fails if anything jumps, slows down or cuts. `tools/stall.mjs` logs what the bot is doing there. Set `Q=low|medium|high`, `W=1920`,
`zoo` takes a portrait of every character in a tier and then rolls over each of them (`TIER=1` to `8`, `K=` for named ones, `STILL=1` for portraits only).
`node tools/castlist.mjs` lists who lives in which tier.
`tempo` times one tier (`TIER=1` to `8`), and `SAID=1` makes `full` print everything the narrator said.
`exploded` (`TIER=`, `KINDS=540` to fill the ball) checks the pause screen, `magnet` prints what the narrator says about magnets, `log` (`FOUND=0.7`) opens every page of the log, `timed` (`TIER=`, `END=12` to start near the end) plays one timed run, `endless` goes through
one universe into the next and back again, `universe` (`U=2` to `5`, `TIER=`) plays a later universe, and `menus2` checks the new screens.

For a ball that sticks or looks wrong: `rough` (`TIER=`, `R=` metres, `S=` seconds) drives like a person, into things and edges, and fails if he is ever
held for long. `edge` (`TIER=`) holds forward against each edge of the map. `deadend` (`TIER=1` to `5`) leaves nothing small enough to lift.
`bodies` (`TIER=`) counts anything the physics engine switches off, `revive` switches the ball off by hand, and `close` (`FROM=7` or `8`) films
the ball close up, twice a second, from the Moon out into Space.
`UNCAP=1` for uncapped frame times, and `URL=` to test a build.
