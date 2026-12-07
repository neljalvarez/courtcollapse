# Court Collapse

**Every Bucket Breaks the Court.** A competitive 2D arcade basketball game for the browser. Every basket you score permanently knocks out the piece of court you shot from.

Built with Phaser 3, TypeScript and Vite. It's a static site, so it deploys to Vercel with no backend.

![Intact court](docs/screenshots/01-intact-court.jpg)

## Play locally

```bash
npm install  #test
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm test           # headless gameplay tests (65 scenarios incl. CPU-vs-CPU matches in every mode)
```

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

## How the V2 visuals work

- **Sharp rendering** (`src/render/scale.ts`): the canvas is created at a render scale (RS) picked from the window size and devicePixelRatio, from 1 up to 2.5. Every camera zooms by RS, all vector art is rasterised at RS, and text renders at RS, so nothing is ever upscaled. Add `?rs=2` to the URL to force a scale.
- **Vector art** (`src/art/svgArt.ts`, `src/art/characterArt.ts`): the background, court tiles, crack overlays, supports, end platforms, court markings, hoops, ball, effects and every character body part are generated as SVG in code. They're rasterised once at load.
- **Modular court:**
  - The 10 middle tiles are identical 96-unit slabs, each with its own steel support.
  - The court markings are one strip, and each platform shows only its cropped slice of it. A broken tile takes its markings and support with it.
  - The background contains no floor, hoops or players.
- **Character rigs** (`src/render/Rig.ts`, `src/render/PlayerView.ts`):
  - JET and BRICK are posed by forward kinematics. The run cycle follows distance travelled, jump poses follow vertical velocity, and the shot release pose lands on the release frame.
  - Proportions can't drift between frames.
  - The faces are the four expression heads from the original model sheet, cut out by `tools/extract_heads.py` and resampled to the exact on-screen size.
- **One basketball:** while a player holds it, the ball is drawn at the rig's hand, and dribbling follows the hand. No character art contains a ball.

## Project layout

```
art-source/            original supplied artwork (kept for reference; only the model sheet's faces are used)
tools/extract_heads.py cuts the 4 expression heads per character from the model sheet
public/assets/         face PNGs + metadata
src/
  config/              gameplay balance, characters, courts
  sim/World.ts         deterministic fixed-step simulation (no Phaser): players, ball, shots,
                       defence, power-ups, Collapse Ball ultimate + combo, scoring, destruction
  sim/modifiers.ts     round modifier registry, effective round config, shuffled modifier manager
  sim/CPU.ts           FSM CPU: shot selection, block timing, items, ultimates, gap-aware navigation
  art/                 SVG art generators + rasteriser
  render/              render scale, court view, rigs, player view, effects
  scenes/              preload, menu, character select, match, tutorial, overlays
  audio/Sound.ts       all SFX + music synthesised with Web Audio (no audio files)
tests/                 headless gameplay tests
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

Earlier builds are preserved on the `v1-first-build` and `v2-overhaul` branches.

**Known limitations:**
- Not yet tested on real phones or in Safari and Firefox. Browser checks so far are headless Chrome only.
- The render scale is chosen once at load. Enlarging the window a lot afterwards falls back to normal browser scaling until you reload.
- Local 2-player needs a shared keyboard. On touch screens, only Player 1 has buttons.
- No real playtester feedback yet.
