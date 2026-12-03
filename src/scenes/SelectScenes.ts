import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS, CHAR_IDS, CharId } from '../config/characters';
import { COURTS } from '../config/courts';
import { Difficulty } from '../config/gameplay';
import { comic, ComicButton, fadeTo, MenuNav, PAL, hex, MARKER } from '../ui/ui';
import { getSettings, matchSetup, setSettings } from '../util/settings';
import { charMeta } from './PreloadScene';

function backdrop(scene: Phaser.Scene): void {
  const { width: W, height: H } = scene.scale;
  scene.add.image(W / 2, H / 2, 'menu_sunset').setScale(1.1).setTint(0x8a7aa0);
  scene.add.graphics().fillStyle(PAL.asphalt, 0.72).fillRect(0, 0, W, H);
  // graffiti streaks
  scene.add.image(150, 90, 'atlas', 'streak_teal').setAngle(-8).setAlpha(0.7);
  scene.add.image(W - 160, 96, 'atlas', 'streak_magenta').setAngle(8).setAlpha(0.7).setFlipX(true);
}

export class CharSelectScene extends Phaser.Scene {
  private pick: [number, number] = [0, 1];
  private ready: [boolean, boolean] = [false, false];
  private panels: { portrait: Phaser.GameObjects.Image; name: Phaser.GameObjects.Text; tag: Phaser.GameObjects.Text; sprite: Phaser.GameObjects.Sprite; card: Phaser.GameObjects.Graphics; status: Phaser.GameObjects.Text; x: number }[] = [];
  private diffButtons: ComicButton[] = [];

  constructor() { super('CharSelect'); }

  create(): void {
    const { width: W } = this.scale;
    this.cameras.main.fadeIn(200, 11, 13, 20);
    backdrop(this);
    const cpu = matchSetup.mode === 'cpu';
    comic(this, W / 2, 62, 'CHOOSE YOUR BALLER', 58, '#F5E6CB', 9).setAngle(-2);
    this.pick = [CHAR_IDS.indexOf(matchSetup.chars[0]), CHAR_IDS.indexOf(matchSetup.chars[1])];
    if (this.pick[0] === this.pick[1]) this.pick[1] = (this.pick[0] + 1) % CHAR_IDS.length;
    this.ready = [false, cpu];
    this.panels = [];
    for (const side of [0, 1] as const) this.makePanel(side, side === 0 ? 330 : W - 330, cpu && side === 1);
    this.refresh();

    // keyboard: P1 = A/D + W (ready), P2 = arrows + Up (ready). In CPU mode P1 may use either.
    const kb = this.input.keyboard!;
    const cyc = (s: 0 | 1, d: number) => { if (this.ready[s] && !(cpu && s === 1)) return; this.pick[s] = (this.pick[s] + d + CHAR_IDS.length) % CHAR_IDS.length; Sound.play('hover'); this.refresh(); };
    const rdy = (s: 0 | 1) => { this.ready[s] = !this.ready[s]; Sound.play(this.ready[s] ? 'select' : 'back'); this.refresh(); this.tryStart(); };
    kb.on('keydown-A', () => cyc(0, -1)); kb.on('keydown-D', () => cyc(0, 1)); kb.on('keydown-W', () => rdy(0)); kb.on('keydown-SPACE', () => rdy(0));
    if (cpu) {
      kb.on('keydown-LEFT', () => cyc(0, -1)); kb.on('keydown-RIGHT', () => cyc(0, 1)); kb.on('keydown-UP', () => rdy(0)); kb.on('keydown-ENTER', () => rdy(0));
    } else {
      kb.on('keydown-LEFT', () => cyc(1, -1)); kb.on('keydown-RIGHT', () => cyc(1, 1)); kb.on('keydown-UP', () => rdy(1));
      kb.on('keydown-ENTER', () => { this.ready = [true, true]; this.refresh(); this.tryStart(); });
    }
    kb.on('keydown-ESC', () => { Sound.play('back'); fadeTo(this, 'Menu'); });

    if (cpu) {
      comic(this, W / 2, 560, 'CPU DIFFICULTY', 28, '#77717C', 5);
      const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
      this.diffButtons = diffs.map((d, i) => new ComicButton(this, W / 2 + (i - 1) * 190, 612, d.toUpperCase(), () => {
        matchSetup.difficulty = d; setSettings({ difficulty: d }); this.refreshDiff();
      }, { w: 170, h: 52, size: 28, color: [PAL.lime, PAL.gold, PAL.magenta][i] }));
      matchSetup.difficulty = getSettings().difficulty;
      this.refreshDiff();
    }
    new ComicButton(this, W / 2, cpu ? 685 : 640, 'NEXT  >', () => { this.ready = [true, true]; this.tryStart(); }, { w: 220, h: 56, color: PAL.orange });
    new ComicButton(this, 90, 680, '< BACK', () => fadeTo(this, 'Menu'), { w: 150, h: 48, size: 24, color: 0x5b5f73 });
  }

  private refreshDiff(): void {
    const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
    this.diffButtons.forEach((b, i) => { b.setAlpha(diffs[i] === matchSetup.difficulty ? 1 : 0.45); });
  }

  private makePanel(side: 0 | 1, x: number, isCpu: boolean): void {
    const card = this.add.graphics();
    const portrait = this.add.image(x, 290, 'jet_portrait').setScale(0.95);
    const sprite = this.add.sprite(x + (side === 0 ? 150 : -150), 470, 'jet', 0).setScale(1.25).setVisible(false);
    const name = comic(this, x, 450, '', 64, '#fff', 10).setAngle(side === 0 ? -4 : 4);
    const tag = comic(this, x, 500, '', 22, '#F5E6CB', 4).setFontFamily(MARKER);
    const label = isCpu ? 'CPU' : side === 0 ? 'PLAYER 1' : 'PLAYER 2';
    comic(this, x, 128, label, 32, side === 0 ? '#16B8B3' : '#DB247D', 6);
    const status = comic(this, x, 532, '', 22, '#C9E52A', 4);
    const arrowL = this.add.image(x - 175, 300, 'atlas', 'arrow_left').setScale(0.55).setInteractive({ useHandCursor: true });
    const arrowR = this.add.image(x + 175, 300, 'atlas', 'arrow_right').setScale(0.55).setInteractive({ useHandCursor: true });
    const cyc = (d: number) => { Sound.unlock(); this.pick[side] = (this.pick[side] + d + CHAR_IDS.length) % CHAR_IDS.length; this.ready[side] = isCpu; Sound.play('hover'); this.refresh(); };
    arrowL.on('pointerdown', () => cyc(-1)); arrowR.on('pointerdown', () => cyc(1));
    portrait.setInteractive({ useHandCursor: true }).on('pointerdown', () => cyc(1));
    this.panels[side] = { portrait, name, tag, sprite, card, status, x };
  }

  private refresh(): void {
    const cpu = matchSetup.mode === 'cpu';
    for (const side of [0, 1] as const) {
      const p = this.panels[side];
      const id = CHAR_IDS[this.pick[side]];
      const def = CHARACTERS[id];
      const m = charMeta[id];
      p.card.clear();
      p.card.fillStyle(PAL.ink, 1).fillRect(p.x - 200 + 10, 150 + 12, 400, 400);
      p.card.fillStyle(def.color, 0.9).fillRect(p.x - 200, 150, 400, 400);
      p.card.fillStyle(PAL.asphalt, 0.35).fillTriangle(p.x - 200, 550, p.x + 200, 150, p.x + 200, 550);
      p.card.lineStyle(6, PAL.ink).strokeRect(p.x - 200, 150, 400, 400);
      if (this.ready[side]) p.card.lineStyle(8, PAL.gold).strokeRect(p.x - 192, 158, 384, 384);
      p.portrait.setTexture(`${id}_portrait`).setFlipX(side === 1).setY(300);
      p.name.setText(def.name).setColor(hex(def.color === PAL.teal ? 0xf5e6cb : 0xf5e6cb));
      p.tag.setText(def.tagline.toUpperCase());
      p.sprite.setTexture(id).setOrigin(m.pivotX / m.frameWidth, m.pivotY / m.frameHeight).setFlipX(side === 1);
      p.sprite.play(this.ready[side] ? `${id}_celebrate` : `${id}_idle`, true);
      p.status.setText(this.ready[side] ? 'READY!' : cpu && side === 1 ? '' : side === 0 ? 'A / D  CHANGE    W  READY' : '<- / ->  CHANGE    UP  READY');
      p.status.setColor(this.ready[side] ? '#C9E52A' : '#F5E6CB');
      this.tweens.add({ targets: p.portrait, scale: { from: 1.05, to: 0.95 }, duration: 180, ease: 'Back.out' });
    }
  }

  private tryStart(): void {
    if (!this.ready[0] || !this.ready[1]) return;
    matchSetup.chars = [CHAR_IDS[this.pick[0]], CHAR_IDS[this.pick[1]]] as [CharId, CharId];
    this.time.delayedCall(250, () => fadeTo(this, 'CourtSelect'));
  }
}

export class CourtSelectScene extends Phaser.Scene {
  constructor() { super('CourtSelect'); }
  create(): void {
    const { width: W } = this.scale;
    this.cameras.main.fadeIn(200, 11, 13, 20);
    backdrop(this);
    comic(this, W / 2, 70, 'PICK YOUR COURT', 58, '#F5E6CB', 9).setAngle(-2);
    const options = [...COURTS.map((c) => c.id), 'random'];
    const cards: ComicButton[] = [];
    options.forEach((id, i) => {
      const x = W / 2 + (i - (options.length - 1) / 2) * 390;
      const court = COURTS.find((c) => c.id === id);
      const g = this.add.graphics();
      g.fillStyle(PAL.ink, 1).fillRect(x - 170 + 10, 170 + 12, 340, 260);
      if (court) {
        const img = this.add.image(x, 300, court.menu).setDisplaySize(340, 260);
        img.setCrop(0, 0, 1280, 720);
      } else {
        g.fillStyle(PAL.concrete, 1).fillRect(x - 170, 170, 340, 260);
        comic(this, x, 300, '?', 160, '#F3BF50', 12);
      }
      g.lineStyle(6, PAL.ink).strokeRect(x - 170, 170, 340, 260);
      this.children.bringToTop(g);
      const label = court ? `${court.name}\n${court.subtitle.toUpperCase()}` : 'RANDOM\nCOURT';
      const b = new ComicButton(this, x, 500, label, () => {
        matchSetup.court = court ? court.id : COURTS[Math.floor(Math.random() * COURTS.length)].id;
        fadeTo(this, 'Match');
      }, { w: 320, h: 96, size: 30, color: i === options.length - 1 ? PAL.magenta : PAL.orange });
      cards.push(b);
    });
    comic(this, W / 2, 610, 'Same court layout everywhere - only the look changes.', 22, '#77717C', 4);
    const nav = new MenuNav(this, cards, cards.length, () => fadeTo(this, 'CharSelect'));
    const idx = options.indexOf(matchSetup.court);
    if (idx > 0) { cards[0].setFocus(false); cards[idx].setFocus(true); nav.idx = idx; }
    new ComicButton(this, 90, 680, '< BACK', () => fadeTo(this, 'CharSelect'), { w: 150, h: 48, size: 24, color: 0x5b5f73 });
  }
}
