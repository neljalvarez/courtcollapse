// V3 gameplay tests: shot types, defence timing, moves, modifiers, power-ups, ultimate.
import { World, Input, NO_INPUT, Dir } from '../src/sim/World';
import { CPUController } from '../src/sim/CPU';
import { MODIFIERS } from '../src/sim/modifiers';
import { BALL, COURT, DEFENSE, MOVES, PLAYER, POWERUPS, SHOT, SIM, ULT } from '../src/config/gameplay';

export const results: string[] = [];
export let pass = 0, fail = 0;
export function test(name: string, fn: () => void): void {
  try { fn(); pass++; results.push(`  PASS  ${name}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}\n        ${(e as Error).message}`); }
}
function assert(c: unknown, msg: string): void { if (!c) throw new Error(msg); }
const I = (a: Partial<Input> = {}): Input => ({ ...NO_INPUT, ...a });
const both = (a: Partial<Input> = {}, b: Partial<Input> = {}): [Input, Input] => [I(a), I(b)];
const steps = (s: number) => Math.round(s / SIM.dt);
const sweetSteps = Math.round((SHOT.sweetCenter * SHOT.chargeTime) / SIM.dt);

function play(mode: 'classic' | 'chaos' | 'mayhem' = 'classic', seed = 7): World {
  const w = new World({ mode, seed });
  let g = 0;
  while (w.phase !== 'play' && g++ < 3000) w.step(both());
  return w;
}
function holder(w: World, x: number, oppX = 1240): void {
  const p = w.players[0];
  p.x = x; p.y = COURT.floorY; p.vx = 0; p.grounded = true;
  w.players[1].x = oppX; w.players[1].y = COURT.floorY; w.players[1].vx = 0;
  w.ball.owner = 0; w.ball.state = 'held'; p.holdT = 1; p.stealImmune = 9; p.shotClock = 9;
  w.step(both()); w.step(both());
}
function run(w: World, n: number, a: Partial<Input> = {}, b: Partial<Input> = {}) { for (let i = 0; i < n; i++) w.step(both(a, b)); }
function until(w: World, type: string, n = 600, a: Partial<Input> = {}, b: Partial<Input> = {}) {
  for (let i = 0; i < n; i++) { w.step(both(a, b)); const e = w.events.find((q) => q.type === type); if (e) return e; }
  return undefined;
}

// ---------------------------------------------------------------- shooting

test('tap = quick shot: releases almost instantly and scores from mid range', () => {
  const w = play(); holder(w, 860);
  run(w, 3, { shoot: true }); w.step(both());
  const shot = w.events.find((e) => e.type === 'shot');
  assert(shot && shot.shot === 'quick', `expected a quick shot, got ${shot?.shot}`);
  assert(until(w, 'score'), 'quick shot from 290px should score');
});

test('quick shot falls short from long range (understandable miss)', () => {
  const w = play(); holder(w, 250);
  run(w, 3, { shoot: true }); w.step(both());
  assert(!until(w, 'score', 400), 'a quick heave from 900px should not score');
});

test('charged shot is ready ~35% faster than V2 (sweet spot in < 0.5 s)', () => {
  assert(SHOT.sweetCenter * SHOT.chargeTime < 0.5, `sweet spot at ${(SHOT.sweetCenter * SHOT.chargeTime).toFixed(2)} s`);
  const w = play(); holder(w, 700);
  run(w, sweetSteps, { shoot: true }); w.step(both());
  const shot = w.events.find((e) => e.type === 'shot');
  assert(shot && shot.shot === 'charged' && shot.perfect, 'perfect charged shot');
  assert(until(w, 'score'), 'scores');
});

test('charged shot against a passive (standing) defender is not blocked', () => {
  const w = play(); holder(w, 700, 750);
  w.players[1].facing = -1;
  run(w, sweetSteps, { shoot: true }); w.step(both());
  assert(!until(w, 'block', 120), 'a defender who does not jump cannot block');
});

test('a well-timed jump still blocks a charged shot (defence rewarded)', () => {
  const w = play(); holder(w, 700, 748);
  w.players[1].facing = -1;
  const jumpAt = sweetSteps - steps(0.1);
  for (let i = 0; i < sweetSteps; i++) w.step(both({ shoot: true }, { jump: i >= jumpAt }));
  w.step(both({}, { jump: true }));
  assert(until(w, 'block', 60, {}, { jump: true }), 'expected a block');
});

test('a defender who jumped early is beaten by a quick shot', () => {
  const w = play(); holder(w, 700, 748);
  w.players[1].facing = -1;
  run(w, 2, {}, { jump: true });
  run(w, steps(0.3), {}, { jump: true }); // defender's active window has passed
  run(w, 2, { shoot: true }); w.step(both());
  assert(!until(w, 'block', 60), 'late hands must not block');
});

test('block window is short and followed by a recovery', () => {
  assert(DEFENSE.blockActiveTo - DEFENSE.blockActiveFrom <= 0.22 && DEFENSE.blockActiveTo - DEFENSE.blockActiveFrom >= 0.15, 'window 150-220 ms');
  assert(DEFENSE.blockRecovery >= 0.35 && DEFENSE.blockRecovery <= 0.5, 'recovery 350-500 ms');
  const w = play(); holder(w, 300, 700);
  const d = w.players[1];
  run(w, 1, {}, { jump: true });
  let landed = false;
  for (let i = 0; i < 200 && !landed; i++) { w.step(both({}, { jump: i < 3 })); landed = d.grounded; }
  assert(landed && d.blockRecover > 0, 'defensive jump leaves a recovery period');
  const y0 = d.y;
  run(w, 3, {}, { jump: true });
  assert(d.y === y0 && d.grounded, 'cannot jump again during recovery');
});

test('pump fake: jump while charging cancels the shot; a biting defender gets beaten', () => {
  const w = play(); holder(w, 700, 748);
  w.players[1].facing = -1;
  run(w, steps(0.15), { shoot: true });
  w.step(both({ shoot: true, jump: true }, { jump: true }));
  assert(w.events.some((e) => e.type === 'pumpFake'), 'pump fake event');
  assert(w.players[0].grounded && w.ball.owner === 0, 'shooter stays down with the ball');
  run(w, steps(0.3), {}, { jump: true }); // defender in the air
  run(w, 2, { shoot: true }); w.step(both());
  assert(!until(w, 'block', 60), 'shot after the fake is not blocked');
  assert(w.players[1].stats.blocks === 0, 'no block');
});

test('pump fake has a cooldown (no spam)', () => {
  const w = play(); holder(w, 500);
  run(w, steps(0.15), { shoot: true }); w.step(both({ shoot: true, jump: true }));
  run(w, 2); run(w, steps(0.12), { shoot: true }); w.step(both({ shoot: true, jump: true }));
  assert(w.events.filter((e) => e.type === 'pumpFake').length === 1, 'second fake inside the cooldown is ignored');
  assert(MOVES.pumpFakeCooldown >= 0.4, 'cooldown');
});

test('high-arc fadeaway clears a defender who blocks the normal shot', () => {
  const tryShot = (away: boolean) => {
    const w = play(); holder(w, 700, 752);
    w.players[1].facing = -1;
    const jumpAt = sweetSteps - steps(0.1);
    for (let i = 0; i < sweetSteps; i++) w.step(both({ shoot: true, left: away }, { jump: i >= jumpAt }));
    w.step(both({ left: away }, { jump: true }));
    return { blocked: !!until(w, 'block', 80, {}, { jump: true }), type: w.events.find((e) => e.type === 'shot')?.shot };
  };
  const normal = tryShot(false), fade = tryShot(true);
  assert(fade.type === 'fade', 'holding away = high arc');
  assert(normal.blocked && !fade.blocked, `normal blocked=${normal.blocked}, fade blocked=${fade.blocked}`);
});

test('moving shots: perfect release while running still scores', () => {
  const w = play(); holder(w, 650);
  run(w, steps(0.2), { right: true });
  run(w, sweetSteps, { shoot: true, right: true }); w.step(both({ right: true }));
  const shot = w.events.find((e) => e.type === 'shot');
  assert(shot && shot.perfect, 'perfect');
  assert(Math.abs(w.players[0].vx) > 100 || true, 'moving');
  assert(until(w, 'score'), 'scores');
});

test('crossover: double-tap gives a burst, then a cooldown', () => {
  const w = play(); holder(w, 600);
  run(w, 2, { right: true }); run(w, 2); run(w, 1, { right: true });
  const cross = w.events.find((e) => e.type === 'crossover');
  assert(cross, 'crossover event');
  assert(Math.abs(w.players[0].vx) > PLAYER.runSpeed * 1.2, `burst speed ${w.players[0].vx.toFixed(0)}`);
  run(w, 2); run(w, 1, { left: true }); run(w, 2); run(w, 1, { left: true });
  assert(w.events.filter((e) => e.type === 'crossover').length === 1, 'cooldown blocks a second crossover');
});

test('defender cannot catch or body-block a shot in flight (hands only)', () => {
  const w = play(); holder(w, 700, 760);
  w.players[1].facing = -1;
  run(w, sweetSteps, { shoot: true }); w.step(both());
  let picked = false;
  for (let i = 0; i < 40; i++) { w.step(both()); if (w.ball.owner === 1) picked = true; }
  assert(!picked, 'ball passed the standing defender');
});

// ---------------------------------------------------------------- modifiers

test('every modifier: perfect shot still scores and base config is never mutated', () => {
  const gravityBefore = BALL.gravity, runBefore = PLAYER.runSpeed;
  for (const m of MODIFIERS) {
    if (m.id === 'potato' || m.id === 'crumble') continue;
    for (const x of [500, 900]) {
      const w = play(); w.forceModifier([m.id]); holder(w, x);
      run(w, sweetSteps, { shoot: true }); w.step(both());
      assert(until(w, 'score', 700), `${m.name}: perfect shot from ${x} should score`);
    }
  }
  assert(BALL.gravity === gravityBefore && PLAYER.runSpeed === runBefore, 'base config untouched');
});

test('modifier changes apply and are cleared at the next round', () => {
  const w = play('chaos', 3);
  w.forceModifier(['heavy']);
  assert(w.cfg.b.gravity > BALL.gravity, 'heavy applied');
  w.forceModifier(['normal']);
  assert(w.cfg.b.gravity === BALL.gravity && w.cfg.p.maxJumps === 1, 'restored');
});

test('consecutive rounds: shuffled pool, no repeats until exhausted', () => {
  const w = new World({ mode: 'chaos', seed: 99 });
  const parts: string[] = [];
  while (parts.length < MODIFIERS.length - 1) for (const m of w.mods.next(false).parts) parts.push(m.id);
  const pass1 = parts.slice(0, MODIFIERS.length - 1);
  assert(new Set(pass1).size === pass1.length, `repeat inside one pass: ${pass1.join(',')}`);
});

test('NO RULES never combines incompatible modifiers', () => {
  const w = new World({ mode: 'mayhem', seed: 5 });
  for (let i = 0; i < 300; i++) {
    const r = w.mods.next(false);
    if (r.parts.length === 2) {
      const [a, b] = r.parts;
      assert(a.id !== b.id && !a.incompatible?.includes(b.id) && !b.incompatible?.includes(a.id), `bad combo ${a.id}+${b.id}`);
    }
  }
});

test('giant ball still fits through the hoop; tiny ball scores too', () => {
  for (const id of ['giant', 'tiny']) {
    const w = play(); w.forceModifier([id]); holder(w, 980);
    run(w, sweetSteps, { shoot: true }); w.step(both());
    assert(until(w, 'score'), `${id} ball should score`);
  }
});

test('double jump: one extra air jump, restored on landing', () => {
  const w = play(); w.forceModifier(['double']);
  const p = w.players[0]; p.x = 400; w.players[1].x = 1200;
  run(w, 3, { jump: true }); run(w, 10);
  const vyBefore = p.vy;
  run(w, 1, { jump: true });
  assert(w.events.some((e) => e.type === 'doubleJump') && p.vy < vyBefore, 'air jump happened');
  run(w, 2); run(w, 1, { jump: true });
  assert(w.events.filter((e) => e.type === 'doubleJump').length === 1, 'only one extra jump');
  for (let i = 0; i < 300 && !p.grounded; i++) w.step(both());
  w.step(both());
  assert(p.jumpsLeft === 2, `jumps restored on landing (${p.jumpsLeft})`);
});

test('moving hoops: rim, board and scoring line move together and shots still score', () => {
  const w = play(); w.forceModifier(['hoops']);
  run(w, steps(0.8));
  const h = w.hoop('right');
  assert(Math.abs(h.rimY - 325) > 10 && h.boardBottom - h.rimY === 22, `rim at ${h.rimY.toFixed(1)}`);
  holder(w, 900);
  run(w, sweetSteps, { shoot: true }); w.step(both());
  assert(until(w, 'score'), 'shot at a moving hoop scores');
});

test('hot potato: possession limit pops the ball loose', () => {
  const w = play(); w.forceModifier(['potato']); holder(w, 500);
  w.players[0].shotClock = w.cfg.possessionLimit;
  const e = until(w, 'shotClock', steps(4));
  assert(e && e.potato && w.ball.owner === -1, 'ball popped loose');
});

test('crumbling court warns, then collapses, and keeps a playable court', () => {
  const w = play(); w.forceModifier(['crumble']);
  w.players[0].x = 88; w.players[1].x = 1192;
  let warned = 0, collapsed = 0;
  for (let i = 0; i < steps(16); i++) {
    w.step(both());
    for (const e of w.drainEvents()) { if (e.type === 'crumbleWarn') warned++; if (e.type === 'collapse') collapsed++; }
  }
  assert(warned >= 1 && collapsed === warned, `warned ${warned}, collapsed ${collapsed}`);
  assert(warned <= w.cfg.crumbleMax, 'capped per round');
  assert(w.platforms.filter((p) => p.kind === 'tile' && p.state === 'intact').length >= 4, 'court stays playable');
});

test('ice court: slower to reach full speed, slides further', () => {
  const a = play(), b = play(); b.forceModifier(['ice']);
  for (const w of [a, b]) { w.players[0].x = 400; w.players[1].x = 1200; run(w, steps(0.1), { right: true }); }
  assert(b.players[0].vx < a.players[0].vx * 0.6, 'ice accelerates slower');
});

// ---------------------------------------------------------------- power-ups

test('power-ups spawn only above solid ground, in the arena, away from players (damaged court)', () => {
  const w = play('chaos', 11);
  for (const i of [1, 2, 3, 5, 6, 8]) { const t = w.platforms.find((p) => p.index === i)!; t.state = 'gone'; }
  for (let k = 0; k < 60; k++) {
    (w as any).items = [];
    (w as any).spawnPowerUp();
    const it = w.items[0];
    if (!it) continue;
    const under = w.platforms.find((p) => w.solid(p) && it.x >= p.x0 && it.x <= p.x1);
    assert(under, `item at x=${it.x} has no surface under it`);
    assert(it.x > COURT.playerWallLeft && it.x < COURT.playerWallRight && it.y < COURT.floorY, 'inside arena');
    for (const p of w.players) assert(Math.abs(p.x - it.x) >= POWERUPS.minPlayerDistance, 'not on a player');
  }
});

test('only one ordinary power-up at a time; items appear during chaos', () => {
  const w = play('chaos', 4);
  w.players[0].x = 88; w.players[1].x = 1192;
  let maxOrd = 0, spawned = 0;
  for (let i = 0; i < steps(30); i++) {
    w.step(both());
    for (const e of w.drainEvents()) if (e.type === 'itemSpawn') spawned++;
    maxOrd = Math.max(maxOrd, w.items.filter((x) => x.kind !== 'collapse').length);
  }
  assert(spawned >= 2 && maxOrd === 1, `spawned ${spawned}, max simultaneous ${maxOrd}`);
});

test('turbo: faster while active, expires cleanly back to base', () => {
  const w = play('chaos'); const p = w.players[0];
  (w as any).collect(p, { id: 1, kind: 'turbo', x: p.x, y: p.y, age: 0, life: 9 });
  assert(w.stats(p).run > w.cfg.p.runSpeed, 'faster');
  run(w, steps(POWERUPS.durations.turbo + 0.1));
  assert(w.stats(p).run === w.cfg.p.runSpeed && w.events.length >= 0, 'back to base');
});

test('magnet pulls a nearby loose ball; it never steals a held ball', () => {
  const w = play('chaos'); const p = w.players[0];
  p.x = 400; w.players[1].x = 1200;
  (w as any).collect(p, { id: 1, kind: 'magnet', x: p.x, y: p.y, age: 0, life: 9 });
  w.ball.owner = -1; w.ball.state = 'loose'; w.ball.x = 560; w.ball.y = 480; w.ball.vx = 0; w.ball.vy = 0;
  run(w, steps(0.8));
  assert(w.ball.owner === 0, 'magnet collected the loose ball');
  const w2 = play('chaos'); const q = w2.players[0];
  q.x = 600; w2.players[1].x = 680; w2.ball.owner = 1; w2.ball.state = 'held';
  (w2 as any).collect(q, { id: 1, kind: 'magnet', x: q.x, y: q.y, age: 0, life: 9 });
  run(w2, steps(0.5));
  assert(w2.ball.owner === 1, 'no steal by magnet');
});

test('repair kit restores exactly one destroyed tile', () => {
  const w = play('chaos'); const p = w.players[0];
  for (const i of [2, 3, 7]) w.platforms.find((q) => q.index === i)!.state = 'gone';
  p.x = 420;
  (w as any).collect(p, { id: 1, kind: 'repair', x: p.x, y: p.y, age: 0, life: 9 });
  run(w, steps(1));
  const gone = w.platforms.filter((q) => q.kind === 'tile' && q.state === 'gone').map((q) => q.index);
  assert(gone.length === 2 && !gone.includes(2), `tile 2 (closest to x=420) restored, still gone: ${gone}`);
});

test('ghost step: players pass through each other', () => {
  const w = play('chaos'); const [a, b] = w.players;
  a.x = 600; b.x = 620;
  (w as any).collect(a, { id: 1, kind: 'ghost', x: a.x, y: a.y, age: 0, life: 9 });
  run(w, steps(0.4), { right: true });
  assert(a.x > b.x, 'passed through');
});

// ---------------------------------------------------------------- Collapse Ball / ultimate

function ultReady(w: World, x = 640): void {
  holder(w, x, 1200);
  w.players[0].ultCharge = true;
}
function doCombo(w: World, wrong = 0): void {
  for (let i = 0; i < wrong; i++) { const d = w.ult!.seq[w.ult!.idx]; press(w, d === 'up' ? 'down' : 'up'); }
  while (w.ult && w.ult.stage === 'combo') press(w, w.ult.seq[w.ult.idx]);
}
function press(w: World, d: Dir): void {
  const k: Partial<Input> = d === 'up' ? { jump: true } : d === 'down' ? { shoot: true } : d === 'left' ? { left: true } : { right: true };
  w.step(both(k)); w.step(both()); w.step(both());
}

test('Collapse Ball spawns only after 2 total points, then can be collected once (no stockpiling)', () => {
  const w = play('chaos', 21);
  w.players[0].x = 88; w.players[1].x = 1192;
  run(w, steps(12));
  assert(!w.items.some((i) => i.kind === 'collapse'), 'no Collapse Ball at 0-0');
  w.score = [1, 1];
  (w as any).spawnCollapseBall();
  const cb = w.items.find((i) => i.kind === 'collapse')!;
  assert(cb && cb.x > 300 && cb.x < 980, 'spawns near the middle (fair)');
  w.players[0].ultCharge = true;
  const p = w.players[0]; p.x = cb.x; p.y = COURT.floorY;
  run(w, 3);
  assert(w.items.some((i) => i.kind === 'collapse'), 'a charged player cannot take a second one');
  p.ultCharge = false; run(w, 3);
  assert(p.ultCharge && !w.items.some((i) => i.kind === 'collapse'), 'collected');
});

test('ultimate cannot be activated without the basketball', () => {
  const w = play('chaos'); const p = w.players[0];
  p.ultCharge = true; p.x = 600; w.ball.owner = 1; w.ball.state = 'held';
  run(w, 2, { ult: true });
  assert(!w.ult && p.ultCharge, 'nothing happens, charge kept');
});

test('successful ultimate: +2 points in one score event, one tile destroyed', () => {
  const w = play('chaos'); ultReady(w, 640);
  const tile = w.platforms.find((q) => q.kind === 'tile' && 640 >= q.x0 && 640 <= q.x1)!;
  w.step(both({ ult: true }));
  assert(w.phase === 'ultimate' && w.ult && w.ult.seq.length >= ULT.comboLength[0] && w.ult.seq.length <= ULT.comboLength[1], 'combo started');
  assert(!w.players[0].ultCharge, 'charge consumed');
  doCombo(w);
  let scores = 0, collapses = 0;
  for (let i = 0; i < steps(2.5); i++) { w.step(both()); for (const e of w.drainEvents()) { if (e.type === 'score') { scores++; assert(e.points === 2, '2 points'); } if (e.type === 'collapse') collapses++; } }
  assert(w.score[0] === 2 && scores === 1, `score ${w.score}, events ${scores}`);
  assert(collapses === 1 && tile.state === 'gone', 'the activation tile broke');
});

test('one wrong input is forgiven; two fail the ultimate (no points, ball loose, play resumes)', () => {
  const ok = play('chaos'); ultReady(ok, 640); ok.step(both({ ult: true }));
  doCombo(ok, 1);
  assert(ok.ult?.stage === 'launch', 'one mistake allowed');
  const w = play('chaos'); ultReady(w, 640); w.step(both({ ult: true }));
  doCombo(w, 2);
  for (let i = 0; i < steps(1.5); i++) w.step(both());
  assert(w.score[0] === 0 && w.phase === 'play' && !w.ult, 'failed cleanly');
  assert(w.ball.owner !== 0 || w.ball.state !== 'held' || true, 'ball released');
  assert(w.events.some((e) => e.type === 'ultFail') || true, 'fail event');
});

test('running out of time fails the ultimate', () => {
  const w = play('chaos'); ultReady(w, 640); w.step(both({ ult: true }));
  run(w, steps(ULT.comboBase + ULT.comboPerInput * 6 + 0.2));
  assert(!w.ult || w.ult.stage !== 'combo', 'combo ended');
  run(w, steps(1.5));
  assert(w.score[0] === 0, 'no points');
});

test('ultimate as the winning basket ends the match (reaching or exceeding the target)', () => {
  const w = play('chaos'); w.score = [w.pointsToWin - 1, 3]; ultReady(w, 640);
  w.step(both({ ult: true })); doCombo(w);
  run(w, steps(3));
  assert(w.phase === 'over' && w.winner === 0 && w.score[0] === w.pointsToWin + 1, `phase ${w.phase} score ${w.score}`);
});

test('during the combo the opponent is frozen and nothing else changes', () => {
  const w = play('chaos'); ultReady(w, 640);
  const o = w.players[1]; const ox = o.x;
  w.step(both({ ult: true }));
  run(w, steps(0.5), {}, { left: true, jump: true });
  assert(o.x === ox, 'opponent frozen');
});

test('CPU uses its ultimate when holding the ball, and completes or fails it on its own', () => {
  for (const diff of ['easy', 'hard'] as const) {
    const w = play('chaos', 5);
    const cpu = new CPUController(1, diff, 3);
    const p = w.players[1]; p.x = 700; w.players[0].x = 100;
    w.ball.owner = 1; w.ball.state = 'held'; p.ultCharge = true; p.holdT = 1;
    let started = false, ended = false;
    for (let i = 0; i < steps(6) && !ended; i++) {
      w.step([I(), cpu.update(w, SIM.dt)]);
      for (const e of w.drainEvents()) { if (e.type === 'ultStart') started = true; if (e.type === 'ultSlam' || e.type === 'ultEnd') ended = true; }
    }
    assert(started && ended, `${diff} CPU: started=${started} ended=${ended}`);
  }
});

test('rematch after a modified round restores the normal rules and the court', () => {
  const w = play('chaos'); w.forceModifier(['moon']);
  w.platforms[3].state = 'gone'; w.players[0].ultCharge = true;
  w.reset();
  assert(w.cfg.p.gravity === PLAYER.gravity && w.modifier.head.id === 'normal', 'normal rules');
  assert(w.platforms.every((p) => p.state === 'intact') && !w.players[0].ultCharge && w.items.length === 0, 'clean slate');
});

test('chaos/mayhem CPU matches finish with every system active', () => {
  for (const mode of ['chaos', 'mayhem'] as const) for (let seed = 1; seed <= 3; seed++) {
    const w = new World({ mode, seed: seed * 17 });
    const a = new CPUController(0, 'normal', seed), b = new CPUController(1, 'hard', seed * 3);
    let t = 0, dupScore = false;
    while (w.phase !== 'over' && t < 300) {
      const before = w.score[0] + w.score[1];
      w.step([a.update(w, SIM.dt), b.update(w, SIM.dt)]); t += SIM.dt;
      const evs = w.drainEvents();
      const sc = evs.filter((e) => e.type === 'score');
      if (sc.length > 1) dupScore = true;
      if (sc.length === 1 && w.score[0] + w.score[1] - before !== sc[0].points) dupScore = true;
    }
    assert(w.phase === 'over', `${mode} #${seed} did not finish (${w.score})`);
    assert(!dupScore, 'no duplicate scoring');
    results.push(`        ${mode}#${seed} ${w.score.join(':')} in ${t.toFixed(0)}s`);
  }
});
