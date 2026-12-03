import { World, Input, NO_INPUT, Player } from '../src/sim/World';
import { SIM, SHOT, COURT } from '../src/config/gameplay';

export const idle = (): [Input, Input] => [{ ...NO_INPUT }, { ...NO_INPUT }];

export function stepN(w: World, n: number, inp: (i: number) => [Input, Input] = idle): void {
  for (let i = 0; i < n; i++) w.step(inp(i));
}

export function untilPlay(w: World): void {
  let g = 0;
  while (w.phase !== 'play' && g++ < 2000) w.step(idle());
}

/** Put player `idx` at x on the floor holding the ball, in play phase, opponent parked far away. */
export function setupShooter(idx: 0 | 1, x: number, opts: { opponentX?: number } = {}): World {
  const w = new World();
  untilPlay(w);
  const p = w.players[idx];
  const o = w.players[1 - idx];
  p.x = x; p.y = COURT.floorY; p.vx = 0; p.vy = 0;
  o.x = opts.opponentX ?? (idx === 0 ? 40 : 1240); o.y = COURT.floorY; o.vx = 0;
  stepN(w, 2);
  w.ball.owner = idx; w.ball.state = 'held';
  p.holdT = 1; p.stealImmune = 5;
  stepN(w, 2);
  return w;
}

/** Hold shoot until the meter reads `meter`, then release; return the shot event. */
export function shootAt(w: World, idx: 0 | 1, meter: number, extra?: Partial<Input>) {
  const steps = Math.max(1, Math.round((meter * SHOT.chargeTime) / SIM.dt));
  const mk = (shoot: boolean): [Input, Input] => {
    const a: Input = { ...NO_INPUT, ...extra, shoot };
    return idx === 0 ? [a, { ...NO_INPUT }] : [{ ...NO_INPUT }, a];
  };
  for (let i = 0; i < steps + 1; i++) w.step(mk(true));
  const before = w.events.length;
  w.step(mk(false));
  return w.events.slice(before).find((e) => e.type === 'shot') ?? w.events.find((e) => e.type === 'shot');
}

export function runUntil(w: World, pred: (w: World) => boolean, maxSteps = 600): boolean {
  for (let i = 0; i < maxSteps; i++) {
    w.step(idle());
    if (pred(w)) return true;
  }
  return false;
}

export function scoredIn(w: World, maxSteps = 500): { scored: boolean; ev?: any } {
  for (let i = 0; i < maxSteps; i++) {
    w.step(idle());
    const ev = w.events.find((e) => e.type === 'score');
    if (ev) return { scored: true, ev };
  }
  return { scored: false };
}

export function player(w: World, i: 0 | 1): Player { return w.players[i]; }
