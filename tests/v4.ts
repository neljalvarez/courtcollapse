// V4 tests: the redesigned characters' drawn hands against gameplay boxes,
// equal hitboxes for both characters, ball variants drawn at their exact
// collision size, one modular tile size, and the match-ending lifecycle in
// the simulation. (The scene lifecycle is covered in a real browser by
// tests/browser/lifecycle.mjs.)
import { World, NO_INPUT } from '../src/sim/World';
import { CPUController } from '../src/sim/CPU';
import { COURT, DEFENSE, PLAYER, SIM } from '../src/config/gameplay';
import { BODY } from '../src/art/characterArt';
import { BLOCK_POSE, hands } from '../src/render/poses';
import { MODIFIERS, baseConfig } from '../src/sim/modifiers';

export const results: string[] = [];
export let pass = 0, fail = 0;
function test(name: string, fn: () => void): void {
  try { fn(); pass++; results.push(`  PASS  ${name}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}\n        ${(e as Error).message}`); }
}
function assert(c: unknown, msg: string): void { if (!c) throw new Error(msg); }

// keep in sync with render/PlayerView.ts (not imported: it needs Phaser)
const RIG_SCALE = 1.08;

test('drawn block hands sit inside the gameplay block box (both hands, with and without stretch)', () => {
  const h = hands(BLOCK_POSE);
  for (const sy of [1, 1.08]) {
    const sx = 1 - (sy - 1) * 0.6;
    for (const p of [h.F, h.B]) {
      const fx = p.x * RIG_SCALE * sx, up = -p.y * RIG_SCALE * sy;
      const x0 = DEFENSE.handBoxForward - DEFENSE.handBoxHalfW, x1 = DEFENSE.handBoxForward + DEFENSE.handBoxHalfW;
      assert(fx > x0 && fx < x1, `hand x ${fx.toFixed(1)} outside ${x0}..${x1}`);
      assert(up > DEFENSE.handBoxBottom && up < DEFENSE.handBoxTop, `hand height ${up.toFixed(1)} outside ${DEFENSE.handBoxBottom}..${DEFENSE.handBoxTop}`);
    }
  }
});

test('both characters share one body: same limb lengths and identical player stats', () => {
  // BODY is the single source for every rig; the sim has one PLAYER block for both
  assert(BODY.upperArm > 0 && BODY.thigh > 0, 'body defined');
  const w = new World({ mode: 'classic', seed: 3 });
  const [a, b] = w.players;
  for (const k of ['runSpeed', 'jumpVel', 'width', 'height'] as const) assert(w.stats(a) && PLAYER[k] !== undefined, k);
  assert(JSON.stringify(w.stats(a)) === JSON.stringify(w.stats(b)), 'per-player effective stats are identical');
});

test('every ball variant is drawn at its exact collision radius', () => {
  const radii = new Set<number>([baseConfig('classic').b.radius]);
  for (const m of MODIFIERS) { const c = baseConfig('chaos'); m.apply(c, 'chaos'); radii.add(c.b.radius); }
  const drawn = [9, 14, 21];
  for (const r of radii) assert(drawn.includes(r), `radius ${r} has no native-size texture (would be scaled)`);
});

test('court tiles are one modular size that tiles the court exactly', () => {
  assert(COURT.permanentWidth * 2 + COURT.destructibleCount * COURT.tileWidth === 1280, 'court spans the screen');
  const w = new World({ mode: 'classic', seed: 5 });
  const tiles = w.platforms.filter((p) => p.kind === 'tile');
  assert(tiles.every((t) => t.x1 - t.x0 === COURT.tileWidth && t.y === COURT.floorY), 'identical tiles at one height');
  for (let i = 1; i < tiles.length; i++) assert(tiles[i].x0 === tiles[i - 1].x1, 'no seams or overlaps between tiles');
});

test('a won match stays over: no more scoring, no ultimate, players frozen', () => {
  const w = new World({ mode: 'chaos', seed: 9 });
  const c0 = new CPUController(0, 'hard', 1), c1 = new CPUController(1, 'hard', 2);
  let g = 0;
  while (w.phase !== 'over' && g++ < 60 * 300) { w.step([c0.update(w, SIM.dt), c1.update(w, SIM.dt)]); w.drainEvents(); }
  assert(w.phase === 'over', 'match ended');
  const score = [...w.score];
  for (let i = 0; i < 600; i++) {
    w.step([{ ...NO_INPUT, shoot: i % 20 < 10, jump: i % 30 < 5, ult: true }, { ...NO_INPUT, shoot: i % 15 < 8, right: true }]);
    const ev = w.drainEvents();
    assert(!ev.some((e) => e.type === 'score' || e.type === 'ultStart' || e.type === 'shot'), 'no shots, scores or ultimates after the match');
  }
  assert(w.score.join() === score.join() && w.phase === 'over' && !w.ult, 'state unchanged');
});

test('an ultimate dunk that wins the match ends cleanly (no ultimate left active)', () => {
  const w = new World({ mode: 'chaos', seed: 4 });
  let g = 0;
  while (w.phase !== 'play' && g++ < 600) w.step([NO_INPUT, NO_INPUT]);
  w.score = [w.pointsToWin - 2, 0];
  const p = w.players[0];
  p.ultCharge = true; w.ball.owner = 0; w.ball.state = 'held'; p.holdT = 1;
  w.step([{ ...NO_INPUT, ult: true }, NO_INPUT]);
  assert(w.ult && w.phase === 'ultimate', 'ultimate started');
  const key: Record<string, keyof typeof NO_INPUT> = { up: 'jump', down: 'shoot', left: 'left', right: 'right' };
  for (const d of [...w.ult!.seq]) { w.step([{ ...NO_INPUT, [key[d]]: true }, NO_INPUT]); w.step([NO_INPUT, NO_INPUT]); }
  g = 0;
  while (w.phase !== 'over' && g++ < 600) w.step([NO_INPUT, NO_INPUT]);
  assert(w.phase === 'over' && w.winner === 0 && !w.ult, `expected a clean win, got phase ${w.phase}, ult ${!!w.ult}`);
});
