import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { VIEW } from '../config/gameplay';
import { CourtView, DEPTH } from '../render/CourtView';
import { PlayerView } from '../render/PlayerView';
import { setupCamera } from '../render/scale';
import { World } from '../sim/World';
import { comic, ComicButton, fadeTo, MenuNav, PAL } from '../ui/ui';
import { Lifecycle } from '../util/lifecycle';
import { getSettings, matchSetup } from '../util/settings';
import type { HeadMeta } from '../render/Rig';

let started = false;

export function makeLogo(scene: Phaser.Scene, x: number, y: number, scale = 1): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const crown = scene.add.graphics();
  crown.fillStyle(PAL.yellow, 1).lineStyle(4, PAL.outline, 1);
  const pts = [[-30, 14], [-34, -16], [-16, -2], [0, -24], [16, -2], [34, -16], [30, 14]].map(([a, b]) => new Phaser.Math.Vector2(a, b));
  crown.fillPoints(pts, true).strokePoints(pts, true);
  crown.setPosition(-150, -66).setAngle(-12);
  const l1 = comic(scene, -18, -40, 'COURT', 92, '#FFF5E7', 10).setAngle(-4);
  const l2 = comic(scene, 18, 40, 'COLLAPSE', 104, '#FF782D', 10).setAngle(-4);
  c.add([l1, l2, crown]);
  c.setScale(scale);
  return c;
}

export class MenuScene extends Phaser.Scene {
  private world!: World;
  private views: PlayerView[] = [];
  constructor() { super('Menu'); }

  create(): void {
    setupCamera(this);
    Lifecycle.set('MAIN_MENU');
    this.cameras.main.fadeIn(220, 24, 27, 40);
    // the real court as the menu backdrop, with both players warming up
    this.world = new World();
    this.world.players[0].x = 330; this.world.players[1].x = 950;
    this.world.ball.y = -200;
    new CourtView(this, this.world);
    const heads = this.cache.json.get('heads') as Record<string, HeadMeta[]>;
    this.views = [new PlayerView(this, this.world, 0, 'jet', 'JET', heads.jet), new PlayerView(this, this.world, 1, 'brick', 'BRICK', heads.brick)];
    this.views.forEach((v) => v.marker.setVisible(false));
    this.add.rectangle(0, 0, VIEW.w, VIEW.h, PAL.uiDark, 0.25).setOrigin(0).setDepth(DEPTH.fx - 1);

    makeLogo(this, VIEW.w / 2, 118, 0.82).setDepth(DEPTH.hud);

    if (!started) {
      const prompt = comic(this, VIEW.w / 2, 360, 'PRESS ANY KEY  /  TAP TO START', 34, '#FFF5E7', 6).setDepth(DEPTH.hud);
      this.tweens.add({ targets: prompt, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
      const go = () => {
        if (started) return;
        started = true;
        Sound.unlock();
        Sound.play('select');
        prompt.destroy();
        this.buildMenu();
      };
      this.input.keyboard!.once('keydown', go);
      this.input.once('pointerdown', go);
    } else {
      this.buildMenu();
    }
  }

  update(_t: number, delta: number): void {
    for (const v of this.views) { v.update(delta / 1000); v.marker.setVisible(false); }
  }

  private buildMenu(): void {
    const cx = VIEW.w / 2;
    Sound.music('menu');
    const mk = (y: number, label: string, fn: () => void, color: number, primary = false) =>
      new ComicButton(this, cx, y, label, fn, { w: primary ? 340 : 300, h: primary ? 64 : 54, color, primary, size: primary ? 36 : 28 }).setDepth(DEPTH.hud);
    const items = [
      mk(282, 'PLAY VS CPU', () => this.start('cpu'), PAL.yellow, true),
      mk(362, '2 PLAYERS', () => this.start('versus'), PAL.magenta, true),
      mk(434, 'HOW TO PLAY', () => { matchSetup.mode = 'tutorial'; fadeTo(this, 'Match'); }, PAL.teal),
      mk(498, 'SETTINGS', () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Menu' }); }, PAL.gray),
    ];
    items.forEach((b, i) => {
      b.setAlpha(0).setY(b.y + 16);
      this.tweens.add({ targets: b, alpha: 1, y: b.y - 16, duration: 220, delay: i * 60, ease: 'Back.out' });
    });
    new MenuNav(this, items);
  }

  private start(mode: 'cpu' | 'versus'): void {
    matchSetup.mode = mode;
    if (mode === 'cpu' && !getSettings().tutorialDone) {
      // first-time players get the short tutorial (skippable) before their first match
      matchSetup.mode = 'tutorial';
      (matchSetup as any).afterTutorial = 'cpu';
      fadeTo(this, 'Match');
      return;
    }
    fadeTo(this, 'CharSelect');
  }
}
