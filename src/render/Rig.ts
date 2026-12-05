// Character rig: vector body parts posed by forward kinematics every frame.
//
// All proportions are fixed by the parts and BODY lengths, so a character can
// never grow, shrink or change shape between poses. Angles are radians in a
// right-facing frame: 0 = limb hanging straight down, positive = swung forward.
// Facing left mirrors the whole container.

import Phaser from 'phaser';
import { BODY, PartDef, characterParts } from '../art/characterArt';
import { ART } from './scale';

export interface Pose {
  lean: number; headTilt: number;
  armF: number; elbowF: number; armB: number; elbowB: number;
  legF: number; kneeF: number; legB: number; kneeB: number;
  /** extra downward hip offset (crouch), units */
  crouch: number;
  /** true: lift the body so the lowest foot touches the floor */
  grounded: number;
}

export const BASE_POSE: Pose = {
  lean: 0.08, headTilt: 0, armF: 0.35, elbowF: 1.1, armB: 0.2, elbowB: 0.9,
  legF: 0.18, kneeF: -0.25, legB: -0.12, kneeB: -0.2, crouch: 0, grounded: 1,
};

export interface HeadMeta { w: number; h: number; neckX: number; neckY: number; }

const KEYS: (keyof Pose)[] = ['lean', 'headTilt', 'armF', 'elbowF', 'armB', 'elbowB', 'legF', 'kneeF', 'legB', 'kneeB', 'crouch', 'grounded'];

const dir = (a: number) => ({ x: Math.sin(a), y: Math.cos(a) });

export class Rig {
  root: Phaser.GameObjects.Container;
  pose: Pose = { ...BASE_POSE };
  face = 0;
  private img: Record<string, Phaser.GameObjects.Image> = {};
  private parts: Record<string, PartDef>;
  private heads: Phaser.GameObjects.Image[] = [];
  /** last computed fist positions in local (right-facing) space */
  fistF = { x: 0, y: 0 };
  fistB = { x: 0, y: 0 };
  hipY = -BODY.hip;
  facing = 1;
  sx = 1; sy = 1;

  constructor(scene: Phaser.Scene, public id: 'jet' | 'brick', heads: HeadMeta[], scale = 1) {
    this.parts = characterParts(id).parts;
    this.root = scene.add.container(0, 0);
    const mk = (name: string, part: string, tint?: number) => {
      const p = this.parts[part];
      const im = scene.add.image(0, 0, p.key).setOrigin(p.pivotX / p.w, p.pivotY / p.h).setScale(ART);
      if (tint) im.setTint(tint);
      this.img[name] = im;
      return im;
    };
    const backTint = 0xb9b6c8;
    // draw order: back arm, back leg, torso, front leg, head, front arm
    const order = [
      mk('upperArmB', 'upperArm', backTint), mk('forearmB', 'forearm', backTint),
      mk('thighB', 'thigh', backTint), mk('shinB', 'shin', backTint), mk('shoeB', 'shoe', backTint),
      mk('torso', 'torso'),
      mk('thighF', 'thigh'), mk('shinF', 'shin'), mk('shoeF', 'shoe'),
    ];
    this.root.add(order);
    // heads: one image per expression, only one visible
    heads.forEach((h, i) => {
      // pre-resampled at the exact display size (see PreloadScene.resample)
      const im = scene.add.image(0, 0, `${id}_head_${i}_rig`).setOrigin(h.neckX / h.w, h.neckY / h.h).setScale(ART).setVisible(i === 0);
      this.heads.push(im);
    });
    this.root.add(this.heads);
    this.root.add([mk('upperArmF', 'upperArm'), mk('forearmF', 'forearm')]);
    this.root.setScale(scale);
  }

  setFace(i: number): void {
    if (i === this.face) return;
    this.heads[this.face].setVisible(false);
    this.face = i;
    this.heads[i].setVisible(true);
  }

  /** Move the current pose toward `target` with a frame-rate independent rate. */
  blend(target: Pose, dt: number, rate: number): void {
    const k = 1 - Math.exp(-rate * dt);
    for (const key of KEYS) this.pose[key] += (target[key] - this.pose[key]) * k;
  }

  snap(target: Pose): void { this.pose = { ...target }; }

  /** Forward kinematics: place every part from the pose. Origin = feet centre on the floor. */
  apply(): void {
    const P = this.pose;
    const L = BODY;
    // legs relative to a hip at the origin
    const legPts = (h: number, k: number, ox: number) => {
      const hip = { x: ox, y: 0 };
      const d1 = dir(h), d2 = dir(h + k);
      const knee = { x: hip.x + d1.x * L.thigh, y: hip.y + d1.y * L.thigh };
      const ankle = { x: knee.x + d2.x * L.shin, y: knee.y + d2.y * L.shin };
      return { hip, knee, ankle, a1: h, a2: h + k };
    };
    const lf = legPts(P.legF, P.kneeF, 3), lb = legPts(P.legB, P.kneeB, -4);
    // hip height: lowest sole on the floor when grounded, otherwise fixed
    const lowest = Math.max(lf.ankle.y, lb.ankle.y) + L.ankleToSole;
    const groundedHip = -lowest;
    const hipY = groundedHip * P.grounded + (-L.hip) * (1 - P.grounded) + P.crouch;
    this.hipY = hipY;
    const place = (name: string, x: number, y: number, rot: number) => {
      const im = this.img[name];
      im.setPosition(x, y).setRotation(rot);
    };
    const footRot = (a: number) => Math.max(-0.7, Math.min(0.5, -a * 0.35));
    place('thighF', lf.hip.x, hipY + lf.hip.y, -lf.a1);
    place('shinF', lf.knee.x, hipY + lf.knee.y, -lf.a2);
    place('shoeF', lf.ankle.x, hipY + lf.ankle.y, footRot(lf.a2));
    place('thighB', lb.hip.x, hipY + lb.hip.y, -lb.a1);
    place('shinB', lb.knee.x, hipY + lb.knee.y, -lb.a2);
    place('shoeB', lb.ankle.x, hipY + lb.ankle.y, footRot(lb.a2));
    // torso leans around the hip
    const s = Math.sin(P.lean), c = Math.cos(P.lean);
    const rot = (x: number, y: number) => ({ x: x * c - y * s, y: x * s + y * c });
    place('torso', 0, hipY, P.lean);
    const neck = rot(1, -L.torso);
    const shoulder = rot(1, -(L.torso - L.shoulderDown));
    // head on the neck
    for (const h of this.heads) h.setPosition(neck.x + 2, hipY + neck.y + 8).setRotation(P.lean * 0.6 + P.headTilt);
    // arms
    const arm = (a: number, e: number, sf: string, ff: string, ox: number) => {
      const sh = { x: shoulder.x + ox, y: hipY + shoulder.y };
      const d1 = dir(a), d2 = dir(a + e);
      const elbow = { x: sh.x + d1.x * L.upperArm, y: sh.y + d1.y * L.upperArm };
      place(sf, sh.x, sh.y, -a);
      place(ff, elbow.x, elbow.y, -(a + e));
      return { x: elbow.x + d2.x * L.fist, y: elbow.y + d2.y * L.fist };
    };
    // arm angles are relative to the torso (a forward lean swings the shoulder line back)
    this.fistF = arm(P.armF - P.lean, P.elbowF, 'upperArmF', 'forearmF', 2);
    this.fistB = arm(P.armB - P.lean, P.elbowB, 'upperArmB', 'forearmB', -5);
  }

  /** Place the rig in the world. */
  setWorld(x: number, y: number, facing: number, sx = 1, sy = 1, scale = 1, rotation = 0): void {
    this.facing = facing;
    // spin around the body centre (not the feet)
    const cy = -70 * scale;
    const c = Math.cos(rotation), s = Math.sin(rotation);
    const ox = -(-cy * s), oy = cy - cy * c;
    this.root.setPosition(x + ox, y + oy).setScale(facing * scale * sx, scale * sy).setRotation(rotation);
  }

  /** Local point -> world point (accounts for facing and squash). */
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
