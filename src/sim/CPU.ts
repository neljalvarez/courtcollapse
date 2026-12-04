// CPU opponent: a small finite-state machine that produces the same four
// button inputs a human has. It reads the live platform list every frame, so
// its navigation adapts as tiles disappear. No teleporting, no perfect aim:
// difficulty only changes reaction time, timing noise and decision odds.

import { World, Input, Player, Platform, clamp } from './World';
import { COURT, CPU_DIFFICULTY, Difficulty, PLAYER, SHOT } from '../config/gameplay';

type Mode = 'idle' | 'seek' | 'attack' | 'charge' | 'dunkRun' | 'defend' | 'crash';

const MAX_JUMP_GAP = 200;

export class CPUController {
  mode: Mode = 'idle';
  private cfg: (typeof CPU_DIFFICULTY)[Difficulty];
  private think = 0;
  private spotX = 0;
  private targetMeter = SHOT.sweetCenter;
  private wantDunk = false;
  private jumpHold = 0;
  private landing: Platform | null = null;
  private blockPlan = false;
  private blockDecided = false;
  private swipeT = 0;
  private hadBall = false;
  private backup = 0;
  private rng: () => number;

  constructor(public idx: 0 | 1, public difficulty: Difficulty, seed = 1234) {
    this.cfg = CPU_DIFFICULTY[difficulty];
    let s = seed >>> 0;
    this.rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  update(w: World, dt: number): Input {
    const out: Input = { left: false, right: false, jump: false, shoot: false };
    const me = w.players[this.idx];
    const op = w.players[1 - this.idx];
    const b = w.ball;
    if (!me.active || me.dead || w.phase === 'over') return out;
    this.think -= dt;
    this.swipeT = Math.max(0, this.swipeT - dt);
    if (this.jumpHold > 0) { this.jumpHold -= dt; out.jump = true; }

    const hasBall = b.owner === this.idx;
    if (hasBall && !this.hadBall) this.planOffense(w, me);
    this.hadBall = hasBall;

    // ---- choose mode (only re-evaluated on "reaction" ticks, like a human would)
    if (this.think <= 0) {
      this.think = this.cfg.reaction * (0.7 + this.rng() * 0.6);
      if (w.phase !== 'play') this.mode = 'idle';
      else if (hasBall) this.mode = me.charging ? 'charge' : this.wantDunk ? 'dunkRun' : 'attack';
      else if (b.owner === op.idx) this.mode = 'defend';
      else if (b.state === 'flight' && b.shooter === this.idx) this.mode = this.cfg.aggression > 0.7 ? 'crash' : 'defend';
      else this.mode = 'seek';
      if (this.mode !== 'defend') this.blockDecided = false;
    }
    if (hasBall && this.mode !== 'attack' && this.mode !== 'charge' && this.mode !== 'dunkRun') this.mode = this.wantDunk ? 'dunkRun' : 'attack';

    let tx = me.x;
    switch (this.mode) {
      case 'idle':
        tx = w.homeX(me.home);
        break;
      case 'seek': {
        const t = b.vy < 0 ? 0.35 : 0.15;
        tx = clamp(b.x + b.vx * t, 30, COURT.wallRight - 30);
        const dx = Math.abs(b.x - me.x);
        const under = this.surfaceUnder(w, me.x, me.y);
        const safe = under && b.x > under.x0 + 10 && b.x < under.x1 - 10;
        if (safe && dx < 70 && b.y < me.y - PLAYER.height - 20 && b.y > me.y - PLAYER.height - 190 && me.grounded) this.jump(out, 0.3);
        break;
      }
      case 'crash': {
        const h = w.hoop(me.attack);
        tx = h.cx - h.boardDir * 90;
        break;
      }
      case 'attack': {
        tx = this.spotX;
        const d = Math.abs(me.x - this.spotX);
        const shotClockLow = me.shotClock < 2.5;
        const pressured = this.isBlockedPath(w, me, op);
        if ((d < 16 && me.grounded && Math.abs(me.vx) < 140) || (shotClockLow && me.grounded) || (pressured && me.grounded && this.rng() < 0.02)) {
          this.mode = 'charge';
          this.targetMeter = clamp(SHOT.sweetCenter + this.noise() * this.cfg.meterNoise, 0.35, 1);
          out.shoot = true;
          tx = me.x;
        }
        break;
      }
      case 'charge':
        tx = me.x;
        out.shoot = me.charge < this.targetMeter;
        if (!me.charging && w.ball.owner === this.idx && me.holdT > SHOT.minHoldBeforeShot) out.shoot = true;
        if (me.charging && me.charge >= this.targetMeter) { out.shoot = false; this.mode = 'crash'; }
        break;
      case 'dunkRun': {
        const h = w.hoop(me.attack);
        const courtSide = -h.boardDir;
        tx = h.cx + courtSide * 30;
        const dist = (me.x - h.cx) * courtSide;
        if (me.grounded && dist < 175 && dist > 60) this.jump(out, 0.35);
        if (!me.grounded && w.inDunkZone(me)) out.shoot = true;
        if (me.grounded && dist <= 60) { this.wantDunk = false; this.planOffense(w, me, true); }
        break;
      }
      case 'defend': {
        const h = w.hoop(op.attack);
        const toHoop = Math.sign(h.cx - op.x) || 1;
        tx = op.x + toHoop * 52;
        const dx = op.x - me.x, adx = Math.abs(dx);
        // block attempt on a charging shooter
        if (op.charging && adx < 120) {
          if (!this.blockDecided) { this.blockDecided = true; this.blockPlan = this.rng() < this.cfg.blockChance; }
          if (this.blockPlan && op.charge > SHOT.sweetCenter - 0.38 && me.grounded) this.jump(out, 0.3);
        } else if (!op.charging) {
          this.blockDecided = false;
        }
        // airborne dunker
        if (op.dunking && adx < 140 && me.grounded) this.jump(out, 0.3);
        // steal attempt
        if (adx < 52 && me.grounded && this.swipeT <= 0 && me.stealCd <= 0 && !op.charging) {
          this.swipeT = 0.5;
          if (this.rng() < this.cfg.stealChance) {
            out.shoot = true;
            if (Math.sign(dx) !== me.facing) { out.left = dx < 0; out.right = dx > 0; }
          }
        }
        break;
      }
    }
    this.navigate(w, me, tx, out);
    return out;
  }

  private noise(): number {
    // triangular distribution in [-1, 1]
    return this.rng() + this.rng() - 1;
  }

  private jump(out: Input, hold: number): void {
    out.jump = true;
    this.jumpHold = Math.max(this.jumpHold, hold);
  }

  private isBlockedPath(w: World, me: Player, op: Player): boolean {
    if (op.dead || !op.active) return false;
    const h = w.hoop(me.attack);
    const toHoop = Math.sign(h.cx - me.x);
    const rel = (op.x - me.x) * toHoop;
    return rel > 0 && rel < 70 && Math.abs(op.y - me.y) < 60;
  }

  /** Pick a shooting spot that is on solid ground (or decide to go for a dunk). */
  planOffense(w: World, me: Player, forceShot = false): void {
    const h = w.hoop(me.attack);
    const courtSide = -h.boardDir;
    this.wantDunk = !forceShot && this.rng() < this.cfg.dunkChance && this.pathClear(w, me.x, h.cx + courtSide * 160);
    const [lo, hi] = this.cfg.shootRange;
    const d = lo + this.rng() * (hi - lo);
    let want = h.cx + courtSide * d;
    // don't shoot from behind our current position if we're already in range
    const cur = (me.x - h.cx) * courtSide;
    if (cur > lo && cur < hi) want = me.x;
    this.spotX = this.nearestStandable(w, want, me);
  }

  private pathClear(w: World, x0: number, x1: number): boolean {
    const a = Math.min(x0, x1), b = Math.max(x0, x1);
    const surf = this.surfaces(w).filter((s) => s.x1 > a && s.x0 < b).sort((p, q) => p.x0 - q.x0);
    for (let i = 0; i < surf.length - 1; i++) if (surf[i + 1].x0 - surf[i].x1 > 120) return false;
    return surf.length > 0;
  }

  private surfaces(w: World): Platform[] {
    return w.platforms.filter((p) => p.state === 'intact' || (p.state === 'collapsing' && p.t < 0.1));
  }

  private nearestStandable(w: World, x: number, me: Player): number {
    let best = x, bd = 1e9;
    for (const s of this.surfaces(w)) {
      if (s.kind === 'pad') continue;
      const cx = clamp(x, s.x0 + 18, s.x1 - 18);
      const d = Math.abs(cx - x) + Math.abs(cx - me.x) * 0.05;
      if (d < bd) { bd = d; best = cx; }
    }
    return best;
  }

  private surfaceUnder(w: World, x: number, y: number): Platform | undefined {
    const hw = PLAYER.width / 2 - 2;
    return this.surfaces(w).find((s) => x + hw > s.x0 && x - hw < s.x1 && Math.abs(s.y - y) < 3);
  }

  /**
   * In the air: predict where we land, and steer so that the landing point is on a
   * real surface - the reachable standing spot closest to where we want to go.
   */
  private airSteer(w: World, me: Player, tx: number, surfs: Platform[], out: Input): void {
    const g = PLAYER.gravity * 1.07;
    const fall = Math.max(0, COURT.floorY - me.y);
    // time until we are back at floor height: y(t) = y + vy t + g t^2 / 2
    const t = (-me.vy + Math.sqrt(Math.max(0, me.vy * me.vy + 2 * g * fall))) / g;
    if (t <= 0.02 || me.y > COURT.floorY + 40) {
      const dx = tx - me.x;
      if (Math.abs(dx) > 8) { out.left = dx < 0; out.right = dx > 0; }
      return;
    }
    const reach = PLAYER.runSpeed * 0.85 * t;
    const lo = me.x - reach, hi = me.x + reach;
    let best = NaN, bd = 1e9;
    for (const sf of surfs) {
      const a = Math.max(sf.x0 + 18, lo), b = Math.min(sf.x1 - 18, hi);
      if (a > b) continue;
      const c = clamp(tx, a, b);
      const d = Math.abs(c - tx);
      if (d < bd) { bd = d; best = c; }
    }
    if (Number.isNaN(best)) {
      // nothing reachable: aim for the closest surface anyway
      for (const sf of surfs) { const c = clamp(me.x, sf.x0 + 18, sf.x1 - 18); const d = Math.abs(c - me.x); if (d < bd) { bd = d; best = c; } }
    }
    const wantVx = (best - me.x) / t;
    if (wantVx > me.vx + 25) out.right = true;
    else if (wantVx < me.vx - 25) out.left = true;
  }

  /** Walk/jump toward tx without deliberately stepping into a gap. */
  private navigate(w: World, me: Player, tx: number, out: Input): void {
    const surfs = this.surfaces(w);
    // never aim at thin air: snap the target onto the closest standing surface
    if (!surfs.some((s) => tx >= s.x0 + 10 && tx <= s.x1 - 10)) {
      let best = tx, bd = 1e9;
      for (const s of surfs) {
        const c = clamp(tx, s.x0 + 22, s.x1 - 22);
        const d = Math.abs(c - tx) + (Math.abs(s.y - me.y) > 3 ? 30 : 0);
        if (d < bd) { bd = d; best = c; }
      }
      tx = best;
    }
    if (!me.grounded) {
      this.airSteer(w, me, tx, surfs, out);
      return;
    }
    this.landing = null;
    const dx = tx - me.x;
    if (Math.abs(dx) < 8) return;
    const dir = Math.sign(dx);
    const cur = this.surfaceUnder(w, me.x, me.y);
    if (!cur) { out.left = dir < 0; out.right = dir > 0; return; }
    const edge = dir > 0 ? cur.x1 : cur.x0;
    const targetOnCur = tx >= cur.x0 && tx <= cur.x1;
    if (targetOnCur) { out.left = dir < 0; out.right = dir > 0; return; }
    // the next surface in that direction
    let next: Platform | undefined, nd = 1e9;
    for (const s of surfs) {
      if (s === cur) continue;
      const gap = dir > 0 ? s.x0 - cur.x1 : cur.x0 - s.x1;
      if (gap < -2) continue;
      if (gap < nd) { nd = gap; next = s; }
    }
    const distToEdge = (edge - me.x) * dir;
    if (next && nd <= 4 && Math.abs(next.y - cur.y) < 3) { out.left = dir < 0; out.right = dir > 0; return; } // seamless
    if (!next || nd > MAX_JUMP_GAP) {
      // can't cross: wait near the edge
      if (distToEdge > 22) { out.left = dir < 0; out.right = dir > 0; }
      return;
    }
    if (this.backup > 0) {
      // too slow at the edge for a wide gap: back up for a run-up
      this.backup -= 1 / 120;
      if (distToEdge < 70) { out.left = dir > 0; out.right = dir < 0; return; }
      this.backup = 0;
    }
    out.left = dir < 0; out.right = dir > 0;
    const runSpeed = Math.abs(me.vx) * Math.sign(me.vx) * dir;
    const takeoff = nd > 120 ? 20 : 32;
    if (distToEdge < takeoff) {
      if (nd < 130 || runSpeed > PLAYER.runSpeed * 0.8) {
        this.jump(out, nd > 90 ? 0.4 : 0.2);
        this.landing = next;
      } else if (distToEdge < 8) {
        this.backup = 0.6;
      }
    }
  }
}
