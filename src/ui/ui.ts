import Phaser from 'phaser';
import { Sound } from '../audio/Sound';

export const FONT = 'Bangers, Impact, sans-serif';
export const MARKER = '"Permanent Marker", Bangers, sans-serif';
export const PAL = {
  asphalt: 0x181d2b, concrete: 0x77717c, cream: 0xf5e6cb, teal: 0x16b8b3, orange: 0xff7849,
  magenta: 0xdb247d, lime: 0xc9e52a, gold: 0xf3bf50, ink: 0x0b0d14,
};
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function comic(scene: Phaser.Scene, x: number, y: number, text: string, size: number, color = '#F5E6CB', stroke = 8): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#0b0d14', strokeThickness: stroke,
    align: 'center',
  });
  t.setShadow(Math.max(2, stroke * 0.5), Math.max(2, stroke * 0.6), '#0b0d14', 0, true, true);
  t.setOrigin(0.5);
  t.setPadding(6, 4, 6, 4);
  return t;
}

export interface ButtonOpts { w?: number; h?: number; color?: number; size?: number; primary?: boolean; icon?: string; }

export class ComicButton extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  focused = false;
  enabled = true;
  private bw: number; private bh: number; private color: number;
  constructor(scene: Phaser.Scene, x: number, y: number, text: string, public onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    this.bw = opts.w ?? 300; this.bh = opts.h ?? 64; this.color = opts.color ?? PAL.orange;
    this.bg = scene.add.graphics();
    this.label = comic(scene, 0, 0, text, opts.size ?? (opts.primary ? 40 : 32), '#F5E6CB', 6);
    this.add([this.bg, this.label]);
    this.draw();
    this.setSize(this.bw, this.bh);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => { this.setFocus(true); Sound.play('hover'); });
    this.on('pointerout', () => this.setFocus(false));
    this.on('pointerdown', () => this.press());
    scene.add.existing(this);
  }
  private draw(): void {
    const g = this.bg, w = this.bw, h = this.bh, sk = 14;
    g.clear();
    const pts = (ox: number, oy: number) => [
      new Phaser.Math.Vector2(-w / 2 + sk + ox, -h / 2 + oy), new Phaser.Math.Vector2(w / 2 + ox, -h / 2 + oy),
      new Phaser.Math.Vector2(w / 2 - sk + ox, h / 2 + oy), new Phaser.Math.Vector2(-w / 2 + ox, h / 2 + oy),
    ];
    g.fillStyle(PAL.ink, 1); g.fillPoints(pts(6, 7), true);
    g.fillStyle(this.focused ? PAL.gold : this.color, this.enabled ? 1 : 0.4); g.fillPoints(pts(0, 0), true);
    g.lineStyle(5, PAL.ink, 1); g.strokePoints(pts(0, 0), true);
    g.fillStyle(0xffffff, 0.18); g.fillRect(-w / 2 + sk, -h / 2 + 6, w - sk * 2, 6);
  }
  setFocus(f: boolean): this {
    if (f === this.focused) return this;
    this.focused = f;
    this.draw();
    this.scene.tweens.add({ targets: this, scale: f ? 1.07 : 1, angle: f ? -1.5 : 0, duration: 110, ease: 'Back.out' });
    return this;
  }
  press(): void {
    if (!this.enabled) return;
    Sound.unlock();
    Sound.play('select');
    this.scene.tweens.add({ targets: this, scale: 0.94, duration: 60, yoyo: true });
    this.onClick();
  }
}

/** Keyboard / gamepad-style navigation over a list of buttons. */
export class MenuNav {
  idx = 0;
  constructor(private scene: Phaser.Scene, public items: ComicButton[], private cols = 1, onBack?: () => void) {
    const kb = scene.input.keyboard!;
    const move = (d: number) => {
      if (!this.items.length) return;
      this.items[this.idx]?.setFocus(false);
      this.idx = (this.idx + d + this.items.length) % this.items.length;
      this.items[this.idx].setFocus(true);
      Sound.play('hover');
    };
    kb.on('keydown-UP', () => move(-cols));
    kb.on('keydown-W', () => move(-cols));
    kb.on('keydown-DOWN', () => move(cols));
    kb.on('keydown-S', () => move(cols));
    if (cols > 1) {
      kb.on('keydown-LEFT', () => move(-1)); kb.on('keydown-A', () => move(-1));
      kb.on('keydown-RIGHT', () => move(1)); kb.on('keydown-D', () => move(1));
    }
    const ok = () => this.items[this.idx]?.press();
    kb.on('keydown-ENTER', ok); kb.on('keydown-SPACE', ok);
    if (onBack) kb.on('keydown-ESC', () => { Sound.play('back'); onBack(); });
    for (const [i, it] of items.entries()) it.on('pointerover', () => { this.items[this.idx]?.setFocus(false); this.idx = i; });
    items[0]?.setFocus(true);
  }
}

/** Torn-paper style panel. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color = PAL.asphalt, alpha = 0.94): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(PAL.ink, 1); g.fillRect(x - w / 2 + 10, y - h / 2 + 12, w, h);
  g.fillStyle(color, alpha); g.fillRect(x - w / 2, y - h / 2, w, h);
  g.lineStyle(6, PAL.ink, 1); g.strokeRect(x - w / 2, y - h / 2, w, h);
  return g;
}

export function fadeTo(scene: Phaser.Scene, key: string, data?: object): void {
  scene.cameras.main.fadeOut(180, 11, 13, 20);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}
