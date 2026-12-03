import Phaser from 'phaser';
import { DEPTH } from './CourtView';
import { comic } from '../ui/ui';
import { getSettings } from '../util/settings';

interface Chunk { o: Phaser.GameObjects.Image; vx: number; vy: number; va: number; life: number; }

/** Pooled comic effects: debris, dust, bursts, callout text, confetti, shake. */
export class Effects {
  private chunks: Chunk[] = [];
  private pool: Phaser.GameObjects.Image[] = [];
  private calloutCooldown = 0;

  constructor(private scene: Phaser.Scene) {}

  private img(frame: string): Phaser.GameObjects.Image {
    const o = this.pool.pop() ?? this.scene.add.image(0, 0, 'atlas', frame);
    o.setFrame(frame).setVisible(true).setAlpha(1).setScale(1).setAngle(0).setDepth(DEPTH.debris).clearTint();
    return o;
  }
  private release(o: Phaser.GameObjects.Image): void { o.setVisible(false); this.pool.push(o); }

  get reduced(): boolean { return getSettings().reducedMotion; }

  shake(intensity: number, ms = 160): void {
    const s = getSettings();
    if (!s.shake || s.reducedMotion) return;
    this.scene.cameras.main.shake(ms, intensity / 1000);
  }

  /** A tile breaking apart: chunks fall into the void, dust rolls out. */
  collapse(x0: number, x1: number, y: number): void {
    const frames = ['debris_a', 'debris_b', 'debris_c', 'debris_d', 'debris_e', 'rock_big'];
    const n = this.reduced ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const o = this.img(frames[i % frames.length]);
      const x = x0 + ((i + 0.5) / n) * (x1 - x0);
      o.setPosition(x, y + 10).setScale(Phaser.Math.FloatBetween(0.55, 1.0));
      this.chunks.push({ o, vx: Phaser.Math.Between(-120, 120), vy: Phaser.Math.Between(-260, -40), va: Phaser.Math.Between(-300, 300), life: 2.2 });
    }
    this.sprite('crumble', (x0 + x1) / 2, y + 6, 0.9, 380, DEPTH.fx);
    this.sprite('dust_big', (x0 + x1) / 2 - 20, y - 8, 1.0, 650, DEPTH.fx, -30);
    this.sprite('dust_small', (x0 + x1) / 2 + 40, y - 4, 0.9, 600, DEPTH.fx, 40);
    this.shake(6, 220);
  }

  dust(x: number, y: number, scale = 0.5): void {
    if (this.reduced && scale < 0.6) return;
    this.sprite('dust_small', x, y - 10, scale, 380, DEPTH.fx, Phaser.Math.Between(-20, 20));
  }

  /** short-lived sprite that pops, drifts and fades */
  sprite(frame: string, x: number, y: number, scale: number, ms: number, depth: number, drift = 0): void {
    const o = this.img(frame).setPosition(x, y).setScale(scale * 0.4).setDepth(depth);
    this.scene.tweens.add({ targets: o, scale, duration: Math.min(140, ms * 0.3), ease: 'Back.out' });
    this.scene.tweens.add({ targets: o, alpha: 0, x: x + drift, y: y - 10, delay: ms * 0.45, duration: ms * 0.55, onComplete: () => this.release(o) });
  }

  burst(frame: string, x: number, y: number, scale = 1): void {
    const o = this.img(frame).setPosition(x, y).setDepth(DEPTH.fx).setScale(0.2).setAngle(Phaser.Math.Between(-15, 15));
    this.scene.tweens.add({ targets: o, scale, duration: 140, ease: 'Back.out' });
    this.scene.tweens.add({ targets: o, alpha: 0, scale: scale * 1.15, delay: 260, duration: 260, onComplete: () => this.release(o) });
  }

  /** Big comic word: SWISH! BLOCKED! etc. */
  callout(text: string, x: number, y: number, color: string, size = 54, angle = -6): void {
    if (this.calloutCooldown > 0 && size < 60) return;
    this.calloutCooldown = 0.25;
    const t = comic(this.scene, x, y, text, size, color, 10).setDepth(DEPTH.fx + 2).setAngle(angle).setScale(0.3);
    const yUp = this.reduced ? y : y - 40;
    this.scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.out' });
    this.scene.tweens.add({ targets: t, y: yUp, alpha: 0, delay: 650, duration: 380, onComplete: () => t.destroy() });
  }

  /** crowd silhouettes pop up from the bottom corners */
  crowd(big: boolean): void {
    const frames = ['crowd_a', 'crowd_b', 'crowd_c'];
    const n = big ? 3 : 2;
    const H = this.scene.scale.height, W = this.scene.scale.width;
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      const x = left ? 90 + i * 60 : W - 90 - i * 60;
      const o = this.img(frames[(i + (big ? 1 : 0)) % 3]).setDepth(DEPTH.fx - 1).setScale(1.1).setFlipX(!left).setPosition(x, H + 70);
      this.scene.tweens.add({ targets: o, y: H - 40, duration: 220, delay: i * 60, ease: 'Back.out', yoyo: true, hold: big ? 900 : 550, onComplete: () => { o.setFlipX(false); this.release(o); } });
    }
  }

  confetti(x: number, y: number): void {
    if (this.reduced) return;
    const cols = [0x16b8b3, 0xdb247d, 0xc9e52a, 0xf3bf50, 0xff7849];
    for (let i = 0; i < 60; i++) {
      const r = this.scene.add.rectangle(x, y, 8, 14, cols[i % cols.length]).setDepth(DEPTH.fx + 1).setAngle(Phaser.Math.Between(0, 360));
      const vx = Phaser.Math.Between(-420, 420), vy = Phaser.Math.Between(-760, -260);
      this.scene.tweens.addCounter({
        from: 0, to: 1, duration: 1800,
        onUpdate: (tw) => {
          const t = tw.getValue()! * 1.8;
          r.x = x + vx * t; r.y = y + vy * t + 700 * t * t; r.angle += 9; r.alpha = 1 - tw.getValue()!;
        },
        onComplete: () => r.destroy(),
      });
    }
  }

  update(dt: number): void {
    this.calloutCooldown = Math.max(0, this.calloutCooldown - dt);
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.vy += 1500 * dt; c.o.x += c.vx * dt; c.o.y += c.vy * dt; c.o.angle += c.va * dt; c.life -= dt;
      if (c.life <= 0 || c.o.y > 820) { this.release(c.o); this.chunks.splice(i, 1); }
    }
  }
}
