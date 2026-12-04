import Phaser from 'phaser';
import { HOOPS } from '../config/courts';
import { COURT, MATCH, VIEW } from '../config/gameplay';
import { Platform, World } from '../sim/World';
import { TILE } from '../art/svgArt';
import { ART, RS } from './scale';
import { comic } from '../ui/ui';

export const DEPTH = { bg: 0, hoopBack: 2, support: 8, platform: 10, crack: 11, debris: 12, shadow: 15, player: 20, ball: 25, net: 29, rim: 30, fx: 40, hud: 100 };

interface PlatformView {
  root: Phaser.GameObjects.Container;
  slab: Phaser.GameObjects.Image;
  lines?: Phaser.GameObjects.Image;
  crack?: Phaser.GameObjects.Image;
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

  constructor(private scene: Phaser.Scene, private world: World) {
    scene.add.image(0, 0, 'bg_rooftop').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.bg);
    comic(scene, VIEW.w / 2, 505, 'COURT COLLAPSE', 44, '#6A6D92', 0).setAlpha(0.45).setAngle(-4).setDepth(DEPTH.bg).setShadow(0, 0, '#000', 0);
    scene.add.image(0, 0, 'hoop_back_left').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.hoopBack);
    scene.add.image(VIEW.w - 200, 0, 'hoop_back_right').setOrigin(0, 0).setScale(ART).setDepth(DEPTH.hoopBack);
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
      v.lines.setCrop(pl.x0 * RS, 0, w * RS, TILE.top * RS);
      root.add(v.lines);
    }
    if (pl.kind === 'tile') {
      v.crack = s.add.image(0, -TILE.floorAt, 'crack_1').setOrigin(0, 0).setScale(ART).setVisible(false);
      v.flash = s.add.rectangle(2, -TILE.floorAt + 2, w - 4, TILE.h - 4, 0xfff5e7, 0).setOrigin(0, 0);
      root.add([v.crack, v.flash]);
    }
    this.views.set(pl.id, v);
  }

  update(time: number, reducedMotion: boolean): void {
    for (const pl of this.world.platforms) {
      if (!this.views.has(pl.id)) this.addPlatform(pl);
      const v = this.views.get(pl.id)!;
      if (pl.state === 'gone') { if (v.root.visible) v.root.setVisible(false); continue; }
      if (pl.kind !== 'tile') continue;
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
    if (big) this.scene.tweens.add({ targets: this.rims[side], y: HOOPS[side].rimY + 5, duration: 60, yoyo: true, repeat: 2 });
  }

  hoopCenter(side: 'left' | 'right') { return { x: HOOPS[side].cx, y: HOOPS[side].rimY }; }
}

export { COURT };
