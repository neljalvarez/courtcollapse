import Phaser from 'phaser';
import { headPortrait } from '../render/Rig';
import type { Expr } from '../art/characterArt';
import { CHARACTERS, CharId } from '../config/characters';
import { MATCH, VIEW } from '../config/gameplay';
import { DEPTH } from '../render/CourtView';
import { Input } from '../sim/World';
import { comic, PAL } from './ui';
import { ART } from '../render/scale';

/** One shape language for every HUD element: rounded slab, hard drop shadow, one outline weight. */
export function slabShape(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, r = 10, alpha = 1): void {
  g.fillStyle(0x000000, 0.28).fillRoundedRect(x, y + 4, w, h, r);
  g.fillStyle(fill, alpha).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(2.6, PAL.outline, 1).strokeRoundedRect(x, y, w, h, r);
}

/**
 * Scoreboard: a centre slab with both scores and the target, a name plate per
 * player with a portrait popping out of a round badge, and first-to-N pips.
 */
export class Hud {
  scores: Phaser.GameObjects.Text[] = [];
  private pips: Phaser.GameObjects.Graphics;
  private root: Phaser.GameObjects.Container;
  private sides: Phaser.GameObjects.Container[] = [];
  private heads: Phaser.GameObjects.Container[] = [];
  pauseBtn: Phaser.GameObjects.Container;
  private score: [number, number] = [0, 0];

  constructor(private scene: Phaser.Scene, private chars: [CharId, CharId], labels: [string, string], onPause: () => void, solo = false, private target = MATCH.pointsToWin) {
    const cx = VIEW.w / 2;
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud);
    const g = scene.add.graphics();
    this.root.add(g);
    // centre slab: both scores and the target
    slabShape(g, cx - 82, 12, 164, 56, PAL.uiDark, 12, 0.96);
    g.fillStyle(0x2a2e40, 1).fillRect(cx - 1, 20, 2, 40);
    for (const i of [0, 1] as const) {
      const sx = cx + (i ? 40 : -40);
      const t = comic(scene, sx, 39, '0', 44, '#FFF5E7', 0);
      this.scores[i] = t;
      this.root.add(t);
      g.fillStyle(CHARACTERS[chars[i]].color, 1).fillRoundedRect(sx - 18, 60, 36, 4, 2);
    }
    this.root.add(comic(scene, cx, 82, target >= 99 ? 'PRACTICE' : `FIRST TO ${target}`, 15, '#FFF5E7', 4));
    this.pips = scene.add.graphics();
    this.root.add(this.pips);
    for (const i of [0, 1] as const) {
      const s = i === 0 ? -1 : 1;
      const def = CHARACTERS[chars[i]];
      const side = scene.add.container(0, 0);
      const sg = scene.add.graphics();
      // slanted name plate in the character's colour
      const x0 = s < 0 ? cx - 96 - 190 : cx + 96, w = 190, y0 = 18, h = 42, sk = 12;
      const pts = (dx: number, dy: number) => [[x0 + sk, y0], [x0 + w, y0], [x0 + w - sk, y0 + h], [x0, y0 + h]].map(([x, y]) => new Phaser.Math.Vector2(x + dx, y + dy));
      sg.fillStyle(0x000000, 0.28).fillPoints(pts(0, 4), true);
      sg.fillStyle(def.color, 1).fillPoints(pts(0, 0), true);
      sg.fillStyle(0xffffff, 0.16).fillPoints([[x0 + sk, y0], [x0 + w, y0], [x0 + w - 3, y0 + 10], [x0 + sk - 3, y0 + 10]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
      sg.lineStyle(2.6, PAL.outline).strokePoints(pts(0, 0), true);
      // round portrait badge at the outer end
      const bx = s < 0 ? x0 + 4 : x0 + w - 4, by = 40;
      sg.fillStyle(0x000000, 0.28).fillCircle(bx, by + 4, 31);
      sg.fillStyle(PAL.uiDark, 1).fillCircle(bx, by, 31);
      sg.lineStyle(4, def.color, 1).strokeCircle(bx, by, 27);
      sg.lineStyle(2.6, PAL.outline, 1).strokeCircle(bx, by, 31);
      side.add(sg);
      const head = headPortrait(scene, def.id, 'confident', 0.6).setPosition(bx + s * 2, by + 26);
      head.setScale(s < 0 ? 0.6 : -0.6, 0.6);
      this.heads.push(head);
      side.add(head);
      const nameX = s < 0 ? x0 + w / 2 + 14 : x0 + w / 2 - 14;
      side.add(comic(scene, nameX, 39, def.name, 30, '#FFF5E7', 5));
      // small P1 / P2 / CPU tag under the plate
      const tag = comic(scene, nameX + s * 34, 66, labels[i], 13, '#FFF5E7', 0);
      const tg = scene.add.graphics();
      slabShape(tg, nameX + s * 34 - tag.width / 2 - 8, 57, tag.width + 16, 18, PAL.uiDark, 9);
      side.add([tg, tag]);
      if (solo && i === 1) side.setVisible(false);
      this.sides.push(side);
      this.root.add(side);
    }
    this.drawPips();
    // pause button
    const pb = scene.add.container(VIEW.w - 40, 40).setDepth(DEPTH.hud);
    const pg = scene.add.graphics();
    slabShape(pg, -22, -22, 44, 44, PAL.uiDark, 12, 0.96);
    pg.fillStyle(PAL.uiWhite, 1).fillRoundedRect(-8, -10, 5.5, 20, 2).fillRoundedRect(2.5, -10, 5.5, 20, 2);
    pb.add(pg).setSize(48, 48).setInteractive({ useHandCursor: true }).on('pointerdown', onPause);
    this.pauseBtn = pb;
  }

  private drawPips(): void {
    const g = this.pips.clear();
    const cx = VIEW.w / 2;
    for (const i of [0, 1] as const) {
      const s = i === 0 ? -1 : 1;
      const col = CHARACTERS[this.chars[i]].color;
      const n = this.target >= 99 ? 0 : Math.min(this.target, 9), step = n > 7 ? 8 : 9.5, r = 3.4;
      for (let k = 0; k < n; k++) {
        const x = cx + s * 62 + s * k * step;
        g.fillStyle(k < this.score[i] ? col : 0x2a2e40, 1).fillCircle(x, 82, r);
        g.lineStyle(1.8, PAL.outline).strokeCircle(x, 82, r);
      }
    }
  }

  /** Swap a portrait's expression (scoring, ultimates). */
  setFace(i: 0 | 1, expr: Expr): void {
    const old = this.heads[i];
    const s = old.scaleX;
    const head = headPortrait(this.scene, this.chars[i], expr, 0.6).setPosition(old.x, old.y);
    head.setScale(s, 0.6);
    this.sides[i].replace(old, head, true);
    this.heads[i] = head;
  }

  setScore(score: [number, number], bump?: 0 | 1): void {
    this.score = [score[0], score[1]];
    this.scores.forEach((t, i) => t.setText(String(score[i])));
    this.drawPips();
    if (bump !== undefined) {
      const t = this.scores[bump];
      this.scene.tweens.add({ targets: t, scale: 1.45, duration: 110, yoyo: true, ease: 'Back.out' });
      this.setFace(bump, 'celebrating');
      this.setFace((1 - bump) as 0 | 1, 'frustrated');
      this.scene.time.delayedCall(1400, () => { if (this.heads[0]?.active) { this.setFace(0, 'confident'); this.setFace(1, 'confident'); } });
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
    this.c = scene.add.container(VIEW.w / 2, 114).setDepth(DEPTH.hud).setVisible(false);
  }
  set(name: string, icons: string[], color: number): void {
    this.c.removeAll(true);
    if (!icons.length) { this.c.setVisible(false); return; }
    const txt = comic(this.scene, 0, 0, name, 20, '#' + color.toString(16).padStart(6, '0'), 4);
    const w = txt.width + 30 + icons.length * 26;
    const g = this.scene.add.graphics();
    slabShape(g, -w / 2, -14, w, 28, PAL.uiDark, 12, 0.94);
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
      const c = scene.add.container(VIEW.w / 2 + s * 190, 96).setDepth(DEPTH.hud).setVisible(false);
      const g = scene.add.graphics();
      slabShape(g, -58, -13, 116, 26, 0xffc647, 12);
      const ball = scene.add.image(-44, 0, 'collapse_ball').setScale(ART * 0.4);
      const t = comic(scene, 8, 1, 'ULT READY', 17, '#20212B', 0);
      const key = comic(scene, 0, 28, keyLabels[i], 15, '#FFF5E7', 4);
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
