import Phaser from 'phaser';
import { CHARACTERS, CharId } from '../config/characters';
import { MATCH, VIEW } from '../config/gameplay';
import { DEPTH } from '../render/CourtView';
import { Input } from '../sim/World';
import { comic, PAL } from './ui';
import { ART } from '../render/scale';

/** Minimal top-of-screen scoreboard: face, name, score, first-to-5 pips, pause. */
export class Hud {
  scores: Phaser.GameObjects.Text[] = [];
  private pips: Phaser.GameObjects.Graphics;
  private root: Phaser.GameObjects.Container;
  private sides: Phaser.GameObjects.Container[] = [];
  pauseBtn: Phaser.GameObjects.Container;
  private score: [number, number] = [0, 0];

  constructor(private scene: Phaser.Scene, private chars: [CharId, CharId], labels: [string, string], onPause: () => void, solo = false) {
    const cx = VIEW.w / 2;
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud);
    const g = scene.add.graphics();
    this.root.add(g);
    // centre plaque
    g.fillStyle(0x000000, 0.3).fillRoundedRect(cx - 62 + 4, 20 + 5, 124, 30, 8);
    g.fillStyle(PAL.uiDark, 1).fillRoundedRect(cx - 62, 20, 124, 30, 8);
    g.lineStyle(3, PAL.outline).strokeRoundedRect(cx - 62, 20, 124, 30, 8);
    this.root.add(comic(scene, cx, 36, `FIRST TO ${MATCH.pointsToWin}`, 20, '#FFF5E7', 0));
    this.pips = scene.add.graphics();
    this.root.add(this.pips);
    for (const i of [0, 1] as const) {
      const s = i === 0 ? -1 : 1;
      const def = CHARACTERS[chars[i]];
      const side = scene.add.container(cx + s * 72, 0);
      const sg = scene.add.graphics();
      // name plate (slanted) + score box
      const plate = (x0: number, w: number, h: number, y: number, col: number) => {
        const sk = 10;
        const pts = [[x0 + sk, y], [x0 + w, y], [x0 + w - sk, y + h], [x0, y + h]].map(([x, yy]) => new Phaser.Math.Vector2(x, yy));
        sg.fillStyle(0x000000, 0.3).fillPoints(pts.map((p) => p.clone().add({ x: 4, y: 5 })), true);
        sg.fillStyle(col, 1).fillPoints(pts, true);
        sg.lineStyle(3, PAL.outline).strokePoints(pts, true);
      };
      const boxX = s < 0 ? -64 : 0;
      plate(boxX, 64, 58, 8, PAL.uiDark);
      const nameX = s < 0 ? -64 - 150 : 64;
      plate(nameX, 150, 40, 14, def.color);
      side.add(sg);
      const score = comic(scene, boxX + 32, 37, '0', 46, '#FFF5E7', 0);
      this.scores[i] = score;
      side.add(score);
      side.add(comic(scene, nameX + 75 + s * 12, 34, def.name, 30, '#FFF5E7', 5));
      side.add(comic(scene, nameX + 75 + s * 12, 64, labels[i], 15, def.css, 4));
      const head = scene.add.image(s < 0 ? nameX - 4 : nameX + 154, 34, `${def.id}_head_0_ui`).setScale(ART * 0.9).setFlipX(s > 0);
      side.add(head);
      if (solo && i === 1) side.setVisible(false);
      this.sides.push(side);
      this.root.add(side);
    }
    this.drawPips();
    // pause button
    const pb = scene.add.container(VIEW.w - 42, 40).setDepth(DEPTH.hud);
    const pg = scene.add.graphics();
    pg.fillStyle(0x000000, 0.3).fillRoundedRect(-22 + 3, -22 + 4, 44, 44, 9);
    pg.fillStyle(PAL.uiDark, 1).fillRoundedRect(-22, -22, 44, 44, 9);
    pg.lineStyle(3, PAL.outline).strokeRoundedRect(-22, -22, 44, 44, 9);
    pg.fillStyle(PAL.uiWhite, 1).fillRoundedRect(-9, -11, 6, 22, 2).fillRoundedRect(3, -11, 6, 22, 2);
    pb.add(pg).setSize(44, 44).setInteractive({ useHandCursor: true }).on('pointerdown', onPause);
    this.pauseBtn = pb;
  }

  private drawPips(): void {
    const g = this.pips.clear();
    const cx = VIEW.w / 2;
    for (const i of [0, 1] as const) {
      const s = i === 0 ? -1 : 1;
      const col = CHARACTERS[this.chars[i]].color;
      // pips sit under the centre plaque, one row per player
      for (let k = 0; k < MATCH.pointsToWin; k++) {
        const x = cx + s * 12 + s * k * 11 + (s < 0 ? -0 : 0);
        const y = 62;
        g.fillStyle(k < this.score[i] ? col : 0x3a3f55, 1).fillCircle(x, y, 4.5);
        g.lineStyle(2, PAL.outline).strokeCircle(x, y, 4.5);
      }
    }
  }

  setScore(score: [number, number], bump?: 0 | 1): void {
    this.score = [score[0], score[1]];
    this.scores.forEach((t, i) => t.setText(String(score[i])));
    this.drawPips();
    if (bump !== undefined) {
      const t = this.scores[bump];
      this.scene.tweens.add({ targets: t, scale: 1.5, duration: 110, yoyo: true, ease: 'Back.out' });
    }
  }
}

/** On-screen buttons for touch devices, placed in the empty space below the court. */
export class TouchControls {
  state: Input = { left: false, right: false, jump: false, shoot: false };
  private zones: { key: keyof Input; x: number; y: number; r: number; g: Phaser.GameObjects.Container }[] = [];
  visible: boolean;

  constructor(private scene: Phaser.Scene, force = false) {
    this.visible = force || scene.sys.game.device.input.touch;
    if (!this.visible) return;
    scene.input.addPointer(3);
    const H = VIEW.h, W = VIEW.w;
    const mk = (key: keyof Input, x: number, y: number, r: number, col: number, icon: (g: Phaser.GameObjects.Graphics) => void) => {
      const c = scene.add.container(x, y).setDepth(DEPTH.hud);
      const g = scene.add.graphics();
      g.fillStyle(0x000000, 0.35).fillCircle(3, 5, r);
      g.fillStyle(col, 0.85).fillCircle(0, 0, r);
      g.lineStyle(4, PAL.outline, 1).strokeCircle(0, 0, r);
      g.fillStyle(PAL.uiWhite, 1);
      icon(g);
      c.add(g);
      this.zones.push({ key, x, y, r: r + 16, g: c });
    };
    const tri = (dx: number, dy: number) => (g: Phaser.GameObjects.Graphics) => {
      const p = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
      if (dx) g.fillPoints([p(dx * 16, 0), p(-dx * 10, -15), p(-dx * 10, 15)], true);
      else g.fillPoints([p(0, dy * 16), p(-15, -dy * 10), p(15, -dy * 10)], true);
    };
    mk('left', 86, H - 74, 50, PAL.gray, tri(-1, 0));
    mk('right', 206, H - 74, 50, PAL.gray, tri(1, 0));
    mk('jump', W - 206, H - 70, 52, PAL.teal, tri(0, -1));
    mk('shoot', W - 84, H - 120, 58, PAL.orange, (g) => { g.lineStyle(4, PAL.uiWhite).strokeCircle(0, 0, 20); g.lineBetween(-20, 0, 20, 0); g.lineBetween(0, -20, 0, 20); });
  }

  update(): void {
    if (!this.visible) return;
    const s: Input = { left: false, right: false, jump: false, shoot: false };
    for (const p of this.scene.input.manager.pointers) {
      if (!p.isDown) continue;
      const wp = this.scene.cameras.main.getWorldPoint(p.x, p.y);
      for (const z of this.zones) if (Phaser.Math.Distance.Between(wp.x, wp.y, z.x, z.y) < z.r) s[z.key] = true;
    }
    for (const z of this.zones) z.g.setScale(s[z.key] ? 0.9 : 1).setAlpha(s[z.key] ? 1 : 0.8);
    this.state = s;
  }
}
