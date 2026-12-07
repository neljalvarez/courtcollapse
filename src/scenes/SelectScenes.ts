import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS, CHAR_IDS, CharId } from '../config/characters';
import { Difficulty, GameMode, MODES, VIEW } from '../config/gameplay';
import { BASE_POSE, HeadMeta, Pose, Rig } from '../render/Rig';
import { ART, setupCamera } from '../render/scale';
import { comic, ComicButton, fadeTo, PAL, MARKER } from '../ui/ui';
import { Lifecycle } from '../util/lifecycle';
import { getSettings, matchSetup, setSettings } from '../util/settings';

const IDLE: Pose = { ...BASE_POSE };
const CHEER: Pose = { ...BASE_POSE, armF: 2.9, elbowF: 0.3, armB: 2.6, elbowB: 0.4, lean: -0.08 };

export class CharSelectScene extends Phaser.Scene {
  private pick: [number, number] = [0, 1];
  private ready: [boolean, boolean] = [false, false];
  private rigs: Rig[][] = [];
  private panels: { card: Phaser.GameObjects.Graphics; name: Phaser.GameObjects.Text; tag: Phaser.GameObjects.Text; status: Phaser.GameObjects.Text; x: number }[] = [];
  private diffButtons: ComicButton[] = [];
  private modeButtons: ComicButton[] = [];
  private modeTag!: Phaser.GameObjects.Text;
  private t = 0;

  constructor() { super('CharSelect'); }

  create(): void {
    setupCamera(this);
    Lifecycle.set('MODE_SELECTION');
    this.cameras.main.fadeIn(200, 24, 27, 40);
    this.add.image(0, 0, 'bg_rooftop').setOrigin(0).setScale(ART);
    this.add.rectangle(0, 0, VIEW.w, VIEW.h, PAL.uiDark, 0.55).setOrigin(0);
    const cpu = matchSetup.mode === 'cpu';
    comic(this, VIEW.w / 2, 52, 'CHOOSE YOUR BALLER', 50, '#FFF5E7', 8).setAngle(-2);
    this.pick = [CHAR_IDS.indexOf(matchSetup.chars[0]), CHAR_IDS.indexOf(matchSetup.chars[1])];
    if (this.pick[0] === this.pick[1]) this.pick[1] = (this.pick[0] + 1) % CHAR_IDS.length;
    this.ready = [false, cpu];
    this.panels = [];
    this.rigs = [];
    const heads = this.cache.json.get('heads') as Record<string, HeadMeta[]>;
    for (const side of [0, 1] as const) {
      const x = side === 0 ? 330 : VIEW.w - 330;
      const card = this.add.graphics();
      // one rig per character per side; only the picked one is shown
      this.rigs[side] = CHAR_IDS.map((id) => { const r = new Rig(this, id, heads[id]); r.setVisible(false); return r; });
      const label = cpu && side === 1 ? 'CPU' : side === 0 ? 'PLAYER 1' : 'PLAYER 2';
      comic(this, x, 112, label, 28, side === 0 ? '#19B8BA' : '#D92B77', 5);
      const name = comic(this, x, 476, '', 52, '#FFF5E7', 8).setAngle(side === 0 ? -4 : 4);
      const tag = comic(this, x, 510, '', 18, '#FFF5E7', 0).setFontFamily(MARKER);
      const status = comic(this, x, 538, '', 18, '#CBE739', 4);
      const arrow = (dx: number) => {
        const a = this.add.triangle(x + dx * 170, 290, 0, 0, 0, 40, dx * 30, 20, PAL.uiWhite).setStrokeStyle(4, PAL.outline).setInteractive({ useHandCursor: true });
        a.on('pointerdown', () => this.cycle(side, dx));
      };
      arrow(-1); arrow(1);
      this.panels[side] = { card, name, tag, status, x };
    }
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

    // game mode
    const modes: GameMode[] = ['classic', 'chaos', 'mayhem'];
    this.modeButtons = modes.map((m, i) => new ComicButton(this, VIEW.w / 2 + (i - 1) * 190, 586, MODES[m].name, () => {
      matchSetup.gameMode = m; this.refreshMode();
    }, { w: 170, h: 46, size: 26, color: [PAL.teal, PAL.orange, PAL.magenta][i] }));
    this.modeTag = comic(this, VIEW.w / 2, 618, '', 17, '#FFF5E7', 4);
    this.refreshMode();
    if (cpu) {
      const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
      comic(this, VIEW.w / 2 - 330, 662, 'CPU', 22, '#FFF5E7', 4);
      this.diffButtons = diffs.map((d, i) => new ComicButton(this, VIEW.w / 2 - 230 + i * 118, 662, d.toUpperCase(), () => {
        matchSetup.difficulty = d; setSettings({ difficulty: d }); this.refreshDiff();
      }, { w: 108, h: 40, size: 20, color: [PAL.lime, PAL.yellow, PAL.magenta][i] }));
      matchSetup.difficulty = getSettings().difficulty;
      this.refreshDiff();
    }
    new ComicButton(this, cpu ? VIEW.w / 2 + 240 : VIEW.w / 2, 664, "LET'S GO!", () => { this.ready = [true, true]; this.tryStart(); }, { w: 200, h: 48, color: PAL.yellow, size: 28 });
    new ComicButton(this, 86, 684, '< BACK', () => fadeTo(this, 'Menu'), { w: 140, h: 44, size: 22, color: PAL.gray });
  }

  update(_t: number, delta: number): void {
    const dt = delta / 1000;
    this.t += dt;
    for (const side of [0, 1] as const) {
      const id = CHAR_IDS[this.pick[side]];
      this.rigs[side].forEach((r, i) => {
        const show = CHAR_IDS[i] === id;
        r.setVisible(show);
        if (!show) return;
        const target = this.ready[side] ? { ...CHEER, crouch: -Math.abs(Math.sin(this.t * 7)) * 8 } : { ...IDLE, crouch: Math.sin(this.t * 3) * 1.5 };
        r.setFace(this.ready[side] ? 3 : 0);
        r.blend(target, dt, 14);
        r.apply();
        r.setWorld(this.panels[side].x, 418, side === 0 ? 1 : -1, 1, 1, 1.6);
      });
    }
  }

  private cycle(side: 0 | 1, d: number): void {
    const cpu = matchSetup.mode === 'cpu';
    if (this.ready[side] && !(cpu && side === 1)) return;
    Sound.unlock();
    this.pick[side] = (this.pick[side] + d + CHAR_IDS.length) % CHAR_IDS.length;
    Sound.play('hover');
    this.refresh();
  }

  private refreshMode(): void {
    const modes: GameMode[] = ['classic', 'chaos', 'mayhem'];
    this.modeButtons.forEach((b, i) => b.setAlpha(modes[i] === matchSetup.gameMode ? 1 : 0.4));
    const m = MODES[matchSetup.gameMode];
    this.modeTag.setText(`${m.tagline}  First to ${m.pointsToWin}.`);
  }

  private refreshDiff(): void {
    const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
    this.diffButtons.forEach((b, i) => b.setAlpha(diffs[i] === matchSetup.difficulty ? 1 : 0.4));
  }

  private refresh(): void {
    const cpu = matchSetup.mode === 'cpu';
    for (const side of [0, 1] as const) {
      const p = this.panels[side];
      const def = CHARACTERS[CHAR_IDS[this.pick[side]]];
      p.card.clear();
      p.card.fillStyle(0x000000, 0.3).fillRoundedRect(p.x - 190 + 8, 130 + 10, 380, 420, 18);
      p.card.fillStyle(def.color, 1).fillRoundedRect(p.x - 190, 130, 380, 420, 18);
      p.card.fillStyle(PAL.uiDark, 0.25).fillTriangle(p.x - 190, 550, p.x + 190, 190, p.x + 190, 550);
      p.card.lineStyle(this.ready[side] ? 7 : 4, this.ready[side] ? PAL.yellow : PAL.outline).strokeRoundedRect(p.x - 190, 130, 380, 420, 18);
      p.name.setText(def.name);
      p.tag.setText(def.tagline.toUpperCase());
      p.status.setText(this.ready[side] ? 'READY!' : cpu && side === 1 ? '' : side === 0 ? 'A / D  change    W  ready' : '← / →  change    ↑  ready');
      p.status.setColor(this.ready[side] ? '#CBE739' : '#FFF5E7');
    }
  }

  private tryStart(): void {
    if (!this.ready[0] || !this.ready[1]) return;
    matchSetup.chars = [CHAR_IDS[this.pick[0]], CHAR_IDS[this.pick[1]]] as [CharId, CharId];
    matchSetup.court = 'rooftop';
    this.time.delayedCall(260, () => fadeTo(this, 'Match'));
  }
}
