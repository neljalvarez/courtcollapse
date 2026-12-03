import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS, CharId } from '../config/characters';
import { PlayerStats } from '../sim/World';
import { comic, ComicButton, fadeTo, MenuNav, PAL, panel, hex, MARKER } from '../ui/ui';
import { getSettings, matchSetup, setSettings, Settings } from '../util/settings';
import { charMeta } from './PreloadScene';
import type { MatchScene } from './MatchScene';

function dim(scene: Phaser.Scene, a = 0.6): void {
  scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, 0x0b0d14, a).setOrigin(0).setInteractive();
}

export class PauseScene extends Phaser.Scene {
  constructor() { super('Pause'); }
  create(): void {
    dim(this);
    panel(this, 640, 360, 440, 470);
    comic(this, 640, 180, 'PAUSED', 72, '#F3BF50', 10).setAngle(-3);
    const resume = () => { this.scene.stop(); this.scene.resume('Match'); };
    const items = [
      new ComicButton(this, 640, 280, 'RESUME', resume, { w: 320, color: PAL.orange, primary: true }),
      new ComicButton(this, 640, 360, 'RESTART', () => { this.scene.stop(); this.scene.stop('Match'); this.scene.start('Match'); }, { w: 300, color: PAL.teal }),
      new ComicButton(this, 640, 432, 'SETTINGS', () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Pause' }); }, { w: 300, color: 0x5b5f73 }),
      new ComicButton(this, 640, 504, 'QUIT TO MENU', () => { this.scene.stop('Match'); this.scene.stop(); this.scene.start('Menu'); }, { w: 300, color: PAL.magenta }),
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
    dim(this, 0.75);
    panel(this, 640, 360, 1060, 640);
    comic(this, 640, 82, 'SETTINGS', 60, '#F3BF50', 9).setAngle(-2);
    const s = getSettings();
    let y = 160;
    const slider = (label: string, key: 'master' | 'music' | 'sfx') => {
      const yy = y; y += 62;
      comic(this, 270, yy, label, 30, '#F5E6CB', 5).setOrigin(0, 0.5);
      const g = this.add.graphics();
      const x0 = 480, w = 300;
      const draw = () => {
        const v = getSettings()[key];
        g.clear();
        g.fillStyle(PAL.ink, 1).fillRect(x0 - 4, yy - 14, w + 8, 28);
        g.fillStyle(0x2c3148, 1).fillRect(x0, yy - 10, w, 20);
        g.fillStyle(PAL.teal, 1).fillRect(x0, yy - 10, w * v, 20);
        g.fillStyle(PAL.gold, 1).fillCircle(x0 + w * v, yy, 14);
        g.lineStyle(4, PAL.ink).strokeCircle(x0 + w * v, yy, 14);
        pct.setText(`${Math.round(v * 100)}%`);
      };
      const pct = comic(this, x0 + w + 60, yy, '', 26, '#F5E6CB', 4);
      const zone = this.add.zone(x0 + w / 2, yy, w + 30, 40).setInteractive({ useHandCursor: true });
      const set = (px: number) => { setSettings({ [key]: Phaser.Math.Clamp((px - x0) / w, 0, 1) } as Partial<Settings>); draw(); };
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { set(p.x); Sound.play('hover'); });
      zone.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) set(p.x); });
      for (const [dx, d] of [[-40, -0.1], [w + 120, 0.1]] as const) {
        const b = comic(this, x0 + dx, yy, d < 0 ? '–' : '+', 34, '#F3BF50', 5).setInteractive({ useHandCursor: true });
        b.on('pointerdown', () => { setSettings({ [key]: Phaser.Math.Clamp(getSettings()[key] + d, 0, 1) } as Partial<Settings>); draw(); Sound.play('hover'); });
      }
      draw();
    };
    slider('MASTER', 'master');
    slider('MUSIC', 'music');
    slider('EFFECTS', 'sfx');
    const toggle = (label: string, key: 'muted' | 'shake' | 'reducedMotion', x: number, yy: number) => {
      const b = new ComicButton(this, x, yy, '', () => { setSettings({ [key]: !getSettings()[key] } as Partial<Settings>); paint(); }, { w: 300, h: 56, size: 26, color: 0x5b5f73 });
      const paint = () => b.label.setText(`${label}: ${getSettings()[key] ? 'ON' : 'OFF'}`);
      paint();
      return b;
    };
    const items = [
      toggle('MUTE', 'muted', 330, 370),
      toggle('SCREEN SHAKE', 'shake', 640, 370),
      toggle('REDUCED MOTION', 'reducedMotion', 950, 370),
    ];
    if (this.scale.fullscreen.available) {
      items.push(new ComicButton(this, 640, 440, 'FULLSCREEN', () => this.scale.toggleFullscreen(), { w: 300, h: 56, size: 26, color: PAL.teal }));
    }
    // control reference
    const ctl = [
      ['', 'PLAYER 1', 'PLAYER 2'], ['MOVE', 'A  D', '←  →'], ['JUMP / BLOCK', 'W', '↑'],
      ['SHOOT (hold, release)', 'S', '↓'], ['STEAL (no ball)', 'S', '↓'], ['DUNK (in air, near rim)', 'S', '↓'],
    ];
    ctl.forEach((row, i) => row.forEach((c, j) => {
      comic(this, [380, 660, 850][j], 500 + i * 28, c, 22, i === 0 ? '#F3BF50' : j === 0 ? '#77717C' : '#F5E6CB', 4).setFontFamily(j === 0 && i > 0 ? MARKER : 'Bangers');
    }));
    comic(this, 640, 668, 'vs CPU: either key set controls Player 1.   Esc / P: pause', 18, '#77717C', 3);
    const back = new ComicButton(this, 1050, 668, 'BACK', () => this.close(), { w: 160, h: 52, size: 28, color: PAL.orange });
    items.push(back);
    new MenuNav(this, items, 1, () => this.close());
    void s;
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
    const W = this.scale.width;
    this.add.rectangle(0, 0, W, 720, 0x0b0d14, 0).setOrigin(0).setInteractive();
    const veil = this.add.rectangle(0, 0, W, 720, 0x0b0d14, 0).setOrigin(0);
    this.tweens.add({ targets: veil, fillAlpha: 0.7, duration: 300 });
    const id = data.chars[data.winner];
    const def = CHARACTERS[id];
    const who = data.mode === 'cpu' ? (data.winner === 0 ? 'YOU WIN!' : 'CPU WINS!') : `PLAYER ${data.winner + 1} WINS!`;
    const g = this.add.graphics();
    g.fillStyle(def.color, 0.95).fillRect(0, 70, W, 200);
    g.fillStyle(PAL.ink, 1).fillRect(0, 262, W, 10).fillRect(0, 64, W, 8);
    const portrait = this.add.image(data.winner === 0 ? 170 : W - 170, 330, `${id}_portrait`).setScale(0.95).setFlipX(data.winner === 1);
    const m = charMeta[id];
    const spr = this.add.sprite(data.winner === 0 ? 330 : W - 330, 600, id, 0).setOrigin(m.pivotX / m.frameWidth, m.pivotY / m.frameHeight).setScale(1.5).setFlipX(data.winner === 1);
    spr.play(`${id}_celebrate`);
    const title = comic(this, W / 2, 140, `${def.name} TAKES THE COURT`, 40, '#F5E6CB', 7).setFontFamily(MARKER);
    const big = comic(this, W / 2, 210, who, 92, '#F3BF50', 12).setAngle(-3);
    for (const o of [portrait, title, big]) { o.setAlpha(0); this.tweens.add({ targets: o, alpha: 1, duration: 260 }); }
    this.tweens.add({ targets: big, scale: { from: 2.2, to: 1 }, duration: 320, ease: 'Back.out' });
    comic(this, W / 2, 330, `${data.score[0]}  -  ${data.score[1]}`, 80, '#F5E6CB', 10);
    // stat lines
    const rows: [string, keyof PlayerStats][] = [['BUCKETS', 'makes'], ['PERFECT RELEASES', 'perfects'], ['DUNKS', 'dunks'], ['BLOCKS', 'blocks'], ['STEALS', 'steals'], ['FALLS', 'falls']];
    rows.forEach(([label, k], i) => {
      const y = 400 + i * 30;
      comic(this, W / 2, y, label, 22, '#77717C', 4);
      comic(this, W / 2 - 125, y, String(data.stats[0][k]), 26, hex(CHARACTERS[data.chars[0]].color), 5);
      comic(this, W / 2 + 125, y, String(data.stats[1][k]), 26, hex(CHARACTERS[data.chars[1]].color), 5);
    });
    const match = () => this.scene.get('Match') as MatchScene;
    const items = [
      new ComicButton(this, W / 2, 616, 'REMATCH', () => { this.scene.stop(); match().rematch(); }, { w: 340, h: 74, color: PAL.orange, primary: true }),
      new ComicButton(this, W / 2 - 330, 650, 'CHANGE COURT', () => { this.scene.stop(); this.scene.stop('Match'); this.scene.start('CourtSelect'); }, { w: 260, h: 56, size: 26, color: PAL.teal }),
      new ComicButton(this, W / 2 + 330, 650, 'MAIN MENU', () => { this.scene.stop(); this.scene.stop('Match'); this.scene.start('Menu'); }, { w: 240, h: 56, size: 26, color: PAL.magenta }),
    ];
    new MenuNav(this, items, 1);
    comic(this, W / 2, 690, 'ENTER / SPACE: rematch', 18, '#77717C', 3);
    void matchSetup; void fadeTo;
  }
}
