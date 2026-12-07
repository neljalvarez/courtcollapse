import Phaser from 'phaser';
import { CharId } from '../config/characters';
import { DUNK, SHOT, ULT } from '../config/gameplay';
import { Player, World } from '../sim/World';
import { Rig } from './Rig';
import { BLOCK_POSE, BLOCK_POSE_OFF, P, Pose, gatherPose, setPose } from './poses';
import type { Expr, HandKind } from '../art/characterArt';
import { DEPTH } from './CourtView';
import { comic } from '../ui/ui';
import { ART } from './scale';

const clamp = Phaser.Math.Clamp;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mix = (a: Pose, b: Pose, k: number): Pose => {
  const o = { ...a };
  for (const key of Object.keys(a) as (keyof Pose)[]) o[key] = lerp(a[key], b[key], k);
  return o;
};

/** visual size of the rigs (hitboxes are identical and unaffected) */
export const RIG_SCALE = 1.08;
/** height of the drawn character, used to place markers and meters */
export const CHAR_TOP = 160;
/** distance covered by one full running stride (two steps), so feet never slide */
const STRIDE = 92;

type BallHand = 'F' | 'B' | 'both' | 'dribble' | 'none';

/**
 * Draws one player. Every frame the pose is chosen from the simulation state
 * (never a fixed sequence that could lock controls): the run cycle advances
 * with distance travelled, jump poses follow vertical velocity, the shot
 * release pose lands on the release frame and the block pose is shown exactly
 * while the block window is active. Expressions follow game events.
 */
export class PlayerView {
  rig: Rig;
  shadow: Phaser.GameObjects.Ellipse;
  marker: Phaser.GameObjects.Container;
  meter: Phaser.GameObjects.Graphics;
  clock: Phaser.GameObjects.Text;
  /** where the held ball is drawn this frame (world), if this player holds it */
  ballPos: { x: number; y: number } | null = null;
  /** last drawn hand position while holding the ball (used to start a released shot from the hand) */
  lastHold: { x: number; y: number } | null = null;
  /** end-of-match reaction (win / lose); null while playing */
  outcome: 'win' | 'lose' | null = null;
  badges: Phaser.GameObjects.Container;
  private runPhase = 0;
  private dribble = 0;
  private sx = 1; private sy = 1;
  private wasGrounded = true;
  private t = 0;
  private prevRelease = 0;
  private spinT = 0;
  private landK = 0;
  private blinkT = 2;
  private react: { expr: Expr; t: number } | null = null;
  private lastVx = 0;
  private skidT = 0;
  private crown: Phaser.GameObjects.Image;
  private effectIcons: Record<string, Phaser.GameObjects.Image> = {};
  private label: Phaser.GameObjects.Text;

  constructor(private scene: Phaser.Scene, private world: World, public idx: 0 | 1, public char: CharId, label: string) {
    this.shadow = scene.add.ellipse(0, 0, 66, 12, 0x14121c, 0.3).setDepth(DEPTH.shadow);
    this.rig = new Rig(scene, char);
    this.rig.setDepth(DEPTH.player + idx * 0.1);
    const col = char === 'jet' ? '#17B5B4' : '#DA347E';
    const tag = comic(scene, 0, 0, label, 20, col, 5);
    const tri = scene.add.triangle(0, 16, 0, 0, 14, 0, 7, 9, Phaser.Display.Color.HexStringToColor(col).color).setStrokeStyle(2.5, 0x20212b);
    this.marker = scene.add.container(0, 0, [tag, tri]).setDepth(DEPTH.fx);
    this.meter = scene.add.graphics().setDepth(DEPTH.fx);
    this.clock = comic(scene, 0, 0, '', 26, '#FFC647', 5).setDepth(DEPTH.fx);
    this.label = comic(scene, 0, 0, '', 15, '#FFF5E7', 4).setDepth(DEPTH.fx + 1).setVisible(false);
    this.crown = scene.add.image(0, 0, 'collapse_ball').setScale(ART * 0.5).setVisible(false);
    this.badges = scene.add.container(0, 0, [this.crown]).setDepth(DEPTH.fx);
    for (const k of ['turbo', 'spring', 'magnet', 'ghost']) {
      const im = scene.add.image(0, 0, `pu_${k}`).setScale(ART * 0.42).setVisible(false);
      this.effectIcons[k] = im;
      this.badges.add(im);
    }
  }

  setOutcome(o: 'win' | 'lose' | null): void { this.outcome = o; }

  /** a quick full spin (double jump) */
  spinOnce(): void { this.spinT = 0.34; }

  /** Show an expression for a moment in response to a game event. */
  reactWith(expr: Expr, t = 0.7): void { this.react = { expr, t }; }

  update(dt: number): void {
    this.t += dt;
    const w = this.world, p: Player = w.players[this.idx];
    if (!p.active || p.dead) {
      this.rig.setVisible(false); this.shadow.setVisible(false); this.marker.setVisible(false); this.meter.clear(); this.clock.setVisible(false);
      this.badges.setVisible(false); this.label.setVisible(false);
      this.ballPos = null;
      return;
    }
    this.rig.setVisible(true);
    this.marker.setVisible(w.phase !== 'over' && w.phase !== 'scored' && !this.outcome);
    const b = w.ball;
    const hasBall = b.owner === this.idx;
    const op = w.players[1 - this.idx];
    const t = this.t;
    const speed = Math.abs(p.vx);
    const run = clamp(speed / w.cfg.p.runSpeed, 0, 1);
    const jet = this.char === 'jet';

    let target: Pose;
    let rate = 22;
    let expr: Expr = 'neutral';
    let hands: [HandKind, HandKind] = ['fist', 'fist'];
    let ballHand: BallHand = hasBall ? 'F' : 'none';
    let rot = 0;
    let stretch = 0; // + taller/thinner, - squashed
    const u = w.ult && w.ult.player === this.idx ? w.ult : null;
    const defending = (b.owner === op.idx) || (b.state === 'flight' && b.shooter === op.idx);

    if (u) {
      ({ target, expr, hands, ballHand, rot, rate } = this.ultimatePose(u, jet, t));
    } else if (this.outcome || w.phase === 'over') {
      const win = this.outcome ? this.outcome === 'win' : w.winner === this.idx;
      ({ target, expr, hands } = this.endPose(win, jet, t));
      ballHand = 'none'; rate = 14;
    } else if (p.falling) {
      const f = Math.sin(t * 24);
      target = P({ grounded: 0, lean: -0.25, armF: 2.5 + f * 0.45, elbowF: 0.5, armB: 2.8 - f * 0.45, elbowB: 0.4, legF: 0.5 + f * 0.35, kneeF: -0.8, legB: -0.25 - f * 0.35, kneeB: -0.7, headTilt: -0.2 });
      expr = 'surprised'; hands = ['open', 'open']; rate = 30; ballHand = 'none';
    } else if (p.dunking) {
      // reach up with the ball, then hammer it through and hang on the follow-through
      const k = p.dunkT / DUNK.releaseAt;
      if (k < 1) {
        target = P({ grounded: 0, lean: -0.05, armF: 2.05 + k * 0.15, elbowF: 0.06, wristF: -0.3, armB: 1.5, elbowB: 0.5, legF: 0.75, kneeF: -1.4, legB: -0.15, kneeB: -1.0 });
        expr = 'straining'; hands = ['cup', 'open']; stretch = 0.1;
      } else {
        target = P({ grounded: 0, lean: 0.45, armF: 1.5, elbowF: 0.2, wristF: 0.8, armB: 1.9, elbowB: 0.5, legF: 0.55, kneeF: -1.0, legB: -0.25, kneeB: -0.8 });
        expr = 'celebrating'; hands = ['open', 'open']; stretch = -0.06;
      }
      rate = 45;
      ballHand = p.dunkReleased ? 'none' : 'F';
    } else if (w.phase === 'scored' && p.grounded) {
      if (w.lastScorer === this.idx) {
        const bounce = Math.abs(Math.sin(t * 8));
        target = jet
          ? P({ armF: 1.9, elbowF: 0.05, wristF: -0.2, armB: 2.6 + Math.sin(t * 12) * 0.15, elbowB: 0.8, crouch: -bounce * 5, lean: -0.08 })
          : P({ armF: 1.55, elbowF: 2.3, armB: 1.55, elbowB: 2.3, crouch: -bounce * 4, lean: -0.08, legF: 0.35, kneeF: -0.4, legB: -0.35, kneeB: -0.4 });
        expr = 'celebrating'; hands = ['fist', 'fist'];
      } else {
        target = P({ lean: 0.3, headTilt: 0.15, armF: 0.15, elbowF: 0.4, armB: 0.1, elbowB: 0.4 });
        expr = 'frustrated'; hands = ['open', 'open'];
      }
      rate = 16;
    } else if (p.stumbleT > 0) {
      const f = Math.sin(t * 28);
      target = P({ lean: -0.35, armF: 2.0 + f * 0.4, elbowF: 0.6, armB: 2.4 - f * 0.4, elbowB: 0.5, legF: 0.45, kneeF: -0.3, legB: -0.4, kneeB: -0.4 });
      expr = 'surprised'; hands = ['open', 'open']; rate = 35;
    } else if (p.pumpT > 0) {
      // pump fake: the ball goes up like a shot, then comes straight back down
      const k = Math.sin((p.pumpT / 0.28) * Math.PI);
      target = mix(gatherPose(p.grounded), setPose(p.grounded), k);
      expr = 'confident'; hands = ['cup', 'cup']; ballHand = 'both'; rate = 40;
    } else if (p.charging) {
      const c = clamp(p.charge / SHOT.sweetCenter, 0, 1);
      // gather at the chest, then raise to the set point in front of the forehead
      target = mix(gatherPose(p.grounded), setPose(p.grounded), c);
      if (p.grounded) target.crouch += 6 * Math.sin(Math.min(1, c * 1.4) * Math.PI);
      const fade = this.fading(p);
      if (fade) { target.lean -= 0.22 * c; target.headTilt -= 0.1 * c; }
      expr = p.over > 0 ? 'straining' : 'focused';
      hands = ['cup', 'cup']; ballHand = 'both'; rate = 30;
    } else if (p.releaseT > 0) {
      // release + follow-through: arms snap to extension, shooting wrist flicks down
      const quick = p.lastShotType === 'quick';
      const fade = p.lastShotType === 'fade';
      target = P({
        lean: fade ? -0.28 : -0.1, armF: quick ? 1.95 : 2.1, elbowF: quick ? 0.15 : 0.02, wristF: 1.05,
        armB: quick ? 1.6 : 1.9, elbowB: 0.3, wristB: 0.4, crouch: p.grounded ? -3 : 0, grounded: p.grounded ? 1 : 0,
        legF: p.grounded ? 0.08 : 0.55, kneeF: p.grounded ? -0.08 : -0.9, legB: p.grounded ? -0.06 : 0.05, kneeB: p.grounded ? -0.08 : -0.7,
      });
      expr = p.lastPerfect ? 'confident' : 'focused'; hands = ['open', 'open']; rate = 45; ballHand = 'none';
      if (p.grounded) stretch = 0.05;
    } else if (p.stealActiveT > 0 || p.whiffT > 0.2) {
      target = P({ lean: 0.35, armF: 1.6, elbowF: 0.1, armB: 0.6, elbowB: 1.2, legF: 0.55, kneeF: -0.5, legB: -0.4, kneeB: -0.3 });
      expr = 'focused'; hands = ['open', 'fist']; rate = 40;
    } else if (!p.grounded) {
      const blocking = w.blockActive(p) || (defending && p.jumpT >= 0 && p.jumpT < 0.36 && p.vy < 200);
      if (blocking && !hasBall) {
        // block: both hands up and forward, exactly while the block window is live
        const live = w.blockActive(p);
        target = { ...(live ? BLOCK_POSE : BLOCK_POSE_OFF) };
        expr = live ? 'straining' : 'focused'; hands = ['open', 'open']; rate = 40;
        if (live) stretch = 0.08;
      } else {
        const up = clamp(-p.vy / w.cfg.p.jumpVel, -1, 1); // 1 = take-off, -1 = falling fast
        const tuck = 1 - Math.abs(up);
        const rising = P({ grounded: 0, lean: 0.04, legF: 0.7, kneeF: -1.35, legB: -0.2, kneeB: -0.55, armF: 1.9, elbowF: 0.7, armB: 1.3, elbowB: 0.8 });
        const apex = P({ grounded: 0, lean: 0.08, legF: 0.65, kneeF: -1.5, legB: 0.15, kneeB: -1.2, armF: 1.6, elbowF: 0.9, armB: 1.2, elbowB: 0.9 });
        const falling = P({ grounded: 0, lean: 0.0, legF: 0.3, kneeF: -0.45, legB: -0.12, kneeB: -0.35, armF: 2.1, elbowF: 0.4, armB: 1.7, elbowB: 0.4, headTilt: -0.05 });
        target = up > 0 ? mix(apex, rising, up) : mix(apex, falling, -up);
        void tuck;
        expr = up > 0.2 ? 'confident' : up < -0.6 ? 'surprised' : 'neutral';
        if (up < -0.6) hands = ['open', 'open'];
        if (hasBall) {
          target.armF = 1.75; target.elbowF = 1.25; target.armB = 1.55; target.elbowB = 1.35;
          hands = ['cup', 'cup']; ballHand = 'both'; expr = 'confident';
        }
      }
      rate = 26;
    } else {
      ({ target, expr, hands, ballHand, rate } = this.groundPose(p, hasBall, run, speed, dt, op, defending, jet));
    }

    // ---------------- expression: events override for a moment, idle blinking
    if (this.react) {
      this.react.t -= dt;
      if (this.react.t > 0) expr = this.react.expr; else this.react = null;
    }
    this.blinkT -= dt;
    if (this.blinkT < 0) { if (expr === 'neutral' || expr === 'confident' || expr === 'focused') expr = 'blink'; if (this.blinkT < -0.11) this.blinkT = 2.2 + Math.random() * 2.6; }
    this.rig.setFace(expr);
    this.rig.setHands(hands[0], hands[1]);

    // ---------------- squash & stretch: take-off stretch, landing compression
    if (p.grounded && !this.wasGrounded) {
      const impact = clamp(this.lastVyBeforeLand / 1100, 0.3, 1);
      this.sx = 1 + 0.16 * impact; this.sy = 1 - 0.16 * impact; this.landK = impact;
    }
    if (!p.grounded && this.wasGrounded && p.vy < 0) { this.sx = 0.88; this.sy = 1.14; }
    this.wasGrounded = p.grounded;
    if (!p.grounded) this.lastVyBeforeLand = p.vy;
    const k = 1 - Math.exp(-dt * 16);
    this.sx += (1 - stretch * 0.6 - this.sx) * k; this.sy += (1 + stretch - this.sy) * k;
    // landing compression bends the knees for a beat
    if (this.landK > 0) { target.crouch += 10 * this.landK; target.kneeF -= 0.5 * this.landK; target.kneeB -= 0.4 * this.landK; this.landK = Math.max(0, this.landK - dt * 7); }

    if (p.releaseT > this.prevRelease) this.rig.blend(target, 1, 3); // the release pose lands on the release frame
    this.prevRelease = p.releaseT;
    this.rig.blend(target, dt, rate);
    if (this.spinT > 0) { this.spinT = Math.max(0, this.spinT - dt); rot = (1 - this.spinT / 0.34) * Math.PI * 2; }
    this.rig.setWorld(p.x, p.y + 1, p.facing, this.sx, this.sy, RIG_SCALE, rot * p.facing);
    this.rig.apply(dt);
    this.rig.setAlpha(p.respawnT > 0 ? 0.55 + 0.45 * Math.sin(p.respawnT * 40) : 1);

    // ---------------- the held ball sits in the hands
    this.ballPos = null;
    const R = w.cfg.b.radius;
    if (hasBall && ballHand !== 'none') {
      const hf = this.rig.toWorld(p.crossT > 0 ? this.rig.fistB : this.rig.fistF);
      const hb = this.rig.toWorld(this.rig.fistB);
      const f = p.facing;
      if (ballHand === 'dribble') {
        // one bounce per cycle: leaves the hand at 0, hits the floor at 0.5, back in the hand at 1
        const d = Math.sin(Math.PI * this.dribble);
        const handY = hf.y + R * 0.8;
        const floorY = p.y - R;
        this.ballPos = { x: hf.x + f * 3, y: handY + (floorY - handY) * d };
      } else if (ballHand === 'B') {
        this.ballPos = { x: hb.x + f * R * 0.3, y: hb.y - R * 0.75 };
      } else if (ballHand === 'both') {
        this.ballPos = { x: (hf.x + hb.x) / 2 + f * R * 0.55, y: (hf.y + hb.y) / 2 - R * 0.45 };
      } else {
        this.ballPos = { x: hf.x + f * R * 0.35, y: hf.y - R * 0.75 };
      }
      this.lastHold = this.ballPos;
    }

    // ---------------- shadow on the surface below
    let floor = Infinity;
    for (const pl of w.platforms) if (pl.state !== 'gone' && p.x > pl.x0 - 10 && p.x < pl.x1 + 10 && pl.y >= p.y - 2 && pl.y < floor) floor = pl.y;
    if (floor < Infinity && !p.falling) {
      const hgt = floor - p.y;
      this.shadow.setVisible(true).setPosition(p.x, floor + 2).setScale(Math.max(0.35, 1 - hgt / 300)).setAlpha(Math.max(0.08, 0.3 - hgt / 900));
    } else this.shadow.setVisible(false);

    this.lastX = p.x;
    this.drawOverlays(p, hasBall, t);
  }

  private lastVyBeforeLand = 0;
  private lastX: number | null = null;

  // ------------------------------------------------------------------ pose builders

  private fading(p: Player): boolean {
    const h = this.world.hoop(p.attack);
    return (p.prev.left && h.cx > p.x) || (p.prev.right && h.cx < p.x);
  }

  private groundPose(p: Player, hasBall: boolean, run: number, speed: number, dt: number, op: Player, defending: boolean, jet: boolean) {
    const t = this.t;
    let expr: Expr = 'neutral';
    let hands: [HandKind, HandKind] = ['fist', 'fist'];
    let ballHand: BallHand = hasBall ? 'dribble' : 'none';
    // skid when reversing direction at speed
    if (Math.sign(p.vx) !== Math.sign(this.lastVx) && Math.abs(this.lastVx) > 250) this.skidT = 0.14;
    this.lastVx = p.vx;
    this.skidT = Math.max(0, this.skidT - dt);
    // stride locked to the distance actually travelled (also in slow motion and hit-stop): the feet never slide
    const moved = this.lastX === null ? 0 : Math.min(40, Math.abs(p.x - this.lastX));
    this.runPhase += (moved / STRIDE) * Math.PI * 2;
    const ph = this.runPhase;
    const sF = Math.sin(ph), sB = Math.sin(ph + Math.PI);
    const swing = (phase: number) => 0.18 + 1.25 * Math.max(0, Math.cos(phase - 0.35));
    const threat = !hasBall && defending && Math.abs(op.x - p.x) < 280;
    // idle: breathing and a slow weight shift
    const breathe = Math.sin(t * 2.3), shift = Math.sin(t * 0.7);
    const base = threat
      ? P({ lean: 0.16, armF: 1.45, elbowF: 0.45, armB: 1.15, elbowB: 0.55, legF: 0.42, kneeF: -0.75, legB: -0.42, kneeB: -0.55, crouch: 3 + breathe })
      : P({ lean: 0.05 + 0.025 * shift, armF: 0.3 + 0.04 * breathe, elbowF: 0.95, armB: 0.12, elbowB: 0.75, legF: 0.16 + 0.04 * shift, kneeF: -0.22, legB: -0.14 + 0.04 * shift, kneeB: -0.18, crouch: 0.9 * breathe, headTilt: 0.03 * shift });
    if (threat) { expr = 'focused'; hands = ['open', 'open']; }
    const runPose = P({
      lean: 0.2 + 0.06 * run, headTilt: -0.06,
      legF: 0.78 * sF, kneeF: -swing(ph), legB: 0.78 * sB, kneeB: -swing(ph + Math.PI),
      armF: 0.35 - 0.95 * sF, elbowF: 1.55, armB: 0.35 - 0.95 * sB, elbowB: 1.55,
      crouch: -2.5 * Math.abs(Math.cos(ph)) + 1,
    });
    let target = mix(base, runPose, Math.min(1, run * 1.4));
    if (this.skidT > 0) target = P({ lean: -0.28, legF: 0.7, kneeF: -0.2, legB: -0.1, kneeB: -0.9, armF: 1.3, elbowF: 0.4, armB: 0.9, elbowB: 0.4, crouch: 6 });
    if (run > 0.3 && expr === 'neutral') expr = 'focused';
    if (p.landT > 0) target.crouch += 6;
    if (hasBall) {
      expr = 'confident';
      if (p.crossT > 0) {
        // crossover: low, leaning burst with the ball switched to the other hand
        target = { ...target, lean: 0.38, crouch: 10, armB: 0.85, elbowB: 0.7, armF: 1.25, elbowF: 0.9 };
        this.dribble = (this.dribble + dt / 0.2) % 1;
        hands = ['fist', 'cup'];
      } else {
        // dribble: the hand pushes down as the ball leaves and meets it on the way up
        const period = run > 0.3 ? 0.34 : 0.48;
        this.dribble = (this.dribble + dt / period) % 1;
        const push = Math.cos(Math.PI * 2 * this.dribble); // 1 at contact, -1 when the ball is on the floor
        target.armF = 0.75 + 0.08 * push;
        target.elbowF = 0.75 - 0.25 * push;
        target.wristF = 0.35 + 0.35 * push;
        hands = ['cup', hands[1]];
        if (run < 0.3) { target.lean += 0.06; target.crouch += 3; }
      }
      ballHand = 'dribble';
    }
    return { target, expr, hands, ballHand, rate: 24 };
  }

  private endPose(win: boolean, jet: boolean, t: number): { target: Pose; expr: Expr; hands: [HandKind, HandKind] } {
    if (win) {
      const bounce = Math.abs(Math.sin(t * 6));
      if (jet) {
        // JET: crown me - one fist high, the other pointing at the crowd, little hop
        return { target: P({ lean: -0.12, armF: 1.85, elbowF: 0.05, wristF: -0.2, armB: 2.7 + Math.sin(t * 12) * 0.12, elbowB: 0.7, crouch: -bounce * 6, legF: 0.25, kneeF: -0.3, legB: -0.2, kneeB: -0.2 }), expr: 'celebrating', hands: ['open', 'fist'] };
      }
      // BRICK: double flex and roar
      const flex = Math.sin(t * 5) * 0.12;
      return { target: P({ lean: -0.12, armF: 1.6 + flex, elbowF: 2.35, armB: 1.6 - flex, elbowB: 2.35, legF: 0.4, kneeF: -0.45, legB: -0.4, kneeB: -0.45, crouch: 3 - bounce * 3 }), expr: 'celebrating', hands: ['fist', 'fist'] };
    }
    if (jet) {
      // JET: hands on knees, catching his breath
      return { target: P({ lean: 0.7, headTilt: 0.2, armF: 0.55, elbowF: 0.35, armB: 0.45, elbowB: 0.35, legF: 0.3, kneeF: -0.6, legB: -0.2, kneeB: -0.55, crouch: 6 + Math.sin(t * 3) * 1.5 }), expr: 'defeated', hands: ['open', 'open'] };
    }
    // BRICK: stomps and fumes
    const shake = Math.sin(t * 30) * 0.03;
    return { target: P({ lean: 0.15 + shake, armF: 0.25, elbowF: 0.2, armB: 0.2, elbowB: 0.2, legF: 0.3, kneeF: -0.3, legB: -0.3, kneeB: -0.3 }), expr: 'frustrated', hands: ['fist', 'fist'] };
  }

  private ultimatePose(u: NonNullable<World['ult']>, jet: boolean, t: number) {
    let target: Pose, expr: Expr, hands: [HandKind, HandKind] = ['cup', 'cup'], ballHand: BallHand = 'both', rot = 0, rate = 30;
    if (u.stage === 'combo') {
      const beat = u.idx;
      const flick = u.t - u.lastWrongT < 0.25 ? Math.sin(t * 60) * 0.15 : 0;
      const prep: Pose[] = jet ? [
        P({ crouch: 12, lean: 0.25, armF: 0.9, elbowF: 1.3, armB: 0.8, elbowB: 1.4, legF: 0.4, kneeF: -0.9, legB: -0.4, kneeB: -0.6 }),
        P({ crouch: 16, lean: 0.38, armF: 0.2, elbowF: 1.0, armB: 1.7, elbowB: 0.6, legF: 0.5, kneeF: -1.1, legB: -0.5, kneeB: -0.7 }),
        P({ crouch: 20, lean: 0.5, armF: 1.9, elbowF: 0.5, armB: -0.4, elbowB: 1.0, legF: 0.55, kneeF: -1.2, legB: -0.55, kneeB: -0.8 }),
      ] : [
        P({ crouch: 10, lean: 0.15, armF: 1.2, elbowF: 1.3, armB: 1.1, elbowB: 1.3, legF: 0.45, kneeF: -0.8, legB: -0.45, kneeB: -0.8 }),
        P({ crouch: 18, lean: 0.3, armF: 0.6, elbowF: 1.7, armB: 0.6, elbowB: 1.7, legF: 0.55, kneeF: -1.1, legB: -0.55, kneeB: -1.0 }),
        P({ crouch: 6, lean: -0.2, armF: 1.85, elbowF: 0.55, armB: 1.75, elbowB: 0.6, legF: 0.5, kneeF: -0.9, legB: -0.5, kneeB: -0.9 }),
      ];
      target = { ...prep[beat % prep.length] };
      target.lean += flick;
      expr = u.t - u.lastWrongT < 0.3 ? 'surprised' : beat === 0 ? 'confident' : 'straining';
      rate = 30; ballHand = jet ? (beat % 3 === 1 ? 'B' : 'F') : 'both';
      if (jet) hands = beat % 3 === 1 ? ['fist', 'cup'] : ['cup', 'fist'];
    } else if (u.stage === 'launch') {
      const k = Math.min(1, u.t / ULT.slamAt);
      if (jet) {
        // SKYBREAKER: launch, full 360 with the ball tucked, one-hand tomahawk
        rot = k > 0.15 && k < 0.7 ? ((k - 0.15) / 0.55) * Math.PI * 2 : 0;
        const reach = k > 0.7;
        target = P({ grounded: 0, lean: reach ? 0.2 : 0.15, armF: reach ? 2.25 - (k - 0.7) * 2.4 : 1.3, elbowF: reach ? 0.06 : 1.1, armB: reach ? 1.2 : 0.8, elbowB: reach ? 0.5 : 1.2, legF: 0.8, kneeF: -1.5, legB: -0.3, kneeB: -1.1 });
        ballHand = 'F'; hands = ['cup', reach ? 'open' : 'fist'];
      } else {
        // EARTHSHAKER: both hands loaded overhead, hang at the top, then hammer it down
        const slam = k > 0.82;
        target = P({ grounded: 0, lean: slam ? 0.5 : -0.3, armF: slam ? 1.5 : 1.75, elbowF: slam ? 0.2 : 0.55, armB: slam ? 1.5 : 1.65, elbowB: slam ? 0.2 : 0.6, legF: 0.6, kneeF: -1.3, legB: 0.0, kneeB: -1.2 });
        ballHand = 'both';
      }
      if (u.slammed) ballHand = 'none';
      expr = k > 0.7 ? 'straining' : 'confident'; rate = 40;
    } else {
      // failed: arms everywhere, ball clanks off
      const f = Math.sin(t * 24);
      target = P({ grounded: 0, lean: -0.3, armF: 2.3 + f * 0.4, elbowF: 0.6, armB: 2.6 - f * 0.4, elbowB: 0.5, legF: 0.5, kneeF: -0.9, legB: -0.2, kneeB: -0.6 });
      rot = Math.sin(u.t * 10) * 0.25;
      expr = 'surprised'; rate = 35; hands = ['open', 'open'];
      if (this.world.ball.owner !== this.idx) ballHand = 'none';
    }
    return { target, expr, hands, ballHand, rot, rate };
  }

  // ------------------------------------------------------------------ marker, badges, meter

  private drawOverlays(p: Player, hasBall: boolean, t: number): void {
    const w = this.world;
    const top = p.y - CHAR_TOP;
    this.marker.setPosition(p.x, top - 16);
    this.crown.setVisible(p.ultCharge).setScale(ART * (0.46 + 0.05 * Math.sin(t * 8)));
    const active = Object.entries(p.effects).filter(([, v]) => v > 0);
    let bx = p.ultCharge ? 26 : 0;
    for (const [k, im] of Object.entries(this.effectIcons)) {
      const v = p.effects[k as keyof typeof p.effects];
      im.setVisible(v > 0).setAlpha(v < 1.2 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 12)) : 1);
      if (v > 0) { im.setPosition(bx, 0); bx += 24; }
    }
    this.crown.setPosition(0, 0);
    const n = active.length + (p.ultCharge ? 1 : 0);
    this.badges.setPosition(p.x - (n > 0 ? (n - 1) * 12 : 0), top - 50).setVisible(n > 0 && w.phase !== 'over' && !this.outcome);

    this.meter.clear();
    if (p.charging || p.meterFlashT > 0) {
      const half = p.charging ? w.shotWindow(p) : p.lastWindow;
      const val = p.charging ? p.charge : Math.min(1, p.lastMeter);
      const mw = 74, mh = 11, mx = p.x - mw / 2, my = top + 4;
      const g = this.meter;
      g.fillStyle(0x181b28, 0.92).fillRoundedRect(mx - 3, my - 3, mw + 6, mh + 6, 6);
      g.fillStyle(0x3a3f55, 1).fillRoundedRect(mx, my, mw, mh, 4);
      const z0 = mx + mw * (SHOT.sweetCenter - half), z1 = mx + mw * Math.min(1, SHOT.sweetCenter + half);
      g.fillStyle(0x83e96c, 1).fillRect(z0, my, z1 - z0, mh);
      const col = p.charging ? 0xfff5e7 : p.lastPerfect ? 0x83e96c : 0xff6a4d;
      g.fillStyle(col, 1).fillRoundedRect(mx + 1, my + 2, Math.max(4, (mw - 2) * val), mh - 4, 3);
      g.lineStyle(2.5, 0x20212b, 1).strokeRoundedRect(mx, my, mw, mh, 4);
      g.fillStyle(0xffc647, 1).fillTriangle(mx + mw * val - 5, my - 7, mx + mw * val + 5, my - 7, mx + mw * val, my - 1);
    }
    if (p.charging && p.chargeT > SHOT.quickTapTime) this.label.setVisible(true).setText(this.fading(p) ? 'HIGH ARC' : '').setPosition(p.x, top - 8);
    else if (p.releaseT > 0 && p.lastShotType === 'quick') this.label.setVisible(true).setText('QUICK').setPosition(p.x, top - 4);
    else this.label.setVisible(false);
    if (hasBall && p.shotClock < Math.min(3.5, w.cfg.possessionLimit + 0.01) && w.phase === 'play') {
      this.clock.setVisible(true).setText(String(Math.ceil(p.shotClock))).setPosition(p.x + p.facing * 46, top + 34);
    } else this.clock.setVisible(false);
  }

  destroy(): void {
    this.rig.destroy(); this.shadow.destroy(); this.marker.destroy(); this.meter.destroy(); this.clock.destroy(); this.badges.destroy(); this.label.destroy();
  }
}
