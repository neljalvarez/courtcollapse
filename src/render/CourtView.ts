import Phaser from 'phaser';
import { HOOPS } from '../config/courts';
import { COURT, MATCH, VIEW } from '../config/gameplay';
import { Platform, World } from '../sim/World';
import { TILE } from '../art/svgArt';
import { ART, RS } from './scale';

export const DEPTH = { bg: 0, hoopBack: 2, support: 8, platform: 10, crack: 11, debris: 12, shadow: 15, player: 20, ball: 25, net: 29, rim: 30, fx: 40, hud: 100 };

interface PlatformView {
  root: Phaser.GameObjects.Container;
  slab: Phaser.GameObjects.Image;
  lines?: Phaser.GameObjects.Image;
  crack?: Phaser.GameObjects.Image;
  /** hard edges shown when the neighbouring tile is gone */
  edgeL?: Phaser.GameObjects.Image;
  edgeR?: Phaser.GameObjects.Image;
  flash?: Phaser.GameObjects.Rectangle;
  pl: Platform;
}

/**
 * The court is built from ONE modular system: every middle tile is the same
 * 96-unit slab drawn at the same height, its support hangs under it, and its
 * slice of the court markings is a cropped strip of one shared markings
 * texture - so lines, slab and support all disappear together.
 */
export class CourtView {
  views = new Map<number, PlatformView>();
  nets: Record<'left' | 'right', Phaser.GameObjects.Image>;
  rims: Record<'left' | 'right', Phaser.GameObjects.Image>;
  backs: Record<'left' | 'right', Phaser.GameObjects.Image>;
  /** subtle per-round sky tint */
  tint: Phaser.GameObjects.Rectangle;
  private bump: Record<'left' | 'right', number> = { left: 0, right: 0 };
  /** pole extensions, only needed while Moving Hoops lifts the boards */
  private ext: Phaser.GameObjects.Graphics;

  constructor(private scene: Phaser.Scene, private world: World) {
    scene.add.image(0, 0, 'bg_rooftop').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.bg);
    this.tint = scene.add.rectangle(0, 0, VIEW.w, 468, 0x000000, 0).setOrigin(0).setDepth(DEPTH.bg + 0.5);
    // pole extensions behind the hoop art, visible when moving hoops ride up
    this.ext = scene.add.graphics().setDepth(DEPTH.hoopBack - 0.1).setVisible(false);
    for (const x of [34, VIEW.w - 52]) { this.ext.fillStyle(0x2d3143, 1).fillRect(x, 120, 18, COURT.floorY - 120); this.ext.lineStyle(2.6, 0x20212b).strokeRect(x, 120, 18, COURT.floorY - 120); }
    this.backs = {
      left: scene.add.image(0, 0, 'hoop_back_left').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.hoopBack),
      right: scene.add.image(VIEW.w - 200, 0, 'hoop_back_right').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.hoopBack),
    };
    const net = (side: 'left' | 'right') => scene.add.image(HOOPS[side].cx, HOOPS[side].rimY + 2, 'net').setOrigin(0.5, 0.08).setScale(ART).setDepth(DEPTH.net);
    const rim = (side: 'left' | 'right') => scene.add.image(HOOPS[side].cx, HOOPS[side].rimY, 'rim_front').setOrigin(0.5, 6 / 22).setScale(ART).setDepth(DEPTH.rim);
    this.nets = { left: net('left'), right: net('right') };
    this.rims = { left: rim('left'), right: rim('right') };
    for (const pl of world.platforms) this.addPlatform(pl);
  }

  addPlatform(pl: Platform): void {
    const s = this.scene;
    const w = pl.x1 - pl.x0;
    const root = s.add.container(pl.x0, pl.y).setDepth(pl.kind === 'pad' ? DEPTH.platform - 1 : DEPTH.platform);
    const v: PlatformView = { root, slab: null as unknown as Phaser.GameObjects.Image, pl };
    if (pl.kind === 'tile') {
      const support = s.add.image(0, TILE.h - TILE.floorAt - 8, 'tile_support').setOrigin(0, 0).setScale(ART);
      v.slab = s.add.image(0, -TILE.floorAt, `tile_${pl.index % 3}`).setOrigin(0, 0).setScale(ART);
      root.add([support, v.slab]);
    } else if (pl.kind === 'permanent') {
      const side = pl.x0 < VIEW.w / 2 ? 'left' : 'right';
      v.slab = s.add.image(0, -TILE.floorAt, `end_${side}`).setOrigin(0, 0).setScale(ART);
      root.add(v.slab);
    } else {
      v.slab = s.add.image(0, -3, 'rescue_pad').setOrigin(0, 0).setScale(ART);
      root.add(v.slab);
      root.setScale(0.3).setAlpha(0);
      s.tweens.add({ targets: root, scale: 1, alpha: 1, duration: 300, ease: 'Back.out' });
    }
    if (pl.kind !== 'pad') {
      // this platform's slice of the shared court markings
      v.lines = s.add.image(-pl.x0, -TILE.floorAt, 'court_lines').setOrigin(0, 0).setScale(ART);
      v.lines.setCrop(pl.x0 * RS, 0, w * RS, (TILE.top - 4) * RS);
      root.add(v.lines);
    }
    if (pl.kind === 'tile') {
      v.edgeL = s.add.image(0, -TILE.floorAt, 'tile_edge').setOrigin(0, 0).setScale(ART).setVisible(false);
      v.edgeR = s.add.image(w, -TILE.floorAt, 'tile_edge').setOrigin(0, 0).setScale(-ART, ART).setVisible(false);
      root.add([v.edgeL, v.edgeR]);
      v.crack = s.add.image(0, -TILE.floorAt, 'crack_1').setOrigin(0, 0).setScale(ART).setVisible(false);
      v.flash = s.add.rectangle(2, -TILE.floorAt + 2, w - 4, TILE.h - 4, 0xfff5e7, 0).setOrigin(0, 0);
      root.add([v.crack, v.flash]);
    }
    this.views.set(pl.id, v);
  }

  /** Swap the platform list when the world was reset (rematch). */
  sync(): void {
    const ids = new Set(this.world.platforms.map((p) => p.id));
    for (const [id, v] of this.views) if (!ids.has(id) || v.pl !== this.world.platforms.find((p) => p.id === id)) { v.root.destroy(); this.views.delete(id); }
  }

  update(time: number, reducedMotion: boolean): void {
    const w = this.world;
    this.ext.setVisible(w.cfg.hoopAmp > 0);
    // moving hoops: art, rim and net follow the simulated rim height
    for (const side of ['left', 'right'] as const) {
      const dy = w.hoopOffset(side);
      this.backs[side].y = dy;
      this.rims[side].y = HOOPS[side].rimY + dy + this.bump[side];
      // the rim flexes down at the front on a dunk
      this.rims[side].rotation = this.bump[side] * 0.03 * (side === 'left' ? 1 : -1);
      this.nets[side].y = HOOPS[side].rimY + 2 + dy;
    }
    // tiles next to a gap show a hard broken edge so the gap reads clearly
    const solid = (x: number) => w.platforms.some((q) => q.kind !== 'pad' && q.state !== 'gone' && q.state !== 'collapsing' && x > q.x0 && x < q.x1);
    for (const v of this.views.values()) {
      if (!v.edgeL) continue;
      v.edgeL.setVisible(!solid(v.pl.x0 - 4));
      v.edgeR!.setVisible(!solid(v.pl.x1 + 4));
    }
    // pads removed by a repair
    for (const [id, v] of this.views) if (!w.platforms.some((p) => p.id === id)) { v.root.destroy(); this.views.delete(id); }
    for (const pl of w.platforms) {
      if (!this.views.has(pl.id)) this.addPlatform(pl);
      const v = this.views.get(pl.id)!;
      if (pl.kind === 'tile' || pl.kind === 'permanent') v.slab.setTint(w.cfg.icy ? 0xcdeeff : 0xffffff);
      if (pl.state === 'gone') { if (v.root.visible) v.root.setVisible(false); continue; }
      if (pl.state === 'repairing') {
        // construction effect: the slab rebuilds from the bottom up, flashing
        const k = Math.min(1, pl.t / 0.8);
        v.root.setVisible(true).setAlpha(0.4 + 0.6 * k).setScale(1, 0.25 + 0.75 * k);
        v.root.x = pl.x0; v.root.y = pl.y + (1 - k) * 18;
        v.crack?.setVisible(false); v.flash?.setFillStyle(0xffc647, 0.35 * (1 - k));
        continue;
      }
      if (pl.kind !== 'tile') continue;
      if (pl.state === 'intact' && pl.pending < 0) {
        if (v.root.scaleY !== 1 || !v.root.visible || v.root.alpha !== 1) { v.root.setVisible(true).setAlpha(1).setScale(1); v.root.y = pl.y; v.root.x = pl.x0; v.flash?.setFillStyle(0xfff5e7, 0); v.crack?.setVisible(false); v.root.setDepth(DEPTH.platform); }
        continue;
      }
      if (pl.warned && pl.pending >= 0) {
        // crumbling court warning: visible cracks + a nervous shake before it goes
        const urgency = 1 - Math.min(1, pl.pending / 1.4);
        v.crack!.setVisible(true).setTexture(urgency < 0.6 ? 'crack_1' : 'crack_2');
        v.flash!.setFillStyle(0xffc647, 0.25 + 0.25 * Math.sin(time * (10 + urgency * 20)));
        v.root.x = pl.x0 + Math.sin(time * 60) * (reducedMotion ? 0.4 : 0.6 + urgency * 2);
        v.root.setDepth(DEPTH.crack);
        continue;
      }
      if (pl.pending >= 0 || pl.state === 'collapsing') {
        const k = pl.state === 'collapsing' ? pl.t / MATCH.collapseDuration : 0;
        v.flash!.setFillStyle(0xfff5e7, pl.pending >= 0 ? 0.6 : Math.max(0, 0.45 - k * 1.2));
        v.crack!.setVisible(pl.state === 'collapsing').setTexture(k < 0.45 ? 'crack_1' : 'crack_2');
        const amp = reducedMotion ? 0.5 : 1 + k * 2.5;
        v.root.x = pl.x0 + Math.sin(time * 70) * amp * (k > 0 ? 1 : 0);
        v.root.y = pl.y + k * k * 6;
        v.root.setDepth(DEPTH.crack);
      }
    }
  }

  swishNet(side: 'left' | 'right', big: boolean): void {
    const n = this.nets[side];
    this.scene.tweens.killTweensOf(n);
    n.setScale(ART);
    this.scene.tweens.add({ targets: n, scaleY: ART * (big ? 1.4 : 1.25), scaleX: ART * 0.9, duration: 90, yoyo: true, ease: 'Quad.out' });
    if (big) {
      this.scene.tweens.killTweensOf(this.bump);
      this.bump[side] = 0;
      this.scene.tweens.add({ targets: this.bump, [side]: 6, duration: 55, yoyo: true, repeat: 2, ease: 'Sine.out', onComplete: () => { this.bump[side] = 0; } });
    }
  }

  hoopCenter(side: 'left' | 'right') { return { x: HOOPS[side].cx, y: HOOPS[side].rimY + this.world.hoopOffset(side) }; }

  setTint(color: number, alpha: number): void {
    this.scene.tweens.add({ targets: this.tint, fillAlpha: alpha, duration: 250 });
    this.tint.fillColor = color;
  }
}

export { COURT };
