// Headless gameplay tests. Run with: npm test
// These drive the real simulation (src/sim) with scripted inputs.

import { World, Input, NO_INPUT } from '../src/sim/World';
import { CPUController } from '../src/sim/CPU';
import { COURT, MATCH, PLAYER, SHOT, SIM, DUNK } from '../src/config/gameplay';
import { setupShooter, shootAt, scoredIn, stepN, untilPlay, idle } from './harness';

let pass = 0, fail = 0;
const results: string[] = [];
function test(name: string, fn: () => void): void {
  try { fn(); pass++; results.push(`  PASS  ${name}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}\n        ${(e as Error).message}`); }
}
function assert(c: unknown, msg: string): void { if (!c) throw new Error(msg); }

const tileUnder = (w: World, x: number) => w.platforms.find((p) => p.kind === 'tile' && x >= p.x0 && x <= p.x1)!;
const finishCollapse = (w: World) => stepN(w, Math.ceil((MATCH.collapseDelay + MATCH.collapseDuration + 0.05) / SIM.dt));
const p1 = (i: Partial<Input>): [Input, Input] => [{ ...NO_INPUT, ...i }, { ...NO_INPUT }];

test('normal mid-range shot with perfect timing scores', () => {
  const w = setupShooter(0, 800);
  const ev: any = shootAt(w, 0, SHOT.sweetCenter);
  assert(ev && ev.perfect, 'shot should be flagged perfect');
  assert(scoredIn(w).scored, 'should score');
});

test('perfect release from long range scores as a swish', () => {
  const w = setupShooter(0, 300);
  shootAt(w, 0, SHOT.sweetCenter);
  const r = scoredIn(w);
  assert(r.scored && r.ev.swish && r.ev.perfect, 'expected perfect swish');
});

test('badly timed shot misses and destroys nothing', () => {
  const w = setupShooter(0, 500);
  shootAt(w, 0, 0.45);
  const r = scoredIn(w, 400);
  assert(!r.scored, 'should miss');
  finishCollapse(w);
  assert(w.platforms.every((p) => p.state === 'intact'), 'no platform may break on a miss');
});

test('made basket breaks exactly the tile the shot was released from', () => {
  const w = setupShooter(0, 870);
  const t = tileUnder(w, 870);
  shootAt(w, 0, SHOT.sweetCenter);
  assert(scoredIn(w).scored, 'should score');
  finishCollapse(w);
  const gone = w.platforms.filter((p) => p.state === 'gone');
  assert(gone.length === 1 && gone[0].id === t.id, `expected tile ${t.index} gone, got ${gone.map((g) => g.index)}`);
});

test('score increments once per basket and collapse happens once', () => {
  const w = setupShooter(0, 870);
  shootAt(w, 0, SHOT.sweetCenter);
  let scores = 0, collapses = 0;
  for (let i = 0; i < 400; i++) {
    w.step(idle());
    for (const e of w.drainEvents()) { if (e.type === 'score') scores++; if (e.type === 'collapse') collapses++; }
  }
  assert(scores === 1 && collapses === 1 && w.score[0] === 1, `scores=${scores} collapses=${collapses} score=${w.score}`);
});

test('scoring from a permanent end platform awards the point and breaks nothing (v2 rule)', () => {
  const w = setupShooter(0, 1150);
  shootAt(w, 0, SHOT.sweetCenter);
  const r = scoredIn(w);
  assert(r.scored && w.score[0] === 1, 'should score from under the rim');
  finishCollapse(w);
  assert(w.platforms.every((p) => p.state === 'intact'), 'no tile may break for a basket from the end platform');
});

test('every tile position can be destroyed by a basket released from it', () => {
  for (let i = 0; i < 10; i++) {
    const probe = new World();
    const t = probe.platforms.find((p) => p.index === i)!;
    const x = (t.x0 + t.x1) / 2;
    const w = setupShooter(0, x);
    shootAt(w, 0, SHOT.sweetCenter);
    const r = scoredIn(w, 700);
    assert(r.scored, `perfect shot from tile ${i} (x=${x}) should score`);
    finishCollapse(w);
    const gone = w.platforms.filter((p) => p.state === 'gone');
    assert(gone.length === 1 && gone[0].index === i, `tile ${i}: expected only it to break, got ${gone.map((g) => g.index)}`);
  }
});

test('ball entering the hoop from below does not score', () => {
  const w = new World();
  untilPlay(w);
  const h = w.hoop('right');
  w.ball.x = h.cx; w.ball.y = h.rimY + 60; w.ball.vx = 0; w.ball.vy = -700; w.ball.state = 'loose'; w.ball.owner = -1;
  w.players[0].x = 300; w.players[1].x = 1000;
  for (let i = 0; i < 25; i++) w.step(idle());
  assert(w.score[0] === 0 && w.score[1] === 0, 'upward pass through the rim must not count');
});

test('ball hitting the outside of the rim does not score', () => {
  const w = new World();
  untilPlay(w);
  const h = w.hoop('right');
  w.ball.x = h.xFront - 30; w.ball.y = h.rimY - 120; w.ball.vx = 60; w.ball.vy = 0; w.ball.state = 'loose'; w.ball.owner = -1;
  w.players[0].x = 300; w.players[1].x = 900;
  let scored = false;
  for (let i = 0; i < 120; i++) { w.step(idle()); if (w.events.some((e) => e.type === 'score')) scored = true; }
  assert(!scored, 'a ball dropping onto the outside of the front rim must not score');
});

test('jump shot breaks the platform the shooter jumped from', () => {
  const w = setupShooter(0, 780);
  const t = tileUnder(w, 780);
  // jump first, then charge in the air and release before landing
  stepN(w, 2, () => p1({ jump: true }));
  const steps = Math.round((SHOT.sweetCenter * SHOT.chargeTime) / SIM.dt);
  for (let i = 0; i < steps; i++) w.step(p1({ shoot: true, jump: true }));
  w.step(p1({ jump: true }));
  assert(!w.players[0].grounded, 'should still be airborne at release');
  const r = scoredIn(w);
  if (r.scored) {
    finishCollapse(w);
    assert(t.state === 'gone', 'take-off tile should break');
  } else {
    // a moving, airborne shot can legitimately miss; then nothing may break
    finishCollapse(w);
    assert(w.platforms.every((p) => p.state === 'intact'), 'nothing breaks on a miss');
  }
});

test('dunk scores, is flagged, and breaks the take-off tile', () => {
  const w = setupShooter(0, 990);
  stepN(w, 1, () => p1({ jump: true, right: true }));
  let dunked = false;
  for (let i = 0; i < 90 && !dunked; i++) {
    const zone = w.inDunkZone(w.players[0]);
    w.step(p1({ jump: true, right: true, shoot: zone }));
    dunked = w.players[0].dunking;
  }
  assert(dunked, 'should be able to start a dunk from a running jump');
  const r = scoredIn(w);
  assert(r.scored && r.ev.dunk, 'dunk should score');
  finishCollapse(w);
  assert(w.platforms.filter((p) => p.state === 'gone').length === 1, 'one tile breaks');
});

test('defender jumping in front blocks a shot', () => {
  const w = setupShooter(0, 700, { opponentX: 748 });
  const d = w.players[1];
  // shooter charges, defender times a jump
  const steps = Math.round((SHOT.sweetCenter * SHOT.chargeTime) / SIM.dt);
  for (let i = 0; i < steps; i++) w.step([{ ...NO_INPUT, shoot: true }, { ...NO_INPUT, jump: i >= steps - 6 }]);
  w.step([{ ...NO_INPUT }, { ...NO_INPUT, jump: true }]);
  let blocked = false;
  for (let i = 0; i < 60; i++) { w.step([{ ...NO_INPUT }, { ...NO_INPUT, jump: true }]); if (w.events.some((e) => e.type === 'block')) blocked = true; }
  assert(blocked, 'expected a block');
  assert(d.stats.blocks === 1, 'block stat');
});

test('missed shot stays live and can be rebounded', () => {
  const w = setupShooter(0, 600);
  shootAt(w, 0, 0.6);
  assert(!scoredIn(w, 300).scored, 'should miss');
  let picked = false;
  for (let i = 0; i < 900 && !picked; i++) {
    const b = w.ball, p = w.players[0];
    const dir = Math.sign(b.x - p.x);
    w.step(p1({ left: dir < 0, right: dir > 0 }));
    picked = w.ball.owner === 0;
  }
  assert(picked, 'shooter should be able to grab the offensive rebound');
});

test('both players contesting a loose ball: one owner, no flicker', () => {
  const w = new World();
  untilPlay(w);
  w.players[0].x = 600; w.players[1].x = 680;
  let pickups = 0, owner = -1;
  for (let i = 0; i < 240; i++) {
    w.step([{ ...NO_INPUT, right: true }, { ...NO_INPUT, left: true }]);
    for (const e of w.drainEvents()) if (e.type === 'pickup') pickups++;
    if (w.ball.owner >= 0 && owner < 0) owner = w.ball.owner;
  }
  assert(owner >= 0, 'someone should get the ball');
  assert(pickups <= 2, `possession flickered: ${pickups} pickups in 2s`);
});

test('steal works when facing the dribbler and has a cooldown', () => {
  const w = setupShooter(0, 600, { opponentX: 650 });
  w.players[0].stealImmune = 0;
  w.players[1].facing = -1;
  w.step([{ ...NO_INPUT }, { ...NO_INPUT, shoot: true }]);
  stepN(w, 3);
  assert(w.ball.owner === 1, 'defender should steal');
  // immediate counter-steal is prevented by immunity
  w.step([{ ...NO_INPUT, shoot: true }, { ...NO_INPUT }]);
  stepN(w, 3);
  assert(w.ball.owner === 1, 'counter-steal should be blocked by steal immunity');
});

test('player falling through a gap respawns at home after the delay', () => {
  const w = new World();
  untilPlay(w);
  const t = tileUnder(w, 700);
  t.state = 'gone';
  const p = w.players[0];
  p.x = 700; p.y = COURT.floorY - 40; p.vy = 0;
  let died = false, respawned = false;
  for (let i = 0; i < 400; i++) {
    w.step(idle());
    for (const e of w.drainEvents()) { if (e.type === 'fall' && e.player === 0) died = true; if (e.type === 'respawn' && e.player === 0) respawned = true; }
  }
  assert(died && respawned, `died=${died} respawned=${respawned}`);
  assert(Math.abs(p.x - w.homeX('left')) < 1 && p.grounded, 'back on the home pad');
});

test('falling while holding the ball loses possession; ball out goes to the other player', () => {
  const w = setupShooter(0, 700);
  tileUnder(w, 700).state = 'gone';
  let out: any = null;
  for (let i = 0; i < 400 && !out; i++) { w.step(idle()); out = w.drainEvents().find((e) => e.type === 'ballOut'); }
  assert(out && out.to === 1, 'ball should go out to player 2');
  assert(w.ball.owner === 1, 'player 2 holds it');
});

test('platform collapsing beneath a player drops them', () => {
  const w = new World();
  untilPlay(w);
  const t = tileUnder(w, 700);
  const p = w.players[0];
  p.x = 700; p.y = COURT.floorY; p.vx = 0;
  w.players[1].x = 1200;
  t.pending = 0.05;
  let fell = false;
  for (let i = 0; i < 200; i++) { w.step(idle()); if (w.drainEvents().some((e) => e.type === 'falling' && e.player === 0)) fell = true; }
  assert(fell, 'player standing on the collapsing tile should fall');
});

test('wide gaps get rescue pads so the court is always crossable', () => {
  const w = new World();
  untilPlay(w);
  for (const i of [3, 4, 5]) {
    const t = w.platforms.find((p) => p.index === i)!;
    t.pending = 0;
    stepN(w, 2);
  }
  finishCollapse(w);
  assert(w.platforms.some((p) => p.kind === 'pad'), 'a rescue pad should appear in a 3-tile gap');
});

test('almost fully destroyed court still has no unjumpable gaps', () => {
  const w = new World();
  untilPlay(w);
  for (const i of [0, 1, 2, 3, 4, 6, 7, 8, 9]) {
    w.platforms.find((p) => p.index === i)!.pending = 0;
    stepN(w, 60);
  }
  finishCollapse(w);
  const surf = w.platforms.filter((p) => p.state !== 'gone').sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < surf.length - 1; i++) {
    const gap = surf[i + 1].x0 - surf[i].x1;
    assert(gap <= 210, `gap of ${gap.toFixed(0)}px between ${surf[i].kind} and ${surf[i + 1].kind}`);
  }
  const jumpReach = (PLAYER.jumpVel / PLAYER.gravity) * 1.9 * PLAYER.runSpeed;
  assert(jumpReach > 205 + 10, `jump reach ${jumpReach.toFixed(0)} must exceed max gap`);
});

test('a player on a rescue pad can jump back up to the court', () => {
  const w = new World();
  untilPlay(w);
  for (const i of [3, 4, 5]) w.platforms.find((p) => p.index === i)!.pending = 0;
  finishCollapse(w);
  const pad = w.platforms.find((p) => p.kind === 'pad')!;
  const p = w.players[0];
  p.x = (pad.x0 + pad.x1) / 2; p.y = pad.y; p.vy = 0;
  w.players[1].x = 1240;
  stepN(w, 2);
  assert(p.grounded && p.groundId === pad.id, 'standing on pad');
  let landed = false;
  for (let i = 0; i < 160 && !landed; i++) {
    w.step(p1({ right: true, jump: i < 30 }));
    landed = p.grounded && p.y === COURT.floorY && p.x > pad.x1;
  }
  assert(landed, 'should reach the tiles on the right');
});

test('a stale loose ball is returned to a reachable spot', () => {
  const w = new World();
  untilPlay(w);
  w.players[0].x = 60; w.players[1].x = 1220;
  w.ball.x = 640; w.ball.y = 300;
  let reset = false;
  for (let i = 0; i < Math.ceil(10 / SIM.dt) && !reset; i++) { w.step(idle()); reset = w.drainEvents().some((e) => e.type === 'ballReset'); }
  assert(reset, 'ball should be reset after sitting untouched');
});

test('shot clock forces a turnover', () => {
  const w = setupShooter(0, 600);
  let v = false;
  for (let i = 0; i < Math.ceil((SHOT.shotClock + 1) / SIM.dt) && !v; i++) { w.step(idle()); v = w.drainEvents().some((e) => e.type === 'shotClock'); }
  assert(v && w.ball.owner === 1, 'possession should switch');
});

test('final basket ends the match and reset() restores the court', () => {
  const w = setupShooter(0, 870);
  w.score = [MATCH.pointsToWin - 1, 2];
  shootAt(w, 0, SHOT.sweetCenter);
  const r = scoredIn(w);
  assert(r.scored && r.ev.final, 'final basket flagged');
  for (let i = 0; i < 400; i++) w.step(idle());
  assert(w.phase === 'over' && w.winner === 0, 'match over, P1 wins');
  w.reset();
  assert(w.score[0] === 0 && w.score[1] === 0, 'scores cleared');
  assert(w.platforms.length === 12 && w.platforms.every((p) => p.state === 'intact'), 'court rebuilt');
});

test('dunk zone requires being airborne near the rim', () => {
  const w = setupShooter(0, 1050);
  assert(!w.inDunkZone(w.players[0]), 'standing on the floor is not a dunk');
  void DUNK;
});

test('CPU vs CPU matches always finish (all difficulties, gap navigation)', () => {
  const pairs = [['easy', 'easy'], ['normal', 'normal'], ['hard', 'hard'], ['hard', 'easy']] as const;
  const lines: string[] = [];
  for (const [d0, d1] of pairs) {
    for (let seed = 1; seed <= 3; seed++) {
      const w = new World();
      const a = new CPUController(0, d0, seed * 31), b = new CPUController(1, d1, seed * 57);
      let t = 0, falls = 0;
      while (w.phase !== 'over' && t < 300) {
        w.step([a.update(w, SIM.dt), b.update(w, SIM.dt)]); t += SIM.dt;
        for (const e of w.drainEvents()) if (e.type === 'fall') falls++;
      }
      lines.push(`${d0}/${d1}#${seed} ${w.score.join(':')} in ${t.toFixed(0)}s, falls ${falls}`);
      assert(w.phase === 'over', `${d0} vs ${d1} seed ${seed} did not finish (score ${w.score})`);
    }
  }
  results.push('        ' + lines.join('\n        '));
});

import * as v3 from './v3';
import * as v4 from './v4';
for (const r of results) console.log(r);
console.log('  --- V3 ---');
for (const r of v3.results) console.log(r);
console.log('\nV4');
for (const r of v4.results) console.log(r);
const P = pass + v3.pass + v4.pass, F = fail + v3.fail + v4.fail;
console.log(`\n${P} passed, ${F} failed`);
if (F) process.exit(1);
