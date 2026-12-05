import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { COURT, PLAYER } from '../config/gameplay';
import { DEPTH } from '../render/CourtView';
import { GameEvent, World } from '../sim/World';
import { comic, ComicButton, fadeTo, PAL } from '../ui/ui';
import { matchSetup, setSettings } from '../util/settings';

interface Step { title: string; hint: string; touchHint?: string; }

const STEPS: Step[] = [
  { title: 'MOVE', hint: 'A  /  D   (or  ←  →)', touchHint: 'Use the arrow buttons' },
  { title: 'JUMP', hint: 'W   (or  ↑ / SPACE)  -  hold for a higher jump', touchHint: 'Tap the up button' },
  { title: 'GRAB THE BALL', hint: 'Just run into it' },
  { title: 'SHOOT', hint: 'TAP S for a quick shot up close  ·  HOLD S and let go in the GREEN for a perfect one', touchHint: 'Tap the ball button up close, or hold and let go in the GREEN' },
  { title: 'EVERY BUCKET BREAKS THE COURT!', hint: 'The tile you shot from is gone for the rest of the match' },
  { title: 'JUMP THE GAP', hint: 'Run at the edge and jump across' },
  { title: "YOU'RE READY!", hint: 'W while charging = pump fake  ·  double-tap a direction = crossover  ·  shoot in the air near the rim = DUNK  ·  grab the COLLAPSE BALL and press E for an ultimate' },
];

/** Interactive 30-60 s tutorial that teaches by doing, on a solo court. */
export class Tutorial {
  step = 0;
  private title: Phaser.GameObjects.Text;
  private hint: Phaser.GameObjects.Text;
  private box: Phaser.GameObjects.Graphics;
  private marker: Phaser.GameObjects.Triangle;
  private moved = { left: false, right: false, dist: 0, lastX: 0 };
  private jumps = 0;
  private gap: { x0: number; x1: number } | null = null;
  private wait = 0;
  private done = false;
  private touch: boolean;

  constructor(private scene: Phaser.Scene, private world: World) {
    this.touch = scene.sys.game.device.input.touch;
    this.box = scene.add.graphics().setDepth(DEPTH.hud);
    this.title = comic(scene, 640, 132, '', 42, '#FFD04A', 0).setDepth(DEPTH.hud + 1);
    this.hint = comic(scene, 640, 170, '', 22, '#FFF5E7', 0).setDepth(DEPTH.hud + 1).setWordWrapWidth(820);
    this.marker = scene.add.triangle(0, 0, 0, 0, 30, 0, 15, 22, PAL.yellow).setStrokeStyle(4, PAL.outline).setDepth(DEPTH.fx).setVisible(false);
    scene.tweens.add({ targets: this.marker, y: '+=12', duration: 380, yoyo: true, repeat: -1 });
    const skip = new ComicButton(scene, 96, 112, 'SKIP >>', () => this.finish(true), { w: 150, h: 44, size: 24, color: PAL.gray });
    skip.setDepth(DEPTH.hud + 2);
    scene.input.keyboard!.on('keydown-ENTER', () => { if (this.step === STEPS.length - 1) this.finish(false); });
    this.moved.lastX = world.players[0].x;
    this.show();
  }

  private show(): void {
    const s = STEPS[this.step];
    this.title.setText(s.title);
    this.hint.setText(this.touch && s.touchHint ? s.touchHint : s.hint);
    const w = Math.max(this.title.width, this.hint.width) + 50;
    const h = 22 + this.title.height + this.hint.height;
    this.box.clear();
    this.box.fillStyle(0x000000, 0.3).fillRoundedRect(640 - w / 2 + 6, 104 + 7, w, h, 12);
    this.box.fillStyle(PAL.uiDark, 0.95).fillRoundedRect(640 - w / 2, 104, w, h, 12);
    this.box.lineStyle(4, PAL.outline).strokeRoundedRect(640 - w / 2, 104, w, h, 12);
    this.title.setY(112 + this.title.height / 2);
    this.hint.setY(112 + this.title.height + this.hint.height / 2 + 2);
    this.scene.tweens.add({ targets: this.title, scale: { from: 1.4, to: 1 }, duration: 200, ease: 'Back.out' });
  }

  private next(): void {
    this.step = Math.min(STEPS.length - 1, this.step + 1);
    Sound.play('select');
    this.show();
    if (this.step === STEPS.length - 1) this.complete();
  }

  onEvent(e: GameEvent): void {
    if (this.done) return;
    const p0 = e.player === 0;
    switch (e.type) {
      case 'jump': if (p0) this.jumps++; break;
      case 'pickup': if (p0 && this.step <= 2) { this.step = 2; this.next(); } break;
      case 'shot': if (this.step === 3) this.wait = 0; break;
      case 'score':
        if (this.step <= 3) {
          this.step = 3; this.next();
          const pl = this.world.platforms.find((q) => q.id === e.platform);
          if (pl) this.gap = { x0: pl.x0, x1: pl.x1 };
        }
        break;
      case 'go': if (this.step === 4) this.next(); break;
      case 'falling':
        if (this.step === 5) { this.hint.setText('Oops! Run up and jump right at the edge.'); }
        break;
    }
  }

  update(dt: number): void {
    if (this.done) return;
    const p = this.world.players[0];
    p.shotClock = 99; // no shot clock while learning
    this.marker.setVisible(false);
    switch (this.step) {
      case 0: {
        if (p.vx < -50) this.moved.left = true;
        if (p.vx > 50) this.moved.right = true;
        this.moved.dist += Math.abs(p.x - this.moved.lastX);
        this.moved.lastX = p.x;
        if (this.moved.left && this.moved.right && this.moved.dist > 220) this.next();
        break;
      }
      case 1: if (this.jumps >= 2) this.next(); break;
      case 2: {
        const b = this.world.ball;
        if (b.owner < 0) this.pointAt(b.x, b.y - 60);
        break;
      }
      case 3: {
        const b = this.world.ball;
        if (b.owner === 0) this.pointAt(this.world.hoop('right').cx, this.world.hoop('right').rimY - 70);
        else if (b.owner < 0 && b.state === 'loose') this.pointAt(b.x, b.y - 60);
        break;
      }
      case 5: {
        if (!this.gap) {
          // shouldn't happen, but never strand the player: use the first missing tile
          const g = this.world.platforms.find((q) => q.kind === 'tile' && q.state === 'gone');
          if (g) this.gap = { x0: g.x0, x1: g.x1 }; else { this.next(); break; }
        }
        this.pointAt((this.gap.x0 + this.gap.x1) / 2, COURT.floorY - 60);
        if (p.grounded && !p.dead && p.x > this.gap.x1 + PLAYER.width / 2) this.next();
        break;
      }
    }
  }

  private pointAt(x: number, y: number): void {
    this.marker.setVisible(true).setX(x);
    if (Math.abs(this.marker.y - y) > 40) this.marker.setY(y);
  }

  private complete(): void {
    this.done = true;
    this.marker.setVisible(false);
    setSettings({ tutorialDone: true });
    const after = (matchSetup as any).afterTutorial === 'cpu';
    this.scene.time.delayedCall(after ? 2600 : 600, () => {
      if (after) { (matchSetup as any).afterTutorial = undefined; matchSetup.mode = 'cpu'; fadeTo(this.scene, 'CharSelect'); return; }
      const a = new ComicButton(this.scene, 500, 300, 'PLAY VS CPU', () => { matchSetup.mode = 'cpu'; fadeTo(this.scene, 'CharSelect'); }, { w: 280, h: 60, color: PAL.yellow, primary: true, size: 32 });
      const b = new ComicButton(this.scene, 790, 300, 'MAIN MENU', () => fadeTo(this.scene, 'Menu'), { w: 240, h: 60, color: PAL.gray });
      a.setDepth(DEPTH.hud + 3); b.setDepth(DEPTH.hud + 3);
    });
  }

  private finish(skipped: boolean): void {
    setSettings({ tutorialDone: true });
    if (skipped) Sound.play('back');
    const after = (matchSetup as any).afterTutorial === 'cpu';
    (matchSetup as any).afterTutorial = undefined;
    if (after) { matchSetup.mode = 'cpu'; fadeTo(this.scene, 'CharSelect'); } else fadeTo(this.scene, 'Menu');
  }
}
