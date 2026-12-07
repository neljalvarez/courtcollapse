import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { VIEW } from '../config/gameplay';
import { Rig } from '../render/Rig';
import { P, Pose } from '../render/poses';
import { ART, RS, setupCamera } from '../render/scale';
import { comic, ComicButton, fadeTo, MenuNav, PAL, FONT } from '../ui/ui';
import { Lifecycle } from '../util/lifecycle';
import { getSettings, matchSetup } from '../util/settings';

let started = false;

/**
 * The Court Collapse logo: COURT over a cracked COLLAPSE whose lower half has
 * dropped a few pixels, a crown on top and the basketball as the full stop.
 */
export function makeLogo(scene: Phaser.Scene, x: number, y: number, scale = 1): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const style = (size: number, color: string, stroke = 12): Phaser.Types.GameObjects.Text.TextStyle => ({
    fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#20212B', strokeThickness: stroke, resolution: RS,
  });
  const court = scene.add.text(-6, -46, 'COURT', style(96, '#F4E9D8')).setOrigin(0.5).setAngle(-5);
  court.setShadow(0, 7, '#20212B', 0, true, true);
  // COLLAPSE, broken in two: the lower half has dropped and slid, with a jagged crack over the break
  const mk = () => scene.add.text(14, 44, 'COLLAPSE', style(112, '#FF8035')).setOrigin(0.5).setAngle(-5).setShadow(0, 8, '#20212B', 0, true, true);
  const top = mk(), bottom = mk();
  const cw = top.canvas.width, ch = top.canvas.height, cut = 0.56;
  top.setCrop(0, 0, cw, ch * cut);
  bottom.setCrop(0, ch * cut, cw, ch * (1 - cut));
  bottom.setPosition(bottom.x + 9, bottom.y + 13).setAngle(-2.4);
  const cr = scene.add.graphics();
  const lineY = -ch / RS / 2 + (ch / RS) * cut + 1;
  const w2 = top.width / 2 - 26;
  const cpts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i <= 10; i++) cpts.push(new Phaser.Math.Vector2(-w2 + (i / 10) * w2 * 2, lineY + 3 + (i % 2 ? -6 : 5)));
  cr.lineStyle(9, 0x20212b, 1).strokePoints(cpts, false);
  cr.setPosition(14, 44).setAngle(-5);
  const crown = scene.add.graphics();
  crown.fillStyle(0xffc647, 1).lineStyle(5, 0x20212b, 1);
  const pts = [[-30, 14], [-34, -16], [-16, -2], [0, -24], [16, -2], [34, -16], [30, 14]].map(([a, b]) => new Phaser.Math.Vector2(a, b));
  crown.fillPoints(pts, true).strokePoints(pts, true);
  crown.fillStyle(0xff8035, 1).fillCircle(0, 4, 5).lineStyle(2.5, 0x20212b).strokeCircle(0, 4, 5);
  crown.setPosition(-118, -98).setAngle(-16);
  const ball = scene.add.image(262, 62, 'ball_21').setScale(ART * 1.25);
  c.add([court, bottom, top, cr, crown, ball]);
  c.setScale(scale);
  return c;
}

/** Title screen: both characters large on their colour, the logo, four clear choices. */
export class MenuScene extends Phaser.Scene {
  private rigs: { r: Rig; base: Pose; x: number; face: number }[] = [];
  private stripes!: Phaser.GameObjects.Graphics;
  private ballSpin?: Phaser.GameObjects.Image;
  private t = 0;
  constructor() { super('Menu'); }

  create(): void {
    setupCamera(this);
    Lifecycle.set('MAIN_MENU');
    this.cameras.main.fadeIn(220, 24, 27, 40);
    this.t = 0;
    this.add.image(0, 0, 'bg_rooftop').setOrigin(0).setScale(ART);
    this.add.rectangle(0, 0, VIEW.w, VIEW.h, 0x181b28, 0.42).setOrigin(0);
    // colour slabs behind the two characters, with slow drifting stripes
    const slab = (pts: number[][], col: number, dk: number) => {
      const g = this.add.graphics();
      const v = pts.map(([a, b]) => new Phaser.Math.Vector2(a, b));
      g.fillStyle(col, 1).fillPoints(v, true);
      g.lineStyle(5, 0x20212b, 1).strokePoints(v, true);
      const m = this.make.graphics({}, false);
      m.fillStyle(0xffffff).fillPoints(v, true);
      return { g, mask: m.createGeometryMask(), dk };
    };
    const L = slab([[-20, -20], [470, -20], [330, 740], [-20, 740]], 0x17b5b4, 0x0e8889);
    const R = slab([[950, -20], [1300, -20], [1300, 740], [810, 740]], 0xda347e, 0xa9205e);
    this.stripes = this.add.graphics();
    const s2 = this.add.graphics();
    this.stripes.setMask(L.mask);
    s2.setMask(R.mask);
    (this.stripes as any).twin = s2;
    // the characters, large, at portrait resolution
    this.rigs = [];
    const jet = new Rig(this, 'jet', 'portrait');
    jet.setFace('confident'); jet.setHands('open', 'fist');
    this.rigs.push({ r: jet, base: P({ lean: -0.04, armF: 1.45, elbowF: 1.25, wristF: -0.5, armB: 0.35, elbowB: 1.5, legF: 0.22, kneeF: -0.2, legB: -0.2, kneeB: -0.15 }), x: 215, face: 1 });
    const brick = new Rig(this, 'brick', 'portrait');
    brick.setFace('focused'); brick.setHands('fist', 'fist');
    this.rigs.push({ r: brick, base: P({ lean: 0.02, armF: 0.45, elbowF: -2.0, wristF: 0, armB: 0.55, elbowB: -1.95, legF: 0.3, kneeF: -0.25, legB: -0.3, kneeB: -0.25 }), x: 1062, face: -1 });
    this.ballSpin = this.add.image(0, 0, 'ball_21').setScale(ART * 1.25);
    this.place(0);

    makeLogo(this, VIEW.w / 2, 132, 0.86);
    comic(this, VIEW.w / 2, 252, 'STREET BALL. BREAKABLE COURT.', 19, '#F4E9D8', 4).setAlpha(0.9);

    if (!started) {
      const prompt = comic(this, VIEW.w / 2, 420, 'PRESS ANY KEY  /  TAP TO START', 32, '#FFF5E7', 6);
      this.tweens.add({ targets: prompt, alpha: 0.35, duration: 650, yoyo: true, repeat: -1 });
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

  /** idle animation for the two big characters: breathing, a slow weight shift, blinking, the ball spinning */
  private place(dt: number): void {
    this.t += dt;
    const t = this.t;
    for (const [i, c] of this.rigs.entries()) {
      const breathe = Math.sin(t * 2.1 + i), shift = Math.sin(t * 0.6 + i * 2);
      const pose = { ...c.base, crouch: breathe * 3, lean: c.base.lean + shift * 0.025, armF: c.base.armF + (i === 0 ? Math.sin(t * 2.1) * 0.04 : 0) };
      c.r.snap(pose);
      c.r.setWorld(c.x, 790, c.face, 1, 1, 3);
      c.r.apply(dt);
      const blink = (t + i * 1.7) % 4.1 < 0.12;
      c.r.setFace(blink ? 'blink' : i === 0 ? 'confident' : 'focused');
    }
    // JET spins the ball on one finger
    const h = this.rigs[0].r.toWorld(this.rigs[0].r.fistF);
    this.ballSpin?.setPosition(h.x + 4, h.y - 50).setRotation(t * 9);
    // slow diagonal stripes on both colour slabs
    for (const [g, col] of [[this.stripes, 0x0e8889], [(this.stripes as any).twin, 0xa9205e]] as [Phaser.GameObjects.Graphics, number][]) {
      g.clear();
      g.fillStyle(col, 0.55);
      const off = (t * 14) % 60;
      for (let k = -14; k < 40; k++) {
        const x0 = k * 60 + off;
        g.fillPoints([new Phaser.Math.Vector2(x0, -20), new Phaser.Math.Vector2(x0 + 22, -20), new Phaser.Math.Vector2(x0 - 220, 740), new Phaser.Math.Vector2(x0 - 242, 740)], true);
      }
    }
  }

  update(_t: number, delta: number): void { this.place(Math.min(0.05, delta / 1000)); }

  private buildMenu(): void {
    const cx = VIEW.w / 2;
    Sound.music('menu');
    const mk = (y: number, label: string, fn: () => void, color: number, primary = false) =>
      new ComicButton(this, cx, y, label, fn, { w: primary ? 330 : 270, h: primary ? 66 : 50, color, primary, size: primary ? 38 : 26 });
    const items = [
      mk(338, 'PLAY VS CPU', () => this.start('cpu'), PAL.yellow, true),
      mk(420, '2 PLAYERS', () => this.start('versus'), PAL.magenta, true),
      mk(498, 'HOW TO PLAY', () => { matchSetup.mode = 'tutorial'; fadeTo(this, 'Match'); }, PAL.teal),
      mk(560, 'SETTINGS', () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Menu' }); }, PAL.gray),
    ];
    items.forEach((b, i) => {
      b.setAlpha(0).setY(b.y + 16);
      this.tweens.add({ targets: b, alpha: 1, y: b.y - 16, duration: 220, delay: i * 60, ease: 'Back.out' });
    });
    new MenuNav(this, items);
    comic(this, cx, 694, 'ARROWS / WASD + ENTER   ·   MOUSE   ·   TOUCH', 14, '#A9AEC8', 0);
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
