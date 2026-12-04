# Court Collapse

**Every Bucket Breaks the Court.** A competitive 2D arcade basketball game for the browser. Every basket you score permanently knocks out the piece of court you shot from.

Built with Phaser 3, TypeScript and Vite. It's a static site, so it deploys to Vercel with no backend.

![Intact court](docs/screenshots/01-intact-court.jpg)

## Play locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm test           # headless gameplay tests (26 scenarios incl. CPU-vs-CPU matches)
```

**Deploy to Vercel:** import the repo. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A / D | ← / → |
| Jump / block | W | ↑ |
| Shoot (hold, release in the green) | S | ↓ |
| Steal (press shoot without the ball) | S | ↓ |
| Dunk (press shoot in the air near the rim) | S | ↓ |

- Against the CPU, either key set controls Player 1.
- Esc or P pauses.
- Touch devices get on-screen buttons below the court. Add `?touch=1` to the URL to force them on desktop.

## Rules

- First to 5 wins.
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
  sim/World.ts         deterministic fixed-step simulation (no Phaser)
  sim/CPU.ts           FSM CPU: gap-aware ground navigation + predictive air steering
  art/                 SVG art generators + rasteriser
  render/              render scale, court view, rigs, player view, effects
  scenes/              preload, menu, character select, match, tutorial, overlays
  audio/Sound.ts       all SFX + music synthesised with Web Audio (no audio files)
tests/                 headless gameplay tests
docs/screenshots/      captured from the running game
```

## Status

**Done:**
- Quick Match vs CPU (Easy / Normal / Hard)
- Local 2-player
- Character select
- Interactive tutorial, auto-shown before a new player's first CPU match and skippable
- Pause and settings (volumes, mute, screen shake, reduced motion, fullscreen). Settings persist in localStorage.
- Results screen with stats and instant rematch
- Touch controls with multi-touch
- Procedural music and SFX

**Courts:** the Rooftop court is complete. Underground and Midnight are deliberately not built yet; the V2 brief asks for the first court to be finished first.

The v1 build is preserved on the `v1-first-build` branch.

**Known limitations:**
- Not yet tested on real phones or in Safari and Firefox. Browser checks so far are headless Chrome only.
- The render scale is chosen once at load. Enlarging the window a lot afterwards falls back to normal browser scaling until you reload.
- Local 2-player needs a shared keyboard. On touch screens, only Player 1 has buttons.
- No real playtester feedback yet.
