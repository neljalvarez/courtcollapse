import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { RS } from '../render/scale';

export const FONT = 'Bangers, Impact, sans-serif';
export const MARKER = '"Permanent Marker", Bangers, sans-serif';
export const PAL = {
  navy: 0x272d45, uiDark: 0x181b28, uiWhite: 0xfff5e7, outline: 0x20212b,
  teal: 0x17b5b4, orange: 0xff8035, magenta: 0xda347e, lime: 0xc5e43c, yellow: 0xffc647, green: 0x83e96c,
  gray: 0x4a4f66,
};
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Bold arcade text, rendered at the render scale so it stays sharp. */
export function comic(scene: Phaser.Scene, x: number, y: number, text: string, size: number, color = '#FFF5E7', stroke = 6): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#181B28', strokeThickness: stroke,
    align: 'center', resolution: RS,
  });
  if (stroke > 0) t.setShadow(0, Math.max(2, stroke * 0.5), '#181B28', 0, true, true);
  t.setOrigin(0.5);
  t.setPadding(4, 3, 4, 3);
  return t;
}

export interface ButtonOpts { w?: number; h?: number; color?: number; size?: number; primary?: boolean; textColor?: string; }

/** Flat slanted arcade chip with a hard shadow. */
export class ComicButton extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  focused = false;
  enabled = true;
  private bw: number; private bh: number; private color: number;
  constructor(scene: Phaser.Scene, x: number, y: number, text: string, public onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    this.bw = opts.w ?? 300; this.bh = opts.h ?? 60; this.color = opts.color ?? PAL.yellow;
    this.bg = scene.add.graphics();
    const dark = this.color === PAL.yellow || this.color === PAL.lime;
    this.label = comic(scene, 0, 1, text, opts.size ?? (opts.primary ? 38 : 30), opts.textColor ?? (dark ? '#181B28' : '#FFF5E7'), dark ? 0 : 5);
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
    const g = this.bg, w = this.bw, h = this.bh, sk = 12;
    g.clear();
    const pts = (ox: number, oy: number) => [
      new Phaser.Math.Vector2(-w / 2 + sk + ox, -h / 2 + oy), new Phaser.Math.Vector2(w / 2 + ox, -h / 2 + oy),
      new Phaser.Math.Vector2(w / 2 - sk + ox, h / 2 + oy), new Phaser.Math.Vector2(-w / 2 + ox, h / 2 + oy),
    ];
    g.fillStyle(0x000000, 0.35); g.fillPoints(pts(4, 6), true);
    g.fillStyle(this.color, this.enabled ? 1 : 0.4); g.fillPoints(pts(0, 0), true);
    // a light band across the top: same lighting as the characters
    g.fillStyle(0xffffff, this.enabled ? 0.18 : 0.08); g.fillPoints([pts(0, 0)[0], pts(0, 0)[1], new Phaser.Math.Vector2(w / 2 - 3, -h / 2 + h * 0.28), new Phaser.Math.Vector2(-w / 2 + sk - 3, -h / 2 + h * 0.28)], true);
    g.lineStyle(this.focused ? 5 : 3, this.focused ? PAL.uiWhite : PAL.outline, 1); g.strokePoints(pts(0, 0), true);
    if (this.focused) { g.lineStyle(2, PAL.outline, 1); g.strokePoints(pts(0, 0).map((p) => p.clone().scale(1.04)), true); }
  }
  setFocus(f: boolean): this {
    if (f === this.focused) return this;
    this.focused = f;
    this.draw();
    this.scene.tweens.add({ targets: this, scale: f ? 1.06 : 1, duration: 100, ease: 'Back.out' });
    return this;
  }
  setEnabled(on: boolean): this {
    this.enabled = on;
    this.draw();
    if (this.input) this.input.cursor = on ? 'pointer' : 'default';
    return this;
  }
  press(): void {
    if (!this.enabled || !this.active) return;
    Sound.unlock();
    Sound.play('select');
    this.scene.tweens.add({ targets: this, scale: 0.95, duration: 60, yoyo: true });
    this.onClick();
  }
}

/** Keyboard navigation over a list of buttons. */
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

/** Simple dark panel with a hard shadow. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color = PAL.uiDark, alpha = 0.96): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.3).fillRoundedRect(x - w / 2, y - h / 2 + 6, w, h, 14);
  g.fillStyle(color, alpha).fillRoundedRect(x - w / 2, y - h / 2, w, h, 14);
  g.lineStyle(3, PAL.outline, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 14);
  return g;
}

const leavingScenes = new WeakSet<Phaser.Scene>();

/**
 * Fade out and switch scene, exactly once. Extra calls (double clicks, a key and
 * a click together) are ignored, and a timer backs up the fade callback so a
 * transition can never be lost.
 */
export function fadeTo(scene: Phaser.Scene, key: string, data?: object): void {
  if (leavingScenes.has(scene)) return;
  leavingScenes.add(scene);
  scene.events.once('shutdown', () => leavingScenes.delete(scene));
  let done = false;
  const go = () => { if (done) return; done = true; scene.scene.start(key, data); };
  scene.cameras.main.fadeOut(160, 24, 27, 40);
  scene.cameras.main.once('camerafadeoutcomplete', go);
  scene.time.delayedCall(400, go);
}
