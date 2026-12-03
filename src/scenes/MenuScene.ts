import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS } from '../config/characters';
import { charMeta } from './PreloadScene';
import { comic, ComicButton, fadeTo, MenuNav, PAL, MARKER } from '../ui/ui';
import { getSettings, matchSetup } from '../util/settings';

let started = false;

export function makeLogo(scene: Phaser.Scene, x: number, y: number, scale = 1): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const crown = scene.add.image(-245, -70, 'atlas', 'burst_crown').setScale(1.05).setAngle(-14);
  const l1 = comic(scene, -20, -40, 'COURT', 118, '#F5E6CB', 14).setAngle(-4);
  const l2 = comic(scene, 30, 62, 'COLLAPSE', 128, '#FF7849', 14).setAngle(-4);
  // a crack running through COLLAPSE
  const crack = scene.add.graphics();
  crack.lineStyle(7, PAL.ink, 1);
  crack.beginPath();
  const pts = [[-210, 30], [-130, 62], [-70, 44], [10, 86], [70, 60], [150, 98], [250, 80]];
  crack.moveTo(pts[0][0], pts[0][1]);
  for (const [px, py] of pts.slice(1)) crack.lineTo(px, py);
  crack.strokePath();
  crack.setAngle(-4);
  const chunk = scene.add.image(270, 120, 'atlas', 'debris_b').setScale(1.1);
  const chunk2 = scene.add.image(225, 140, 'atlas', 'debris_d').setScale(1);
  c.add([crown, l1, l2, crack, chunk, chunk2]);
  c.setScale(scale);
  scene.tweens.add({ targets: [chunk, chunk2], y: '+=8', angle: 12, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  scene.tweens.add({ targets: crown, angle: -8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  return c;
}

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create(): void {
    const { width: W, height: H } = this.scale;
    this.cameras.main.fadeIn(250, 11, 13, 20);
    const bg = this.add.image(W / 2, H / 2, 'menu_sunset').setScale(1.12);
    if (!getSettings().reducedMotion) this.tweens.add({ targets: bg, x: W / 2 - 40, scale: 1.16, duration: 14000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const shade = this.add.graphics();
    shade.fillGradientStyle(PAL.asphalt, PAL.asphalt, PAL.asphalt, PAL.asphalt, 0.1, 0.1, 0.92, 0.92);
    shade.fillRect(0, H * 0.35, W, H * 0.65);
    shade.fillStyle(PAL.asphalt, 0.35).fillRect(0, 0, W, H);

    // featured characters
    const jet = this.addHero('jet', 190, 660, 1);
    const brick = this.addHero('brick', W - 190, 660, -1);
    jet.play('jet_idle'); brick.play('brick_idle');

    makeLogo(this, W / 2, 168, 0.86);
    comic(this, W / 2, 300, 'EVERY BUCKET BREAKS THE COURT', 26, '#C9E52A', 5).setFontFamily(MARKER).setAngle(-2);

    if (!started) {
      const prompt = comic(this, W / 2, 470, 'PRESS ANY KEY  /  TAP TO START', 38, '#F5E6CB', 7);
      this.tweens.add({ targets: prompt, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });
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

  private addHero(id: 'jet' | 'brick', x: number, y: number, face: 1 | -1): Phaser.GameObjects.Sprite {
    const m = charMeta[id];
    const s = this.add.sprite(x, y, id, 0).setOrigin(m.pivotX / m.frameWidth, m.pivotY / m.frameHeight).setScale(2.1);
    s.setFlipX(face < 0);
    const tag = comic(this, x, y - 300, CHARACTERS[id].name, 44, CHARACTERS[id].css, 8).setAngle(face * -5);
    this.tweens.add({ targets: tag, y: tag.y - 8, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return s;
  }

  private buildMenu(): void {
    const { width: W } = this.scale;
    Sound.music('menu');
    const mk = (y: number, label: string, fn: () => void, color: number, primary = false) =>
      new ComicButton(this, W / 2, y, label, fn, { w: primary ? 380 : 330, h: primary ? 74 : 60, color, primary });
    const items = [
      mk(380, 'PLAY VS CPU', () => this.start('cpu'), PAL.orange, true),
      mk(462, '2 PLAYERS', () => this.start('versus'), PAL.magenta, true),
      mk(540, 'HOW TO PLAY', () => { matchSetup.mode = 'tutorial'; fadeTo(this, 'Match'); }, PAL.teal),
      mk(610, 'SETTINGS', () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Menu' }); }, 0x5b5f73),
    ];
    items.forEach((b, i) => {
      b.setAlpha(0).setX(W / 2 + (i % 2 ? 60 : -60));
      this.tweens.add({ targets: b, alpha: 1, x: W / 2, duration: 260, delay: i * 70, ease: 'Back.out' });
    });
    new MenuNav(this, items);
    comic(this, W / 2, 690, 'P1: W A S D      P2: ARROW KEYS      Esc: pause', 20, '#77717C', 4);
  }

  private start(mode: 'cpu' | 'versus'): void {
    matchSetup.mode = mode;
    if (mode === 'cpu' && !getSettings().tutorialDone) {
      // first-time players get the 45-second tutorial (skippable) before their first match
      matchSetup.mode = 'tutorial';
      (matchSetup as any).afterTutorial = 'cpu';
      fadeTo(this, 'Match');
      return;
    }
    fadeTo(this, 'CharSelect');
  }
}
