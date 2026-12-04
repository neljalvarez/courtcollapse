import Phaser from 'phaser';
import { DEPTH } from './CourtView';
import { comic } from '../ui/ui';
import { getSettings } from '../util/settings';
import { ART } from './scale';
import { TILE } from '../art/svgArt';

interface Body { o: Phaser.GameObjects.GameObject & { x: number; y: number; rotation: number; setVisible(v: boolean): unknown; destroy(): void }; vx: number; vy: number; va: number; life: number; }

const OL = 0x252330;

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
    const w = x1 - x0, top = y - TILE.floorAt, h = TILE.h - 8;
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
      g.fillStyle(0xd8c7ae, 1).fillPoints(rel, true);
      g.fillStyle(0xe7dac4, 1).fillRect(a - cx + 1, top - cy + 1, b - a - 2, 18);
      g.fillStyle(0xa99a88, 1).fillRect(a - cx + 2, top + h - 12 - cy, b - a - 4, 10);
      g.lineStyle(3, OL, 1).strokePoints(rel, true);
      this.bodies.push({ o: g, vx: (cx - (x0 + w / 2)) * 3 + Phaser.Math.Between(-40, 40), vy: Phaser.Math.Between(-220, -60), va: Phaser.Math.FloatBetween(-4, 4), life: 2 });
    }
    // the support falls too
    const sup = this.scene.add.image(x0, y + TILE.h - TILE.floorAt - 8, 'tile_support').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.debris - 1);
    this.bodies.push({ o: sup, vx: 0, vy: 40, va: Phaser.Math.FloatBetween(-0.8, 0.8), life: 2 });
    for (let i = 0; i < (this.reduced ? 3 : 6); i++) {
      const c = this.scene.add.rectangle(x0 + Math.random() * w, y + 4, 7, 7, 0xd8c7ae).setStrokeStyle(2, OL).setDepth(DEPTH.debris);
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

  /** small green ring at a perfect release */
  perfectRing(x: number, y: number): void {
    const r = this.scene.add.circle(x, y, 10).setStrokeStyle(5, 0x83e96c).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: r, radius: 34, alpha: 0, duration: 300, onComplete: () => r.destroy() });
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
      b.vy += 1700 * dt; b.o.x += b.vx * dt; b.o.y += b.vy * dt; b.o.rotation += b.va * dt; b.life -= dt;
      if (b.life <= 0 || b.o.y > 800) { b.o.destroy(); this.bodies.splice(i, 1); }
    }
  }
}
