// Pure pose data and arm kinematics (no Phaser), shared by the rig, the
// player view and the tests that check drawn hands against gameplay boxes.

import { BODY } from '../art/characterArt';

export interface Pose {
  lean: number; headTilt: number;
  armF: number; elbowF: number; armB: number; elbowB: number;
  wristF: number; wristB: number;
  legF: number; kneeF: number; legB: number; kneeB: number;
  /** extra downward hip offset (crouch), units */
  crouch: number;
  /** 1: lift the body so the lowest foot touches the floor; 0: hip at standing height */
  grounded: number;
}

export const BASE_POSE: Pose = {
  lean: 0.06, headTilt: 0, armF: 0.32, elbowF: 0.9, armB: 0.12, elbowB: 0.7, wristF: 0.1, wristB: 0.1,
  legF: 0.16, kneeF: -0.22, legB: -0.14, kneeB: -0.18, crouch: 0, grounded: 1,
};

export const P = (o: Partial<Pose>): Pose => ({ ...BASE_POSE, ...o });

/** shoulder x offsets of the front and back arm */
export const SHOULDER_X = { F: 5, B: -6 };

export const dir = (a: number) => ({ x: Math.sin(a), y: Math.cos(a) });

/** Hip height for a pose (feet-centre origin, y up is negative). */
export function hipY(p: Pose): number {
  const L = BODY;
  const ankle = (h: number, k: number) => Math.cos(h) * L.thigh + Math.cos(h + k) * L.shin;
  const lowest = Math.max(ankle(p.legF, p.kneeF), ankle(p.legB, p.kneeB)) + L.ankleToSole;
  return -lowest * p.grounded + (-L.hip) * (1 - p.grounded) + p.crouch;
}

/** Centres of both hands in local, right-facing space (same maths as the rig). */
export function hands(p: Pose): { F: { x: number; y: number }; B: { x: number; y: number } } {
  const L = BODY, hy = hipY(p);
  const s = Math.sin(p.lean), c = Math.cos(p.lean);
  const sh = { x: c * 1 - -(L.torso - L.shoulderDown) * s, y: s * 1 + -(L.torso - L.shoulderDown) * c };
  const one = (a: number, e: number, w: number, ox: number) => {
    const d1 = dir(a), d2 = dir(a + e), d3 = dir(a + e + w);
    return {
      x: sh.x + ox + d1.x * L.upperArm + d2.x * L.forearm + d3.x * L.hand,
      y: hy + sh.y + d1.y * L.upperArm + d2.y * L.forearm + d3.y * L.hand,
    };
  };
  return { F: one(p.armF - p.lean, p.elbowF, p.wristF, SHOULDER_X.F), B: one(p.armB - p.lean, p.elbowB, p.wristB, SHOULDER_X.B) };
}

// ---------------------------------------------------------------- key poses

/** jump block while the block window is live */
export const BLOCK_POSE = P({ grounded: 0, lean: -0.08, armF: 2.08, elbowF: 0.04, wristF: -0.3, armB: 2.0, elbowB: 0.08, wristB: -0.25, legF: 0.55, kneeF: -1.15, legB: 0.05, kneeB: -0.9 });
/** jump block before / after the window: hands still coming up */
export const BLOCK_POSE_OFF = { ...BLOCK_POSE, armF: 1.85, armB: 1.75 };

export function gatherPose(grounded: boolean): Pose {
  return P({ lean: 0.1, armF: 1.15, elbowF: 1.45, wristF: -0.2, armB: 0.95, elbowB: 1.55, crouch: grounded ? 7 : 0, grounded: grounded ? 1 : 0,
    legF: grounded ? 0.3 : 0.6, kneeF: grounded ? -0.6 : -1.1, legB: grounded ? -0.25 : 0.1, kneeB: grounded ? -0.55 : -0.9 });
}

/** ball up in front of the forehead, wrist cocked; the hands stay ahead of the face */
export function setPose(grounded: boolean): Pose {
  return P({ lean: -0.1, armF: 1.85, elbowF: 0.3, wristF: -0.85, armB: 1.7, elbowB: 0.4, wristB: -0.3, crouch: grounded ? 4 : 0, grounded: grounded ? 1 : 0,
    legF: grounded ? 0.22 : 0.6, kneeF: grounded ? -0.45 : -1.1, legB: grounded ? -0.18 : 0.1, kneeB: grounded ? -0.4 : -0.9 });
}
