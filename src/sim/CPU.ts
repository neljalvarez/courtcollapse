// CPU opponent: a small finite-state machine that produces the same inputs a
// human has. It reads the live platform list and the round's effective
// physics every frame, so its navigation adapts as tiles disappear and as
// gravity / speed modifiers change. No teleporting, no perfect aim:
// difficulty only changes reaction time, timing noise and decision odds.

import { World, Input, Player, Platform, clamp, Dir } from './World';
import { COURT, CPU_DIFFICULTY, Difficulty, SHOT, DEFENSE } from '../config/gameplay';

type Mode = 'idle' | 'seek' | 'attack' | 'charge' | 'dunkRun' | 'defend' | 'crash' | 'item';
type ShotPlan = 'charged' | 'quick' | 'fade' | 'fake';

export class CPUController {
  mode: Mode = 'idle';
  private cfg: (typeof CPU_DIFFICULTY)[Difficulty];
  private think = 0;
  private spotX = 0;
  private targetMeter = SHOT.sweetCenter;
  private wantDunk = false;
  private jumpHold = 0;
  private blockPlan = false;
  private blockDecided = false;
  private blockJumpAt = 0;
  private swipeT = 0;
  private hadBall = false;
  private backup = 0;
  private plan: ShotPlan = 'charged';
  private faked = false;
  private comboWait = -1;
  private prevJump = false;
  private ultDelay = 0;
  private rng: () => number;

  constructor(public idx: 0 | 1, public difficulty: Difficulty, seed = 1234) {
    this.cfg = CPU_DIFFICULTY[difficulty];
    let s = seed >>> 0;
    this.rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  update(w: World, dt: number): Input {
    const out: Input = { left: false, right: false, jump: false, shoot: false, ult: false };
    const me = w.players[this.idx];
    const op = w.players[1 - this.idx];
    const b = w.ball;
    if (!me.active || me.dead || w.phase === 'over') return out;
    if (w.phase === 'ultimate') return this.combo(w, dt, out);
    this.comboWait = -1;
    this.think -= dt;
    this.swipeT = Math.max(0, this.swipeT - dt);
    if (this.jumpHold > 0) { this.jumpHold -= dt; out.jump = true; }

    const hasBall = b.owner === this.idx;
    if (hasBall && !this.hadBall) { this.planOffense(w, me); this.ultDelay = 0.2 + this.rng() * 0.5; }
    this.hadBall = hasBall;

    // ultimate: only with the ball, and not while someone is right on top of us
    if (hasBall && me.ultCharge && w.phase === 'play') {
      this.ultDelay -= dt;
      if (this.ultDelay <= 0 && !me.charging && Math.abs(op.x - me.x) > 70) { out.ult = true; return out; }
    }

    // ---- choose mode (only re-evaluated on "reaction" ticks, like a human would)
    if (this.think <= 0) {
      this.think = this.cfg.reaction * (0.7 + this.rng() * 0.6);
      const item = this.wantedItem(w, me, op);
      if (w.phase !== 'play') this.mode = 'idle';
      else if (hasBall) this.mode = me.charging ? 'charge' : this.wantDunk ? 'dunkRun' : 'attack';
      else if (item && (b.owner !== op.idx || item.kind === 'collapse')) this.mode = 'item';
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
      case 'item': {
        const it = this.wantedItem(w, me, op);
        if (!it) { this.mode = 'seek'; break; }
        tx = it.x;
        if (Math.abs(it.x - me.x) < 60 && it.y < me.y - w.cfg.p.height + 10 && me.grounded) this.jump(out, 0.35);
        break;
      }
      case 'seek': {
        const t = b.vy < 0 ? 0.35 : 0.15;
        tx = clamp(b.x + b.vx * t, 30, COURT.wallRight - 30);
        const dx = Math.abs(b.x - me.x);
        const under = this.surfaceUnder(w, me.x, me.y);
        const safe = under && b.x > under.x0 + 10 && b.x < under.x1 - 10;
        const H = w.cfg.p.height;
        if (safe && dx < 70 && b.y < me.y - H - 20 && b.y > me.y - H - 190 && me.grounded) this.jump(out, 0.3);
        break;
      }
      case 'crash': {
        const h = w.hoop(me.attack);
        tx = h.cx - h.boardDir * 90;
        break;
      }
      case 'attack': {
        tx = this.spotX;
        if (me.ultCharge) break; // about to use the ultimate: don't start an ordinary shot
        const d = Math.abs(me.x - this.spotX);
        const shotClockLow = me.shotClock < Math.min(2.5, w.cfg.possessionLimit * 0.45);
        const close = this.defenderClose(w, me, op);
        const vulnerable = !op.grounded || op.blockRecover > 0 || op.stumbleT > 0;
        if (me.grounded && (d < 16 || shotClockLow || (close && this.rng() < 0.03) || (vulnerable && d < 160))) {
          // choose the shot: punish a defender who already jumped, beat a close one with a quick release or a fake
          if (vulnerable || (close && this.rng() < this.cfg.quickChance)) this.plan = 'quick';
          else if (close && this.rng() < this.cfg.fakeChance && me.pumpCd <= 0) this.plan = 'fake';
          else if (close && this.rng() < 0.35) this.plan = 'fade';
          else this.plan = 'charged';
          this.faked = false;
          this.mode = 'charge';
          this.targetMeter = clamp(SHOT.sweetCenter + this.noise() * this.cfg.meterNoise, 0.3, 1);
          out.shoot = true;
          tx = me.x;
        }
        break;
      }
      case 'charge': {
        tx = me.x;
        if (!me.charging) {
          // not started yet (or the fake just happened): (re)press shoot
          if (w.ball.owner === this.idx && me.holdT > SHOT.minHoldBeforeShot && me.pumpT <= 0) out.shoot = true;
          if (this.faked && (!op.grounded || op.blockRecover > 0)) this.plan = 'quick';
          break;
        }
        if (this.plan === 'quick') { out.shoot = false; this.mode = 'crash'; break; } // release immediately
        if (this.plan === 'fake' && !this.faked && me.chargeT > 0.12) {
          out.shoot = true; out.jump = !this.prevJump; this.faked = true; this.plan = 'charged';
          break;
        }
        out.shoot = me.charge < this.targetMeter;
        if (this.plan === 'fade') { const h = w.hoop(me.attack); out.left = h.cx > me.x; out.right = h.cx < me.x; }
        if (me.charge >= this.targetMeter) { out.shoot = false; this.mode = 'crash'; }
        break;
      }
      case 'dunkRun': {
        const h = w.hoop(me.attack);
        const courtSide = -h.boardDir;
        tx = h.cx + courtSide * 30;
        const dist = (me.x - h.cx) * courtSide;
        if (me.grounded && dist < 190 && dist > 60) this.jump(out, 0.35);
        if (!me.grounded && w.inDunkZone(me)) out.shoot = true;
        if (me.grounded && dist <= 60) { this.wantDunk = false; this.planOffense(w, me, true); }
        break;
      }
      case 'defend': {
        const h = w.hoop(op.attack);
        const toHoop = Math.sign(h.cx - op.x) || 1;
        tx = op.x + toHoop * 54;
        const dx = op.x - me.x, adx = Math.abs(dx);
        // block: time the jump so the short active window meets the release
        if (op.charging && adx < 110 && me.blockRecover <= 0) {
          if (!this.blockDecided) {
            this.blockDecided = true;
            this.blockPlan = this.rng() < this.cfg.blockChance;
            this.blockJumpAt = SHOT.sweetCenter - (0.1 / SHOT.chargeTime) + this.noise() * this.cfg.blockTiming * 3;
          }
          if (this.blockPlan && op.charge >= this.blockJumpAt && me.grounded) this.jump(out, 0.3);
        } else if (!op.charging) {
          this.blockDecided = false;
        }
        if (op.dunking && adx < 140 && me.grounded) this.jump(out, 0.3);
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
    this.prevJump = out.jump;
    return out;
  }

  /** Ultimate combo: press the shown direction after a human-like delay; sometimes fumble. */
  private combo(w: World, dt: number, out: Input): Input {
    const u = w.ult;
    if (!u || u.player !== this.idx || u.stage !== 'combo') { this.comboWait = -1; return out; }
    if (this.comboWait < 0) this.comboWait = this.cfg.comboDelay * (0.7 + this.rng() * 0.6);
    this.comboWait -= dt;
    if (this.comboWait > 0) return out;
    this.comboWait = -1;
    let d: Dir = u.seq[u.idx];
    if (this.rng() < this.cfg.comboMistake) { const all: Dir[] = ['up', 'down', 'left', 'right']; d = all[Math.floor(this.rng() * 4)]; }
    if (d === 'up') out.jump = true; else if (d === 'down') out.shoot = true; else if (d === 'left') out.left = true; else out.right = true;
    return out;
  }

  /** The item worth chasing right now, if any. */
  private wantedItem(w: World, me: Player, op: Player) {
    let best: (typeof w.items)[number] | undefined, bd = 1e9;
    for (const it of w.items) {
      if (it.kind === 'collapse' && me.ultCharge) continue;
      const d = Math.abs(it.x - me.x);
      const limit = it.kind === 'collapse' ? 900 : 380 * this.cfg.itemGreed;
      if (d > limit) continue;
      // don't waste a repair kit when nothing is broken nearby etc.: keep it simple, but avoid contested items we'd lose badly
      if (it.kind !== 'collapse' && Math.abs(it.x - op.x) < d * 0.5) continue;
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  private noise(): number { return this.rng() + this.rng() - 1; }

  private jump(out: Input, hold: number): void {
    out.jump = true;
    this.jumpHold = Math.max(this.jumpHold, hold);
  }

  private defenderClose(w: World, me: Player, op: Player): boolean {
    if (op.dead || !op.active) return false;
    const h = w.hoop(me.attack);
    const toHoop = Math.sign(h.cx - me.x);
    const rel = (op.x - me.x) * toHoop;
    return rel > -10 && rel < 100 && Math.abs(op.y - me.y) < 80;
  }

  /** Pick a shooting spot that is on solid ground (or decide to go for a dunk). */
  planOffense(w: World, me: Player, forceShot = false): void {
    const h = w.hoop(me.attack);
    const courtSide = -h.boardDir;
    this.wantDunk = !forceShot && this.rng() < this.cfg.dunkChance && this.pathClear(w, me.x, h.cx + courtSide * 160);
    const [lo, hi] = this.cfg.shootRange;
    const d = lo + this.rng() * (hi - lo);
    let want = h.cx + courtSide * d;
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
    // tiles that are about to crumble are not safe ground
    return w.platforms.filter((p) => (p.state === 'intact' && !(p.warned && p.pending >= 0 && p.pending < 0.9)) || (p.state === 'collapsing' && p.t < 0.1));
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
    // same overlap rule the physics uses for standing (players can overhang an edge)
    const hw = w.cfg.p.width / 2 + 1;
    return this.surfaces(w).find((s) => x + hw > s.x0 && x - hw < s.x1 && Math.abs(s.y - y) < 3);
  }

  /** Horizontal distance a running jump covers under the current round's physics. */
  private jumpReach(w: World, me: Player): number {
    const st = w.stats(me);
    const g = w.cfg.p.gravity;
    const air = st.jumpVel / g + st.jumpVel / (g * w.cfg.p.fallGravityMult) * 0.95;
    return st.run * air * 0.72;
  }

  /**
   * In the air: predict where we land, and steer so that the landing point is on a
   * real surface - the reachable standing spot closest to where we want to go.
   * Uses a spare double jump when nothing is reachable.
   */
  private airSteer(w: World, me: Player, tx: number, surfs: Platform[], out: Input): void {
    const st = w.stats(me);
    const g = w.cfg.p.gravity * 1.07;
    const fall = Math.max(0, COURT.floorY - me.y);
    const t = (-me.vy + Math.sqrt(Math.max(0, me.vy * me.vy + 2 * g * fall))) / g;
    if (t <= 0.02 || me.y > COURT.floorY + 40) {
      const dx = tx - me.x;
      if (Math.abs(dx) > 8) { out.left = dx < 0; out.right = dx > 0; }
      return;
    }
    const reach = st.run * 0.85 * t;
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
      if (me.jumpsLeft > 0 && me.vy > 0 && !this.prevJump) { out.jump = true; this.jumpHold = 0.25; }
      for (const sf of surfs) { const c = clamp(tx, sf.x0 + 18, sf.x1 - 18); const d = Math.abs(c - me.x); if (d < bd) { bd = d; best = c; } }
    }
    const wantVx = (best - me.x) / t;
    if (wantVx > me.vx + 25) out.right = true;
    else if (wantVx < me.vx - 25) out.left = true;
  }

  /** Walk/jump toward tx without deliberately stepping into a gap. */
  private navigate(w: World, me: Player, tx: number, out: Input): void {
    const surfs = this.surfaces(w);
    if (!surfs.some((s) => tx >= s.x0 + 10 && tx <= s.x1 - 10)) {
      let best = tx, bd = 1e9;
      for (const s of surfs) {
        const c = clamp(tx, s.x0 + 22, s.x1 - 22);
        const d = Math.abs(c - tx) + (Math.abs(s.y - me.y) > 3 ? 30 : 0);
        if (d < bd) { bd = d; best = c; }
      }
      tx = best;
    }
    if (!me.grounded) { this.airSteer(w, me, tx, surfs, out); return; }
    const dx = tx - me.x;
    if (Math.abs(dx) < 8) return;
    const dir = Math.sign(dx);
    const cur = this.surfaceUnder(w, me.x, me.y);
    if (!cur) { out.left = dir < 0; out.right = dir > 0; return; }
    const edge = dir > 0 ? cur.x1 : cur.x0;
    if (tx >= cur.x0 && tx <= cur.x1) { out.left = dir < 0; out.right = dir > 0; return; }
    let next: Platform | undefined, nd = 1e9;
    for (const s of surfs) {
      if (s === cur) continue;
      const gap = dir > 0 ? s.x0 - cur.x1 : cur.x0 - s.x1;
      if (gap < -2) continue;
      if (gap < nd) { nd = gap; next = s; }
    }
    const distToEdge = (edge - me.x) * dir;
    if (next && nd <= 4 && Math.abs(next.y - cur.y) < 3) { out.left = dir < 0; out.right = dir > 0; return; }
    const maxGap = Math.min(w.maxJumpGap() * 1.15, this.jumpReach(w, me) + 30);
    if (!next || nd > maxGap) {
      const brake = (me.vx * me.vx) / (2 * Math.max(1, w.stats(me).decel)) + 10;
      if (distToEdge > brake + 12) { out.left = dir < 0; out.right = dir > 0; }
      return;
    }
    if (this.backup > 0) {
      this.backup -= 1 / 120;
      if (distToEdge < 70) { out.left = dir > 0; out.right = dir < 0; return; }
      this.backup = 0;
    }
    // can't jump right now (landing recovery / stumble): wait at the edge instead of walking off
    const canJump = me.blockRecover <= 0 && me.stumbleT <= 0;
    const brake = (me.vx * me.vx) / (2 * Math.max(1, w.stats(me).decel)) + 6;
    if (!canJump) { if (distToEdge > brake + 12) { out.left = dir < 0; out.right = dir > 0; } return; }
    out.left = dir < 0; out.right = dir > 0;
    const runSpeed = me.vx * dir;
    const takeoff = Math.max(nd > 120 ? 20 : 32, brake * 0.6);
    if (distToEdge < takeoff) {
      if (nd < 130 || runSpeed > w.stats(me).run * 0.75) this.jump(out, nd > 90 ? 0.4 : 0.2);
      else if (distToEdge < 8) this.backup = 0.6;
    }
    void DEFENSE;
  }
}
