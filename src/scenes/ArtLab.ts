import Phaser from 'phaser';
import { allCharacterArt, EXPRESSIONS, Expr } from '../art/characterArt';
import { rasterize } from '../art/textures';
import { BASE_POSE, Pose, Rig } from '../render/Rig';
import { setupCamera } from '../render/scale';
import { comic } from '../ui/ui';

const P = (o: Partial<Pose>): Pose => ({ ...BASE_POSE, ...o });

/** Character art review sheet (open the game with ?lab). Not part of normal play. */
export class ArtLabScene extends Phaser.Scene {
  constructor() { super('ArtLab'); }

  async create(): Promise<void> {
    setupCamera(this);
    this.cameras.main.setBackgroundColor('#6F7494');
    const arts = allCharacterArt();
    await rasterize(this, arts);
    await rasterize(this, arts, 3);
    const page = new URLSearchParams(location.search).get('lab') || 'poses';
    if (page === 'faces') return this.faces();
    // big portraits
    const big = (id: 'jet' | 'brick', x: number, pose: Pose, e: Expr, face: 1 | -1) => {
      const r = new Rig(this, id, 'portrait');
      r.setFace(e); r.snap(pose); r.setWorld(x, 400, face, 1, 1, 2.6); r.apply(); r.apply();
    };
    big('jet', 200, P({ armF: 0.5, elbowF: 1.6, armB: 0.1, elbowB: 0.5, lean: 0.04 }), 'confident', 1);
    big('brick', 520, P({ armF: 0.6, elbowF: 1.9, armB: 0.4, elbowB: 1.7, legF: 0.3, legB: -0.3, crouch: 3 }), 'focused', -1);
    // in-game size pose strip
    const poses: [string, Pose, Expr, ['fist' | 'open' | 'cup', 'fist' | 'open' | 'cup']][] = [
      ['idle', P({}), 'neutral', ['fist', 'fist']],
      ['run A', P({ lean: 0.22, legF: 0.65, kneeF: -0.3, legB: -0.55, kneeB: -1.1, armF: -0.5, elbowF: 1.4, armB: 0.9, elbowB: 1.3 }), 'focused', ['fist', 'fist']],
      ['run B', P({ lean: 0.22, legF: -0.1, kneeF: -1.3, legB: 0.2, kneeB: -0.3, armF: 0.7, elbowF: 1.4, armB: -0.3, elbowB: 1.3, crouch: -3 }), 'focused', ['fist', 'fist']],
      ['jump', P({ grounded: 0, legF: 0.7, kneeF: -1.2, legB: 0.1, kneeB: -0.9, armF: 1.6, elbowF: 0.7, armB: 1.0, elbowB: 0.6 }), 'confident', ['open', 'fist']],
      ['set', P({ lean: -0.1, armF: 1.85, elbowF: 0.3, wristF: -0.85, armB: 1.7, elbowB: 0.4, wristB: -0.3, crouch: 4 }), 'focused', ['cup', 'cup']],
      ['block', P({ grounded: 0, lean: -0.08, armF: 2.08, elbowF: 0.04, wristF: -0.3, armB: 2.0, elbowB: 0.08, wristB: -0.25, legF: 0.55, kneeF: -1.15, legB: 0.05, kneeB: -0.9 }), 'straining', ['open', 'open']],
      ['overhead', P({ grounded: 0, lean: -0.3, armF: 1.75, elbowF: 0.55, armB: 1.65, elbowB: 0.6, legF: 0.6, kneeF: -1.3, legB: 0.0, kneeB: -1.2 }), 'confident', ['cup', 'cup']],
      ['release', P({ lean: -0.1, armF: 2.1, elbowF: 0.02, wristF: 1.05, armB: 1.9, elbowB: 0.3, wristB: 0.4, crouch: -3 }), 'confident', ['open', 'open']],
    ];
    for (const [row, id] of (['jet', 'brick'] as const).entries()) {
      poses.forEach(([name, pose, e, hands], i) => {
        const x = 760 + (i % 4) * 130, y = 250 + Math.floor(i / 4) * 170 + row * 340 - (row ? 0 : 0);
        const r = new Rig(this, id, 'game');
        r.setFace(e); r.setHands(hands[0], hands[1]); r.snap(pose); r.setWorld(x, y - (i >= 4 ? 170 : 0) + (i >= 4 ? 170 : 0), 1, 1, 1, 1); r.apply(); r.apply();
        if (row === 0) comic(this, x, y + 12, name, 14, '#FFF5E7', 3);
      });
    }
    this.add.line(0, 0, 0, 400, 1280, 400, 0x20212b, 0.4).setOrigin(0);
  }

  private faces(): void {
    for (const [row, id] of (['jet', 'brick'] as const).entries()) {
      EXPRESSIONS.forEach((e, i) => {
        const x = 90 + i * 138, y = 300 + row * 330;
        const r = new Rig(this, id, 'portrait');
        r.setFace(e); r.snap(P({})); r.setWorld(x, y, 1, 1, 1, 1.9); r.apply(); r.apply();
        comic(this, x, y + 14, e.toUpperCase(), 15, '#FFF5E7', 3);
      });
    }
  }
}
