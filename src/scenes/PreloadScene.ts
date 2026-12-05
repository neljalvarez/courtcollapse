import Phaser from 'phaser';
import { CHAR_IDS } from '../config/characters';
import { allSceneArt } from '../art/svgArt';
import { allItemArt } from '../art/itemArt';
import { characterParts } from '../art/characterArt';
import { rasterize } from '../art/textures';
import { RS, setupCamera } from '../render/scale';
import { VIEW } from '../config/gameplay';
import { comic, PAL } from '../ui/ui';

/** Loads the face art, then rasterises every vector asset at the render scale. */
export const HEAD_SCALE = { jet: 0.44, brick: 0.4 } as const;

export class PreloadScene extends Phaser.Scene {
  constructor() { super('Preload'); }

  preload(): void {
    setupCamera(this);
    this.cameras.main.setBackgroundColor(PAL.navy);
    const title = comic(this, VIEW.w / 2, VIEW.h / 2 - 50, 'COURT COLLAPSE', 64, '#FF782D', 8);
    title.setAngle(-3);
    const bar = this.add.graphics();
    this.load.on('progress', (v: number) => {
      bar.clear();
      bar.fillStyle(PAL.uiDark, 1).fillRoundedRect(VIEW.w / 2 - 204, VIEW.h / 2 + 16, 408, 26, 8);
      bar.fillStyle(PAL.teal, 1).fillRoundedRect(VIEW.w / 2 - 200, VIEW.h / 2 + 20, 400 * v * 0.6, 18, 6);
    });
    this.load.json('heads', 'assets/characters/heads.json');
    for (const id of CHAR_IDS) for (let i = 0; i < 4; i++) this.load.image(`${id}_head_${i}`, `assets/characters/${id}/${id}_head_${i}.png`);
  }

  private resample(src: string, dst: string, scale: number): void {
    const img = this.textures.get(src).getSourceImage() as HTMLImageElement;
    const w = Math.max(1, Math.round(img.width * scale * RS)), h = Math.max(1, Math.round(img.height * scale * RS));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // step down in halves for very large reductions (better than one big bilinear jump)
    let cur: CanvasImageSource = img, cw = img.width, ch = img.height;
    while (cw / 2 > w) {
      const t = document.createElement('canvas');
      t.width = Math.round(cw / 2); t.height = Math.round(ch / 2);
      const tc = t.getContext('2d')!; tc.imageSmoothingQuality = 'high';
      tc.drawImage(cur, 0, 0, t.width, t.height);
      cur = t; cw = t.width; ch = t.height;
    }
    ctx.drawImage(cur, 0, 0, w, h);
    this.textures.addCanvas(dst, c);
  }

  async create(): Promise<void> {
    const arts = [...allSceneArt(), ...allItemArt(), ...CHAR_IDS.flatMap((id) => characterParts(id).arts)];
    await rasterize(this, arts);
    // Faces are drawn much smaller than the source art. Pre-resample them once per use
    // with high-quality canvas filtering at the exact on-screen pixel size, so the GPU
    // never minifies them (which would alias without mipmaps).
    for (const id of CHAR_IDS) for (let i = 0; i < 4; i++) {
      this.resample(`${id}_head_${i}`, `${id}_head_${i}_rig`, HEAD_SCALE[id]);
      this.resample(`${id}_head_${i}`, `${id}_head_${i}_ui`, 0.34);
      this.resample(`${id}_head_${i}`, `${id}_head_${i}_big`, 0.5);
    }
    this.scene.start('Menu');
  }
}
