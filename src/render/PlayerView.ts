import Phaser from 'phaser';
import { CHARACTERS, CharId } from '../config/characters';
import { BALL, COURT, PLAYER, SHOT } from '../config/gameplay';
import { Player, World } from '../sim/World';
import { BASE_POSE, HeadMeta, Pose, Rig } from './Rig';
import { DEPTH } from './CourtView';
import { comic } from '../ui/ui';
import { C } from '../art/svgArt';

// Expressions in the head art: 0 determined, 1 smirk, 2 shocked, 3 yelling/laughing
const FACE = { normal: 0, smirk: 1, shocked: 2, yell: 3 };

const P = (o: Partial<Pose>): Pose => ({ ...BASE_POSE, ...o });
/** visual size of the rigs (hitboxes are identical and unaffected) */
export const RIG_SCALE = 1.1;

/**
 * Draws one player with a procedurally animated rig. The pose is chosen from
 * the simulation every frame (state-driven, never a fixed sequence that could
 * lock controls): run cycle advances with distance travelled, jump poses follow
 * vertical velocity, and the shot release pose starts on the release frame.
 */
export class PlayerView {
  rig: Rig;
  shadow: Phaser.GameObjects.Ellipse;
  marker: Phaser.GameObjects.Container;
  meter: Phaser.GameObjects.Graphics;
  clock: Phaser.GameObjects.Text;
  private runPhase = 0;
  private dribble = 0;
  private sx = 1; private sy = 1;
  private wasGrounded = true;
  private faceHold = 0;
  private holdFace = 0;
  /** where the held ball is drawn this frame (world), if this player holds it */
  ballPos: { x: number; y: number } | null = null;
  private t = 0;
  private prevRelease = 0;
  private flash = 0;

  constructor(private scene: Phaser.Scene, private world: World, public idx: 0 | 1, public char: CharId, label: string, heads: HeadMeta[]) {
    this.shadow = scene.add.ellipse(0, 0, 62, 12, 0x14121c, 0.3).setDepth(DEPTH.shadow);
    this.rig = new Rig(scene, char, heads);
    this.rig.setDepth(DEPTH.player + idx * 0.1);
    const col = char === 'jet' ? C.jetTeal : C.brickMag;
    const tag = comic(scene, 0, 0, label, 22, col, 5);
    const tri = scene.add.triangle(0, 18, 0, 0, 14, 0, 7, 9, Phaser.Display.Color.HexStringToColor(col).color).setStrokeStyle(2.5, 0x252330);
    this.marker = scene.add.container(0, 0, [tag, tri]).setDepth(DEPTH.fx);
    this.meter = scene.add.graphics().setDepth(DEPTH.fx);
    this.clock = comic(scene, 0, 0, '', 26, C.warn, 5).setDepth(DEPTH.fx);
  }

  update(dt: number): void {
    this.t += dt;
    const w = this.world, p: Player = w.players[this.idx];
    if (!p.active || p.dead) {
      this.rig.setVisible(false); this.shadow.setVisible(false); this.marker.setVisible(false); this.meter.clear(); this.clock.setVisible(false);
      this.ballPos = null;
      return;
    }
    this.rig.setVisible(true);
    this.marker.setVisible(w.phase !== 'over' && w.phase !== 'scored');
    const b = w.ball;
    const hasBall = b.owner === this.idx;
    const op = w.players[1 - this.idx];
    const oppThreat = op.active && !op.dead && (b.owner === op.idx) && Math.abs(op.x - p.x) < 260;
    const speed = Math.abs(p.vx);
    const t = this.t;

    // ---------------- choose target pose + expression
    let target: Pose;
    let rate = 22;
    let face = FACE.normal;
    let ballHand: 'F' | 'dribble' | 'none' = hasBall ? 'F' : 'none';

    if (w.phase === 'over') {
      if (w.winner === this.idx) {
        const pump = Math.sin(t * 9);
        target = P({ armF: 2.9 + pump * 0.15, elbowF: 0.3 + pump * 0.3, armB: 2.7 - pump * 0.15, elbowB: 0.4 - pump * 0.2, legF: 0.15, kneeF: -0.1, legB: -0.1, kneeB: -0.1, lean: -0.08, crouch: -Math.abs(Math.sin(t * 6)) * 10 });
        face = FACE.yell;
      } else {
        target = P({ lean: 0.45, headTilt: 0.25, armF: 0.1, elbowF: 0.15, armB: 0.05, elbowB: 0.1, legF: 0.05, kneeF: -0.05, legB: -0.05, kneeB: -0.05 });
        face = FACE.normal;
      }
      ballHand = 'none';
    } else if (p.falling) {
      const f = Math.sin(t * 22);
      target = P({ grounded: 0, lean: -0.2, armF: 2.6 + f * 0.4, elbowF: 0.5, armB: 2.9 - f * 0.4, elbowB: 0.4, legF: 0.5 + f * 0.3, kneeF: -0.8, legB: -0.2 - f * 0.3, kneeB: -0.6 });
      face = FACE.shocked; rate = 30; ballHand = 'none';
    } else if (p.dunking) {
      const k = Math.min(1, p.dunkT / 0.14);
      target = P({ grounded: 0, lean: 0.25, armF: 3.0 - k * 0.9, elbowF: 0.15 + k * 0.4, armB: 1.6, elbowB: 0.6, legF: 0.7, kneeF: -1.3, legB: -0.1, kneeB: -1.0 });
      face = FACE.yell; rate = 45;
      ballHand = p.dunkReleased ? 'none' : 'F';
    } else if (w.phase === 'scored' && p.grounded) {
      if (w.lastScorer === this.idx) {
        const pump = Math.sin(t * 10);
        target = P({ armF: 2.8 + pump * 0.2, elbowF: 0.4, armB: 0.3, elbowB: 1.6, crouch: -Math.abs(Math.sin(t * 7)) * 6 });
        face = FACE.yell;
      } else {
        target = P({ lean: -0.12, armF: 0.6, elbowF: 1.9, armB: 0.5, elbowB: 1.9 });
        face = FACE.shocked;
      }
    } else if (p.stumbleT > 0) {
      const f = Math.sin(t * 28);
      target = P({ lean: -0.35, armF: 2.2 + f * 0.4, elbowF: 0.6, armB: 2.5 - f * 0.4, elbowB: 0.5, legF: 0.45, kneeF: -0.3, legB: -0.4, kneeB: -0.4 });
      face = FACE.shocked; rate = 35;
    } else if (p.charging) {
      const c = Math.min(1, p.charge / SHOT.sweetCenter);
      target = P({
        lean: -0.06 * c, armF: 0.9 + 1.75 * c, elbowF: 1.7 - 0.8 * c, armB: 0.8 + 1.6 * c, elbowB: 1.7 - 0.6 * c,
        crouch: p.grounded ? 9 * c : 0, grounded: p.grounded ? 1 : 0,
        legF: p.grounded ? 0.3 : 0.6, kneeF: p.grounded ? -0.55 : -1.0, legB: p.grounded ? -0.2 : 0.1, kneeB: p.grounded ? -0.5 : -0.9,
      });
      face = FACE.normal; rate = 30;
    } else if (p.releaseT > 0) {
      // release + follow-through: arms snap to full extension, wrists flicked forward
      target = P({ lean: -0.1, armF: 2.75, elbowF: 0.05, armB: 2.45, elbowB: 0.35, crouch: p.grounded ? -4 : 0, grounded: p.grounded ? 1 : 0, legF: p.grounded ? 0.1 : 0.5, kneeF: p.grounded ? -0.1 : -0.8, legB: p.grounded ? -0.05 : 0.0, kneeB: p.grounded ? -0.1 : -0.7 });
      face = p.lastPerfect ? FACE.smirk : FACE.normal; rate = 45; ballHand = 'none';
    } else if (p.stealActiveT > 0 || p.whiffT > 0.2) {
      target = P({ lean: 0.35, armF: 1.55, elbowF: 0.1, armB: 0.6, elbowB: 1.2, legF: 0.5, kneeF: -0.5, legB: -0.35, kneeB: -0.3 });
      rate = 40;
    } else if (!p.grounded) {
      const defending = (b.owner === op.idx) || (b.state === 'flight' && b.shooter === op.idx);
      if (defending && p.vy < 250) {
        target = P({ grounded: 0, armF: 2.95, elbowF: 0.05, armB: 2.85, elbowB: 0.1, legF: 0.55, kneeF: -1.1, legB: 0.05, kneeB: -0.9 });
        face = FACE.yell;
      } else {
        const up = Phaser.Math.Clamp(-p.vy / PLAYER.jumpVel, -1, 1); // 1 = take-off, -1 = falling fast
        const tuck = 1 - Math.abs(up);                                 // most tucked at the apex
        target = P({
          grounded: 0, lean: 0.06,
          legF: 0.35 + 0.35 * tuck, kneeF: -0.5 - 0.7 * tuck, legB: -0.15 + 0.2 * tuck, kneeB: -0.5 - 0.5 * tuck,
          armF: up > 0 ? 1.1 + up * 0.8 : 1.4 - up * 0.3, elbowF: 0.7, armB: up > 0 ? 0.6 + up * 0.6 : 1.2, elbowB: 0.6,
        });
        if (hasBall) { target.armF = 2.2; target.elbowF = 0.9; }
      }
      rate = 26;
    } else {
      // on the ground: run cycle driven by distance travelled
      const stride = 0.032;
      this.runPhase += speed * dt * stride;
      const run = Phaser.Math.Clamp(speed / PLAYER.runSpeed, 0, 1);
      const ph = this.runPhase;
      const sF = Math.sin(ph), sB = Math.sin(ph + Math.PI);
      const knee = (s: number, phase: number) => -0.2 - 1.0 * Math.max(0, Math.sin(phase + 1.3)) * run - 0.15 * (1 - run);
      const base = oppThreat ? P({ armF: 1.3, elbowF: 0.6, armB: 1.0, elbowB: 0.5, legF: 0.32, kneeF: -0.55, legB: -0.3, kneeB: -0.35, lean: 0.14 })
        : P({ crouch: Math.sin(t * 3) * 1.2 });
      target = {
        ...base,
        legF: base.legF * (1 - run) + 0.6 * sF * run, kneeF: base.kneeF * (1 - run) + knee(sF, ph) * run,
        legB: base.legB * (1 - run) + 0.6 * sB * run, kneeB: base.kneeB * (1 - run) + knee(sB, ph + Math.PI) * run,
        armF: base.armF * (1 - run) + (0.25 - 0.65 * sF) * run, elbowF: base.elbowF * (1 - run) + 1.35 * run,
        armB: base.armB * (1 - run) + (0.25 - 0.65 * sB) * run, elbowB: base.elbowB * (1 - run) + 1.35 * run,
        lean: base.lean * (1 - run) + 0.2 * run,
        crouch: base.crouch - Math.abs(Math.sin(ph)) * 4 * run,
      };
      if (p.landT > 0) target.crouch += 9;
      if (hasBall) {
        // dribble: the front hand pumps in time with the ball
        const period = run > 0.3 ? 0.36 : 0.46;
        this.dribble = (this.dribble + dt / period) % 1;
        const d = Math.abs(Math.sin(Math.PI * this.dribble));
        target.armF = 0.62 + 0.22 * d * 0.5;
        target.elbowF = 0.62 - 0.4 * d * 0.5;
        target.armB = 1.0; target.elbowB = 0.9;
        ballHand = 'dribble';
        face = FACE.smirk;
      }
      rate = 24;
    }

    // expressions linger briefly so they read
    if (face !== FACE.normal) { this.holdFace = face; this.faceHold = 0.35; }
    else if (this.faceHold > 0) { this.faceHold -= dt; face = this.holdFace; }
    this.rig.setFace(face);

    // ---------------- squash & stretch
    if (p.grounded && !this.wasGrounded) { this.sx = 1.12; this.sy = 0.88; }
    if (!p.grounded && this.wasGrounded && p.vy < 0) { this.sx = 0.92; this.sy = 1.1; }
    this.wasGrounded = p.grounded;
    const k = 1 - Math.exp(-dt * 14);
    this.sx += (1 - this.sx) * k; this.sy += (1 - this.sy) * k;

    if (p.releaseT > this.prevRelease) this.rig.blend(target, 1, 3); // the release pose lands on the release frame
    this.prevRelease = p.releaseT;
    this.rig.blend(target, dt, rate);
    this.rig.apply();
    this.rig.setWorld(p.x, p.y + 1, p.facing, this.sx, this.sy, RIG_SCALE);
    this.flash = Math.max(0, this.flash - dt);
    this.rig.setAlpha(p.respawnT > 0 ? 0.55 + 0.45 * Math.sin(p.respawnT * 40) : 1);

    // ---------------- held ball position
    this.ballPos = null;
    if (hasBall && ballHand !== 'none') {
      const fist = this.rig.toWorld(this.rig.fistF);
      if (ballHand === 'dribble') {
        const d = Math.pow(Math.abs(Math.sin(Math.PI * this.dribble)), 0.85);
        const handY = fist.y + BALL.radius + 4;
        const floorY = p.y - BALL.radius;
        this.ballPos = { x: fist.x + p.facing * 4, y: handY + (floorY - handY) * d };
      } else {
        this.ballPos = { x: fist.x + p.facing * 6, y: fist.y - BALL.radius + 2 };
      }
    }

    // ---------------- shadow on the surface below
    let floor = Infinity;
    for (const pl of w.platforms) if (pl.state !== 'gone' && p.x > pl.x0 - 10 && p.x < pl.x1 + 10 && pl.y >= p.y - 2 && pl.y < floor) floor = pl.y;
    if (floor < Infinity && !p.falling) {
      const hgt = floor - p.y;
      this.shadow.setVisible(true).setPosition(p.x, floor + 2).setScale(Math.max(0.35, 1 - hgt / 300)).setAlpha(Math.max(0.08, 0.3 - hgt / 900));
    } else this.shadow.setVisible(false);

    // ---------------- marker
    const top = p.y - 172 * RIG_SCALE;
    this.marker.setPosition(p.x, top - 22);

    // ---------------- compact shot meter above the head
    this.meter.clear();
    if (p.charging || p.meterFlashT > 0) {
      const half = p.charging ? w.shotWindow(p) : p.lastWindow;
      const val = p.charging ? p.charge : Math.min(1, p.lastMeter);
      const mw = 74, mh = 11, mx = p.x - mw / 2, my = top + 2;
      const g = this.meter;
      g.fillStyle(0x181b28, 0.92).fillRoundedRect(mx - 3, my - 3, mw + 6, mh + 6, 6);
      g.fillStyle(0x3a3f55, 1).fillRoundedRect(mx, my, mw, mh, 4);
      const z0 = mx + mw * (SHOT.sweetCenter - half), z1 = mx + mw * Math.min(1, SHOT.sweetCenter + half);
      g.fillStyle(0x83e96c, 1).fillRect(z0, my, z1 - z0, mh);
      const col = p.charging ? 0xfff5e7 : p.lastPerfect ? 0x83e96c : 0xff6a4d;
      g.fillStyle(col, 1).fillRoundedRect(mx + 1, my + 2, Math.max(4, (mw - 2) * val), mh - 4, 3);
      g.lineStyle(2.5, 0x252330, 1).strokeRoundedRect(mx, my, mw, mh, 4);
      g.fillStyle(0xffd04a, 1).fillTriangle(mx + mw * val - 5, my - 7, mx + mw * val + 5, my - 7, mx + mw * val, my - 1);
    }
    if (hasBall && p.shotClock < 3.5 && w.phase === 'play') {
      this.clock.setVisible(true).setText(String(Math.ceil(p.shotClock))).setPosition(p.x + p.facing * 46, top + 30);
    } else this.clock.setVisible(false);
    void COURT;
  }

  destroy(): void {
    this.rig.destroy(); this.shadow.destroy(); this.marker.destroy(); this.meter.destroy(); this.clock.destroy();
  }
}

export { CHARACTERS };
