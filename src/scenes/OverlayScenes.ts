import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS, CharId } from '../config/characters';
import { VIEW } from '../config/gameplay';
import { PlayerStats } from '../sim/World';
import { setupCamera } from '../render/scale';
import { headPortrait } from '../render/Rig';
import { comic, ComicButton, MenuNav, PAL, panel, hex } from '../ui/ui';
import { getSettings, setSettings, Settings } from '../util/settings';
import { Lifecycle } from '../util/lifecycle';
import type { MatchScene } from './MatchScene';

function dim(scene: Phaser.Scene, a = 0.55): void {
  scene.add.rectangle(0, 0, VIEW.w, VIEW.h, PAL.uiDark, a).setOrigin(0).setInteractive();
}

export class PauseScene extends Phaser.Scene {
  constructor() { super('Pause'); }
  create(): void {
    setupCamera(this);
    dim(this);
    panel(this, 640, 370, 420, 430);
    comic(this, 640, 205, 'PAUSED', 64, '#FFD04A', 8).setAngle(-3);
    let leaving = false;
    const resume = () => { if (leaving) return; leaving = true; this.scene.stop(); this.scene.resume('Match'); };
    const leave = (to: 'Match' | 'Menu') => {
      if (leaving) return;
      leaving = true;
      (this.scene.get('Match') as MatchScene).leaving();
      this.scene.stop('Match');
      this.scene.start(to);
    };
    const items = [
      new ComicButton(this, 640, 292, 'RESUME', resume, { w: 300, color: PAL.yellow, primary: true, h: 60, size: 34 }),
      new ComicButton(this, 640, 366, 'RESTART', () => leave('Match'), { w: 280, h: 52, color: PAL.teal, size: 28 }),
      new ComicButton(this, 640, 432, 'SETTINGS', () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Pause' }); }, { w: 280, h: 52, color: PAL.gray, size: 28 }),
      new ComicButton(this, 640, 498, 'QUIT TO MENU', () => leave('Menu'), { w: 280, h: 52, color: PAL.magenta, size: 28 }),
    ];
    new MenuNav(this, items, 1, resume);
    this.input.keyboard!.on('keydown-P', resume);
  }
}

export class SettingsScene extends Phaser.Scene {
  private from = 'Menu';
  constructor() { super('Settings'); }
  init(data: { from?: string }): void { this.from = data.from ?? 'Menu'; }

  create(): void {
    setupCamera(this);
    dim(this, 0.7);
    panel(this, 640, 370, 980, 620);
    comic(this, 640, 100, 'SETTINGS', 54, '#FFD04A', 8).setAngle(-2);
    let y = 172;
    const slider = (label: string, key: 'master' | 'music' | 'sfx') => {
      const yy = y; y += 56;
      comic(this, 300, yy, label, 28, '#FFF5E7', 0).setOrigin(0, 0.5);
      const g = this.add.graphics();
      const x0 = 500, w = 300;
      const pct = comic(this, x0 + w + 70, yy, '', 24, '#FFF5E7', 0);
      const draw = () => {
        const v = getSettings()[key];
        g.clear();
        g.fillStyle(0x3a3f55, 1).fillRoundedRect(x0, yy - 8, w, 16, 8);
        g.fillStyle(PAL.teal, 1).fillRoundedRect(x0, yy - 8, Math.max(16, w * v), 16, 8);
        g.lineStyle(3, PAL.outline).strokeRoundedRect(x0, yy - 8, w, 16, 8);
        g.fillStyle(PAL.yellow, 1).fillCircle(x0 + w * v, yy, 13);
        g.lineStyle(3, PAL.outline).strokeCircle(x0 + w * v, yy, 13);
        pct.setText(`${Math.round(v * 100)}%`);
      };
      const zone = this.add.zone(x0 + w / 2, yy, w + 30, 40).setInteractive({ useHandCursor: true });
      const set = (px: number) => { setSettings({ [key]: Phaser.Math.Clamp((px - x0) / w, 0, 1) } as Partial<Settings>); draw(); };
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { set(p.worldX); Sound.play('hover'); });
      zone.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) set(p.worldX); });
      draw();
    };
    slider('MASTER', 'master');
    slider('MUSIC', 'music');
    slider('EFFECTS', 'sfx');
    const toggle = (label: string, key: 'muted' | 'shake' | 'reducedMotion', x: number, yy: number) => {
      const b = new ComicButton(this, x, yy, '', () => { setSettings({ [key]: !getSettings()[key] } as Partial<Settings>); paint(); }, { w: 280, h: 50, size: 24, color: PAL.gray });
      const paint = () => b.label.setText(`${label}: ${getSettings()[key] ? 'ON' : 'OFF'}`);
      paint();
      return b;
    };
    const items = [
      toggle('MUTE', 'muted', 340, 360),
      toggle('SCREEN SHAKE', 'shake', 640, 360),
      toggle('REDUCED MOTION', 'reducedMotion', 940, 360),
    ];
    if (this.scale.fullscreen.available) items.push(new ComicButton(this, 640, 424, 'FULLSCREEN', () => this.scale.toggleFullscreen(), { w: 280, h: 50, size: 24, color: PAL.teal }));
    const ctl = [
      ['', 'PLAYER 1', 'PLAYER 2'], ['MOVE  (double-tap with ball = CROSSOVER)', 'A  D', '←  →'], ['JUMP / BLOCK  (W while charging = PUMP FAKE)', 'W', '↑'],
      ['TAP = QUICK SHOT   HOLD = TIMED SHOT   + AWAY = HIGH ARC', 'S', '↓'], ['STEAL (no ball)  ·  DUNK (in the air near the rim)', 'S', '↓'],
      ['ULTIMATE (Collapse Ball + the ball)', 'E', 'R-SHIFT'],
    ];
    ctl.forEach((row, i) => row.forEach((c, j) => {
      comic(this, [470, 830, 950][j], 478 + i * 27, c, j === 0 ? 17 : 20, i === 0 ? '#FFD04A' : j === 0 ? '#A9AEC8' : '#FFF5E7', 0);
    }));
    comic(this, 560, 660, 'vs CPU: either key set controls Player 1   ·   Esc / P pauses', 17, '#A9AEC8', 0);
    const back = new ComicButton(this, 1030, 652, 'BACK', () => this.close(), { w: 150, h: 48, size: 26, color: PAL.yellow });
    items.push(back);
    new MenuNav(this, items, 1, () => this.close());
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume(this.from);
  }
}

interface ResultsData { winner: 0 | 1; score: [number, number]; chars: [CharId, CharId]; stats: PlayerStats[]; mode: string; }

export class ResultsScene extends Phaser.Scene {
  constructor() { super('Results'); }
  create(data: ResultsData): void {
    setupCamera(this);
    const W = VIEW.w;
    this.add.rectangle(0, 0, W, VIEW.h, PAL.uiDark, 0).setOrigin(0).setInteractive();
    const veil = this.add.rectangle(0, 0, W, VIEW.h, PAL.uiDark, 0).setOrigin(0);
    this.tweens.add({ targets: veil, fillAlpha: 0.4, duration: 250 });
    const id = data.chars[data.winner];
    const def = CHARACTERS[id];
    const who = data.mode === 'cpu' ? (data.winner === 0 ? 'YOU WIN!' : 'CPU WINS!') : `${def.name} WINS!`;
    // banner
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(0, 108, W, 150);
    g.fillStyle(def.color, 1).fillRect(0, 100, W, 150);
    g.lineStyle(5, PAL.outline).lineBetween(0, 100, W, 100).lineBetween(0, 250, W, 250);
    const head = headPortrait(this, id, 'celebrating', 1.1).setPosition(W / 2 - 300, 235);
    const big = comic(this, W / 2 + 60, 160, who, 84, '#FFF5E7', 10).setAngle(-3);
    comic(this, W / 2 + 60, 225, `${data.score[0]}  -  ${data.score[1]}`, 40, '#FFF5E7', 6);
    this.tweens.add({ targets: big, scale: { from: 2, to: 1 }, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: head, y: 165, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    // compact stats
    const rows: [string, keyof PlayerStats][] = [['BUCKETS', 'makes'], ['PERFECT', 'perfects'], ['DUNKS', 'dunks'], ['ULTIMATES', 'ultimates'], ['BLOCKS', 'blocks'], ['STEALS', 'steals'], ['FALLS', 'falls']];
    panel(this, W / 2, 330, 800, 92, PAL.uiDark, 0.9);
    rows.forEach(([label, k], i) => {
      const x = W / 2 - 342 + i * 114;
      comic(this, x, 305, label, 17, '#A9AEC8', 0);
      comic(this, x - 22, 340, String(data.stats[0][k]), 28, hex(CHARACTERS[data.chars[0]].color), 4);
      comic(this, x + 22, 340, String(data.stats[1][k]), 28, hex(CHARACTERS[data.chars[1]].color), 4);
    });
    // Leaving the results: exactly once, whatever mix of clicks, taps and keys
    // arrives. The match underneath is stopped (Phaser tears down its timers,
    // tweens, input and display list; the scene releases its own listeners) and
    // a fresh one is started with the same characters, mode and difficulty.
    const opened = performance.now();
    let leaving = false;
    const go = (to: 'rematch' | 'menu') => {
      // ignore input for a moment so a key still held from the last play can't skip the screen
      if (leaving || performance.now() - opened < 250) return;
      leaving = true;
      items.forEach((b) => b.setEnabled(false));
      (this.scene.get('Match') as MatchScene).leaving();
      this.scene.stop('Match');
      this.scene.start(to === 'rematch' ? 'Match' : 'Menu');
    };
    const items = [
      new ComicButton(this, W / 2, 662, 'REMATCH', () => go('rematch'), { w: 300, h: 64, color: PAL.yellow, primary: true }),
      new ComicButton(this, W / 2 + 300, 668, 'MAIN MENU', () => go('menu'), { w: 220, h: 50, size: 26, color: PAL.magenta }),
    ];
    new MenuNav(this, items, 1);
    const kb = this.input.keyboard!;
    kb.on('keydown-R', () => go('rematch'));
    kb.on('keydown-M', () => go('menu'));
    Lifecycle.set('RESULTS', 'results shown');
  }
}
