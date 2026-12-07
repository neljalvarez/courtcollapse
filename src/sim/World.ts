// Court Collapse match simulation.
//
// Pure TypeScript, no Phaser: it runs at a fixed timestep, is deterministic for
// a given input sequence and seed, and is exercised headlessly by tests/run.ts.
// The Phaser scene only feeds it inputs and draws what it reports.
//
// Physics values are never read from the base config directly: each round
// builds an effective RoundConfig (base + mode + active modifiers) and player
// stats are derived from it plus that player's temporary power-up effects.

import { COURT, DEFENSE, DUNK, GameMode, MATCH, MODES, MOVES, POWERUPS, SHOT, SIM, ULT } from '../config/gameplay';
import { HOOPS, HoopGeom } from '../config/courts';
import { ActiveRound, RoundConfig, RoundModifierManager } from './modifiers';

export type Side = 'left' | 'right';
export type PlatformKind = 'permanent' | 'tile' | 'pad';
export type PlatformState = 'intact' | 'collapsing' | 'gone' | 'repairing';

export interface Platform {
  id: number;
  kind: PlatformKind;
  x0: number; x1: number; y: number; h: number;
  state: PlatformState;
  /** time since collapse/repair started */
  t: number;
  /** tile index 0..9 (left to right), -1 for others */
  index: number;
  /** pending collapse delay */
  pending: number;
  /** true when the collapse was announced early (crumbling court) */
  warned: boolean;
}

export interface Input { left: boolean; right: boolean; jump: boolean; shoot: boolean; ult?: boolean; }
export const NO_INPUT: Input = { left: false, right: false, jump: false, shoot: false, ult: false };

export interface PlayerStats { shots: number; makes: number; perfects: number; dunks: number; blocks: number; steals: number; falls: number; ultimates: number; items: number; }

export type PowerKind = 'turbo' | 'spring' | 'magnet' | 'ghost' | 'repair' | 'freeze';
export type ItemKind = PowerKind | 'collapse';
export const POWER_KINDS: PowerKind[] = ['turbo', 'spring', 'magnet', 'ghost', 'repair', 'freeze'];

export interface Item { id: number; kind: ItemKind; x: number; y: number; age: number; life: number; }

export type ShotType = 'quick' | 'charged' | 'fade' | 'dunk';
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface UltState {
  player: 0 | 1;
  stage: 'combo' | 'launch' | 'fail';
  t: number;
  seq: Dir[];
  idx: number;
  mistakes: number;
  timeLeft: number;
  total: number;
  startX: number; startY: number;
  startPlatform: number;
  hangX: number; hangY: number;
  slammed: boolean;
  lastWrongT: number;
}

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
  jumpsLeft: number;
  /** seconds since the current jump started (-1 = not jumping) */
  jumpT: number;
  /** the current jump was a defensive jump (opponent has the ball / a shot is up) */
  defJump: boolean;
  blockRecover: number;
  prev: Input;
  dead: boolean;
  deadT: number;
  falling: boolean;
  charging: boolean;
  charge: number;
  chargeT: number;
  over: number;
  holdT: number;
  stealCd: number;
  stealActiveT: number;
  stealImmune: number;
  stumbleT: number;
  whiffT: number;
  landT: number;
  releaseT: number;
  lastShotType: ShotType;
  pumpCd: number;
  pumpT: number;
  crossCd: number;
  crossT: number;
  crossDir: number;
  tapDir: number;
  tapT: number;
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
  effects: Record<'turbo' | 'spring' | 'magnet' | 'ghost', number>;
  ultCharge: boolean;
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
  shotType: ShotType;
  touchedSinceShot: boolean;
  touchedRim: boolean;
  perfect: boolean;
  dunk: boolean;
  regrab: [number, number];
  looseT: number;
  spin: number;
  bounceCd: number;
}

export type Phase = 'ready' | 'play' | 'scored' | 'over' | 'ultimate';

export interface GameEvent { type: string; [k: string]: unknown; }

export interface WorldOptions {
  pointsToWin?: number;
  mode?: GameMode;
  /** players that are simulated; [true,false] = solo tutorial */
  active?: [boolean, boolean];
  seed?: number;
  /** longer combo timing for touch players */
  touchCombo?: [boolean, boolean];
}

const DIRS: Dir[] = ['up', 'right', 'down', 'left'];

export class World {
  platforms: Platform[] = [];
  players: [Player, Player];
  ball!: Ball;
  score: [number, number] = [0, 0];
  phase: Phase = 'ready';
  phaseT = 0;
  time = 0;
  roundTime = 0;
  round = 0;
  winner: -1 | 0 | 1 = -1;
  events: GameEvent[] = [];
  pointsToWin: number;
  mode: GameMode;
  mods: RoundModifierManager;
  cfg: RoundConfig;
  items: Item[] = [];
  ult: UltState | null = null;
  ballSlowT = 0;
  /** freeze ball handling in tutorial steps etc. */
  frozenRules = false;
  lastScorer: -1 | 0 | 1 = -1;
  private nextPlatformId = 0;
  private nextItemId = 0;
  private nextItemAt = 0;
  private collapseAt = -1;
  private lastCollapseSpawn = -999;
  private crumbleNext = 0;
  private crumbleCount = 0;
  private rngState: number;
  private touchCombo: [boolean, boolean];

  constructor(opts: WorldOptions = {}) {
    this.mode = opts.mode ?? 'classic';
    this.pointsToWin = opts.pointsToWin ?? MODES[this.mode].pointsToWin;
    this.rngState = (opts.seed ?? 12345) >>> 0 || 1;
    this.touchCombo = opts.touchCombo ?? [false, false];
    this.mods = new RoundModifierManager(this.mode, this.rngState ^ 0x9e3779b9);
    this.cfg = this.mods.build();
    const act = opts.active ?? [true, true];
    this.players = [this.makePlayer(0, act[0]), this.makePlayer(1, act[1])];
    this.reset();
  }

  rand(): number { this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0; return this.rngState / 4294967296; }
  private range(r: [number, number]): number { return r[0] + this.rand() * (r[1] - r[0]); }

  get modifier(): ActiveRound { return this.mods.current; }

  // ---------------------------------------------------------------- setup

  private makePlayer(idx: 0 | 1, active: boolean): Player {
    return {
      idx, active, home: idx === 0 ? 'left' : 'right', attack: idx === 0 ? 'right' : 'left',
      x: 0, y: 0, vx: 0, vy: 0, facing: idx === 0 ? 1 : -1, grounded: false, groundId: -1, lastGroundId: -1,
      coyote: 0, jumpBuf: 0, jumpCut: false, jumpsLeft: 1, jumpT: -1, defJump: false, blockRecover: 0,
      prev: { ...NO_INPUT }, dead: false, deadT: 0, falling: false,
      charging: false, charge: 0, chargeT: 0, over: 0, holdT: 0, stealCd: 0, stealActiveT: 0, stealImmune: 0,
      stumbleT: 0, whiffT: 0, landT: 0, releaseT: 0, lastShotType: 'charged', pumpCd: 0, pumpT: 0,
      crossCd: 0, crossT: 0, crossDir: 0, tapDir: 0, tapT: 9,
      dunkT: 0, dunking: false, dunkHoop: 'left',
      dunkStuffed: false, dunkReleased: false, shotClock: SHOT.shotClock, lastMeter: 0, lastPerfect: false,
      lastWindow: 0, meterFlashT: 0, airT: 0, respawnT: 0,
      effects: { turbo: 0, spring: 0, magnet: 0, ghost: 0 }, ultCharge: false,
      stats: { shots: 0, makes: 0, perfects: 0, dunks: 0, blocks: 0, steals: 0, falls: 0, ultimates: 0, items: 0 },
    };
  }

  /** Full match reset: court rebuilt, scores, effects, items and modifiers cleared. */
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
    this.items = [];
    this.ult = null;
    this.ballSlowT = 0;
    this.lastCollapseSpawn = -999;
    this.time = 0;
    this.round = 0;
    this.mods.reset();
    for (const p of this.players) {
      p.stats = { shots: 0, makes: 0, perfects: 0, dunks: 0, blocks: 0, steals: 0, falls: 0, ultimates: 0, items: 0 };
      p.ultCharge = false;
      p.effects = { turbo: 0, spring: 0, magnet: 0, ghost: 0 };
    }
    this.startRound(true);
    for (const p of this.players) this.placeAtHome(p, false);
    this.ball = {
      x: COURT.wallRight / 2, y: 190, vx: 0, vy: 0, owner: -1, state: 'frozen', lastTouch: -1, shooter: -1,
      shotPlatform: -1, shotT: 0, shotType: 'charged', touchedSinceShot: true, touchedRim: false, perfect: false, dunk: false,
      regrab: [0, 0], looseT: 0, spin: 0, bounceCd: 0,
    };
    this.phase = 'ready';
    this.phaseT = MATCH.readyTime + 0.4;
    this.events.push({ type: 'matchStart' });
  }

  /** Begin a new round: clear the last round's temporary state, choose and apply the next modifier. */
  private startRound(opening: boolean): void {
    this.round++;
    this.roundTime = 0;
    const r = this.mods.next(opening);
    this.cfg = this.mods.build();
    // temporary effects belong to a round
    for (const p of this.players) { p.effects = { turbo: 0, spring: 0, magnet: 0, ghost: 0 }; p.jumpsLeft = this.cfg.p.maxJumps; }
    this.items = this.items.filter((i) => i.kind === 'collapse');
    this.ballSlowT = 0;
    this.crumbleCount = 0;
    this.crumbleNext = this.cfg.crumbleEvery > 0 ? 2.5 : 0;
    this.nextItemAt = MODES[this.mode].powerUps ? this.range(POWERUPS.firstSpawn) : -1;
    this.collapseAt = -1;
    if (MODES[this.mode].ultimate && this.score[0] + this.score[1] >= ULT.minTotalPoints) {
      const cool = this.time - this.lastCollapseSpawn >= MODES[this.mode].ultCooldown;
      if (cool && !this.players.some((p) => p.ultCharge) && !this.items.some((i) => i.kind === 'collapse')) this.collapseAt = this.range(ULT.spawnDelay);
    }
    this.events.push({ type: 'round', round: this.round, id: r.head.id, name: r.head.name, parts: r.parts.map((m) => m.id), opening });
  }

  private addPlatform(kind: PlatformKind, x0: number, x1: number, y: number, h: number, index: number): Platform {
    const p: Platform = { id: this.nextPlatformId++, kind, x0, x1, y, h, state: 'intact', t: 0, index, pending: -1, warned: false };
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
    p.dead = false; p.falling = false; p.charging = false; p.charge = 0; p.chargeT = 0; p.over = 0;
    p.dunking = false; p.stumbleT = 0; p.whiffT = 0; p.stealActiveT = 0; p.releaseT = 0;
    p.jumpBuf = 0; p.coyote = 0; p.shotClock = this.cfg.possessionLimit; p.jumpsLeft = this.cfg.p.maxJumps;
    p.jumpT = -1; p.blockRecover = 0; p.pumpT = 0; p.crossT = 0;
  }

  /** Hoop geometry this frame (moving hoops shift the rim, board and scoring line together). */
  hoop(side: Side): HoopGeom {
    const h = HOOPS[side];
    if (this.cfg.hoopAmp <= 0) return h;
    const dy = this.hoopOffset(side);
    return { ...h, rimY: h.rimY + dy, boardTop: h.boardTop + dy, boardBottom: h.boardBottom + dy };
  }

  hoopOffset(side: Side): number {
    if (this.cfg.hoopAmp <= 0) return 0;
    return this.cfg.hoopAmp * Math.sin((this.roundTime / this.cfg.hoopPeriod) * Math.PI * 2 + (side === 'left' ? 0 : Math.PI));
  }

  platformAt(x: number, y: number): Platform | undefined {
    return this.platforms.find((pl) => this.solid(pl) && x >= pl.x0 && x <= pl.x1 && Math.abs(y - pl.y) < 2);
  }

  solid(pl: Platform): boolean { return pl.state === 'intact' || pl.state === 'collapsing'; }

  /** Movement stats for a player: round config x that player's power-ups. */
  stats(p: Player) {
    const c = this.cfg.p;
    const turbo = p.effects.turbo > 0, spring = p.effects.spring > 0;
    return {
      run: c.runSpeed * (turbo ? POWERUPS.turboSpeed : 1),
      accel: c.groundAccel * (turbo ? POWERUPS.turboAccel : 1) * c.traction,
      decel: c.groundDecel * (turbo ? POWERUPS.turboAccel : 1) * c.traction,
      airAccel: c.airAccel * (spring ? POWERUPS.springAir : 1),
      airDecel: c.airDecel,
      jumpVel: c.jumpVel * (spring ? POWERUPS.springJump : 1),
    };
  }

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

    if (this.phase === 'ultimate') {
      this.updateUltimate(inputs, dt);
      this.updatePlatforms(dt);
      return;
    }
    if (this.phase === 'play') this.roundTime += dt;

    const frozen = this.phase === 'ready' || this.phase === 'over';
    for (const p of this.players) {
      if (!p.active) continue;
      this.updatePlayer(p, frozen ? NO_INPUT : inputs[p.idx], dt);
      if ((this.phase as Phase) === 'ultimate') return;
    }
    this.pushPlayersApart();
    this.updateBall(dt);
    this.updatePlatforms(dt);
    if (this.phase === 'play') { this.updateItems(dt); this.updateCrumble(dt); }
    this.updateRules(dt);
  }

  // ---------------------------------------------------------------- players

  private updatePlayer(p: Player, inp: Input, dt: number): void {
    const prev = p.prev;
    p.prev = { ...inp };
    const dec = (v: number) => Math.max(0, v - dt);
    p.stealCd = dec(p.stealCd); p.stealImmune = dec(p.stealImmune); p.stumbleT = dec(p.stumbleT); p.whiffT = dec(p.whiffT);
    p.landT = dec(p.landT); p.releaseT = dec(p.releaseT); p.meterFlashT = dec(p.meterFlashT); p.respawnT = dec(p.respawnT);
    p.pumpCd = dec(p.pumpCd); p.pumpT = dec(p.pumpT); p.crossCd = dec(p.crossCd); p.crossT = dec(p.crossT);
    p.blockRecover = dec(p.blockRecover);
    p.tapT += dt;
    for (const k of Object.keys(p.effects) as (keyof Player['effects'])[]) {
      if (p.effects[k] > 0) { p.effects[k] = Math.max(0, p.effects[k] - dt); if (p.effects[k] === 0) this.events.push({ type: 'effectEnd', player: p.idx, kind: k }); }
    }

    if (p.dead) {
      p.deadT -= dt;
      if (p.deadT <= 0) {
        this.placeAtHome(p, true);
        p.respawnT = 0.45;
        this.events.push({ type: 'respawn', player: p.idx });
      }
      return;
    }

    const hasBall = this.ball.owner === p.idx;
    if (hasBall) p.holdT += dt; else p.holdT = 0;

    if (p.dunking) { this.updateDunk(p, dt); return; }

    const pressed = (k: keyof Input) => !!inp[k] && !prev[k];
    const released = (k: keyof Input) => !inp[k] && !!prev[k];
    const st = this.stats(p);
    const canPlay = this.phase === 'play' && !this.frozenRules;

    // ---- ultimate activation (needs the charge AND the basketball)
    if (pressed('ult') && canPlay && p.ultCharge && hasBall && !p.falling && !this.ult) {
      this.startUltimate(p);
      return;
    }

    // ---- horizontal
    let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (p.stumbleT > 0) dir = 0;
    // crossover: double-tap a direction while holding the ball
    for (const d of [-1, 1]) {
      if (pressed(d < 0 ? 'left' : 'right')) {
        if (hasBall && canPlay && p.tapDir === d && p.tapT < MOVES.crossDoubleTap && p.crossCd <= 0 && p.grounded && !p.charging) {
          p.crossT = MOVES.crossTime; p.crossCd = MOVES.crossCooldown; p.crossDir = d;
          p.stealImmune = Math.max(p.stealImmune, MOVES.crossStealImmunity);
          p.vx = d * st.run * MOVES.crossSpeedMult;
          p.facing = d as 1 | -1;
          this.events.push({ type: 'crossover', player: p.idx, dir: d });
        }
        p.tapDir = d; p.tapT = 0;
      }
    }
    let speed = st.run;
    if (hasBall) speed *= this.cfg.p.ballSpeedMult;
    if (p.whiffT > 0) speed *= 0.45;
    if (p.charging && p.grounded) speed *= SHOT.chargeMoveMult;
    if (p.blockRecover > 0) speed *= DEFENSE.blockRecoveryMoveMult;
    if (p.crossT > 0) { dir = p.crossDir; speed = st.run * MOVES.crossSpeedMult; }
    const target = dir * speed;
    const accel = p.grounded
      ? (dir !== 0 && Math.sign(target) === Math.sign(p.vx) ? st.accel : st.decel)
      : (dir !== 0 ? st.airAccel : st.airDecel);
    p.vx = approach(p.vx, target, accel * dt);
    if (dir !== 0 && !p.charging) p.facing = dir as 1 | -1;

    // ---- pump fake: jump pressed while charging on the ground cancels the shot instead
    let jumpPress = pressed('jump');
    if (jumpPress && p.charging && p.grounded) {
      jumpPress = false;
      if (p.pumpCd <= 0 && p.chargeT >= 0.05) {
        p.charging = false; p.charge = 0; p.chargeT = 0; p.over = 0;
        p.pumpCd = MOVES.pumpFakeCooldown; p.pumpT = MOVES.pumpFakeTime;
        this.events.push({ type: 'pumpFake', player: p.idx, x: p.x, y: p.y });
      }
    }

    // ---- jump (buffer + coyote + variable height + extra air jumps)
    if (jumpPress) p.jumpBuf = this.cfg.p.jumpBuffer; else p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    if (p.grounded) { p.coyote = this.cfg.p.coyoteTime; p.jumpsLeft = this.cfg.p.maxJumps; } else p.coyote = Math.max(0, p.coyote - dt);
    const op = this.players[1 - p.idx];
    const defensive = !hasBall && (this.ball.owner === op.idx || (this.ball.state === 'flight' && this.ball.shooter === op.idx));
    if (p.jumpBuf > 0 && p.stumbleT <= 0 && p.blockRecover <= 0 && !(p.charging && p.grounded)) {
      if (p.coyote > 0) {
        p.vy = -st.jumpVel;
        p.grounded = false; p.coyote = 0; p.jumpBuf = 0; p.jumpCut = false; p.airT = 0;
        p.jumpsLeft = this.cfg.p.maxJumps - 1; p.jumpT = 0; p.defJump = defensive;
        this.events.push({ type: 'jump', player: p.idx });
      } else if (p.jumpsLeft > 0 && !p.grounded && pressed('jump')) {
        p.vy = -st.jumpVel * this.cfg.p.doubleJumpMult;
        p.jumpBuf = 0; p.jumpCut = false; p.jumpsLeft--; p.jumpT = 0; p.defJump = defensive;
        this.events.push({ type: 'doubleJump', player: p.idx, x: p.x, y: p.y });
      }
    }
    if (p.jumpT >= 0) p.jumpT += dt;
    if (!inp.jump && p.vy < 0 && !p.jumpCut && !p.grounded) {
      p.vy *= this.cfg.p.jumpCutMult; p.jumpCut = true;
    }

    // ---- shoot / dunk / steal
    if (hasBall && canPlay) {
      if (pressed('shoot') && !p.grounded && this.inDunkZone(p)) {
        this.startDunk(p);
        return;
      }
      if (inp.shoot && !p.charging && p.holdT >= SHOT.minHoldBeforeShot && p.stumbleT <= 0 && p.pumpT <= 0) {
        p.charging = true; p.charge = 0; p.chargeT = 0; p.over = 0;
        this.events.push({ type: 'charge', player: p.idx });
      }
      if (p.charging) {
        const h = this.hoop(p.attack);
        p.facing = h.cx > p.x ? 1 : -1;
        p.chargeT += dt;
        p.charge = Math.min(1, p.charge + dt / SHOT.chargeTime);
        if (p.charge >= 1) p.over += dt;
        if (released('shoot') || !inp.shoot || p.over >= SHOT.overchargeTime) {
          const away = (inp.left && h.cx > p.x) || (inp.right && h.cx < p.x);
          const type: ShotType = p.chargeT < SHOT.quickTapTime ? 'quick' : away ? 'fade' : 'charged';
          this.releaseShot(p, type);
        }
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
    const g = this.cfg.p.gravity * (p.vy > 0 ? this.cfg.p.fallGravityMult : 1);
    p.vy = Math.min(this.cfg.p.maxFall, p.vy + g * dt);
    const wasGrounded = p.grounded;
    const impactVy = p.vy;
    this.movePlayer(p, dt);
    if (!p.grounded) p.airT += dt;
    if (p.grounded && !wasGrounded) {
      p.airT = 0;
      if (p.defJump && p.jumpT >= 0) p.blockRecover = DEFENSE.blockRecovery;
      p.jumpT = -1; p.defJump = false;
      if (impactVy > 300) {
        p.landT = impactVy > this.cfg.p.landHardSpeed ? 0.14 : 0.07;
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
    if (p.y - this.cfg.p.height > COURT.killY) {
      p.dead = true; p.deadT = this.cfg.p.respawnDelay; p.falling = false;
      p.stats.falls++;
      this.events.push({ type: 'fall', player: p.idx });
    }
  }

  private movePlayer(p: Player, dt: number): void {
    const hw = this.cfg.p.width / 2, H = this.cfg.p.height;
    p.x += p.vx * dt;
    p.x = clamp(p.x, COURT.playerWallLeft + hw, COURT.playerWallRight - hw);
    for (const pl of this.platforms) {
      if (!this.solid(pl)) continue;
      if (p.y > pl.y + 0.5 && p.y - H < pl.y + pl.h && p.x + hw > pl.x0 && p.x - hw < pl.x1) {
        if (p.x < (pl.x0 + pl.x1) / 2) p.x = pl.x0 - hw; else p.x = pl.x1 + hw;
        p.vx = 0;
      }
    }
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
      const under = this.platforms.find((pl) => this.solid(pl) && Math.abs(pl.y - p.y) < 1 && p.x >= pl.x0 && p.x <= pl.x1);
      p.lastGroundId = (under ?? this.platforms.find((pl) => pl.id === p.groundId))!.id;
      p.groundId = p.lastGroundId;
    }
  }

  private pushPlayersApart(): void {
    const [a, b] = this.players;
    if (!a.active || !b.active || a.dead || b.dead || a.dunking || b.dunking) return;
    if (a.effects.ghost > 0 || b.effects.ghost > 0) return; // ghost step: no body contact
    const W = this.cfg.p.width, H = this.cfg.p.height;
    const dx = b.x - a.x;
    const ov = W - Math.abs(dx);
    const vOv = Math.min(a.y, b.y) - Math.max(a.y - H, b.y - H);
    if (ov > 0 && vOv > 30) {
      const s = dx === 0 ? (a.idx === 0 ? -1 : 1) : Math.sign(dx);
      const push = ov * this.cfg.p.pushStrength;
      a.x -= s * push; b.x += s * push;
      const hw = W / 2;
      a.x = clamp(a.x, COURT.playerWallLeft + hw, COURT.playerWallRight - hw); b.x = clamp(b.x, COURT.playerWallLeft + hw, COURT.playerWallRight - hw);
    }
  }

  inDunkZone(p: Player): boolean {
    const h = this.hoop(p.attack);
    const courtSide = -h.boardDir;
    const dx = (p.x - h.cx) * courtSide;
    const head = p.y - this.cfg.p.height;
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
    const hy = h.rimY + this.cfg.p.height - 34;
    const k = Math.min(1, dt * 22);
    p.x += (hx - p.x) * k; p.y += (hy - p.y) * k;
    p.facing = (h.cx > p.x ? 1 : -1) as 1 | -1;
    if (!p.dunkReleased && p.dunkT >= DUNK.releaseAt) {
      p.dunkReleased = true;
      const def = this.players[1 - p.idx];
      const b = this.ball;
      if (def.active && !def.dead && !def.grounded && this.blockActive(def) && this.handsNear(def, h.cx, h.rimY - 10, 30)) {
        p.dunkStuffed = true;
        b.owner = -1; b.state = 'loose'; b.lastTouch = def.idx; b.shooter = p.idx;
        b.x = h.cx + courtSide * 30; b.y = h.rimY - 30; b.vx = courtSide * 420; b.vy = -160;
        b.touchedSinceShot = true; b.regrab = [0.25, 0.25]; b.looseT = 0;
        def.stats.blocks++;
        this.events.push({ type: 'block', player: def.idx, stuff: true, x: b.x, y: b.y });
      } else {
        b.owner = -1; b.state = 'flight'; b.shooter = p.idx; b.lastTouch = p.idx; b.dunk = true; b.perfect = false; b.shotType = 'dunk';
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

  /** Hands only block during a short window early in a jump - no permanent wall of hands. */
  blockActive(p: Player): boolean {
    return !p.grounded && p.jumpT >= DEFENSE.blockActiveFrom && p.jumpT <= DEFENSE.blockActiveTo;
  }

  private handsNear(p: Player, x: number, y: number, r: number): boolean {
    const hx = p.x + p.facing * DEFENSE.handBoxForward;
    const bx0 = hx - DEFENSE.handBoxHalfW, bx1 = hx + DEFENSE.handBoxHalfW;
    const by0 = p.y - DEFENSE.handBoxTop, by1 = p.y - DEFENSE.handBoxBottom;
    const cx = clamp(x, bx0, bx1), cy = clamp(y, by0, by1);
    return (cx - x) ** 2 + (cy - y) ** 2 < r * r;
  }

  shotWindow(p: Player, type: ShotType = 'charged'): number {
    const h = this.hoop(p.attack);
    const dist = Math.abs(h.cx - p.x);
    const t = clamp(dist / SHOT.farDistance, 0, 1);
    let half = SHOT.sweetHalfNear + (SHOT.sweetHalfFar - SHOT.sweetHalfNear) * t;
    if (Math.abs(p.vx) > 60) half *= SHOT.movingWindowMult;
    if (!p.grounded) half *= SHOT.airborneWindowMult;
    if (this.isContested(p)) half *= SHOT.contestedWindowMult;
    if (type === 'fade') half *= SHOT.fadeWindowMult;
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

  private releaseShot(p: Player, type: ShotType): void {
    const b = this.ball;
    const h = this.hoop(p.attack);
    const half = this.shotWindow(p, type);
    p.lastWindow = type === 'quick' ? 0 : half;
    const meter = p.charge + p.over / SHOT.overchargeTime * 0.15;
    p.lastMeter = meter;
    let mult = 1, perfect = false;
    const dist = Math.abs(h.cx - p.x);
    if (type === 'quick') {
      // no meter: dead-on up close, progressively short at range
      mult = 1 - Math.max(0, dist - SHOT.quickPerfectRange) * SHOT.quickFalloffPerPx;
      if (this.isContested(p)) mult -= 0.025;
    } else {
      const e = meter - SHOT.sweetCenter;
      perfect = Math.abs(e) <= half;
      if (!perfect) mult += (Math.abs(e) - half) * Math.sign(e) * SHOT.powerErrorPerUnit;
    }
    p.lastPerfect = perfect;
    p.meterFlashT = 0.5;
    let sx = p.x + p.facing * 12;
    const sy = p.y - this.cfg.p.height - (type === 'quick' ? -6 : 10);
    // Under the rim: release from just in front of it so the ball can't clip the rim from below.
    const courtSide = -h.boardDir;
    const minFront = this.cfg.b.radius + 24;
    if (sy > h.rimY && (sx - h.xFront) * courtSide < minFront) sx = h.xFront + courtSide * minFront;
    const tx = h.cx + h.boardDir * 3;
    const ty = h.rimY;
    const arc = type === 'quick' && dist > 140 ? { min: SHOT.apexMin * SHOT.quickApexMult, per: SHOT.apexPerDistance * 0.5 }
      : type === 'fade' ? { min: SHOT.fadeApexMin, per: SHOT.fadeApexPerDistance } : { min: SHOT.apexMin, per: SHOT.apexPerDistance };
    // a bigger ball needs a steeper entry to clear the rim
    const big = Math.max(0, this.cfg.b.radius - 14);
    arc.min += big * 7; arc.per += big * 0.012;
    const v = solveShot(sx, sy, tx, ty, this.cfg.b.gravity, arc.min, arc.per);
    // moving shots: the ball inherits the shooter's run speed; a good release compensates for it
    const carry = p.vx * SHOT.momentumCarry;
    let vx = v.vx * mult, vy = v.vy * mult;
    vx += perfect ? 0 : carry;
    b.owner = -1; b.state = 'flight'; b.x = sx; b.y = sy; b.vx = vx; b.vy = vy;
    b.shooter = p.idx; b.lastTouch = p.idx; b.shotT = 0; b.touchedSinceShot = false; b.touchedRim = false;
    b.perfect = perfect; b.dunk = false; b.spin = -p.facing * 12; b.shotType = type;
    b.regrab = [0, 0]; b.regrab[p.idx] = this.cfg.b.shooterRegrabDelay; b.looseT = 0;
    b.shotPlatform = p.grounded ? p.groundId : p.lastGroundId;
    p.charging = false; p.charge = 0; p.chargeT = 0; p.over = 0; p.releaseT = type === 'quick' ? 0.22 : 0.3;
    p.lastShotType = type;
    p.shotClock = this.cfg.possessionLimit;
    if (type === 'fade' && p.grounded) { p.vx = -Math.sign(h.cx - p.x) * SHOT.fadeKickback; }
    p.stats.shots++;
    if (perfect) p.stats.perfects++;
    this.events.push({ type: 'shot', player: p.idx, shot: type, perfect, meter, half, contested: this.isContested(p), x: sx, y: sy });
  }

  private trySteal(p: Player): boolean {
    const o = this.players[1 - p.idx];
    if (this.ball.owner !== o.idx || o.dead || o.dunking || o.stealImmune > 0) return false;
    if (o.charging && o.charge > 0.25) return false;
    const dx = o.x - p.x;
    if (Math.abs(dx) > DEFENSE.stealReachX || Math.abs(o.y - p.y) > DEFENSE.stealReachY) return false;
    if (Math.abs(dx) > 12 && Math.sign(dx) !== p.facing) return false;
    this.ball.owner = p.idx; this.ball.lastTouch = p.idx; this.ball.state = 'held';
    o.stumbleT = this.cfg.p.stumbleTime; o.charging = false; o.charge = 0; o.shotClock = this.cfg.possessionLimit;
    p.stealImmune = DEFENSE.stealImmunity; p.shotClock = this.cfg.possessionLimit; p.holdT = 0;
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
    this.ballSlowT = Math.max(0, this.ballSlowT - dt);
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
    // freeze ball power-up slows a loose ball (never a shot in flight)
    const bdt = this.ballSlowT > 0 && b.state === 'loose' ? dt * POWERUPS.freezeScale : dt;
    b.shotT += dt;
    b.looseT += dt;
    this.magnetPull(dt);
    const n = SIM.ballSubsteps;
    const h = bdt / n;
    for (let i = 0; i < n; i++) this.ballSubstep(h);
    b.spin *= Math.pow(0.6, dt);
    if (b.state !== 'scored') this.ballPlayerInteractions();
  }

  private magnetPull(dt: number): void {
    const b = this.ball;
    if (b.state !== 'loose') return;
    for (const p of this.players) {
      if (!p.active || p.dead || p.effects.magnet <= 0 || b.regrab[p.idx] > 0) continue;
      const tx = p.x, ty = p.y - 60;
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
      if (d < POWERUPS.magnetRange && d > 1) {
        b.vx += (dx / d) * POWERUPS.magnetPull * dt;
        b.vy += (dy / d) * POWERUPS.magnetPull * dt;
      }
    }
  }

  private ballSubstep(dt: number): void {
    const b = this.ball, B = this.cfg.b, r = B.radius;
    b.vy += B.gravity * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > B.maxSpeed) { b.vx *= B.maxSpeed / sp; b.vy *= B.maxSpeed / sp; }
    const py = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt;

    if (b.x < COURT.wallLeft + r) { b.x = COURT.wallLeft + r; b.vx = Math.abs(b.vx) * B.restitutionWall; this.touch('wall', 0); }
    if (b.x > COURT.wallRight - r) { b.x = COURT.wallRight - r; b.vx = -Math.abs(b.vx) * B.restitutionWall; this.touch('wall', 0); }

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
        b.vx -= (1 + B.restitutionFloor) * vn * nx;
        b.vy -= (1 + B.restitutionFloor) * vn * ny;
        if (ny < -0.7) {
          if (imp < 90) b.vy = 0;
          b.vx *= Math.pow(B.rollFriction, dt * 4) * (imp > 90 ? 0.94 : 1);
        }
        this.touch('floor', imp);
      } else if (ny < -0.7) {
        b.vx *= Math.pow(B.rollFriction, dt);
      }
    }

    for (const side of ['left', 'right'] as Side[]) {
      const hp = this.hoop(side);
      for (const rx of [hp.xBack, hp.xFront]) this.collidePoint(rx, hp.rimY, 3, B.restitutionRim, 'rim');
      const bx0 = hp.boardX - 4, bx1 = hp.boardX + 4;
      const cx = clamp(b.x, bx0, bx1), cy = clamp(b.y, hp.boardTop, hp.boardBottom);
      const dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 0.001;
        const nx = d2 > 1e-6 ? dx / d : -hp.boardDir, ny = d2 > 1e-6 ? dy / d : 0;
        b.x += nx * (r - d); b.y += ny * (r - d);
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + B.restitutionBoard) * vn * nx; b.vy -= (1 + B.restitutionBoard) * vn * ny;
          this.touch('board', -vn);
        }
      }
      // score: the ball centre crosses the rim plane DOWNWARD between the rim ends
      const lo = Math.min(hp.xBack, hp.xFront) + 3, hi = Math.max(hp.xBack, hp.xFront) - 3;
      if (this.phase === 'play' && b.state !== 'scored' && b.vy > 0 && py < hp.rimY && b.y >= hp.rimY && b.x > lo && b.x < hi) {
        this.onScore(side, 1);
      }
    }
  }

  private collidePoint(px: number, py: number, pr: number, e: number, kind: string): void {
    const b = this.ball;
    const R = this.cfg.b.radius + pr;
    const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, ny = dy / d;
    b.x = px + nx * R; b.y = py + ny * R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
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
      b.regrab = [Math.min(b.regrab[0], this.cfg.b.anyRegrabDelay), Math.min(b.regrab[1], this.cfg.b.anyRegrabDelay)];
    }
    if (impact > 70 && b.bounceCd <= 0) {
      b.bounceCd = 0.06;
      this.events.push({ type: kind, impact, x: b.x, y: b.y });
    }
  }

  private ballPlayerInteractions(): void {
    const b = this.ball;
    if (this.phase !== 'play' || this.frozenRules) return;
    // blocks: only active, well-timed hands that face the shot
    if (b.state === 'flight' && b.shooter >= 0 && !b.dunk) {
      const d = this.players[1 - b.shooter];
      const shooter = this.players[b.shooter as 0 | 1];
      const rising = b.vy < 0 || b.shotT < DEFENSE.blockWindow;
      const facing = Math.abs(shooter.x - d.x) < 16 || Math.sign(shooter.x - d.x) === d.facing;
      if (d.active && !d.dead && rising && facing && this.blockActive(d) && this.handsNear(d, b.x, b.y, this.cfg.b.radius)) {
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
    // pickups (a shot in flight can't be caught by the defender: no body blocks, no goaltending)
    let best: Player | null = null, bestD = 1e9;
    for (const p of this.players) {
      if (!p.active || p.dead || p.falling || p.dunking || b.regrab[p.idx] > 0 || p.stumbleT > 0.2) continue;
      if (b.state === 'flight') continue;
      const reach = 6 + (p.effects.magnet > 0 ? POWERUPS.magnetReach : 0);
      const top = p.y - this.cfg.p.height - 14;
      const cx = clamp(b.x, p.x - this.cfg.p.width / 2 - 8, p.x + this.cfg.p.width / 2 + 8);
      const cy = clamp(b.y, top, p.y);
      const d = Math.hypot(b.x - cx, b.y - cy);
      if (d < this.cfg.b.radius + reach && d < bestD) { best = p; bestD = d; }
    }
    if (best) {
      b.owner = best.idx; b.state = 'held'; b.lastTouch = best.idx; b.looseT = 0;
      best.shotClock = this.cfg.possessionLimit; best.holdT = 0; best.stealImmune = DEFENSE.stealImmunity;
      this.events.push({ type: 'pickup', player: best.idx, rebound: b.shooter >= 0, x: b.x, y: b.y });
      b.shooter = -1;
    }
  }

  private shotClockViolation(o: Player): void {
    const other = this.players[1 - o.idx];
    o.charging = false; o.charge = 0; o.shotClock = this.cfg.possessionLimit;
    this.events.push({ type: 'shotClock', player: o.idx, potato: this.cfg.possessionTurnover === 'loose' });
    if (this.cfg.possessionTurnover === 'opponent' && other.active && !other.dead) {
      this.ball.owner = other.idx; this.ball.lastTouch = other.idx;
      other.shotClock = this.cfg.possessionLimit; other.holdT = 0;
    } else {
      // hot potato: the ball pops loose upward
      this.dropBall(o, 0.6);
      this.ball.vy = -520; this.ball.vx = -o.facing * 120;
    }
  }

  // ---------------------------------------------------------------- items (power-ups + Collapse Ball)

  private updateItems(dt: number): void {
    for (const it of this.items) it.age += dt;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.age >= it.life) { this.items.splice(i, 1); this.events.push({ type: 'itemExpire', kind: it.kind, x: it.x, y: it.y }); continue; }
      for (const p of this.players) {
        if (!p.active || p.dead || p.falling) continue;
        if (it.kind === 'collapse' && p.ultCharge) continue; // no stockpiling
        const r = it.kind === 'collapse' ? ULT.radius : POWERUPS.radius;
        const cx = clamp(it.x, p.x - this.cfg.p.width / 2, p.x + this.cfg.p.width / 2);
        const cy = clamp(it.y, p.y - this.cfg.p.height - 10, p.y);
        if (Math.hypot(it.x - cx, it.y - cy) < r) { this.collect(p, it); this.items.splice(i, 1); break; }
      }
    }
    // ordinary power-up spawning: one at a time
    if (this.nextItemAt >= 0 && this.roundTime >= this.nextItemAt) {
      if (!this.items.some((i) => i.kind !== 'collapse')) this.spawnPowerUp();
      this.nextItemAt = this.roundTime + this.range(MODES[this.mode].powerUpEvery);
    }
    if (this.collapseAt >= 0 && this.roundTime >= this.collapseAt) {
      this.collapseAt = -1;
      if (!this.players.some((p) => p.ultCharge) && !this.items.some((i) => i.kind === 'collapse')) this.spawnCollapseBall();
    }
    // repairs in progress
    for (const pl of this.platforms) {
      if (pl.state !== 'repairing') continue;
      pl.t += dt;
      if (pl.t >= POWERUPS.repairTime) {
        pl.state = 'intact'; pl.t = 0; pl.pending = -1; pl.warned = false;
        // stepping pads under a restored tile are no longer needed
        this.platforms = this.platforms.filter((q) => !(q.kind === 'pad' && q.x1 > pl.x0 && q.x0 < pl.x1));
        this.events.push({ type: 'repaired', platform: pl.id, x0: pl.x0, x1: pl.x1, y: pl.y });
      }
    }
  }

  /** Candidate spawn points: above solid surfaces, away from players, inside the arena. */
  private spawnPoints(lift: number): { x: number; y: number }[] {
    const pts: { x: number; y: number }[] = [];
    for (const pl of this.platforms) {
      if (pl.state !== 'intact' || pl.pending >= 0) continue;
      const w = pl.x1 - pl.x0;
      const xs = pl.kind === 'permanent' ? [pl.x0 + w * 0.6 * (pl.x0 < 640 ? 1 : 0) + w * 0.4 * (pl.x0 < 640 ? 0 : 1)] : [(pl.x0 + pl.x1) / 2];
      for (const x of xs) {
        if (x < COURT.playerWallLeft + 40 || x > COURT.playerWallRight - 40) continue;
        if (this.players.some((p) => p.active && Math.abs(p.x - x) < POWERUPS.minPlayerDistance)) continue;
        pts.push({ x, y: pl.y - lift });
      }
    }
    return pts;
  }

  private spawnPowerUp(): void {
    const pts = this.spawnPoints(POWERUPS.floatHeight).filter((p) => p.x > 180 && p.x < 1100);
    if (!pts.length) return;
    const pt = pts[Math.floor(this.rand() * pts.length)];
    const gone = this.platforms.some((p) => p.kind === 'tile' && p.state === 'gone');
    const pool = POWER_KINDS.filter((k) => k !== 'repair' || gone);
    const kind = pool[Math.floor(this.rand() * pool.length)];
    const it: Item = { id: this.nextItemId++, kind, x: pt.x, y: pt.y, age: 0, life: POWERUPS.life };
    this.items.push(it);
    this.events.push({ type: 'itemSpawn', kind, x: it.x, y: it.y });
  }

  /** Fair spot: the reachable surface closest to the midpoint between the players. */
  private spawnCollapseBall(): void {
    const pts = this.spawnPoints(ULT.floatHeight);
    if (!pts.length) return;
    const a = this.players[0], b = this.players[1];
    const mid = (a.x + b.x) / 2;
    pts.sort((p, q) => Math.abs(p.x - mid) - Math.abs(q.x - mid));
    const pt = pts[0];
    this.items.push({ id: this.nextItemId++, kind: 'collapse', x: pt.x, y: pt.y, age: 0, life: ULT.life });
    this.lastCollapseSpawn = this.time;
    this.events.push({ type: 'itemSpawn', kind: 'collapse', x: pt.x, y: pt.y });
  }

  private collect(p: Player, it: Item): void {
    p.stats.items++;
    switch (it.kind) {
      case 'collapse': p.ultCharge = true; break;
      case 'turbo': case 'spring': case 'magnet': case 'ghost':
        p.effects[it.kind] = POWERUPS.durations[it.kind]; break;
      case 'freeze': this.ballSlowT = POWERUPS.durations.freeze; break;
      case 'repair': this.startRepair(p); break;
    }
    this.events.push({ type: 'itemCollect', player: p.idx, kind: it.kind, x: it.x, y: it.y });
  }

  /** Repair kit: rebuild the destroyed tile closest to the collector (predictable rule). */
  private startRepair(p: Player): void {
    let best: Platform | undefined, bd = 1e9;
    for (const pl of this.platforms) {
      if (pl.kind !== 'tile' || pl.state !== 'gone') continue;
      const d = Math.abs((pl.x0 + pl.x1) / 2 - p.x);
      if (d < bd) { bd = d; best = pl; }
    }
    if (!best) return;
    best.state = 'repairing'; best.t = 0;
    this.events.push({ type: 'repairStart', platform: best.id, x0: best.x0, x1: best.x1, y: best.y });
  }

  // ---------------------------------------------------------------- crumbling court

  private updateCrumble(dt: number): void {
    void dt;
    if (this.cfg.crumbleEvery <= 0 || this.crumbleCount >= this.cfg.crumbleMax) return;
    if (this.roundTime < this.crumbleNext) return;
    this.crumbleNext = this.roundTime + this.cfg.crumbleEvery;
    const intact = this.platforms.filter((p) => p.kind === 'tile' && p.state === 'intact' && p.pending < 0);
    if (intact.length <= 4) return; // keep a playable court
    const pick = intact[Math.floor(this.rand() * intact.length)];
    pick.pending = 1.4; pick.warned = true;
    this.crumbleCount++;
    this.events.push({ type: 'crumbleWarn', platform: pick.id, x: (pick.x0 + pick.x1) / 2, y: pick.y });
  }

  // ---------------------------------------------------------------- ultimate (Collapse Ball)

  private startUltimate(p: Player): void {
    p.ultCharge = false;
    p.charging = false; p.charge = 0; p.vx = 0;
    const len = ULT.comboLength[0] + Math.floor(this.rand() * (ULT.comboLength[1] - ULT.comboLength[0] + 1));
    const seq: Dir[] = [];
    for (let i = 0; i < len; i++) {
      let d: Dir;
      do { d = DIRS[Math.floor(this.rand() * 4)]; } while (seq.length && d === seq[seq.length - 1]);
      seq.push(d);
    }
    const total = (ULT.comboBase + ULT.comboPerInput * len) * (this.touchCombo[p.idx] ? ULT.touchComboMult : 1);
    const h = this.hoop(p.attack);
    const courtSide = -h.boardDir;
    this.ult = {
      player: p.idx, stage: 'combo', t: 0, seq, idx: 0, mistakes: 0, timeLeft: total, total,
      startX: p.x, startY: p.y, startPlatform: p.grounded ? p.groundId : p.lastGroundId,
      hangX: h.xFront + courtSide * 14, hangY: h.rimY + this.cfg.p.height - 34, slammed: false, lastWrongT: -1,
    };
    this.phase = 'ultimate';
    for (const q of this.players) { q.prev = { ...NO_INPUT, ...q.prev }; }
    this.events.push({ type: 'ultStart', player: p.idx, seq: [...seq], total });
  }

  private updateUltimate(inputs: [Input, Input], dt: number): void {
    const u = this.ult!;
    const p = this.players[u.player];
    const inp = inputs[u.player], prev = p.prev;
    p.prev = { ...inp };
    u.t += dt;
    const b = this.ball;
    if (u.stage === 'combo') {
      u.timeLeft -= dt;
      const pressedDir: Dir | null = inp.jump && !prev.jump ? 'up' : inp.shoot && !prev.shoot ? 'down'
        : inp.left && !prev.left ? 'left' : inp.right && !prev.right ? 'right' : null;
      if (pressedDir) {
        if (pressedDir === u.seq[u.idx]) {
          u.idx++;
          this.events.push({ type: 'comboHit', player: u.player, idx: u.idx, of: u.seq.length });
        } else {
          u.mistakes++; u.timeLeft -= ULT.mistakePenalty; u.lastWrongT = u.t;
          this.events.push({ type: 'comboMiss', player: u.player, mistakes: u.mistakes });
        }
      }
      if (u.idx >= u.seq.length) { u.stage = 'launch'; u.t = 0; this.events.push({ type: 'ultLaunch', player: u.player, success: true }); }
      else if (u.mistakes > ULT.mistakesAllowed || u.timeLeft <= 0) { u.stage = 'fail'; u.t = 0; this.events.push({ type: 'ultLaunch', player: u.player, success: false }); }
      return;
    }
    // scripted flight toward the rim: an arc, never a teleport
    const dur = u.stage === 'launch' ? ULT.launchTime : ULT.failTime;
    const k = Math.min(1, u.t / (u.stage === 'launch' ? ULT.slamAt : ULT.failTime * 0.7));
    const e = k * k * (3 - 2 * k);
    const h = this.hoop(p.attack);
    const courtSide = -h.boardDir;
    const tx = u.stage === 'launch' ? u.hangX : h.xFront + courtSide * 46;
    const ty = u.stage === 'launch' ? u.hangY : h.rimY + this.cfg.p.height - 10;
    const arcH = 170 + Math.abs(tx - u.startX) * 0.12;
    p.x = u.startX + (tx - u.startX) * e;
    p.y = u.startY + (ty - u.startY) * e - Math.sin(Math.PI * e) * arcH;
    p.facing = (h.cx > u.startX ? 1 : -1) as 1 | -1;
    p.vx = 0; p.vy = 0; p.grounded = false;
    if (u.stage === 'launch' && !u.slammed && u.t >= ULT.slamAt) {
      u.slammed = true;
      b.owner = -1; b.state = 'scored'; b.x = h.cx; b.y = h.rimY + 10; b.vx = 0; b.vy = 700;
      b.shooter = u.player; b.dunk = true; b.shotType = 'dunk'; b.touchedRim = false;
      b.shotPlatform = u.startPlatform;
      p.stats.ultimates++;
      this.events.push({ type: 'ultSlam', player: u.player, x: h.cx, y: h.rimY });
      this.finishUltimate();
      this.onScore(p.attack, ULT.points, true);
      return;
    }
    if (u.stage === 'fail' && u.t >= ULT.failTime * 0.7 && b.owner === u.player) {
      // clank off the front rim
      b.owner = -1; b.state = 'loose'; b.x = h.xFront + courtSide * 20; b.y = h.rimY - 20;
      b.vx = courtSide * 300; b.vy = -380; b.lastTouch = u.player; b.shooter = -1; b.looseT = 0;
      b.regrab = [0.35, 0.35]; b.touchedSinceShot = true;
      this.events.push({ type: 'ultFail', player: u.player, x: b.x, y: b.y });
    }
    if (u.t >= dur) {
      this.finishUltimate();
      p.vy = 150; p.stumbleT = u.stage === 'fail' ? 0.4 : 0;
      this.phase = 'play';
      this.events.push({ type: 'ultEnd', player: u.player });
    }
  }

  private finishUltimate(): void {
    const u = this.ult!;
    const p = this.players[u.player];
    p.vx = 0; p.vy = 120; p.grounded = false; p.jumpT = -1;
    this.ult = null;
  }

  // ---------------------------------------------------------------- scoring + destruction

  private onScore(side: Side, points: number, ultimate = false): void {
    const b = this.ball;
    const team: 0 | 1 = side === 'right' ? 0 : 1; // P1 (idx 0) attacks the right hoop
    this.score[team] += points;
    this.lastScorer = team;
    const legit = b.shooter === team;
    const swish = !b.touchedRim && !b.dunk;
    const p = this.players[team];
    p.stats.makes++;
    if (b.dunk && !ultimate) p.stats.dunks++;
    let target: Platform | undefined;
    if (legit) target = this.destructionTarget(b.shotPlatform, side, ultimate);
    if (target) target.pending = MATCH.collapseDelay;
    b.state = 'scored';
    const final = this.score[team] >= this.pointsToWin;
    if (final) this.winner = team;
    this.phase = 'scored';
    this.phaseT = MATCH.scoreFreeze + (final ? 0.6 : 0) + (ultimate ? 0.25 : 0);
    for (const pl of this.players) { pl.charging = false; pl.charge = 0; }
    this.events.push({
      type: 'score', player: team, side, points, ultimate, perfect: b.perfect && !b.dunk, swish, dunk: b.dunk,
      shot: b.shotType, platform: target?.id ?? -1, final, score: [...this.score],
    });
  }

  /** Which tile breaks for a basket released from `platformId`. */
  destructionTarget(platformId: number, side: Side, ultimate = false): Platform | undefined {
    const pl = this.platforms.find((q) => q.id === platformId);
    if (pl && pl.kind === 'tile' && pl.state === 'intact' && pl.pending < 0) return pl;
    if (!ultimate && (!COURT.permanentShotBreaksNearest || (pl && pl.kind === 'tile'))) return undefined;
    // ultimates always break one eligible tile: the nearest intact one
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
          pl.state = 'gone'; pl.warned = false;
          broke = true;
          this.events.push({ type: 'collapse', platform: pl.id, x0: pl.x0, x1: pl.x1, y: pl.y });
        }
      }
    }
    if (broke) this.ensureCrossable();
  }

  /** Largest gap a player can reliably jump with base physics. */
  maxJumpGap(): number { return 245; }

  /** Insert stepping pads wherever the gap between two standing surfaces is too wide to jump. */
  private ensureCrossable(): void {
    const maxGap = this.maxJumpGap(), padW = COURT.rescuePadWidth;
    for (let guard = 0; guard < 6; guard++) {
      const surf = this.platforms.filter((p) => this.solid(p) || p.state === 'repairing').sort((a, b) => a.x0 - b.x0);
      let added = false;
      for (let i = 0; i < surf.length - 1; i++) {
        const a = surf[i], c = surf[i + 1];
        const gap = c.x0 - a.x1;
        if (gap <= maxGap) continue;
        const count = Math.max(1, Math.ceil((gap - maxGap * 0.8) / (padW + 170)));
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
    this.startRound(false);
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
    void dt;
    const b = this.ball;
    if (b.owner < 0 && b.state !== 'frozen') {
      if (b.y - this.cfg.b.radius > COURT.killY) this.ballOut();
      else if (this.phase === 'play' && b.looseT > this.cfg.b.looseResetTime) this.neutralBall('stale');
    }
  }

  private ballOut(): void {
    const b = this.ball;
    if (this.phase !== 'play') { this.neutralBall('out'); return; }
    const to = (b.lastTouch === 0 ? 1 : 0) as 0 | 1;
    const p = this.players[to];
    this.events.push({ type: 'ballOut', to });
    if (p.active && !p.dead && !p.falling) {
      b.owner = to; b.state = 'held'; b.lastTouch = to; b.shooter = -1; p.holdT = 0; p.shotClock = this.cfg.possessionLimit;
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

  /** Debug / tests: force the current round's modifier(s) and rebuild the effective config. */
  forceModifier(ids: string[]): void {
    this.mods.force(ids);
    this.cfg = this.mods.build();
    for (const p of this.players) p.jumpsLeft = this.cfg.p.maxJumps;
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
export function solveShot(sx: number, sy: number, tx: number, ty: number, g: number, apexMin = SHOT.apexMin, apexPer = SHOT.apexPerDistance): { vx: number; vy: number } {
  const dx = tx - sx;
  const apexY = Math.max(SHOT.apexCeiling, Math.min(sy, ty) - (apexMin + apexPer * Math.abs(dx)));
  const up = Math.sqrt((2 * (sy - apexY)) / g);
  const down = Math.sqrt((2 * (ty - apexY)) / g);
  return { vx: dx / (up + down), vy: -g * up };
}
