# Court Collapse

**Every Bucket Breaks the Court.** A competitive 2D arcade basketball game for the browser. Every basket you score permanently knocks out the piece of court you shot from.

Built with Phaser 3, TypeScript and Vite. It's a static site, so it deploys to Vercel with *NO* backend.

![Court Collapse V4](docs/screenshots/v4-04-gameplay.jpg)

## Play locally

```bash
npm install  #test
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm test           # headless gameplay tests (71 scenarios incl. CPU-vs-CPU matches in every mode)
npm run test:browser   # lifecycle regression tests in a real browser (needs Chrome / Playwright)
```

Open the game with `?lab` (or `?lab=faces`) for the character art review sheet.

**Deploy to Vercel:** import the repo. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.

## Game modes

| Mode | What's on | Target |
|---|---|---|
| **Classic** | Plain rules, destructible court | First to 5 |
| **Chaos** (default) | New round modifier every point, power-ups, Collapse Ball ultimates | First to 7 |
| **Mayhem** | Chaos + 10% faster, power-ups about twice as often, frequent NO RULES double modifiers | First to 9 |

You pick the mode on the character select screen. Every mode works vs CPU and in local 2-player.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A / D | ← / → |
| Crossover (double-tap a direction with the ball) | A A / D D | ← ← / → → |
| Jump / block | W | ↑ |
| Quick shot (tap) | S | ↓ |
| Timed shot (hold, release in the green) | S | ↓ |
| High-arc fadeaway (hold shoot + hold *away* from the hoop) | S + A/D | ↓ + ←/→ |
| Pump fake (jump while charging) | W | ↑ |
| Steal (shoot without the ball) | S | ↓ |
| Dunk (shoot in the air near the rim) | S | ↓ |
| Ultimate (needs the Collapse Ball charge **and** the basketball) | E | Right Shift |
| Ultimate combo | W A S D | ↑ ← ↓ → |

- Against the CPU, either key set controls Player 1.
- Esc or P pauses.
- Touch devices get on-screen buttons below the court. Add `?touch=1` to the URL to force them on desktop.

## V3: what changed and why

**Diagnosis:**
- Shots were blocked about 70% of the time.
  - Any airborne defender's hands, and even their body, stopped a rising shot for 0.42s.
  - Shooting meant holding the button for about 0.66s at 40% movement speed.
- There were about 2 seconds of dead time between points.

**Fixes:**
- **Speed:**
  - Run speed +19%, acceleration +32%, braking +38%.
  - Respawn takes 0.6s.
  - The whole between-points transition is about 1.1s.
- **Shooting:**
  - The timed shot reaches its sweet spot in 0.44s.
  - Players can move at 80% speed while charging.
  - Quick shots, high-arc fadeaways and pump fakes are new.
  - Moving shots are supported: a good release compensates for run speed.
- **Defence:**
  - Hands block only during a ~210ms window early in a jump, and the defender must face the shot.
  - A defensive jump is followed by a 0.42s recovery with no jumping and slower movement.
  - Bodies no longer block, and defenders can't catch a shot in flight.
  - In CPU-vs-CPU testing, about 10–25% of shots are now blocked.
- **Round modifiers** (`src/sim/modifiers.ts`):
  - Each round builds a fresh effective config from the base values plus the active modifier, so base values are never mutated.
  - The pool is shuffled with no repeats.
  - NO RULES combines two compatible modifiers.
  - The modifiers: Normal, Heavy Ball, Moon Court, Speed Freak, Super Bounce, Tiny Ball, Giant Ball, Double Jump, Ice Court, Moving Hoops, Hot Potato, Crumbling Court, No Rules.
- **Power-ups:**
  - Turbo, Spring Shoes, Magnet, Ghost Step, Repair Kit, Freeze Ball.
  - Only one is on the court at a time, always above solid ground and away from players. They expire cleanly.
- **Collapse Ball:**
  - It appears after 2 total points, near the midpoint between the players, with a cooldown. You can only hold one charge at a time.
  - Press E (or Right Shift) while holding the ball to start a 4–6 input combo, with about 0.5s per input. One mistake is forgiven.
  - **Success:** +2 points (one score event), one tile breaks, and you get JET's *Skybreaker* or BRICK's *Earthshaker*.
  - **Failure:** the ball clanks off the rim and play resumes.
- **CPU:** it picks between quick, timed, fadeaway and pump-fake shots, and punishes defenders who are still recovering from a jump. It also times its blocks, chases items and the Collapse Ball, uses its ultimate (with difficulty-based combo speed and mistakes), double-jumps over gaps and brakes at edges.

## Rules

- First to the mode's target wins. Reaching or exceeding it counts.
- A made basket breaks the tile the shot was released from. For jump shots and dunks, that's the tile you jumped off.
- Baskets from the indestructible end platforms under the hoops break nothing (v2 rule). This is one flag: `COURT.permanentShotBreaksNearest` in `src/config/gameplay.ts`.
- After a point, both players reset to their end platforms and the player who conceded gets the ball.
- Falling into a gap means a short respawn. If you were holding the ball, you lose it.
- A ball that drops into the void goes to whoever didn't touch it last.
- **Safety nets:**
  - 10-second shot clock.
  - A ball left untouched for 7 seconds is reset to the middle.
  - Any gap too wide to jump gets a clearly marked hazard-striped **stepping pad**, so the court can never become impossible to cross.

All balancing values live in `src/config/gameplay.ts`.

## V4: the game-over freeze

**Symptom:** after a match ended, the results screen appeared but REMATCH and MAIN MENU did nothing. PAUSE > RESTART and QUIT TO MENU were broken too.

**Root cause:**
- V3 added a cleanup step to the match scene's `shutdown` handler that reset the camera zoom (`this.cameras.main.setZoom(RS)`).
- Phaser's camera manager listens for the same event and had already destroyed the camera by the time that line ran, so it threw a `TypeError`.
- The error happened inside Phaser's scene-switching queue (`SceneManager.processQueue`), which aborted the switch halfway: the match stopped, nothing new started, and no scene was left running.
- Every exit from a match went through that handler, which is why all four buttons failed.

**Fix (`src/scenes/MatchScene.ts`, `src/util/lifecycle.ts`, `src/scenes/OverlayScenes.ts`):**
- **Explicit states.** The match now moves through BOOT, MAIN_MENU, MODE_SELECTION, MATCH_INITIALIZING, ROUND_START, PLAYING, ROUND_END, ULTIMATE_CINEMATIC, MATCH_ENDING, RESULTS and TRANSITIONING. Each state has defined entry and exit behaviour.
- **Winning basket:**
  - Player and CPU input stop, pausing is disabled, and any ultimate camera zoom is reset immediately.
  - Slow motion and hit-stop are cleared before the results appear.
  - The results open once the world reports the match over, and a 3.5-second watchdog guarantees they appear even if something goes wrong.
- **Shutdown cleanup:** the handler now only releases what the scene owns outside Phaser: window and document listeners, which are tracked by owner in `Lifecycle`. Phaser cleans up its own cameras, tweens, timers and keyboard.
- **Results buttons:** they work exactly once, whatever mix of clicks, taps and key presses arrives. There's a 250 ms guard so a key still held from the last play can't skip the screen. Leaving stops the match scene and starts a fresh one, or the menu. Characters, mode and difficulty are kept, and nothing is reloaded.
- **Physics independence:** the results screen is its own scene, so it stays interactive while the match simulation is frozen underneath.

**Regression tests (`tests/browser/lifecycle.mjs`, real Chrome, real input):**
- Wins: CPU win by a normal basket (Classic), player 1 win with a modifier active (Chaos), win with a power-up active, player 1 ultimate win (typed combo), and CPU ultimate win.
- Pause and resume before winning.
- Rapid clicking: Rematch ×6, and Rematch + Main Menu + the M key all at once.
- 10 match → results → rematch cycles.
- 10 match → results → main menu → new match cycles through the real menus, across all three modes.
- Touch rematch and menu.
- Pause → Restart and Pause → Quit.

Every new match is checked for a clean state:
- one live match and one ball, with a 0-0 score
- no broken tiles, ultimate charge or power-up effects carried over
- camera zoom and time scale at their defaults
- the same counts of scene, keyboard and DOM listeners as the first match

## V4: visuals

**Characters (`src/art/characterArt.ts`, `src/render/Rig.ts`, `src/render/PlayerView.ts`, `src/render/poses.ts`):**
- JET and BRICK are rebuilt from scratch as illustrated 3/4-view parts with exaggerated proportions: the head is about 44% of the height, with big hands and oversized sneakers.
- Every part uses one outline weight and three cel tones with light from the upper front. Shorts hems, wristbands, deltoid caps and the collar overlap the joints so limbs never visibly detach.
- **JET:** swept spiky hair, an orange headband whose tails swing on a spring, a teal tank with a crown emblem, and orange and cream sneakers.
- **BRICK:** blonde-tipped curls that bounce on a spring, a magenta jersey with a lime star, and lime high-tops.
- **Expressions:** nine per character (neutral, confident, focused, straining, surprised, frustrated, celebrating, defeated, blink), driven by game events.
- **Animation:**
  - Breathing idle with blinking.
  - A run cycle locked to the distance actually travelled, so feet never slide, even in slow motion.
  - A skid when reversing direction, a take-off stretch and landing compression.
  - Gather → set → release shooting; quick shots use a shorter motion.
  - Dunk reach and slam, a block pose shown exactly while the block window is live, a crossover, a pump fake, falling flails, and character-specific victory and defeat poses.
  - The held ball sits in the hands, a dribble bounce meets the hand at the top, and a released shot starts from the hands and eases onto its real path within a few frames.
- **Equal hitboxes:** both characters share one body definition, so their collision boxes are identical whatever the art looks like.

**Environment (`src/art/svgArt.ts`, `src/render/CourtView.ts`):**
- **Background:** a calm sunset rooftop in four layers (sky, distant skyline, parapet and fence, the drop below the court). Nothing sits in the middle of the screen.
- **Court:** one modular tile with a cream court surface, slate slab faces and subtle seams. A tile next to a gap gets a hard edge so gaps always read. The end platforms have deeper slabs and pillars.
- **Hoops:** new hoops and net. The rim flexes on dunks.
- **Balls:** normal, heavy and super-bounce variants, each drawn at its exact collision radius (9, 14 or 21), plus a gold Collapse Ball with an original cracked-tile emblem.

**Effects:**
- Gold impact bursts and radial ticks, a block swat arc, item pickup rings and victory confetti.
- **Ultimates:** a comic impact frame (two frames of tinted speed lines converging on the rim), JET's teal and orange energy ribbon, and BRICK's lime shockwave.

**UI:**
- **Title screen:** both characters large on their colour slabs, a new logo with a cracked COLLAPSE, and drifting stripes.
- **Character select:** fighting-game style.
- **HUD:** a compact scoreboard with portraits that pop out of round badges and react to scoring.
- **Results screen:** the winner animated on their colour.

**Gameplay changes made for the new art (deliberate and measured):**
- **Block box:** moved down and forward to where the new characters' raised hands are drawn. It was 102–158 above the feet and centred on the body; it's now 80–142 high and 20 forward. `tests/v4.ts` checks the drawn block hands are inside it.
- **Block rate:** over 24 CPU-vs-CPU matches, 14.7% of shots were blocked before the change and 15.9% after.
- **Character scale:** 1.08, so a character is about 21% of the screen height.

**Not changed:** the simulation, shooting, modifiers, power-ups, Collapse Ball, combos, modes and CPU behave as in V3. All 65 V3 tests still pass.

### Rendering

- **Render scale** (`src/render/scale.ts`):
  - The canvas is created at a render scale (RS) chosen from the window size and devicePixelRatio, from 1 up to 2.5. Every camera zooms by RS.
  - All vector art and text are rasterised at RS. Characters are also rasterised at 3×RS for the menus, select screen and results, so large portraits aren't upscaled.
  - Add `?rs=2` to the URL to force a scale.
- **Smoothing:** antialiasing stays on. There are no pixel-art filters and no upscaled bitmaps; the game uses no bitmap art at all.

## Project layout

```
art-source/            original supplied artwork (reference only; nothing from it ships)
src/
  config/              gameplay balance, characters, courts
  sim/World.ts         deterministic fixed-step simulation (no Phaser): players, ball, shots,
                       defence, power-ups, Collapse Ball ultimate + combo, scoring, destruction
  sim/modifiers.ts     round modifier registry, effective round config, shuffled modifier manager
  sim/CPU.ts           FSM CPU: shot selection, block timing, items, ultimates, gap-aware navigation
  art/                 SVG art generators + rasteriser
  render/              render scale, court view, character rig + poses, player view, effects
  scenes/              preload, menu, character select, match, tutorial, overlays, art lab (?lab)
  util/lifecycle.ts    explicit game states + tracked DOM listeners
  audio/Sound.ts       all SFX + music synthesised with Web Audio (no audio files)
tests/                 headless gameplay tests (run.ts, v3.ts, v4.ts)
tests/browser/         lifecycle regression tests in a real browser
docs/screenshots/      captured from the running game
```

## Status

**Done:**
- Classic, Chaos and Mayhem modes, with round modifiers, power-ups and the Collapse Ball ultimates
- Quick Match vs CPU (Easy / Normal / Hard)
- Local 2-player
- Character select
- Interactive tutorial, auto-shown before a new player's first CPU match and skippable
- Pause and settings (volumes, mute, screen shake, reduced motion, fullscreen). Settings persist in localStorage.
- Results screen with stats and instant rematch
- Touch controls with multi-touch
- Procedural music and SFX

**Courts:** the Rooftop court is complete. Underground and Midnight are deliberately not built yet; the V2 brief asks for the first court to be finished first.

Earlier builds are preserved on the `v1-first-build`, `v2-overhaul` and `v3-chaos` branches.

**Known limitations:**
- Not yet tested on real phones or in Safari and Firefox. Browser checks so far are headless Chrome only.
- The render scale is chosen once at load. Enlarging the window a lot afterwards falls back to normal browser scaling until you reload.
- Local 2-player needs a shared keyboard. On touch screens, only Player 1 has buttons.
- No real playtester feedback yet.
