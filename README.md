# Court Collapse

**Every Bucket Breaks the Court.** A competitive 2D arcade basketball game for the browser where every basket you score permanently knocks out a piece of the court.

Built with Phaser 3, TypeScript and Vite. It's a static site, so it deploys to Vercel with no backend.

## Play locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm test           # headless gameplay tests (23 scenarios + CPU-vs-CPU matches)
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
- Touch devices get on-screen buttons in the empty space below the court. Add `?touch=1` to the URL to force them on desktop.

## Rules as implemented

- First to 5 wins.
- A made basket breaks the court tile the shot was released from. For jump shots, that's the tile you jumped off.
- The tile cracks, shakes and drops into the void for the rest of the match.
- After every point, both players reset to their home pads. The player who conceded gets the ball.
- Falling into a gap means a short respawn. If you were holding the ball, you lose it.
- If the ball goes out, possession goes to whoever didn't touch it last.
- **Safety nets:**
  - 10-second shot clock.
  - A ball left untouched for 7 seconds is reset to the middle.
  - Any gap too wide to jump gets a glowing crown **rescue pad**, so the court can never become impossible to cross.
- **Design change from the original brief:** a basket scored from one of the indestructible pads under the hoops breaks the *nearest* intact tile. Under the original rule, standing under the rim would switch off the core mechanic. This is a single flag: `COURT.permanentShotBreaksNearest` in `src/config/gameplay.ts`.

All balancing values live in `src/config/gameplay.ts`.

## Project layout

```
art-source/            original supplied artwork (not shipped)
tools/                 Python asset pipeline (Pillow + SciPy)
  extract_characters.py  slices the irregular sprite sheets by connected components,
                         removes baked drop shadows, normalises scale, aligns pivots,
                         packs uniform spritesheets + JSON manifests
  extract_props.py       court pieces, VFX and UI icons -> one texture atlas
  prepare_court.py       removes the painted floor from the backdrop, cuts the front
                         rim/net overlays, makes the night-rain grade, measures rims
  extract_portraits.py   character-select busts
public/assets/         generated, shipped assets (WebP)
src/
  config/              gameplay balance, characters/animations, courts
  sim/World.ts         deterministic fixed-step simulation (no Phaser): movement,
                       possession, shooting, dunks, blocks, steals, scoring,
                       destruction, rescue pads, respawns, safeguards
  sim/CPU.ts           finite-state-machine CPU with gap-aware navigation, 3 difficulties
  render/              court/void view, player animation state, pooled effects
  scenes/              boot/preload, menu, select screens, match, tutorial, overlays
  audio/Sound.ts       all SFX + music synthesised with Web Audio (no audio files)
tests/                 headless gameplay tests
```

Regenerate assets after changing source art with `npm run assets`. Needs Python 3 with Pillow, NumPy and SciPy.

## Status

**Done:**
- Quick Match vs CPU (Easy / Normal / Hard)
- Local 2-player
- Character select (JET, BRICK) and court select
- Interactive tutorial, auto-shown before a new player's first CPU match and skippable
- Pause and settings (volumes, mute, screen shake, reduced motion, fullscreen, controls). Settings persist in localStorage.
- Results screen with stats and instant rematch
- Touch controls with multi-touch
- Procedural music and SFX

**Courts:** Rooftop Rumble (sunset) and a Midnight Rain colour grade of the same rooftop.

**Known limitations / needs art:**
- **Underground** and **Midnight Alley** are not in the game. Their backdrop illustrations weren't in the supplied art. They can be added through `tools/prepare_court.py` and `src/config/courts.ts` once the art exists.
- The sprite sheets don't include **Land** or **Respawn** animations, so jump frames and a respawn effect stand in for them. BRICK has no dedicated **Stumble** row; it reuses defeat frames.
- JET's shoot and dunk frames have the ball painted in, but BRICK's don't. For BRICK, the game draws the real ball at the hands.
- Local 2-player needs a shared keyboard. On touch screens, only Player 1 has buttons.
- Not yet tested on real phones or in Safari and Firefox.
- No real playtester feedback yet.
- Collapse Survival, Boss Rush, Daily Court and online play aren't built. They're planned for later, as the brief specified.
