// Court Collapse match simulation.
//
// Pure TypeScript, no Phaser: it runs at a fixed timestep, is deterministic for
// a given input sequence, and is exercised headlessly by tests/run.ts. The
// Phaser scene only feeds it inputs and draws what it reports.

import { BALL, COURT, DEFENSE, DUNK, MATCH, PLAYER, SHOT, SIM } from '../config/gameplay';
import { HOOPS, HoopGeom } from '../config/courts';

export type Side = 'left' | 'right';
export type PlatformKind = 'permanent' | 'tile' | 'pad';
export type PlatformState = 'intact' | 'collapsing' | 'gone';

export interface Platform {
  id: number;
  kind: PlatformKind;
  x0: number; x1: number; y: number; h: number;
  state: PlatformState;
  /** time since collapse started */
  t: number;
  /** tile index 0..9 (left to right), -1 for others */
  index: number;
  /** pending collapse delay */
  pending: number;
}

export interface Input { left: boolean; right: boolean; jump: boolean; shoot: boolean; }
export const NO_INPUT: Input = { left: false, right: false, jump: false, shoot: false };

export interface PlayerStats { shots: number; makes: number; perfects: number; dunks: number; blocks: number; steals: number; falls: number; }

export interface Player {
  idx: 0 | 1;
  active: boolean;
  home: Side;
  attack: Side;
  x: number; y: number; vx: number; vy: number;
  facing: 1 | -1;
  grounded: boolean;
  groundId: number;
  lastGroundId: number;
  coyote: number;
  jumpBuf: number;
  jumpCut: boolean;
  prev: Input;
  dead: boolean;
  deadT: number;
  falling: boolean;
  charging: boolean;
  charge: number;
  over: number;
  holdT: number;
  stealCd: number;
  stealActiveT: number;
  stealImmune: number;
  stumbleT: number;
  whiffT: number;
  landT: number;
  releaseT: number;
  dunkT: number;
  dunking: boolean;
  dunkHoop: Side;
  dunkStuffed: boolean;
  dunkReleased: boolean;
  shotClock: number;
  lastMeter: number;
  lastPerfect: boolean;
  lastWindow: number;
  meterFlashT: number;
  airT: number;
  respawnT: number;
  stats: PlayerStats;
}

export type BallState = 'held' | 'flight' | 'loose' | 'scored' | 'frozen';

export interface Ball {
  x: number; y: number; vx: number; vy: number;
  owner: -1 | 0 | 1;
  state: BallState;
  lastTouch: -1 | 0 | 1;
  shooter: -1 | 0 | 1;
  shotPlatform: number;
  shotT: number;
  touchedSinceShot: boolean;
  touchedRim: boolean;
  perfect: boolean;
  dunk: boolean;
  regrab: [number, number];
  looseT: number;
  spin: number;
  bounceCd: number;
}

export type Phase = 'ready' | 'play' | 'scored' | 'over';

export interface GameEvent { type: string; [k: string]: unknown; }

export interface WorldOptions {
  pointsToWin?: number;
  /** players that are simulated; [true,false] = solo tutorial */
  active?: [boolean, boolean];
}

export class World {
  platforms: Platform[] = [];
  players: [Player, Player];
  ball!: Ball;
  score: [number, number] = [0, 0];
  phase: Phase = 'ready';
  phaseT = 0;
  time = 0;
  winner: -1 | 0 | 1 = -1;
  events: GameEvent[] = [];
  pointsToWin: number;
  /** freeze ball handling in tutorial steps etc. */
  frozenRules = false;
  lastScorer: -1 | 0 | 1 = -1;
  private nextPlatformId = 0;

  constructor(opts: WorldOptions = {}) {
    this.pointsToWin = opts.pointsToWin ?? MATCH.pointsToWin;
    const act = opts.active ?? [true, true];
    this.players = [this.makePlayer(0, act[0]), this.makePlayer(1, act[1])];
    this.reset();
  }

  // ---------------------------------------------------------------- setup

  private makePlayer(idx: 0 | 1, active: boolean): Player {
    return {
      idx, active, home: idx === 0 ? 'left' : 'right', attack: idx === 0 ? 'right' : 'left',
      x: 0, y: 0, vx: 0, vy: 0, facing: idx === 0 ? 1 : -1, grounded: false, groundId: -1, lastGroundId: -1,
      coyote: 0, jumpBuf: 0, jumpCut: false, prev: { ...NO_INPUT }, dead: false, deadT: 0, falling: false,
      charging: false, charge: 0, over: 0, holdT: 0, stealCd: 0, stealActiveT: 0, stealImmune: 0,
      stumbleT: 0, whiffT: 0, landT: 0, releaseT: 0, dunkT: 0, dunking: false, dunkHoop: 'left',
      dunkStuffed: false, dunkReleased: false, shotClock: SHOT.shotClock, lastMeter: 0, lastPerfect: false,
      lastWindow: 0, meterFlashT: 0, airT: 0, respawnT: 0,
      stats: { shots: 0, makes: 0, perfects: 0, dunks: 0, blocks: 0, steals: 0, falls: 0 },
    };
  }

  /** Full match reset: court rebuilt, scores cleared. */
  reset(): void {
    this.platforms = [];
    this.nextPlatformId = 0;
    const { floorY, platformThickness: th, permanentWidth: pw, destructibleCount: n } = COURT;
    this.addPlatform('permanent', 0, pw, floorY, th, -1);
    const tw = (COURT.wallRight - pw * 2) / n;
    for (let i = 0; i < n; i++) this.addPlatform('tile', pw + i * tw, pw + (i + 1) * tw, floorY, th, i);
    this.addPlatform('permanent', COURT.wallRight - pw, COURT.wallRight, floorY, th, -1);
    this.score = [0, 0];
    this.winner = -1;
    this.lastScorer = -1;
    for (const p of this.players) {
      p.stats = { shots: 0, makes: 0, perfects: 0, dunks: 0, blocks: 0, steals: 0, falls: 0 };
      this.placeAtHome(p, false);
    }
    this.ball = {
      x: COURT.wallRight / 2, y: 190, vx: 0, vy: 0, owner: -1, state: 'frozen', lastTouch: -1, shooter: -1,
      shotPlatform: -1, shotT: 0, touchedSinceShot: true, touchedRim: false, perfect: false, dunk: false,
      regrab: [0, 0], looseT: 0, spin: 0, bounceCd: 0,
    };
    this.phase = 'ready';
    this.phaseT = MATCH.readyTime + 0.5;
    this.events.push({ type: 'matchStart' });
  }

  private addPlatform(kind: PlatformKind, x0: number, x1: number, y: number, h: number, index: number): Platform {
    const p: Platform = { id: this.nextPlatformId++, kind, x0, x1, y, h, state: 'intact', t: 0, index, pending: -1 };
    this.platforms.push(p);
    return p;
  }

  homeX(side: Side): number {
    return side === 'left' ? COURT.permanentWidth * 0.55 : COURT.wallRight - COURT.permanentWidth * 0.55;
  }

  private placeAtHome(p: Player, drop: boolean): void {
    p.x = this.homeX(p.home);
    p.y = drop ? COURT.floorY - 170 : COURT.floorY;
    p.vx = 0; p.vy = 0;
    p.grounded = !drop; p.groundId = drop ? -1 : this.platformAt(p.x, COURT.floorY)?.id ?? -1;
    p.lastGroundId = p.groundId;
    p.facing = p.home === 'left' ? 1 : -1;
    p.dead = false; p.falling = false; p.charging = false; p.charge = 0; p.over = 0;
    p.dunking = false; p.stumbleT = 0; p.whiffT = 0; p.stealActiveT = 0; p.releaseT = 0;
    p.jumpBuf = 0; p.coyote = 0; p.shotClock = SHOT.shotClock;
  }

  hoop(side: Side): HoopGeom { return HOOPS[side]; }

  platformAt(x: number, y: number): Platform | undefined {
    return this.platforms.find((pl) => pl.state !== 'gone' && x >= pl.x0 && x <= pl.x1 && Math.abs(y - pl.y) < 2);
  }

  solid(pl: Platform): boolean { return pl.state !== 'gone'; }

  // ---------------------------------------------------------------- step

  step(inputs: [Input, Input], dt = SIM.dt): void {
    this.time += dt;
    this.phaseT -= dt;
    if (this.phase === 'ready' && this.phaseT <= 0) {
      this.phase = 'play';
      this.events.push({ type: 'go' });
      if (this.ball.state === 'frozen') {
        this.ball.state = 'loose';
        this.ball.vy = -260;
        this.ball.looseT = 0;
      }
    } else if (this.phase === 'scored' && this.phaseT <= 0) {
      if (this.winner >= 0) {
        this.phase = 'over';
        this.events.push({ type: 'matchOver', winner: this.winner });
      } else {
        this.resetForPoint();
      }
    }

    const frozen = this.phase === 'ready' || this.phase === 'over';
    for (const p of this.players) {
      if (!p.active) continue;
      this.updatePlayer(p, frozen ? NO_INPUT : inputs[p.idx], dt);
    }
    this.pushPlayersApart();
    this.updateBall(dt);
    this.updatePlatforms(dt);
    this.updateRules(dt);
  }

  // ---------------------------------------------------------------- players

  private updatePlayer(p: Player, inp: Input, dt: number): void {
    const prev = p.prev;
    p.prev = { ...inp };
    p.stealCd = Math.max(0, p.stealCd - dt);
    p.stealImmune = Math.max(0, p.stealImmune - dt);
    p.stumbleT = Math.max(0, p.stumbleT - dt);
    p.whiffT = Math.max(0, p.whiffT - dt);
    p.landT = Math.max(0, p.landT - dt);
    p.releaseT = Math.max(0, p.releaseT - dt);
    p.meterFlashT = Math.max(0, p.meterFlashT - dt);
    p.respawnT = Math.max(0, p.respawnT - dt);

    if (p.dead) {
      p.deadT -= dt;
      if (p.deadT <= 0) {
        this.placeAtHome(p, true);
        p.respawnT = 0.5;
        this.events.push({ type: 'respawn', player: p.idx });
      }
      return;
    }

    const hasBall = this.ball.owner === p.idx;
    if (hasBall) p.holdT += dt; else p.holdT = 0;

    if (p.dunking) { this.updateDunk(p, dt); return; }

    const pressed = (k: keyof Input) => inp[k] && !prev[k];
    const released = (k: keyof Input) => !inp[k] && prev[k];

    // ---- horizontal
    let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (p.stumbleT > 0) dir = 0;
    let speed = PLAYER.runSpeed;
    if (hasBall) speed *= PLAYER.ballSpeedMult;
    if (p.whiffT > 0) speed *= 0.45;
    if (p.charging && p.grounded) speed *= 0.4;
    const target = dir * speed;
    const accel = p.grounded
      ? (dir !== 0 && Math.sign(target) === Math.sign(p.vx) ? PLAYER.groundAccel : PLAYER.groundDecel)
      : (dir !== 0 ? PLAYER.airAccel : PLAYER.airDecel);
    p.vx = approach(p.vx, target, accel * dt);
    if (dir !== 0 && !p.charging) p.facing = dir as 1 | -1;

    // ---- jump (buffer + coyote + variable height)
    if (pressed('jump')) p.jumpBuf = PLAYER.jumpBuffer; else p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    if (p.grounded) p.coyote = PLAYER.coyoteTime; else p.coyote = Math.max(0, p.coyote - dt);
    if (p.jumpBuf > 0 && p.coyote > 0 && p.stumbleT <= 0) {
      p.vy = -PLAYER.jumpVel;
      p.grounded = false; p.coyote = 0; p.jumpBuf = 0; p.jumpCut = false; p.airT = 0;
      this.events.push({ type: 'jump', player: p.idx });
    }
    if (!inp.jump && p.vy < 0 && !p.jumpCut && !p.grounded) {
      p.vy *= PLAYER.jumpCutMult; p.jumpCut = true;
    }

    // ---- shoot / dunk / steal
    const canPlay = this.phase === 'play' && !this.frozenRules;
    if (hasBall && canPlay) {
      if (pressed('shoot') && !p.grounded && this.inDunkZone(p)) {
        this.startDunk(p);
        return;
      }
      if (inp.shoot && !p.charging && p.holdT >= SHOT.minHoldBeforeShot && p.stumbleT <= 0) {
        p.charging = true; p.charge = 0; p.over = 0;
        this.events.push({ type: 'charge', player: p.idx });
      }
      if (p.charging) {
        const h = this.hoop(p.attack);
        p.facing = h.cx > p.x ? 1 : -1;
        p.charge = Math.min(1, p.charge + dt / SHOT.chargeTime);
        if (p.charge >= 1) p.over += dt;
        if (released('shoot') || !inp.shoot || p.over >= SHOT.overchargeTime) this.releaseShot(p);
      }
    } else {
      if (p.charging) { p.charging = false; p.charge = 0; }
      if (pressed('shoot') && canPlay && p.stealCd <= 0 && p.stumbleT <= 0) {
        p.stealActiveT = DEFENSE.stealActive;
        p.stealCd = DEFENSE.stealCooldown;
        this.events.push({ type: 'swipe', player: p.idx });
      }
    }
    if (p.stealActiveT > 0) {
      p.stealActiveT -= dt;
      if (this.trySteal(p)) p.stealActiveT = 0;
      else if (p.stealActiveT <= 0) p.whiffT = DEFENSE.whiffSlow;
    }

    // ---- gravity + integrate with collision
    const g = PLAYER.gravity * (p.vy > 0 ? PLAYER.fallGravityMult : 1);
    p.vy = Math.min(PLAYER.maxFall, p.vy + g * dt);
    const wasGrounded = p.grounded;
    const impactVy = p.vy;
    this.movePlayer(p, dt);
    if (!p.grounded) p.airT += dt;
    if (p.grounded && !wasGrounded) {
      p.airT = 0;
      if (impactVy > 300) {
        p.landT = impactVy > PLAYER.landHardSpeed ? 0.16 : 0.08;
        this.events.push({ type: 'land', player: p.idx, speed: impactVy });
      }
    }

    // ---- falling out
    if (p.y > COURT.floorY + 110 && !p.falling) {
      p.falling = true;
      this.events.push({ type: 'falling', player: p.idx });
      if (this.ball.owner === p.idx) this.dropBall(p, 0.3);
      p.charging = false;
    }
    if (p.y - PLAYER.height > COURT.killY) {
      p.dead = true; p.deadT = PLAYER.respawnDelay; p.falling = false;
      p.stats.falls++;
      this.events.push({ type: 'fall', player: p.idx });
    }
  }

  private movePlayer(p: Player, dt: number): void {
    const hw = PLAYER.width / 2, H = PLAYER.height;
    // X
    p.x += p.vx * dt;
    p.x = clamp(p.x, COURT.playerWallLeft + hw, COURT.playerWallRight - hw);
    for (const pl of this.platforms) {
      if (!this.solid(pl)) continue;
      if (p.y > pl.y + 0.5 && p.y - H < pl.y + pl.h && p.x + hw > pl.x0 && p.x - hw < pl.x1) {
        // overlapping a platform side from inside a gap: push out to the nearer side
        if (p.x < (pl.x0 + pl.x1) / 2) p.x = pl.x0 - hw; else p.x = pl.x1 + hw;
        p.vx = 0;
      }
    }
    // Y
    const prevY = p.y;
    p.y += p.vy * dt;
    p.grounded = false;
    p.groundId = -1;
    for (const pl of this.platforms) {
      if (!this.solid(pl)) continue;
      if (p.x + hw - 2 <= pl.x0 || p.x - hw + 2 >= pl.x1) continue;
      if (p.vy >= 0 && prevY <= pl.y + 0.5 && p.y >= pl.y) {
        p.y = pl.y; p.vy = 0; p.grounded = true; p.groundId = pl.id;
      } else if (p.vy < 0 && prevY - H >= pl.y + pl.h - 0.5 && p.y - H < pl.y + pl.h) {
        p.y = pl.y + pl.h + H; p.vy = 0;
      }
    }
    if (p.grounded) {
      // the platform that counts for destruction is the one under the player's centre
      const under = this.platforms.find((pl) => this.solid(pl) && Math.abs(pl.y - p.y) < 1 && p.x >= pl.x0 && p.x <= pl.x1);
      p.lastGroundId = (under ?? this.platforms.find((pl) => pl.id === p.groundId))!.id;
      p.groundId = p.lastGroundId;
    }
  }

  private pushPlayersApart(): void {
    const [a, b] = this.players;
    if (!a.active || !b.active || a.dead || b.dead || a.dunking || b.dunking) return;
    const dx = b.x - a.x;
    const ov = PLAYER.width - Math.abs(dx);
    const vOv = Math.min(a.y, b.y) - Math.max(a.y - PLAYER.height, b.y - PLAYER.height);
    if (ov > 0 && vOv > 30) {
      const s = dx === 0 ? (a.idx === 0 ? -1 : 1) : Math.sign(dx);
      const push = ov * PLAYER.pushStrength;
      a.x -= s * push; b.x += s * push;
      const hw = PLAYER.width / 2;
      a.x = clamp(a.x, COURT.playerWallLeft + hw, COURT.playerWallRight - hw); b.x = clamp(b.x, COURT.playerWallLeft + hw, COURT.playerWallRight - hw);
    }
  }

  inDunkZone(p: Player): boolean {
    const h = this.hoop(p.attack);
    const courtSide = -h.boardDir; // direction from rim toward the court
    const dx = (p.x - h.cx) * courtSide; // positive = in front of the rim
    const head = p.y - PLAYER.height;
    return dx > -20 && dx < DUNK.rangeX && head < h.rimY + DUNK.headAboveRim && p.y > h.rimY - 40;
  }

  private startDunk(p: Player): void {
    p.dunking = true; p.dunkT = 0; p.dunkHoop = p.attack; p.dunkStuffed = false; p.dunkReleased = false;
    p.charging = false; p.vx = 0; p.vy = 0;
    p.stats.shots++;
    this.ball.shotPlatform = p.lastGroundId;
    this.events.push({ type: 'dunkStart', player: p.idx });
  }

  private updateDunk(p: Player, dt: number): void {
    const h = this.hoop(p.dunkHoop);
    const courtSide = -h.boardDir;
    p.dunkT += dt;
    const hx = h.xFront + courtSide * 14;
    const hy = h.rimY + PLAYER.height - 34;
    const k = Math.min(1, dt * 22);
    p.x += (hx - p.x) * k; p.y += (hy - p.y) * k;
    p.facing = (h.cx > p.x ? 1 : -1) as 1 | -1;
    if (!p.dunkReleased && p.dunkT >= DUNK.releaseAt) {
      p.dunkReleased = true;
      const def = this.players[1 - p.idx];
      const b = this.ball;
      if (def.active && !def.dead && !def.grounded && this.handsNear(def, h.cx, h.rimY - 10, 34)) {
        // stuffed at the rim
        p.dunkStuffed = true;
        b.owner = -1; b.state = 'loose'; b.lastTouch = def.idx; b.shooter = p.idx;
        b.x = h.cx + courtSide * 30; b.y = h.rimY - 30; b.vx = courtSide * 420; b.vy = -160;
        b.touchedSinceShot = true; b.regrab = [0.25, 0.25]; b.looseT = 0;
        def.stats.blocks++;
        this.events.push({ type: 'block', player: def.idx, stuff: true, x: b.x, y: b.y });
      } else {
        b.owner = -1; b.state = 'flight'; b.shooter = p.idx; b.lastTouch = p.idx; b.dunk = true; b.perfect = false;
        b.x = h.cx; b.y = h.rimY - 22; b.vx = 0; b.vy = 620; b.shotT = 0; b.touchedSinceShot = false; b.touchedRim = false;
        b.regrab = [0.5, 0.5];
        this.events.push({ type: 'slam', player: p.idx, x: h.cx, y: h.rimY });
      }
    }
    if (p.dunkT >= DUNK.duration) {
      p.dunking = false;
      p.vx = courtSide * 120; p.vy = 120; p.grounded = false;
      p.landT = 0.1;
    }
  }

  private handsNear(p: Player, x: number, y: number, r: number): boolean {
    const top = p.y - PLAYER.height;
    const bx0 = p.x - DEFENSE.handBoxHalfW, bx1 = p.x + DEFENSE.handBoxHalfW;
    const by0 = top - DEFENSE.handBoxUp, by1 = top + DEFENSE.handBoxDown;
    const cx = clamp(x, bx0, bx1), cy = clamp(y, by0, by1);
    return (cx - x) ** 2 + (cy - y) ** 2 < r * r;
  }

  shotWindow(p: Player): number {
    const h = this.hoop(p.attack);
    const dist = Math.abs(h.cx - p.x);
    const t = clamp(dist / SHOT.farDistance, 0, 1);
    let half = SHOT.sweetHalfNear + (SHOT.sweetHalfFar - SHOT.sweetHalfNear) * t;
    if (Math.abs(p.vx) > 60) half *= SHOT.movingWindowMult;
    if (!p.grounded) half *= SHOT.airborneWindowMult;
    if (this.isContested(p)) half *= SHOT.contestedWindowMult;
    return half;
  }

  isContested(p: Player): boolean {
    const d = this.players[1 - p.idx];
    if (!d.active || d.dead || d.falling) return false;
    const h = this.hoop(p.attack);
    const toHoop = Math.sign(h.cx - p.x);
    const rel = (d.x - p.x) * toHoop;
    return rel > -35 && rel < SHOT.contestRange && Math.abs(d.y - p.y) < 160;
  }

  private releaseShot(p: Player): void {
    const b = this.ball;
    const h = this.hoop(p.attack);
    const half = this.shotWindow(p);
    p.lastWindow = half;
    const meter = p.charge + p.over / SHOT.overchargeTime * 0.15;
    p.lastMeter = meter;
    const e = meter - SHOT.sweetCenter;
    const perfect = Math.abs(e) <= half;
    p.lastPerfect = perfect;
    p.meterFlashT = 0.5;
    let sx = p.x + p.facing * 12;
    const sy = p.y - PLAYER.height - 10;
    // Under the rim: release from just in front of it so the ball can't clip the rim from below.
    const courtSide = -h.boardDir;
    const minFront = BALL.radius + 24;
    if (sy > h.rimY && (sx - h.xFront) * courtSide < minFront) {
      sx = h.xFront + courtSide * minFront;
    }
    const tx = h.cx + h.boardDir * 3;
    const ty = h.rimY;
    const v = solveShot(sx, sy, tx, ty, BALL.gravity);
    let mult = 1;
    if (!perfect) mult += (Math.abs(e) - half) * Math.sign(e) * SHOT.powerErrorPerUnit;
    let vx = v.vx * mult, vy = v.vy * mult;
    if (!perfect) vx += p.vx * SHOT.momentumCarry;
    b.owner = -1; b.state = 'flight'; b.x = sx; b.y = sy; b.vx = vx; b.vy = vy;
    b.shooter = p.idx; b.lastTouch = p.idx; b.shotT = 0; b.touchedSinceShot = false; b.touchedRim = false;
    b.perfect = perfect; b.dunk = false; b.spin = -p.facing * 12;
    b.regrab = [0, 0]; b.regrab[p.idx] = BALL.shooterRegrabDelay; b.looseT = 0;
    b.shotPlatform = p.grounded ? p.groundId : p.lastGroundId;
    p.charging = false; p.charge = 0; p.over = 0; p.releaseT = 0.32;
    p.shotClock = SHOT.shotClock;
    p.stats.shots++;
    if (perfect) p.stats.perfects++;
    this.events.push({ type: 'shot', player: p.idx, perfect, meter, half, contested: this.isContested(p) });
  }

  private trySteal(p: Player): boolean {
    const o = this.players[1 - p.idx];
    if (this.ball.owner !== o.idx || o.dead || o.dunking || o.stealImmune > 0) return false;
    if (o.charging && o.charge > 0.25) return false; // ball is up high in a shooting motion
    const dx = o.x - p.x;
    if (Math.abs(dx) > DEFENSE.stealReachX || Math.abs(o.y - p.y) > DEFENSE.stealReachY) return false;
    if (Math.abs(dx) > 12 && Math.sign(dx) !== p.facing) return false;
    this.ball.owner = p.idx; this.ball.lastTouch = p.idx; this.ball.state = 'held';
    o.stumbleT = PLAYER.stumbleTime; o.charging = false; o.charge = 0; o.shotClock = SHOT.shotClock;
    p.stealImmune = DEFENSE.stealImmunity; p.shotClock = SHOT.shotClock; p.holdT = 0;
    p.stats.steals++;
    this.events.push({ type: 'steal', player: p.idx, x: o.x, y: o.y - 60 });
    return true;
  }

  private dropBall(p: Player, regrab: number): void {
    const b = this.ball;
    b.owner = -1; b.state = 'loose'; b.x = p.x + p.facing * 16; b.y = p.y - 55; b.vx = p.vx * 0.6; b.vy = Math.min(0, p.vy) - 80;
    b.regrab = [0, 0]; b.regrab[p.idx] = regrab; b.looseT = 0; b.lastTouch = p.idx;
    p.charging = false; p.charge = 0;
  }

  // ---------------------------------------------------------------- ball

  private updateBall(dt: number): void {
    const b = this.ball;
    b.regrab[0] = Math.max(0, b.regrab[0] - dt);
    b.regrab[1] = Math.max(0, b.regrab[1] - dt);
    b.bounceCd = Math.max(0, b.bounceCd - dt);
    if (b.state === 'frozen') return;
    if (b.owner >= 0) {
      const o = this.players[b.owner as 0 | 1];
      b.state = 'held';
      b.x = o.x + o.facing * 20; b.y = o.y - 52; b.vx = o.vx; b.vy = o.vy;
      if (this.phase === 'play' && !this.frozenRules && !o.dunking) {
        o.shotClock -= dt;
        if (o.shotClock <= 0) this.shotClockViolation(o);
      }
      return;
    }
    b.shotT += dt;
    b.looseT += dt;
    const n = SIM.ballSubsteps;
    const h = dt / n;
    for (let i = 0; i < n; i++) this.ballSubstep(h);
    b.spin *= Math.pow(0.6, dt);
    if (b.state !== 'scored') this.ballPlayerInteractions();
  }

  private ballSubstep(dt: number): void {
    const b = this.ball, r = BALL.radius;
    b.vy += BALL.gravity * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > BALL.maxSpeed) { b.vx *= BALL.maxSpeed / sp; b.vy *= BALL.maxSpeed / sp; }
    const py = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt;

    // walls
    if (b.x < COURT.wallLeft + r) { b.x = COURT.wallLeft + r; b.vx = Math.abs(b.vx) * BALL.restitutionWall; this.touch('wall', 0); }
    if (b.x > COURT.wallRight - r) { b.x = COURT.wallRight - r; b.vx = -Math.abs(b.vx) * BALL.restitutionWall; this.touch('wall', 0); }

    // platforms
    for (const pl of this.platforms) {
      if (!this.solid(pl)) continue;
      const cx = clamp(b.x, pl.x0, pl.x1), cy = clamp(b.y, pl.y, pl.y + pl.h);
      const dx = b.x - cx, dy = b.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      let nx = 0, ny = -1, d = Math.sqrt(d2);
      if (d > 1e-4) { nx = dx / d; ny = dy / d; } else { d = 0; }
      b.x += nx * (r - d); b.y += ny * (r - d);
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        const imp = -vn;
        b.vx -= (1 + BALL.restitutionFloor) * vn * nx;
        b.vy -= (1 + BALL.restitutionFloor) * vn * ny;
        if (ny < -0.7) {
          if (imp < 90) b.vy = 0;
          b.vx *= Math.pow(BALL.rollFriction, dt * 4) * (imp > 90 ? 0.94 : 1);
        }
        this.touch('floor', imp);
      } else if (ny < -0.7) {
        b.vx *= Math.pow(BALL.rollFriction, dt);
      }
    }

    // hoops
    for (const side of ['left', 'right'] as Side[]) {
      const hp = this.hoop(side);
      for (const rx of [hp.xBack, hp.xFront]) this.collidePoint(rx, hp.rimY, 3, BALL.restitutionRim, 'rim');
      // backboard as a thin box
      const bx0 = hp.boardX - 4, bx1 = hp.boardX + 4;
      const cx = clamp(b.x, bx0, bx1), cy = clamp(b.y, hp.boardTop, hp.boardBottom);
      const dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 0.001;
        const nx = d2 > 1e-6 ? dx / d : -hp.boardDir, ny = d2 > 1e-6 ? dy / d : 0;
        b.x += nx * (r - d); b.y += ny * (r - d);
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + BALL.restitutionBoard) * vn * nx; b.vy -= (1 + BALL.restitutionBoard) * vn * ny;
          this.touch('board', -vn);
        }
      }
      // score check: ball centre crosses the rim plane downward between the rim ends
      const lo = Math.min(hp.xBack, hp.xFront) + 3, hi = Math.max(hp.xBack, hp.xFront) - 3;
      if (this.phase === 'play' && b.state !== 'scored' && b.vy > 0 && py < hp.rimY && b.y >= hp.rimY && b.x > lo && b.x < hi) {
        this.onScore(side);
      }
    }
  }

  private collidePoint(px: number, py: number, pr: number, e: number, kind: string): void {
    const b = this.ball;
    const R = BALL.radius + pr;
    const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, ny = dy / d;
    b.x = px + nx * R; b.y = py + ny * R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
      // tiny nudge so a ball can never balance on a rim end forever
      if (Math.abs(b.vx) < 25) b.vx += (nx >= 0 ? 1 : -1) * 40;
      this.touch(kind, -vn);
    }
  }

  private touch(kind: string, impact: number): void {
    const b = this.ball;
    if (b.state === 'flight') b.state = 'loose';
    if (kind === 'rim') b.touchedRim = true;
    if (!b.touchedSinceShot) {
      b.touchedSinceShot = true;
      // offensive rebounds are fine once the shot has hit something
      b.regrab = [Math.min(b.regrab[0], BALL.anyRegrabDelay), Math.min(b.regrab[1], BALL.anyRegrabDelay)];
    }
    if (impact > 70 && b.bounceCd <= 0) {
      b.bounceCd = 0.06;
      this.events.push({ type: kind, impact, x: b.x, y: b.y });
    }
  }

  private ballPlayerInteractions(): void {
    const b = this.ball;
    if (this.phase !== 'play' || this.frozenRules) {
      return;
    }
    // blocks
    if (b.state === 'flight' && b.shooter >= 0 && !b.dunk) {
      const d = this.players[1 - b.shooter];
      const rising = b.vy < 0 || b.shotT < DEFENSE.blockWindow;
      if (d.active && !d.dead && rising && !d.grounded && this.handsNear(d, b.x, b.y, BALL.radius)) {
        const away = b.vx !== 0 ? -Math.sign(b.vx) : -d.facing;
        b.vx = away * DEFENSE.blockVx + d.vx * 0.3;
        b.vy = DEFENSE.blockVy;
        b.state = 'loose'; b.lastTouch = d.idx; b.touchedSinceShot = true;
        b.regrab = [0.2, 0.2]; b.looseT = 0;
        d.stats.blocks++;
        this.events.push({ type: 'block', player: d.idx, x: b.x, y: b.y });
        return;
      }
    }
    // pickups
    let best: Player | null = null, bestD = 1e9;
    for (const p of this.players) {
      if (!p.active || p.dead || p.falling || p.dunking || b.regrab[p.idx] > 0 || p.stumbleT > 0.2) continue;
      if (b.state === 'flight' && b.shooter === p.idx) continue;
      if (b.state === 'flight' && b.shooter !== p.idx && b.shotT < 0.05) continue;
      const top = p.y - PLAYER.height - 14;
      const cx = clamp(b.x, p.x - PLAYER.width / 2 - 8, p.x + PLAYER.width / 2 + 8);
      const cy = clamp(b.y, top, p.y);
      const d = Math.hypot(b.x - cx, b.y - cy);
      if (d < BALL.radius + 6 && d < bestD) { best = p; bestD = d; }
    }
    if (best) {
      // an airborne defender who touches a rising shot is a block, not a catch
      if (b.state === 'flight' && b.shooter >= 0 && b.shooter !== best.idx && (b.vy < 0 || b.shotT < DEFENSE.blockWindow)) {
        const away = -Math.sign(b.vx || 1);
        b.vx = away * DEFENSE.blockVx * 0.7; b.vy = -60; b.state = 'loose'; b.lastTouch = best.idx;
        b.regrab = [0.18, 0.18]; best.stats.blocks++;
        this.events.push({ type: 'block', player: best.idx, x: b.x, y: b.y });
        return;
      }
      b.owner = best.idx; b.state = 'held'; b.lastTouch = best.idx; b.looseT = 0;
      best.shotClock = SHOT.shotClock; best.holdT = 0; best.stealImmune = DEFENSE.stealImmunity;
      const wasRebound = b.shooter >= 0 && !b.touchedSinceShot ? false : b.shooter >= 0;
      this.events.push({ type: 'pickup', player: best.idx, rebound: wasRebound, x: b.x, y: b.y });
      b.shooter = -1;
    }
  }

  private shotClockViolation(o: Player): void {
    const other = this.players[1 - o.idx];
    o.charging = false; o.charge = 0; o.shotClock = SHOT.shotClock;
    this.events.push({ type: 'shotClock', player: o.idx });
    if (other.active && !other.dead) {
      this.ball.owner = other.idx; this.ball.lastTouch = other.idx;
      other.shotClock = SHOT.shotClock; other.holdT = 0;
    } else {
      this.dropBall(o, 1.0);
    }
  }

  // ---------------------------------------------------------------- scoring + destruction

  private onScore(side: Side): void {
    const b = this.ball;
    const team: 0 | 1 = side === 'right' ? 0 : 1; // P1 (idx 0) attacks the right hoop
    this.score[team]++;
    this.lastScorer = team;
    const shooter = b.shooter;
    const legit = shooter === team;
    const swish = !b.touchedRim && !b.dunk;
    const p = this.players[team];
    p.stats.makes++;
    if (b.dunk) p.stats.dunks++;
    let target: Platform | undefined;
    if (legit) target = this.destructionTarget(b.shotPlatform, side);
    if (target) { target.pending = MATCH.collapseDelay; }
    b.state = 'scored';
    const final = this.score[team] >= this.pointsToWin;
    if (final) this.winner = team;
    this.phase = 'scored';
    this.phaseT = MATCH.scoreFreeze + (final ? 0.6 : 0);
    for (const pl of this.players) { pl.charging = false; pl.charge = 0; }
    this.events.push({
      type: 'score', player: team, side, perfect: b.perfect && !b.dunk, swish, dunk: b.dunk,
      platform: target?.id ?? -1, final, score: [...this.score],
    });
  }

  /** Which tile breaks for a basket released from `platformId`. */
  destructionTarget(platformId: number, side: Side): Platform | undefined {
    const pl = this.platforms.find((q) => q.id === platformId);
    if (pl && pl.kind === 'tile') return pl.state === 'intact' ? pl : undefined;
    if (!COURT.permanentShotBreaksNearest) return undefined;
    // shot from a permanent pad / rescue pad (or unknown): break the nearest intact tile
    const ref = pl ? (pl.x0 + pl.x1) / 2 : this.hoop(side).cx;
    let best: Platform | undefined, bd = 1e9;
    for (const t of this.platforms) {
      if (t.kind !== 'tile' || t.state !== 'intact' || t.pending >= 0) continue;
      const d = Math.abs((t.x0 + t.x1) / 2 - ref);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  private updatePlatforms(dt: number): void {
    let broke = false;
    for (const pl of this.platforms) {
      if (pl.pending >= 0) {
        pl.pending -= dt;
        if (pl.pending < 0) {
          pl.pending = -1; pl.state = 'collapsing'; pl.t = 0;
          this.events.push({ type: 'collapseStart', platform: pl.id });
        }
      }
      if (pl.state === 'collapsing') {
        pl.t += dt;
        if (pl.t >= MATCH.collapseDuration) {
          pl.state = 'gone';
          broke = true;
          this.events.push({ type: 'collapse', platform: pl.id, x0: pl.x0, x1: pl.x1, y: pl.y });
        }
      }
    }
    if (broke) this.ensureCrossable();
  }

  /** Insert rescue pads wherever the gap between two standing surfaces is too wide to jump. */
  private ensureCrossable(): void {
    const maxGap = 205, padW = COURT.rescuePadWidth;
    for (let guard = 0; guard < 6; guard++) {
      const surf = this.platforms.filter((p) => this.solid(p)).sort((a, b) => a.x0 - b.x0);
      let added = false;
      for (let i = 0; i < surf.length - 1; i++) {
        const a = surf[i], c = surf[i + 1];
        const gap = c.x0 - a.x1;
        if (gap <= maxGap) continue;
        const n = Math.ceil((gap - maxGap * 0.8) / (padW + 150));
        const count = Math.max(1, n);
        const span = (gap - count * padW) / (count + 1);
        for (let k = 0; k < count; k++) {
          const x0 = a.x1 + span * (k + 1) + padW * k;
          const pad = this.addPlatform('pad', x0, x0 + padW, COURT.floorY + COURT.rescuePadDrop, 22, -1);
          this.events.push({ type: 'pad', platform: pad.id, x: x0 + padW / 2, y: pad.y });
        }
        added = true;
        break;
      }
      if (!added) return;
    }
  }

  private resetForPoint(): void {
    const scorer = this.lastScorer;
    const conceder = (scorer === 0 ? 1 : 0) as 0 | 1;
    for (const p of this.players) if (p.active) this.placeAtHome(p, false);
    const b = this.ball;
    const c = this.players[conceder];
    b.dunk = false; b.perfect = false; b.shooter = -1; b.touchedSinceShot = true; b.regrab = [0, 0];
    if (c.active) {
      b.owner = conceder; b.state = 'held'; b.lastTouch = conceder;
      c.holdT = 0; c.stealImmune = 1.0;
    } else {
      b.owner = -1; b.state = 'frozen'; b.x = this.homeX(this.players[scorer === 0 ? 0 : 1].home); b.y = COURT.floorY - 200;
      b.vx = 0; b.vy = 0;
    }
    this.phase = 'ready';
    this.phaseT = MATCH.readyTime;
    this.events.push({ type: 'ready', ballTo: conceder });
  }

  private updateRules(dt: number): void {
    const b = this.ball;
    if (b.owner < 0 && b.state !== 'frozen') {
      if (b.y - BALL.radius > COURT.killY) this.ballOut();
      else if (this.phase === 'play' && b.looseT > BALL.looseResetTime) this.neutralBall('stale');
    }
  }

  private ballOut(): void {
    const b = this.ball;
    if (this.phase !== 'play') { this.neutralBall('out'); return; }
    // possession goes to whoever did NOT touch it last
    const to = (b.lastTouch === 0 ? 1 : 0) as 0 | 1;
    const p = this.players[to];
    this.events.push({ type: 'ballOut', to });
    if (p.active && !p.dead && !p.falling) {
      b.owner = to; b.state = 'held'; b.lastTouch = to; b.shooter = -1; p.holdT = 0; p.shotClock = SHOT.shotClock;
      p.stealImmune = DEFENSE.stealImmunity;
    } else {
      b.owner = -1; b.state = 'loose'; b.x = this.homeX(p.home); b.y = COURT.floorY - 240; b.vx = 0; b.vy = 0;
      b.looseT = 0; b.shooter = -1; b.regrab = [0, 0];
    }
  }

  /** Drop the ball above the intact surface closest to centre court. */
  neutralBall(reason: string): void {
    const b = this.ball;
    const mid = COURT.wallRight / 2;
    let best: Platform | undefined, bd = 1e9;
    for (const p of this.platforms) {
      if (!this.solid(p)) continue;
      const c = clamp(mid, p.x0 + 20, p.x1 - 20);
      const d = Math.abs(c - mid);
      if (d < bd) { bd = d; best = p; }
    }
    const x = best ? clamp(mid, best.x0 + 20, best.x1 - 20) : mid;
    b.owner = -1; b.state = 'loose'; b.x = x; b.y = 150; b.vx = 0; b.vy = 0; b.looseT = 0;
    b.shooter = -1; b.regrab = [0, 0]; b.lastTouch = -1;
    this.events.push({ type: 'ballReset', reason, x });
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}

// ---------------------------------------------------------------- helpers

export function approach(v: number, t: number, d: number): number {
  return v < t ? Math.min(t, v + d) : Math.max(t, v - d);
}
export function clamp(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }

/** Ballistic launch that peaks above both points and lands on (tx,ty). */
export function solveShot(sx: number, sy: number, tx: number, ty: number, g: number): { vx: number; vy: number } {
  const dx = tx - sx;
  const apexY = Math.max(SHOT.apexCeiling, Math.min(sy, ty) - (SHOT.apexMin + SHOT.apexPerDistance * Math.abs(dx)));
  const up = Math.sqrt((2 * (sy - apexY)) / g);
  const down = Math.sqrt((2 * (ty - apexY)) / g);
  return { vx: dx / (up + down), vy: -g * up };
}
