import Phaser from 'phaser';
import { CHARACTERS, CHAR_IDS } from '../config/characters';
import { COURTS } from '../config/courts';
import { comic, PAL } from '../ui/ui';

export interface CharMeta {
  id: string; frameWidth: number; frameHeight: number; pivotX: number; pivotY: number;
  anims: Record<string, number[]>;
}
export const charMeta: Record<string, CharMeta> = {};

/** Loads the two character manifests, then everything else with a progress bar. */
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void {
    for (const id of CHAR_IDS) this.load.json(`${id}_meta`, `assets/characters/${id}/${id}_anims.json`);
  }
  create(): void {
    for (const id of CHAR_IDS) charMeta[id] = this.cache.json.get(`${id}_meta`);
    this.scene.start('Preload');
  }
}

export class PreloadScene extends Phaser.Scene {
  constructor() { super('Preload'); }
  preload(): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(PAL.asphalt);
    const title = comic(this, width / 2, height / 2 - 60, 'COURT COLLAPSE', 64, '#FF7849');
    title.setAngle(-3);
    const bar = this.add.graphics();
    this.load.on('progress', (v: number) => {
      bar.clear();
      bar.fillStyle(PAL.ink, 1).fillRect(width / 2 - 204, height / 2 + 16, 408, 30);
      bar.fillStyle(PAL.teal, 1).fillRect(width / 2 - 200, height / 2 + 20, 400 * v, 22);
    });
    for (const id of CHAR_IDS) {
      const m = charMeta[id];
      this.load.spritesheet(id, `assets/characters/${id}/${id}_sheet.webp`, { frameWidth: m.frameWidth, frameHeight: m.frameHeight });
      this.load.image(`${id}_portrait`, `assets/characters/${id}/${id}_portrait.webp`);
    }
    this.load.atlas('atlas', 'assets/sprites/atlas.webp', 'assets/sprites/atlas.json');
    for (const c of COURTS) {
      this.load.image(c.bg, `assets/courts/rooftop/${c.bg}.webp`);
      this.load.image(c.menu, `assets/courts/rooftop/${c.menu}.webp`);
      this.load.image(c.netLeft, `assets/courts/rooftop/${c.netLeft}.png`);
      this.load.image(c.netRight, `assets/courts/rooftop/${c.netRight}.png`);
    }
  }
  create(): void {
    for (const id of CHAR_IDS) {
      const def = CHARACTERS[id];
      const m = charMeta[id];
      for (const [key, a] of Object.entries(def.anims)) {
        const src = m.anims[a.src];
        if (!src) { console.warn('missing source anim', id, a.src); continue; }
        const idx = a.frames ? a.frames.map((i) => src[Math.min(i, src.length - 1)]) : src;
        this.anims.create({
          key: `${id}_${key}`,
          frames: idx.map((f) => ({ key: id, frame: f })),
          frameRate: a.fps,
          repeat: a.loop ? -1 : 0,
        });
      }
    }
    this.scene.start('Menu');
  }
}
