// V4 character rig: illustrated parts posed by forward kinematics.
//
// Proportions are fixed by BODY and the part art, so a character never grows,
// shrinks or changes shape between poses. Angles are radians in a right-facing
// frame: 0 = limb hanging straight down, positive = swung forward. Facing left
// mirrors the container. Joints are hidden by overlapping parts (see
// characterArtV4.ts), so limbs never visibly detach.
//
// Secondary motion (JET's headband tails, BRICK's curls) runs on small damped
// springs driven by how the head actually moves.

import Phaser from 'phaser';
import { BODY, CharId, Expr, EXPRESSIONS, HandKind, PartDef, characterParts } from '../art/characterArt';
import { RS } from './scale';
import { BASE_POSE, Pose, SHOULDER_X, dir } from './poses';

export { BASE_POSE } from './poses';
export type { Pose } from './poses';

const KEYS = Object.keys(BASE_POSE) as (keyof Pose)[];

/** Texture tiers: game (1x) and portrait (3x) so neither is ever up- or heavily down-scaled. */
export const TIERS = { game: 1, portrait: 3 } as const;
export type Tier = keyof typeof TIERS;
export const tierKey = (key: string, tier: Tier) => tier === 'game' ? key : `${key}@${TIERS[tier]}`;

const BACK_TINT = 0xbdb9cc;

export class Rig {
  root: Phaser.GameObjects.Container;
  pose: Pose = { ...BASE_POSE };
  expr: Expr = 'neutral';
  handKind: [HandKind, HandKind] = ['fist', 'fist'];
  private img: Record<string, Phaser.GameObjects.Image> = {};
  private faces: Partial<Record<Expr, Phaser.GameObjects.Image>> = {};
  private hands: Record<'F' | 'B', Record<HandKind, Phaser.GameObjects.Image>> = { F: {} as any, B: {} as any };
  private parts: Record<string, PartDef>;
  private extra: Phaser.GameObjects.Image | null = null;
  /** hand centres in local (right-facing) space after apply() */
  fistF = { x: 0, y: 0 };
  fistB = { x: 0, y: 0 };
  /** neck / head-top in local space after apply() */
  neck = { x: 0, y: 0 };
  hipY = -BODY.hip;
  facing = 1;
  // springs
  private sec = { a: 0, va: 0, s: 1, vs: 0 };
  private lastHead: { x: number; y: number } | null = null;
  private lastV = { x: 0, y: 0 };
  private texScale: number;
  private frontArm: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene, public id: CharId, tier: Tier = 'game') {
    this.parts = characterParts(id).parts;
    this.texScale = 1 / (RS * TIERS[tier]);
    this.root = scene.add.container(0, 0);
    const mk = (name: string, part: string, tint?: number) => {
      const p = this.parts[part];
      const im = scene.add.image(0, 0, tierKey(p.key, tier)).setOrigin(p.pivotX / p.w, p.pivotY / p.h).setScale(this.texScale);
      if (tint) im.setTint(tint);
      this.img[name] = im;
      return im;
    };
    const mkHands = (side: 'F' | 'B') => (['fist', 'open', 'cup'] as HandKind[]).map((k) => {
      const im = mk(`hand${side}_${k}`, `hand_${k}`, side === 'B' ? BACK_TINT : undefined).setVisible(k === 'fist');
      this.hands[side][k] = im;
      return im;
    });
    const order: Phaser.GameObjects.Image[] = [];
    order.push(mk('upperArmB', 'upperArm', BACK_TINT), mk('forearmB', 'forearm', BACK_TINT), ...mkHands('B'));
    order.push(mk('thighB', 'thigh', BACK_TINT), mk('shinB', 'shin', BACK_TINT), mk('shoeB', 'shoe', BACK_TINT));
    if (id === 'jet') { this.extra = mk('tail', 'tail'); order.push(this.extra); }
    order.push(mk('shinF', 'shin'), mk('shoeF', 'shoe'), mk('thighF', 'thigh'));
    order.push(mk('torso', 'torso'));
    order.push(mk('head', 'head'));
    for (const e of EXPRESSIONS) {
      const p = this.parts[`face_${e}`];
      const im = scene.add.image(0, 0, tierKey(p.key, tier)).setOrigin(p.pivotX / p.w, p.pivotY / p.h).setScale(this.texScale).setVisible(e === 'neutral');
      this.faces[e] = im;
      order.push(im);
    }
    if (id === 'brick') { this.extra = mk('curls', 'curls'); order.push(this.extra); }
    this.frontArm = [mk('upperArmF', 'upperArm'), mk('forearmF', 'forearm'), ...mkHands('F')];
    order.push(...this.frontArm);
    this.root.add(order);
  }

  setFace(e: Expr): void {
    if (e === this.expr) return;
    this.faces[this.expr]!.setVisible(false);
    this.expr = e;
    this.faces[e]!.setVisible(true);
  }

  setHands(f: HandKind, b: HandKind): void {
    if (f !== this.handKind[0]) { this.hands.F[this.handKind[0]].setVisible(false); this.hands.F[f].setVisible(true); }
    if (b !== this.handKind[1]) { this.hands.B[this.handKind[1]].setVisible(false); this.hands.B[b].setVisible(true); }
    this.handKind = [f, b];
  }

  /** Move the current pose toward `target` with a frame-rate independent rate. */
  blend(target: Pose, dt: number, rate: number): void {
    const k = 1 - Math.exp(-rate * dt);
    for (const key of KEYS) this.pose[key] += (target[key] - this.pose[key]) * k;
  }

  snap(target: Pose): void { this.pose = { ...target }; }

  /** Forward kinematics: place every part from the pose. Origin = feet centre on the floor. */
  apply(dt = 1 / 60): void {
    const P = this.pose, L = BODY;
    const legPts = (h: number, k: number, ox: number) => {
      const d1 = dir(h), d2 = dir(h + k);
      const knee = { x: ox + d1.x * L.thigh, y: d1.y * L.thigh };
      const ankle = { x: knee.x + d2.x * L.shin, y: knee.y + d2.y * L.shin };
      return { hip: { x: ox, y: 0 }, knee, ankle, a1: h, a2: h + k };
    };
    const lf = legPts(P.legF, P.kneeF, 3), lb = legPts(P.legB, P.kneeB, -4);
    const lowest = Math.max(lf.ankle.y, lb.ankle.y) + L.ankleToSole;
    const hipY = -lowest * P.grounded + (-L.hip) * (1 - P.grounded) + P.crouch;
    this.hipY = hipY;
    const place = (name: string, x: number, y: number, rot: number) => this.img[name].setPosition(x, y).setRotation(rot);
    // the planted foot stays flat on the floor; a lifted foot points with the shin
    const footRot = (a2: number, ankleY: number) => {
      const lift = P.grounded ? Phaser.Math.Clamp((lowest - L.ankleToSole - ankleY) / 8, 0, 1) : 1;
      return Phaser.Math.Clamp(-a2 * 0.45, -0.85, 0.6) * lift;
    };
    place('thighF', lf.hip.x, hipY, -lf.a1);
    place('shinF', lf.knee.x, hipY + lf.knee.y, -lf.a2);
    place('shoeF', lf.ankle.x, hipY + lf.ankle.y, footRot(lf.a2, lf.ankle.y));
    place('thighB', lb.hip.x, hipY, -lb.a1);
    place('shinB', lb.knee.x, hipY + lb.knee.y, -lb.a2);
    place('shoeB', lb.ankle.x, hipY + lb.ankle.y, footRot(lb.a2, lb.ankle.y));
    // torso leans around the hip
    const s = Math.sin(P.lean), c = Math.cos(P.lean);
    const rot = (x: number, y: number) => ({ x: x * c - y * s, y: x * s + y * c });
    place('torso', 0, hipY, P.lean);
    const nk = rot(1, -(L.torso - L.neckDrop));
    const neck = { x: nk.x, y: hipY + nk.y };
    this.neck = neck;
    const headRot = P.lean * 0.55 + P.headTilt;
    this.img.head.setPosition(neck.x, neck.y).setRotation(headRot);
    for (const e of EXPRESSIONS) this.faces[e]!.setPosition(neck.x, neck.y).setRotation(headRot);
    // secondary motion: springs pushed by the head's acceleration
    const hr = (x: number, y: number) => ({ x: neck.x + x * Math.cos(headRot) - y * Math.sin(headRot), y: neck.y + x * Math.sin(headRot) + y * Math.cos(headRot) });
    const wx = this.root.x + neck.x * this.root.scaleX, wy = this.root.y + neck.y * this.root.scaleY;
    if (this.lastHead && dt > 0) {
      const vx = (wx - this.lastHead.x) / dt * this.facing, vy = (wy - this.lastHead.y) / dt;
      const ax = (vx - this.lastV.x) / dt, ay = (vy - this.lastV.y) / dt;
      this.lastV = { x: vx, y: vy };
      // tails trail behind the motion; curls squash on sudden vertical changes
      const targetA = Phaser.Math.Clamp(vx * 0.0011 - vy * 0.0005, -0.9, 0.9);
      this.sec.va += ((targetA - this.sec.a) * 160 - this.sec.va * 14 - ax * 0.00012) * dt;
      this.sec.a += this.sec.va * dt;
      this.sec.vs += ((1 - this.sec.s) * 260 - this.sec.vs * 16 + ay * 0.00003) * dt;
      this.sec.s = Phaser.Math.Clamp(this.sec.s + this.sec.vs * dt, 0.86, 1.14);
    }
    this.lastHead = { x: wx, y: wy };
    if (this.extra) {
      if (this.id === 'jet') {
        const k = hr(-22, -36);
        this.extra.setPosition(k.x, k.y).setRotation(headRot + this.sec.a + Math.sin(this.root.x * 0.02) * 0.04);
      } else {
        const k = hr(0, -36);
        this.extra.setPosition(k.x, k.y).setRotation(headRot + this.sec.a * 0.25).setScale(this.texScale * (2 - this.sec.s), this.texScale * this.sec.s);
      }
    }
    // arms (angles relative to the torso: a forward lean swings the shoulder line back)
    const shoulder = rot(1, -(L.torso - L.shoulderDown));
    const arm = (a: number, e: number, wr: number, side: 'F' | 'B', ox: number) => {
      const sh = { x: shoulder.x + ox, y: hipY + shoulder.y };
      const d1 = dir(a), d2 = dir(a + e);
      const elbow = { x: sh.x + d1.x * L.upperArm, y: sh.y + d1.y * L.upperArm };
      const wrist = { x: elbow.x + d2.x * L.forearm, y: elbow.y + d2.y * L.forearm };
      place(`upperArm${side}`, sh.x, sh.y, -a);
      place(`forearm${side}`, elbow.x, elbow.y, -(a + e));
      const hand = this.hands[side][this.handKind[side === 'F' ? 0 : 1]];
      for (const k of ['fist', 'open', 'cup'] as HandKind[]) this.hands[side][k].setPosition(wrist.x, wrist.y).setRotation(-(a + e + wr));
      void hand;
      const d3 = dir(a + e + wr);
      return { x: wrist.x + d3.x * L.hand, y: wrist.y + d3.y * L.hand };
    };
    this.fistF = arm(P.armF - P.lean, P.elbowF, P.wristF, 'F', SHOULDER_X.F);
    this.fistB = arm(P.armB - P.lean, P.elbowB, P.wristB, 'B', SHOULDER_X.B);
  }

  /** Place the rig in the world. Rotation spins around the body centre, not the feet. */
  setWorld(x: number, y: number, facing: number, sx = 1, sy = 1, scale = 1, rotation = 0): void {
    this.facing = facing;
    const cy = -66 * scale;
    const c = Math.cos(rotation), s = Math.sin(rotation);
    this.root.setPosition(x + cy * s, y + cy - cy * c).setScale(facing * scale * sx, scale * sy).setRotation(rotation);
  }

  /** Local point -> world point (accounts for facing, squash and rotation). */
  toWorld(p: { x: number; y: number }): { x: number; y: number } {
    const lx = p.x * this.root.scaleX, ly = p.y * this.root.scaleY;
    const c = Math.cos(this.root.rotation), s = Math.sin(this.root.rotation);
    return { x: this.root.x + lx * c - ly * s, y: this.root.y + lx * s + ly * c };
  }

  setDepth(d: number): void { this.root.setDepth(d); }
  setVisible(v: boolean): void { this.root.setVisible(v); }
  setAlpha(a: number): void { this.root.setAlpha(a); }
  destroy(): void { this.root.destroy(); }
}

/**
 * A character's head as a standalone illustration (HUD, menus, results),
 * built from the same parts as the in-game rig at portrait resolution.
 * The container's origin is the neck.
 */
export function headPortrait(scene: Phaser.Scene, id: CharId, expr: Expr, scale: number, tier: Tier = 'portrait'): Phaser.GameObjects.Container {
  const parts = characterParts(id).parts;
  const s = 1 / (RS * TIERS[tier]);
  const im = (name: string) => {
    const p = parts[name];
    return scene.add.image(0, 0, tierKey(p.key, tier)).setOrigin(p.pivotX / p.w, p.pivotY / p.h).setScale(s);
  };
  const c = scene.add.container(0, 0);
  if (id === 'jet') c.add(im('tail').setPosition(-22, -36).setRotation(0.12));
  c.add([im('head'), im(`face_${expr}`)]);
  if (id === 'brick') c.add(im('curls').setPosition(0, -36));
  c.setScale(scale);
  return c;
}
