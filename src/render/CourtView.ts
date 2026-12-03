import Phaser from 'phaser';
import { CourtDef, HOOPS } from '../config/courts';
import { COURT, MATCH } from '../config/gameplay';
import { Platform, World } from '../sim/World';
import { PAL } from '../ui/ui';

export const DEPTH = { void: 0, city: 1, bg: 2, rainBack: 3, platform: 10, crack: 11, debris: 12, shadow: 15, player: 20, ball: 25, net: 30, fx: 40, rain: 45, hud: 100 };

interface TileView {
  root: Phaser.GameObjects.Container;
  slab: Phaser.GameObjects.NineSlice | Phaser.GameObjects.Image;
  crack: Phaser.GameObjects.Image;
  flash: Phaser.GameObjects.Rectangle;
  pl: Platform;
  baseX: number; baseY: number;
}

/** Backdrop, procedural void, platforms and hoop overlays. */
export class CourtView {
  tiles = new Map<number, TileView>();
  nets: Record<'left' | 'right', Phaser.GameObjects.Image>;
  private rain?: Phaser.GameObjects.Graphics;
  private drops: { x: number; y: number; v: number; l: number }[] = [];

  constructor(private scene: Phaser.Scene, private court: CourtDef, private world: World) {
    const { width: W, height: H } = scene.scale;
    // void under the court: a long drop down to the city, drawn procedurally
    const g = scene.make.graphics({}, false);
    g.fillGradientStyle(court.voidTop, court.voidTop, court.voidBottom, court.voidBottom, 1);
    g.fillRect(0, 300, W, H - 300);
    g.fillStyle(court.voidTop, 1).fillRect(0, 0, W, 300);
    const rng = new Phaser.Math.RandomDataGenerator(['court']);
    const shade = (c: number, k: number) => Phaser.Display.Color.IntegerToColor(c).darken(k).color;
    const layers = [
      { top: [395, 455], w: [50, 110], col: shade(court.voidTop, 18), lit: 0.35 },
      { top: [470, 560], w: [70, 150], col: shade(court.voidTop, 35), lit: 0.55 },
      { top: [590, 660], w: [90, 190], col: shade(court.voidBottom, 10), lit: 0.75 },
    ];
    const city = g;
    for (const L of layers) {
      let x = -20;
      while (x < W + 20) {
        const bw = rng.between(L.w[0], L.w[1]);
        const top = rng.between(L.top[0], L.top[1]);
        city.fillStyle(L.col, 1).fillRect(x, top, bw - 4, H - top);
        if (rng.frac() < 0.3) city.fillRect(x + bw * 0.3, top - 14, bw * 0.25, 14);
        for (let wy = top + 10; wy < H; wy += 16) for (let wx = x + 8; wx < x + bw - 12; wx += 14) {
          if (rng.frac() < 0.22) city.fillStyle(court.cityLight, L.lit * rng.realInRange(0.3, 1)).fillRect(wx, wy, 5, 7);
        }
        x += bw;
      }
    }
    // atmospheric fog so the drop fades into the backdrop
    const fog = g;
    fog.fillGradientStyle(court.voidTop, court.voidTop, court.voidTop, court.voidTop, 0.95, 0.95, 0, 0);
    fog.fillRect(0, 370, W, 140);
    fog.fillGradientStyle(court.voidBottom, court.voidBottom, court.voidBottom, court.voidBottom, 0, 0, 0.7, 0.7);
    fog.fillRect(0, 560, W, 160);
    // bake the whole static void into one texture so it costs a single draw per frame
    const rt = scene.add.renderTexture(0, 0, W, H).setOrigin(0, 0).setDepth(DEPTH.void);
    rt.draw(g);
    g.destroy();

    scene.add.image(0, 0, court.bg).setOrigin(0, 0).setDepth(DEPTH.bg);
    // dark lip where the backdrop ends so the court reads as floating over a drop
    scene.add.rectangle(0, 372, W, 6, 0x000000, 0.45).setOrigin(0, 0).setDepth(DEPTH.bg);

    // hoop net overlays drawn in front of the ball
    this.nets = {
      left: scene.add.image(102.6, 241.9, court.netLeft).setOrigin(0, 0).setDepth(DEPTH.net),
      right: scene.add.image(1110.8, 241.9, court.netRight).setOrigin(0, 0).setDepth(DEPTH.net),
    };
    for (const n of Object.values(this.nets)) n.setOrigin(0.5, 0).setX(n.x + n.width / 2);

    for (const pl of world.platforms) this.addPlatform(pl);

    if (court.rain) {
      this.rain = scene.add.graphics().setDepth(DEPTH.rain);
      for (let i = 0; i < 140; i++) this.drops.push({ x: Math.random() * W, y: Math.random() * H, v: 700 + Math.random() * 500, l: 10 + Math.random() * 16 });
    }
  }

  addPlatform(pl: Platform): void {
    const s = this.scene;
    const w = pl.x1 - pl.x0;
    const root = s.add.container(pl.x0, pl.y).setDepth(DEPTH.platform);
    let slab: Phaser.GameObjects.NineSlice | Phaser.GameObjects.Image;
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (pl.kind === 'tile') {
      const beam = s.add.image(w / 2, 34, 'atlas', 'beam_small').setOrigin(0.5, 0).setScale(0.9);
      parts.push(beam);
      slab = s.add.nineslice(0, -3, 'atlas', 'platform_edge', w + 1, 40, 16, 16, 0, 0).setOrigin(0, 0);
    } else if (pl.kind === 'permanent') {
      const beam = s.add.image(w / 2, 36, 'atlas', 'beam_x').setOrigin(0.5, 0);
      parts.push(beam);
      slab = s.add.nineslice(0, -3, 'atlas', 'platform_hazard', w, 46, 14, 14, 0, 0).setOrigin(0, 0);
    } else {
      slab = s.add.image(w / 2, -20, 'atlas', 'pad_crown').setOrigin(0.5, 0).setScale(w / 104 * 1.02);
      s.tweens.add({ targets: root, y: pl.y + 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      root.setScale(0.2).setAlpha(0);
      s.tweens.add({ targets: root, scale: 1, alpha: 1, duration: 320, ease: 'Back.out' });
    }
    parts.push(slab);
    const crack = s.add.image(w / 2, 10, 'atlas', 'crack_1').setVisible(false).setDisplaySize(w * 0.9, 26);
    const flash = s.add.rectangle(0, -3, w, 40, 0xffffff, 0).setOrigin(0, 0);
    parts.push(crack, flash);
    root.add(parts);
    this.tiles.set(pl.id, { root, slab, crack, flash, pl, baseX: pl.x0, baseY: pl.y });
  }

  update(dt: number, time: number, reducedMotion: boolean): void {
    for (const pl of this.world.platforms) {
      if (!this.tiles.has(pl.id)) this.addPlatform(pl);
      const v = this.tiles.get(pl.id)!;
      if (pl.state === 'gone') { if (v.root.visible) v.root.setVisible(false); continue; }
      if (pl.state === 'collapsing' || pl.pending >= 0) {
        const k = pl.state === 'collapsing' ? pl.t / MATCH.collapseDuration : 0;
        v.crack.setVisible(true);
        v.crack.setFrame(k < 0.3 ? 'crack_1' : k < 0.65 ? 'crack_2' : 'crack_3');
        v.crack.setDisplaySize((pl.x1 - pl.x0) * 0.92, k < 0.3 ? 18 : 30);
        v.flash.setFillStyle(0xfff3c4, k < 0.25 ? 0.55 * (1 - k / 0.25) : 0);
        const amp = reducedMotion ? 0.6 : 2 + k * 4;
        v.root.x = v.baseX + Math.sin(time * 90) * amp;
        v.root.y = v.baseY + k * 4;
        v.root.setDepth(DEPTH.crack);
      }
    }
    if (this.rain) {
      const g = this.rain;
      g.clear();
      g.lineStyle(1.5, 0xbfd8ff, 0.45);
      const H = this.scene.scale.height;
      for (const d of this.drops) {
        d.y += d.v * dt; d.x -= d.v * 0.18 * dt;
        if (d.y > H) { d.y = -20; d.x = Math.random() * 1400; }
        g.lineBetween(d.x, d.y, d.x + d.l * 0.18, d.y - d.l);
      }
    }
  }

  tileView(id: number): TileView | undefined { return this.tiles.get(id); }

  /** squash the net when the ball goes through */
  swishNet(side: 'left' | 'right', big: boolean): void {
    const n = this.nets[side];
    this.scene.tweens.add({ targets: n, scaleY: big ? 1.35 : 1.2, scaleX: 0.92, duration: 90, yoyo: true, ease: 'Quad.out' });
  }

  hoopCenter(side: 'left' | 'right') { return { x: HOOPS[side].cx, y: HOOPS[side].rimY }; }
}

export { COURT, PAL };
