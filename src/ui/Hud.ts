import Phaser from 'phaser';
import { CHARACTERS, CharId } from '../config/characters';
import { DEPTH } from '../render/CourtView';
import { Input } from '../sim/World';
import { comic, hex } from './ui';

export class Hud {
  board: Phaser.GameObjects.Image;
  scores: Phaser.GameObjects.Text[];
  names: Phaser.GameObjects.Text[];
  pauseBtn: Phaser.GameObjects.Image;
  muteBtn: Phaser.GameObjects.Image;
  private container: Phaser.GameObjects.Container;

  constructor(private scene: Phaser.Scene, chars: [CharId, CharId], labels: [string, string], onPause: () => void, onMute: () => void) {
    const W = scene.scale.width;
    this.container = scene.add.container(W / 2, 0).setDepth(DEPTH.hud);
    this.board = scene.add.image(0, 6, 'atlas', 'scoreboard').setOrigin(0.5, 0).setScale(0.62);
    // LED panels sit roughly at 30% and 70% of the board width, 30% down
    const bw = 174 * 0.62;
    this.scores = [-1, 1].map((s) => comic(scene, s * bw * 0.2, 6 + 150 * 0.62 * 0.3, '0', 34, s < 0 ? '#FF8A7A' : '#7FE6FF', 4));
    this.names = [0, 1].map((i) => {
      const d = CHARACTERS[chars[i]];
      const t = comic(scene, (i === 0 ? -1 : 1) * 118, 30, `${d.name}\n${labels[i]}`, 24, hex(d.color), 5).setLineSpacing(-6);
      t.setAngle(i === 0 ? -4 : 4);
      return t;
    });
    this.container.add([this.board, ...this.scores, ...this.names]);
    this.pauseBtn = scene.add.image(W - 40, 38, 'atlas', 'btn_pause').setScale(0.75).setDepth(DEPTH.hud).setInteractive({ useHandCursor: true });
    this.pauseBtn.on('pointerdown', onPause);
    this.muteBtn = scene.add.image(W - 98, 38, 'atlas', 'btn_sound').setScale(0.75).setDepth(DEPTH.hud).setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', onMute);
  }

  setMuted(m: boolean): void { this.muteBtn.setAlpha(m ? 0.4 : 1); }

  setScore(score: [number, number], bump?: 0 | 1): void {
    this.scores.forEach((t, i) => t.setText(String(score[i])));
    if (bump !== undefined) {
      const t = this.scores[bump];
      this.scene.tweens.add({ targets: t, scale: 1.8, duration: 120, yoyo: true, ease: 'Back.out' });
      this.scene.tweens.add({ targets: this.board, angle: bump === 0 ? -4 : 4, duration: 80, yoyo: true, repeat: 1 });
    }
  }

  /** fade the scoreboard when the ball flies behind it */
  update(ballX: number, ballY: number): void {
    const near = Math.abs(ballX - this.scene.scale.width / 2) < 130 && ballY < 130;
    this.container.setAlpha(Phaser.Math.Linear(this.container.alpha, near ? 0.3 : 1, 0.2));
  }
}

/** On-screen buttons for touch devices. They sit in the empty void below the court. */
export class TouchControls {
  state: Input = { left: false, right: false, jump: false, shoot: false };
  private zones: { key: keyof Input; x: number; y: number; r: number; g: Phaser.GameObjects.Container }[] = [];
  visible: boolean;

  constructor(private scene: Phaser.Scene, force = false) {
    this.visible = force || scene.sys.game.device.input.touch;
    if (!this.visible) return;
    scene.input.addPointer(3);
    const H = scene.scale.height, W = scene.scale.width;
    const mk = (key: keyof Input, x: number, y: number, r: number, icon: string, col: number) => {
      const c = scene.add.container(x, y).setDepth(DEPTH.hud);
      const g = scene.add.graphics();
      g.fillStyle(0x0b0d14, 0.55).fillCircle(4, 5, r);
      g.fillStyle(col, 0.35).fillCircle(0, 0, r);
      g.lineStyle(4, 0x0b0d14, 0.9).strokeCircle(0, 0, r);
      const ic = scene.add.image(0, 0, 'atlas', icon).setScale(icon === 'ball' ? 1.8 : 0.62);
      c.add([g, ic]);
      this.zones.push({ key, x, y, r: r + 18, g: c });
    };
    mk('left', 92, H - 92, 58, 'arrow_left', 0xffffff);
    mk('right', 232, H - 92, 58, 'arrow_right', 0xffffff);
    mk('jump', W - 236, H - 86, 60, 'arrow_up', 0x16b8b3);
    mk('shoot', W - 98, H - 150, 66, 'ball', 0xff7849);
  }

  update(): void {
    if (!this.visible) return;
    const s: Input = { left: false, right: false, jump: false, shoot: false };
    for (const p of this.scene.input.manager.pointers) {
      if (!p.isDown) continue;
      for (const z of this.zones) if (Phaser.Math.Distance.Between(p.x, p.y, z.x, z.y) < z.r) s[z.key] = true;
    }
    for (const z of this.zones) z.g.setScale(s[z.key] ? 0.9 : 1).setAlpha(s[z.key] ? 1 : 0.75);
    this.state = s;
  }
}
