import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS, CharId } from '../config/characters';
import { MODES, VIEW } from '../config/gameplay';
import { PlayerStats } from '../sim/World';
import { setupCamera } from '../render/scale';
import { headPortrait, Rig } from '../render/Rig';
import { P, Pose } from '../render/poses';
import { slabShape } from '../ui/Hud';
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

interface ResultsData { winner: 0 | 1; score: [number, number]; chars: [CharId, CharId]; stats: PlayerStats[]; mode: string; gameMode?: string; }

const WIN_POSE: Record<CharId, (t: number) => Pose> = {
  jet: (t) => P({ lean: -0.12, armF: 1.85, elbowF: 0.05, wristF: -0.2, armB: 2.7 + Math.sin(t * 12) * 0.12, elbowB: 0.7, crouch: -Math.abs(Math.sin(t * 6)) * 6, legF: 0.25, kneeF: -0.3, legB: -0.2, kneeB: -0.2 }),
  brick: (t) => P({ lean: -0.12, armF: 1.6 + Math.sin(t * 5) * 0.12, elbowF: 2.35, armB: 1.6 - Math.sin(t * 5) * 0.12, elbowB: 2.35, legF: 0.4, kneeF: -0.45, legB: -0.4, kneeB: -0.45, crouch: 3 - Math.abs(Math.sin(t * 6)) * 3 }),
};

/**
 * Results: the winner, large and celebrating on their colour; the final score;
 * a few stats; REMATCH and MAIN MENU. Fully interactive straight away (mouse,
 * touch, keyboard) and independent of the frozen match underneath.
 */
export class ResultsScene extends Phaser.Scene {
  private rig?: Rig;
  private winId: CharId = 'jet';
  private t = 0;
  constructor() { super('Results'); }

  create(data: ResultsData): void {
    setupCamera(this);
    this.t = 0;
    const W = VIEW.w;
    // blocks clicks from reaching the match underneath (it sits below the buttons, never above them)
    this.add.rectangle(0, 0, W, VIEW.h, PAL.uiDark, 0).setOrigin(0).setInteractive();
    const veil = this.add.rectangle(0, 0, W, VIEW.h, PAL.uiDark, 0).setOrigin(0);
    this.tweens.add({ targets: veil, fillAlpha: 0.62, duration: 220 });
    const id = data.chars[data.winner];
    this.winId = id;
    const def = CHARACTERS[id];
    const dk = id === 'jet' ? 0x0e8889 : 0xa9205e;
    // the winner's colour slab, sliding in
    const slab = this.add.container(-60, 0);
    const sg = this.add.graphics();
    const poly = [[-20, -20], [560, -20], [430, 740], [-20, 740]].map(([a, b]) => new Phaser.Math.Vector2(a, b));
    sg.fillStyle(def.color, 1).fillPoints(poly, true);
    sg.fillStyle(dk, 0.5).fillPoints([poly[0], poly[1], new Phaser.Math.Vector2(530, 150), new Phaser.Math.Vector2(-20, 90)], true);
    sg.lineStyle(5, PAL.outline, 1).strokePoints(poly, true);
    slab.add(sg);
    this.tweens.add({ targets: slab, x: 0, duration: 220, ease: 'Quad.out' });
    this.rig = new Rig(this, id, 'portrait');
    this.rig.setFace('celebrating');
    this.rig.setHands(id === 'jet' ? 'open' : 'fist', 'fist');
    this.place(0);

    const who = data.mode === 'cpu' ? (data.winner === 0 ? 'YOU WIN!' : 'CPU WINS!') : `${def.name} WINS!`;
    const big = comic(this, 860, 132, who, 92, '#FFC647', 12).setAngle(-4);
    this.tweens.add({ targets: big, scale: { from: 1.9, to: 1 }, duration: 260, ease: 'Back.out' });
    const modeName = data.gameMode ? (MODES as any)[data.gameMode]?.name ?? '' : '';
    if (modeName) comic(this, 860, 196, `${modeName} MODE`, 20, '#F4E9D8', 4);
    // final score with both players' faces reacting
    const sc = this.add.graphics();
    slabShape(sc, 690, 226, 340, 96, PAL.uiDark, 14, 0.96);
    for (const i of [0, 1] as const) {
      const cid = data.chars[i];
      const won = i === data.winner;
      const hx = i === 0 ? 730 : 990;
      const head = headPortrait(this, cid, won ? 'celebrating' : 'defeated', 0.62).setPosition(hx, 300);
      if (i === 1) head.setScale(-0.62, 0.62);
      comic(this, i === 0 ? 815 : 905, 274, String(data.score[i]), 64, won ? '#FFC647' : '#F4E9D8', 0);
      sc.fillStyle(CHARACTERS[cid].color, 1).fillRoundedRect((i === 0 ? 815 : 905) - 20, 306, 40, 5, 2);
    }
    comic(this, 860, 272, '-', 44, '#A9AEC8', 0);
    // compact stats
    const rows: [string, keyof PlayerStats][] = [['BUCKETS', 'makes'], ['PERFECT', 'perfects'], ['DUNKS', 'dunks'], ['ULTS', 'ultimates'], ['BLOCKS', 'blocks'], ['STEALS', 'steals'], ['FALLS', 'falls']];
    const st = this.add.graphics();
    slabShape(st, 600, 350, 520, 96, PAL.uiDark, 14, 0.9);
    rows.forEach(([label, k], i) => {
      const x = 640 + i * 74;
      comic(this, x, 372, label, 14, '#A9AEC8', 0);
      comic(this, x - 16, 410, String(data.stats[0][k]), 26, hex(CHARACTERS[data.chars[0]].color), 4);
      comic(this, x + 16, 410, String(data.stats[1][k]), 26, hex(CHARACTERS[data.chars[1]].color), 4);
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
      new ComicButton(this, 760, 536, 'REMATCH', () => go('rematch'), { w: 290, h: 76, color: PAL.yellow, primary: true, size: 44 }),
      new ComicButton(this, 1010, 536, 'MAIN MENU', () => go('menu'), { w: 200, h: 56, size: 26, color: PAL.magenta }),
    ];
    new MenuNav(this, items, 1);
    const kb = this.input.keyboard!;
    kb.on('keydown-LEFT', () => { items[1].setFocus(false); items[0].setFocus(true); });
    kb.on('keydown-RIGHT', () => { items[0].setFocus(false); items[1].setFocus(true); });
    kb.on('keydown-R', () => go('rematch'));
    kb.on('keydown-M', () => go('menu'));
    comic(this, 860, 612, 'ENTER / R  REMATCH     ·     M  MAIN MENU', 15, '#A9AEC8', 0);
    Lifecycle.set('RESULTS', 'results shown');
  }

  private place(dt: number): void {
    this.t += dt;
    if (!this.rig) return;
    this.rig.snap(WIN_POSE[this.winId](this.t));
    this.rig.setWorld(250, 700, 1, 1, 1, 2.9);
    this.rig.apply(dt);
  }

  update(_t: number, delta: number): void { this.place(Math.min(0.05, delta / 1000)); }
}
