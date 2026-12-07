import Phaser from 'phaser';
import { DEPTH } from './CourtView';
import { comic } from '../ui/ui';
import { getSettings } from '../util/settings';
import { ART } from './scale';
import { TILE } from '../art/svgArt';

interface Body { o: Phaser.GameObjects.GameObject & { x: number; y: number; rotation: number; setVisible(v: boolean): unknown; destroy(): void }; vx: number; vy: number; va: number; life: number; drag?: number; }

const OL = 0x20212b;

/** Restrained, event-driven effects. Nothing here runs unless something happened. */
export class Effects {
  private bodies: Body[] = [];
  private calloutCooldown = 0;

  constructor(private scene: Phaser.Scene) {}

  get reduced(): boolean { return getSettings().reducedMotion; }

  shake(intensity: number, ms = 140): void {
    const s = getSettings();
    if (!s.shake || s.reducedMotion) return;
    this.scene.cameras.main.shake(ms, intensity / 1000);
  }

  /** A tile breaking: it splits into shards with the tile's own colours that fall out of view. */
  shatter(x0: number, x1: number, y: number): void {
    const w = x1 - x0, top = y - TILE.floorAt, h = TILE.h - 2;
    const cuts = [0, 0.27, 0.52, 0.76, 1].map((c, i) => x0 + c * w + (i > 0 && i < 4 ? Phaser.Math.Between(-6, 6) : 0));
    for (let i = 0; i < 4; i++) {
      const a = cuts[i], b = cuts[i + 1];
      const jag = Phaser.Math.Between(-5, 5);
      const pts = [
        { x: a, y: top }, { x: b, y: top }, { x: b + jag, y: top + h * 0.5 }, { x: b, y: top + h }, { x: a, y: top + h }, { x: a - jag, y: top + h * 0.5 },
      ];
      const cx = (a + b) / 2, cy = top + h / 2;
      const g = this.scene.add.graphics({ x: cx, y: cy }).setDepth(DEPTH.debris);
      const rel = pts.map((p) => new Phaser.Math.Vector2(p.x - cx, p.y - cy));
      g.fillStyle(0x3e4258, 1).fillPoints(rel, true);
      g.fillStyle(0x6b7899, 1).fillRect(a - cx + 1, top - cy + 1, b - a - 2, TILE.top);
      g.fillStyle(0x8794b4, 1).fillRect(a - cx + 1, top - cy + TILE.top - 4, b - a - 2, 4);
      g.fillStyle(0x2e3144, 1).fillRect(a - cx + 2, top + h - 8 - cy, b - a - 4, 6);
      g.lineStyle(3, OL, 1).strokePoints(rel, true);
      this.bodies.push({ o: g, vx: (cx - (x0 + w / 2)) * 3 + Phaser.Math.Between(-40, 40), vy: Phaser.Math.Between(-220, -60), va: Phaser.Math.FloatBetween(-4, 4), life: 2 });
    }
    // the support falls too
    const sup = this.scene.add.image(x0, y + TILE.h - TILE.floorAt - 8, 'tile_support').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.debris - 1);
    this.bodies.push({ o: sup, vx: 0, vy: 40, va: Phaser.Math.FloatBetween(-0.8, 0.8), life: 2 });
    for (let i = 0; i < (this.reduced ? 3 : 6); i++) {
      const c = this.scene.add.rectangle(x0 + Math.random() * w, y + 4, 7, 7, 0x6b7899).setStrokeStyle(2, OL).setDepth(DEPTH.debris);
      this.bodies.push({ o: c, vx: Phaser.Math.Between(-160, 160), vy: Phaser.Math.Between(-300, -120), va: Phaser.Math.FloatBetween(-8, 8), life: 1.6 });
    }
    this.dust(x0 + w * 0.25, y, 0.9);
    this.dust(x0 + w * 0.75, y, 0.9);
    this.shake(5, 160);
  }

  dust(x: number, y: number, scale = 0.6): void {
    if (this.reduced && scale < 0.7) return;
    const o = this.scene.add.image(x, y - 10, 'dust').setScale(ART * scale * 0.5).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: o, scale: ART * scale, alpha: 0, y: y - 22, duration: 380, ease: 'Quad.out', onComplete: () => o.destroy() });
  }

  burst(x: number, y: number, scale = 1): void {
    const o = this.scene.add.image(x, y, 'burst').setScale(ART * scale * 0.3).setDepth(DEPTH.fx).setAngle(Phaser.Math.Between(-20, 20));
    this.scene.tweens.add({ targets: o, scale: ART * scale, duration: 110, ease: 'Back.out' });
    this.scene.tweens.add({ targets: o, alpha: 0, delay: 170, duration: 180, onComplete: () => o.destroy() });
  }

  /** green ring and four sparkle ticks at a perfect release */
  perfectRing(x: number, y: number): void {
    const r = this.scene.add.circle(x, y, 10).setStrokeStyle(4, 0x83e96c).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: r, radius: 34, alpha: 0, duration: 300, onComplete: () => r.destroy() });
    this.ticks(x, y, 0x83e96c, 4, 22, 40);
  }

  /** short radial strokes flying out of a point (comic emphasis) */
  ticks(x: number, y: number, color: number, n: number, r0: number, r1: number, width = 4): void {
    const g = this.scene.add.graphics({ x, y }).setDepth(DEPTH.fx);
    const a0 = Math.random() * Math.PI;
    const draw = (k: number) => {
      g.clear();
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        const ra = r0 + (r1 - r0) * k, rb = ra + (r1 - r0) * 0.45 * (1 - k);
        g.lineStyle(width + 3, OL, 1 - k).lineBetween(Math.cos(a) * ra, Math.sin(a) * ra, Math.cos(a) * rb, Math.sin(a) * rb);
        g.lineStyle(width, color, 1 - k).lineBetween(Math.cos(a) * ra, Math.sin(a) * ra, Math.cos(a) * rb, Math.sin(a) * rb);
      }
    };
    const o = { k: 0 };
    draw(0);
    this.scene.tweens.add({ targets: o, k: 1, duration: 260, ease: 'Quad.out', onUpdate: () => draw(o.k), onComplete: () => g.destroy() });
  }

  /** a block: white swat arc on the side of the blocker plus a burst */
  swat(x: number, y: number, dir: number): void {
    const g = this.scene.add.graphics({ x, y }).setDepth(DEPTH.fx + 1);
    g.lineStyle(10, OL, 1).beginPath().arc(0, 0, 30, -2.2 + (dir < 0 ? Math.PI : 0), -0.6 + (dir < 0 ? Math.PI : 0)).strokePath();
    g.lineStyle(5, 0xffffff, 1).beginPath().arc(0, 0, 30, -2.2 + (dir < 0 ? Math.PI : 0), -0.6 + (dir < 0 ? Math.PI : 0)).strokePath();
    g.setScale(0.6);
    this.scene.tweens.add({ targets: g, scale: 1.25, alpha: 0, duration: 240, ease: 'Quad.out', onComplete: () => g.destroy() });
    this.ticks(x, y, 0xffc647, 6, 16, 46, 4);
  }

  /** ring of a collected item's colour */
  pickup(x: number, y: number, color: number): void {
    const r = this.scene.add.circle(x, y, 14).setStrokeStyle(6, color).setDepth(DEPTH.fx);
    const r2 = this.scene.add.circle(x, y, 14).setStrokeStyle(2.5, OL).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: [r, r2], radius: 46, alpha: 0, duration: 320, ease: 'Quad.out', onComplete: () => { r.destroy(); r2.destroy(); } });
    this.ticks(x, y, color, 6, 20, 52);
  }

  /**
   * Comic impact frame for the ultimates: two frames of a dark tinted screen
   * with radial speed lines converging on the impact, then it is gone.
   * Skipped entirely with reduced motion.
   */
  impactFrame(x: number, y: number, color: number): void {
    if (this.reduced) { this.ticks(x, y, color, 10, 30, 90, 6); return; }
    const g = this.scene.add.graphics().setDepth(DEPTH.fx - 1);
    g.fillStyle(0x14121c, 0.55).fillRect(-50, -50, 1380, 820);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + Math.random() * 0.1;
      const r0 = 110 + Math.random() * 60, r1 = 900;
      const w = 3 + Math.random() * 7;
      const ax = Math.cos(a), ay = Math.sin(a), px = -ay, py = ax;
      g.fillStyle(i % 3 === 0 ? color : 0xfff5e7, 0.85);
      g.fillTriangle(x + ax * r0, y + ay * r0, x + ax * r1 + px * w * 3, y + ay * r1 + py * w * 3, x + ax * r1 - px * w * 3, y + ay * r1 - py * w * 3);
    }
    this.scene.time.delayedCall(90, () => { g.destroy(); });
    this.ticks(x, y, color, 10, 30, 100, 6);
  }

  /** flat shockwave rolling along the court (Earthshaker) */
  shockwave(x: number, y: number, color: number): void {
    for (const [d, delay] of [[1, 0], [1, 90]] as const) {
      const e = this.scene.add.ellipse(x, y, 40, 12).setStrokeStyle(7, color).setDepth(DEPTH.fx).setAlpha(0.95);
      const e2 = this.scene.add.ellipse(x, y, 40, 12).setStrokeStyle(2.6, OL).setDepth(DEPTH.fx);
      this.scene.tweens.add({ targets: [e, e2], width: 520 * d, height: 46, alpha: 0, delay, duration: 520, ease: 'Quad.out', onComplete: () => { e.destroy(); e2.destroy(); } });
    }
    for (let i = 0; i < (this.reduced ? 4 : 10); i++) {
      const c = this.scene.add.rectangle(x + Phaser.Math.Between(-60, 60), y - 4, 8, 8, 0x6b7899).setStrokeStyle(2, OL).setDepth(DEPTH.debris);
      this.bodies.push({ o: c, vx: Phaser.Math.Between(-260, 260), vy: Phaser.Math.Between(-520, -260), va: Phaser.Math.FloatBetween(-9, 9), life: 1.4 });
    }
  }

  /** a few strips of confetti in the winner's colours */
  confetti(x: number, y: number, colors: number[]): void {
    for (let i = 0; i < (this.reduced ? 8 : 24); i++) {
      const c = this.scene.add.rectangle(x + Phaser.Math.Between(-30, 30), y, 6, 12, colors[i % colors.length]).setStrokeStyle(1.5, OL).setDepth(DEPTH.fx);
      this.bodies.push({ o: c, vx: Phaser.Math.Between(-320, 320), vy: Phaser.Math.Between(-820, -420), va: Phaser.Math.FloatBetween(-10, 10), life: 2.2, drag: 2.4 } as Body);
    }
  }

  /** energy ribbon behind JET's Skybreaker: call every frame with the hand position */
  private ribbon?: { g: Phaser.GameObjects.Graphics; pts: { x: number; y: number; t: number }[]; colors: [number, number] };
  trail(x: number, y: number, colors: [number, number], now: number): void {
    if (!this.ribbon) this.ribbon = { g: this.scene.add.graphics().setDepth(DEPTH.ball - 1), pts: [], colors };
    const r = this.ribbon;
    r.pts.push({ x, y, t: now });
    while (r.pts.length && now - r.pts[0].t > 0.22) r.pts.shift();
    r.g.clear();
    for (let i = 1; i < r.pts.length; i++) {
      const k = i / r.pts.length;
      r.g.lineStyle(26 * k + 4, OL, 0.9 * k).lineBetween(r.pts[i - 1].x, r.pts[i - 1].y, r.pts[i].x, r.pts[i].y);
    }
    for (let i = 1; i < r.pts.length; i++) {
      const k = i / r.pts.length;
      r.g.lineStyle(22 * k, r.colors[0], k).lineBetween(r.pts[i - 1].x, r.pts[i - 1].y, r.pts[i].x, r.pts[i].y);
      r.g.lineStyle(9 * k, r.colors[1], k).lineBetween(r.pts[i - 1].x, r.pts[i - 1].y, r.pts[i].x, r.pts[i].y);
    }
  }
  endTrail(): void {
    if (!this.ribbon) return;
    const g = this.ribbon.g;
    this.ribbon = undefined;
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
  }

  /** Short feedback word: PERFECT, BLOCK, DUNK... */
  callout(text: string, x: number, y: number, color: string, size = 40, angle = -5): void {
    if (this.calloutCooldown > 0 && size < 50) return;
    this.calloutCooldown = 0.2;
    x = Phaser.Math.Clamp(x, 120, 1160);
    const t = comic(this.scene, x, y, text, size, color, 7).setDepth(DEPTH.fx + 2).setAngle(angle).setScale(0.4);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 130, ease: 'Back.out' });
    this.scene.tweens.add({ targets: t, y: this.reduced ? y : y - 24, alpha: 0, delay: 520, duration: 260, onComplete: () => t.destroy() });
  }

  update(dt: number): void {
    this.calloutCooldown = Math.max(0, this.calloutCooldown - dt);
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      b.vy += (b.drag ? 900 : 1700) * dt;
      if (b.drag) { b.vx *= Math.exp(-b.drag * dt); if (b.vy > 160) b.vy = 160; }
      b.o.x += b.vx * dt; b.o.y += b.vy * dt; b.o.rotation += b.va * dt; b.life -= dt;
      if (b.life <= 0 || b.o.y > 800) { b.o.destroy(); this.bodies.splice(i, 1); }
    }
  }
}
