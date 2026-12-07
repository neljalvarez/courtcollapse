import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS, CHAR_IDS, CharId } from '../config/characters';
import { Difficulty, GameMode, MODES, VIEW } from '../config/gameplay';
import { Rig } from '../render/Rig';
import { P, Pose } from '../render/poses';
import { ART, setupCamera } from '../render/scale';
import { comic, ComicButton, fadeTo, PAL, MARKER } from '../ui/ui';
import { slabShape } from '../ui/Hud';
import { Lifecycle } from '../util/lifecycle';
import { getSettings, matchSetup, setSettings } from '../util/settings';

/** a signature stance per character, and their "ready!" celebration */
const STANCE: Record<CharId, Pose> = {
  jet: P({ lean: -0.02, armF: 1.45, elbowF: 1.25, wristF: -0.5, armB: 0.35, elbowB: 1.5, legF: 0.22, kneeF: -0.2, legB: -0.2, kneeB: -0.15 }),
  brick: P({ lean: 0.04, armF: 0.45, elbowF: -2.0, armB: 0.55, elbowB: -1.95, legF: 0.32, kneeF: -0.25, legB: -0.32, kneeB: -0.25 }),
};
const CHEER: Record<CharId, Pose> = {
  jet: P({ lean: -0.12, armF: 1.85, elbowF: 0.05, wristF: -0.2, armB: 2.7, elbowB: 0.7, legF: 0.25, kneeF: -0.3, legB: -0.2, kneeB: -0.2 }),
  brick: P({ lean: -0.12, armF: 1.6, elbowF: 2.35, armB: 1.6, elbowB: 2.35, legF: 0.4, kneeF: -0.45, legB: -0.4, kneeB: -0.45 }),
};

interface Side {
  x: number; dir: 1 | -1;
  slab: Phaser.GameObjects.Graphics; stripes: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text; tag: Phaser.GameObjects.Text; hint: Phaser.GameObjects.Text;
  stamp: Phaser.GameObjects.Container;
  rigs: Rig[]; slide: number; ball?: Phaser.GameObjects.Image;
}

/**
 * Character select, fighting-game style: each player owns half the screen in
 * their character's colour, with the character large and animated. Picking
 * slides the new character in; READY switches them to their celebration.
 */
export class CharSelectScene extends Phaser.Scene {
  private pick: [number, number] = [0, 1];
  private ready: [boolean, boolean] = [false, false];
  private sides: Side[] = [];
  private diffButtons: ComicButton[] = [];
  private modeButtons: ComicButton[] = [];
  private modeTag!: Phaser.GameObjects.Text;
  private t = 0;
  private leaving = false;

  constructor() { super('CharSelect'); }

  create(): void {
    setupCamera(this);
    Lifecycle.set('MODE_SELECTION');
    this.cameras.main.fadeIn(200, 24, 27, 40);
    this.t = 0; this.leaving = false;
    this.add.image(0, 0, 'bg_rooftop').setOrigin(0).setScale(ART);
    this.add.rectangle(0, 0, VIEW.w, VIEW.h, PAL.uiDark, 0.5).setOrigin(0);
    const cpu = matchSetup.mode === 'cpu';
    this.pick = [CHAR_IDS.indexOf(matchSetup.chars[0]), CHAR_IDS.indexOf(matchSetup.chars[1])];
    if (this.pick[0] === this.pick[1]) this.pick[1] = (this.pick[0] + 1) % CHAR_IDS.length;
    this.ready = [false, cpu];
    this.sides = [];
    for (const side of [0, 1] as const) {
      const x = side === 0 ? 300 : VIEW.w - 300;
      const dir = side === 0 ? 1 : -1;
      const slab = this.add.graphics();
      const stripes = this.add.graphics();
      const m = this.make.graphics({}, false);
      const poly = side === 0 ? [[-20, -20], [560, -20], [470, 560], [-20, 560]] : [[720, -20], [1300, -20], [1300, 560], [810, 560]];
      m.fillStyle(0xffffff).fillPoints(poly.map(([a, b]) => new Phaser.Math.Vector2(a, b)), true);
      stripes.setMask(m.createGeometryMask());
      (slab as any).poly = poly;
      const rigs = CHAR_IDS.map((id) => { const r = new Rig(this, id, 'portrait'); r.setVisible(false); return r; });
      const label = cpu && side === 1 ? 'CPU' : side === 0 ? 'PLAYER 1' : 'PLAYER 2';
      const lt = comic(this, side === 0 ? 70 : VIEW.w - 70, 34, label, 24, '#FFF5E7', 0).setOrigin(side === 0 ? 0 : 1, 0.5);
      const lg = this.add.graphics();
      slabShape(lg, side === 0 ? 56 : VIEW.w - 84 - lt.width, 18, lt.width + 28, 32, PAL.uiDark, 10);
      this.children.bringToTop(lt);
      const name = comic(this, x + dir * 20, 430, '', 84, '#FFF5E7', 10).setAngle(-4);
      const tag = comic(this, x + dir * 20, 480, '', 19, '#FFF5E7', 4).setFontFamily(MARKER);
      const hint = comic(this, x + dir * 20, 512, '', 15, '#FFF5E7', 4);
      const sg = this.add.graphics();
      slabShape(sg, -84, -26, 168, 52, 0xffc647, 12);
      const stamp = this.add.container(x + dir * 120, 150, [sg, comic(this, 0, 1, 'READY!', 38, '#20212B', 0)]).setAngle(side === 0 ? -10 : 10).setVisible(false).setDepth(5);
      // change arrows
      const arrow = (d: number) => {
        const ax = x + d * 200, g = this.add.graphics();
        g.fillStyle(0x000000, 0.3).fillTriangle(ax + 3, 274, ax + 3, 334, ax + d * 34 + 3, 304);
        g.fillStyle(PAL.uiWhite, 1).fillTriangle(ax, 270, ax, 330, ax + d * 34, 300).lineStyle(3, PAL.outline).strokeTriangle(ax, 270, ax, 330, ax + d * 34, 300);
        const z = this.add.zone(ax + d * 14, 300, 70, 90).setInteractive({ useHandCursor: true });
        z.on('pointerdown', () => this.cycle(side, d));
      };
      arrow(-1); arrow(1);
      this.sides[side] = { x, dir, slab, stripes, name, tag, hint, stamp, rigs, slide: 0 };
    }
    this.add.image(0, 0, 'ball_21').setVisible(false);
    // VS badge
    const vs = this.add.container(VIEW.w / 2, 250);
    const vg = this.add.graphics();
    vg.fillStyle(0x000000, 0.3).fillCircle(4, 6, 54);
    vg.fillStyle(PAL.uiDark, 1).fillCircle(0, 0, 54).lineStyle(5, 0xffc647, 1).strokeCircle(0, 0, 48).lineStyle(3, PAL.outline, 1).strokeCircle(0, 0, 54);
    vs.add([vg, comic(this, 0, 2, 'VS', 56, '#FFC647', 6)]);
    this.tweens.add({ targets: vs, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    // bottom bar: mode, difficulty, go
    const bar = this.add.graphics();
    bar.fillStyle(PAL.uiDark, 0.96).fillRect(0, 560, VIEW.w, 160);
    bar.lineStyle(4, PAL.outline).lineBetween(0, 560, VIEW.w, 560);
    const modes: GameMode[] = ['classic', 'chaos', 'mayhem'];
    comic(this, 150, 598, 'MODE', 22, '#A9AEC8', 0);
    this.modeButtons = modes.map((m, i) => new ComicButton(this, 300 + i * 178, 598, MODES[m].name, () => {
      matchSetup.gameMode = m; this.refreshMode();
    }, { w: 164, h: 44, size: 24, color: [PAL.teal, PAL.orange, PAL.magenta][i] }));
    this.modeTag = comic(this, 478, 636, '', 16, '#F4E9D8', 0);
    if (cpu) {
      const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
      comic(this, 150, 676, 'CPU', 22, '#A9AEC8', 0);
      this.diffButtons = diffs.map((d, i) => new ComicButton(this, 270 + i * 118, 676, d.toUpperCase(), () => {
        matchSetup.difficulty = d; setSettings({ difficulty: d }); this.refreshDiff();
      }, { w: 108, h: 38, size: 19, color: [PAL.lime, PAL.yellow, PAL.magenta][i] }));
      matchSetup.difficulty = getSettings().difficulty;
      this.refreshDiff();
    }
    new ComicButton(this, 1050, 640, "LET'S GO!", () => { this.ready = [true, true]; this.refresh(); this.tryStart(); }, { w: 250, h: 70, color: PAL.yellow, size: 40, primary: true });
    new ComicButton(this, 1050, 702, '< BACK', () => fadeTo(this, 'Menu'), { w: 120, h: 30, size: 17, color: PAL.gray });
    this.refreshMode();
    this.refresh();

    const kb = this.input.keyboard!;
    const rdy = (s: 0 | 1) => { this.ready[s] = !this.ready[s]; Sound.play(this.ready[s] ? 'select' : 'back'); this.refresh(); this.tryStart(); };
    kb.on('keydown-A', () => this.cycle(0, -1)); kb.on('keydown-D', () => this.cycle(0, 1)); kb.on('keydown-W', () => rdy(0)); kb.on('keydown-SPACE', () => rdy(0));
    if (cpu) {
      kb.on('keydown-LEFT', () => this.cycle(0, -1)); kb.on('keydown-RIGHT', () => this.cycle(0, 1)); kb.on('keydown-UP', () => rdy(0)); kb.on('keydown-ENTER', () => rdy(0));
    } else {
      kb.on('keydown-LEFT', () => this.cycle(1, -1)); kb.on('keydown-RIGHT', () => this.cycle(1, 1)); kb.on('keydown-UP', () => rdy(1));
      kb.on('keydown-ENTER', () => { this.ready = [true, true]; this.refresh(); this.tryStart(); });
    }
    kb.on('keydown-ESC', () => { Sound.play('back'); fadeTo(this, 'Menu'); });
  }

  update(_t: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.t += dt;
    const t = this.t;
    for (const side of [0, 1] as const) {
      const S = this.sides[side];
      const id = CHAR_IDS[this.pick[side]];
      S.slide *= Math.exp(-dt * 12);
      // stripes drift slowly
      const g = S.stripes.clear();
      g.fillStyle(0x000000, 0.12);
      const off = (t * 14) % 60;
      for (let k = -14; k < 40; k++) {
        const x0 = k * 60 + off;
        g.fillPoints([new Phaser.Math.Vector2(x0, -20), new Phaser.Math.Vector2(x0 + 22, -20), new Phaser.Math.Vector2(x0 - 180, 560), new Phaser.Math.Vector2(x0 - 202, 560)], true);
      }
      S.rigs.forEach((r, i) => {
        const show = CHAR_IDS[i] === id;
        r.setVisible(show);
        if (!show) return;
        const rd = this.ready[side];
        const base = rd ? CHEER[id] : STANCE[id];
        const pose = { ...base, crouch: rd ? -Math.abs(Math.sin(t * 7)) * 8 : Math.sin(t * 2.1 + side) * 2.5 };
        r.blend(pose, dt, 14);
        const blink = (t + side * 1.3) % 3.7 < 0.12;
        r.setFace(rd ? 'celebrating' : blink ? 'blink' : id === 'jet' ? 'confident' : 'focused');
        r.setHands(rd && id === 'jet' ? 'open' : id === 'jet' ? 'open' : 'fist', 'fist');
        r.setWorld(S.x - S.dir * 6 + S.slide * S.dir * -1, 392, S.dir, 1, 1, 2.25);
        r.apply(dt);
      });
    }
  }

  private cycle(side: 0 | 1, d: number): void {
    const cpu = matchSetup.mode === 'cpu';
    if (this.ready[side] && !(cpu && side === 1)) return;
    Sound.unlock();
    this.pick[side] = (this.pick[side] + d + CHAR_IDS.length) % CHAR_IDS.length;
    this.sides[side].slide = 160 * d;
    Sound.play('hover');
    this.refresh();
  }

  private refreshMode(): void {
    const modes: GameMode[] = ['classic', 'chaos', 'mayhem'];
    this.modeButtons.forEach((b, i) => { const on = modes[i] === matchSetup.gameMode; b.setAlpha(on ? 1 : 0.45).setScale(on ? 1.04 : 1); });
    const m = MODES[matchSetup.gameMode];
    this.modeTag.setText(`${m.tagline}  First to ${m.pointsToWin}.`);
  }

  private refreshDiff(): void {
    const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
    this.diffButtons.forEach((b, i) => b.setAlpha(diffs[i] === matchSetup.difficulty ? 1 : 0.45));
  }

  private refresh(): void {
    const cpu = matchSetup.mode === 'cpu';
    for (const side of [0, 1] as const) {
      const S = this.sides[side];
      const def = CHARACTERS[CHAR_IDS[this.pick[side]]];
      const dk = def.id === 'jet' ? 0x0e8889 : 0xa9205e;
      const poly = ((S.slab as any).poly as number[][]).map(([a, b]) => new Phaser.Math.Vector2(a, b));
      S.slab.clear();
      S.slab.fillStyle(def.color, 1).fillPoints(poly, true);
      S.slab.fillStyle(dk, 0.55).fillPoints([poly[0], poly[1], new Phaser.Math.Vector2(poly[1].x, 120), new Phaser.Math.Vector2(poly[0].x, 60)], true);
      S.slab.lineStyle(5, this.ready[side] ? 0xffc647 : PAL.outline, 1).strokePoints(poly, true);
      S.name.setText(def.name);
      S.tag.setText(def.tagline.toUpperCase());
      S.hint.setText(this.ready[side] ? '' : cpu && side === 1 ? '' : side === 0 ? 'A / D  CHANGE     W  READY' : '← / →  CHANGE     ↑  READY');
      const was = S.stamp.visible;
      S.stamp.setVisible(this.ready[side]);
      if (this.ready[side] && !was) { S.stamp.setScale(1.8).setAlpha(0); this.tweens.add({ targets: S.stamp, scale: 1, alpha: 1, duration: 180, ease: 'Back.out' }); if (this.t > 0.2) this.cameras.main.flash(80, 255, 255, 255, false); }
    }
  }

  private tryStart(): void {
    if (!this.ready[0] || !this.ready[1] || this.leaving) return;
    this.leaving = true;
    matchSetup.chars = [CHAR_IDS[this.pick[0]], CHAR_IDS[this.pick[1]]] as [CharId, CharId];
    matchSetup.court = 'rooftop';
    this.time.delayedCall(320, () => fadeTo(this, 'Match'));
  }
}
