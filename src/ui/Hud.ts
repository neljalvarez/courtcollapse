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

  constructor(private scene: Phaser.Scene, private chars: [CharId, CharId], labels: [string, string], onPause: () => void, solo = false, private target = MATCH.pointsToWin) {
    const cx = VIEW.w / 2;
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud);
    const g = scene.add.graphics();
    this.root.add(g);
    // centre plaque
    g.fillStyle(0x000000, 0.3).fillRoundedRect(cx - 62 + 4, 20 + 5, 124, 30, 8);
    g.fillStyle(PAL.uiDark, 1).fillRoundedRect(cx - 62, 20, 124, 30, 8);
    g.lineStyle(3, PAL.outline).strokeRoundedRect(cx - 62, 20, 124, 30, 8);
    this.root.add(comic(scene, cx, 36, `FIRST TO ${target}`, 20, '#FFF5E7', 0));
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
      const n = Math.min(this.target, 9), step = n > 5 ? 7 : 11, r = n > 5 ? 3.2 : 4.5;
      for (let k = 0; k < n; k++) {
        const x = cx + s * 10 + s * k * step;
        const y = 62;
        g.fillStyle(k < this.score[i] ? col : 0x3a3f55, 1).fillCircle(x, y, r);
        g.lineStyle(2, PAL.outline).strokeCircle(x, y, r);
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
  state: Input = { left: false, right: false, jump: false, shoot: false, ult: false };
  private ultBtn?: Phaser.GameObjects.Container;
  private shootIcon?: Phaser.GameObjects.Graphics;
  private comboMode = false;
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
    mk('shoot', W - 84, H - 120, 58, PAL.orange, (g) => { this.shootIcon = g; this.drawShoot(false); });
    mk('ult', W - 84, H - 240, 40, 0xffb02e, (g) => { g.fillStyle(PAL.uiDark, 1); g.fillPoints([[-16, 8], [-18, -8], [-8, 0], [0, -14], [8, 0], [18, -8], [16, 8]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true); });
    this.ultBtn = this.zones[this.zones.length - 1].g.setVisible(false);
  }

  private drawShoot(arrow: boolean): void {
    const g = this.shootIcon!;
    g.clear();
    g.fillStyle(0x000000, 0.35).fillCircle(3, 5, 58);
    g.fillStyle(PAL.orange, 0.85).fillCircle(0, 0, 58);
    g.lineStyle(4, PAL.outline, 1).strokeCircle(0, 0, 58);
    if (arrow) g.fillStyle(PAL.uiWhite, 1).fillPoints([new Phaser.Math.Vector2(0, 16), new Phaser.Math.Vector2(-15, -10), new Phaser.Math.Vector2(15, -10)], true);
    else { g.lineStyle(4, PAL.uiWhite).strokeCircle(0, 0, 20); g.lineBetween(-20, 0, 20, 0); g.lineBetween(0, -20, 0, 20); }
  }

  /** show the ULT button only when it can be used; during a combo the shoot button becomes DOWN */
  setContext(ultUsable: boolean, combo: boolean): void {
    if (!this.visible) return;
    this.ultBtn?.setVisible(ultUsable);
    if (combo !== this.comboMode) { this.comboMode = combo; this.drawShoot(combo); }
  }

  update(): void {
    if (!this.visible) return;
    const s: Input = { left: false, right: false, jump: false, shoot: false, ult: false };
    for (const p of this.scene.input.manager.pointers) {
      if (!p.isDown) continue;
      const wp = this.scene.cameras.main.getWorldPoint(p.x, p.y);
      for (const z of this.zones) if (z.g.visible && Phaser.Math.Distance.Between(wp.x, wp.y, z.x, z.y) < z.r) s[z.key] = true;
    }
    for (const z of this.zones) z.g.setScale(s[z.key] ? 0.9 : 1).setAlpha(s[z.key] ? 1 : 0.8);
    this.state = s;
  }
}

/** Current round modifier: icon(s) + name under the scoreboard. */
export class ModifierChip {
  private c: Phaser.GameObjects.Container;
  constructor(private scene: Phaser.Scene) {
    this.c = scene.add.container(VIEW.w / 2, 96).setDepth(DEPTH.hud).setVisible(false);
  }
  set(name: string, icons: string[], color: number): void {
    this.c.removeAll(true);
    if (!icons.length) { this.c.setVisible(false); return; }
    const txt = comic(this.scene, 0, 0, name, 20, '#' + color.toString(16).padStart(6, '0'), 4);
    const w = txt.width + 30 + icons.length * 26;
    const g = this.scene.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(-w / 2 + 3, -15 + 4, w, 30, 15);
    g.fillStyle(PAL.uiDark, 0.95).fillRoundedRect(-w / 2, -15, w, 30, 15);
    g.lineStyle(3, PAL.outline).strokeRoundedRect(-w / 2, -15, w, 30, 15);
    this.c.add(g);
    icons.forEach((id, i) => this.c.add(this.scene.add.image(-w / 2 + 18 + i * 26, 0, `mod_${id}`).setScale(ART * 0.55)));
    txt.setX(-w / 2 + 14 + icons.length * 26 + txt.width / 2);
    this.c.add(txt);
    this.c.setVisible(true).setScale(0.6);
    this.scene.tweens.add({ targets: this.c, scale: 1, duration: 220, ease: 'Back.out' });
  }
}

/** "ULT READY" badges next to each name plate, with the activation key when it can be used. */
export class UltBadges {
  private badges: Phaser.GameObjects.Container[] = [];
  private keys: Phaser.GameObjects.Text[] = [];
  constructor(private scene: Phaser.Scene, keyLabels: [string, string]) {
    for (const i of [0, 1] as const) {
      const s = i === 0 ? -1 : 1;
      const c = scene.add.container(VIEW.w / 2 + s * 330, 108).setDepth(DEPTH.hud).setVisible(false);
      const g = scene.add.graphics();
      g.fillStyle(0x000000, 0.3).fillRoundedRect(-62 + 3, -14 + 4, 124, 28, 14);
      g.fillStyle(0xffb02e, 1).fillRoundedRect(-62, -14, 124, 28, 14);
      g.lineStyle(3, PAL.outline).strokeRoundedRect(-62, -14, 124, 28, 14);
      const ball = scene.add.image(-46, 0, 'collapse_ball').setScale(ART * 0.42);
      const t = comic(scene, 8, 1, 'ULT READY', 18, '#181B28', 0);
      const key = comic(scene, 0, 30, keyLabels[i], 16, '#FFF5E7', 4);
      c.add([g, ball, t, key]);
      this.badges.push(c); this.keys.push(key);
    }
  }
  update(t: number, ready: [boolean, boolean], hasBall: [boolean, boolean]): void {
    this.badges.forEach((b, i) => {
      if (ready[i] && !b.visible) { b.setVisible(true).setScale(0.3); this.scene.tweens.add({ targets: b, scale: 1, duration: 260, ease: 'Back.out' }); }
      if (!ready[i]) b.setVisible(false);
      this.keys[i].setVisible(ready[i] && hasBall[i]).setScale(1 + 0.08 * Math.sin(t * 10));
    });
  }
}

/** Temporary combo panel during an ultimate. */
export class ComboHud {
  private c: Phaser.GameObjects.Container;
  private g: Phaser.GameObjects.Graphics;
  private title: Phaser.GameObjects.Text;
  private hint: Phaser.GameObjects.Text;
  visible = false;
  constructor(private scene: Phaser.Scene) {
    this.c = scene.add.container(VIEW.w / 2, 210).setDepth(DEPTH.hud + 5).setVisible(false);
    this.g = scene.add.graphics();
    this.title = comic(scene, 0, -62, '', 46, '#FFF5E7', 8);
    this.hint = comic(scene, 0, 64, '', 18, '#FFF5E7', 4);
    this.c.add([this.g, this.title, this.hint]);
  }
  show(name: string, color: string, hint: string): void {
    this.title.setText(name).setColor(color);
    this.hint.setText(hint);
    this.c.setVisible(true).setScale(0.5).setAlpha(1);
    this.scene.tweens.add({ targets: this.c, scale: 1, duration: 200, ease: 'Back.out' });
    this.visible = true;
  }
  hide(result: 'ok' | 'fail'): void {
    if (!this.visible) return;
    this.visible = false;
    this.title.setText(result === 'ok' ? '' : 'MISSED!');
    this.scene.tweens.add({ targets: this.c, alpha: 0, delay: result === 'ok' ? 0 : 300, duration: 220, onComplete: () => this.c.setVisible(false) });
  }
  update(seq: string[], idx: number, timeLeft: number, total: number, mistakes: number, t: number): void {
    const g = this.g.clear();
    const n = seq.length, box = 58, gap = 10, w = n * box + (n - 1) * gap;
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 - 22 + 5, -34 + 6, w + 44, 112, 16);
    g.fillStyle(PAL.uiDark, 0.95).fillRoundedRect(-w / 2 - 22, -34, w + 44, 112, 16);
    g.lineStyle(4, PAL.outline).strokeRoundedRect(-w / 2 - 22, -34, w + 44, 112, 16);
    seq.forEach((d, i) => {
      const x = -w / 2 + i * (box + gap) + box / 2, y = 0;
      const done = i < idx, cur = i === idx;
      const pulse = cur ? 1 + 0.06 * Math.sin(t * 16) : 1;
      const s = (box / 2) * pulse;
      g.fillStyle(done ? PAL.green : cur ? PAL.yellow : 0x3a3f55, 1).fillRoundedRect(x - s, y - s, s * 2, s * 2, 10);
      g.lineStyle(3, PAL.outline).strokeRoundedRect(x - s, y - s, s * 2, s * 2, 10);
      const a = 16 * pulse;
      const pts = d === 'up' ? [[0, -a], [a, a * 0.6], [-a, a * 0.6]] : d === 'down' ? [[0, a], [a, -a * 0.6], [-a, -a * 0.6]]
        : d === 'left' ? [[-a, 0], [a * 0.6, -a], [a * 0.6, a]] : [[a, 0], [-a * 0.6, -a], [-a * 0.6, a]];
      g.fillStyle(done || cur ? PAL.uiDark : PAL.uiWhite, 1).fillPoints(pts.map(([px, py]) => new Phaser.Math.Vector2(x + px, y + py)), true);
    });
    // time bar + mistake pips
    const k = Math.max(0, timeLeft / total);
    g.fillStyle(0x3a3f55, 1).fillRoundedRect(-w / 2, 40, w, 10, 5);
    g.fillStyle(k < 0.3 ? 0xff5a4d : PAL.teal, 1).fillRoundedRect(-w / 2, 40, Math.max(6, w * k), 10, 5);
    for (let i = 0; i < mistakes; i++) {
      const x = w / 2 + 2 - i * 16, y = -24;
      g.lineStyle(4, 0xff5a4d).lineBetween(x - 5, y - 5, x + 5, y + 5).lineBetween(x + 5, y - 5, x - 5, y + 5);
    }
  }
}
