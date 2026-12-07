import Phaser from 'phaser';
import { allSceneArt } from '../art/svgArt';
import { allItemArt } from '../art/itemArt';
import { allCharacterArt } from '../art/characterArt';
import { TIERS } from '../render/Rig';
import { rasterize } from '../art/textures';
import { setupCamera } from '../render/scale';
import { VIEW } from '../config/gameplay';
import { comic, PAL } from '../ui/ui';

/** Rasterises every vector asset at the render scale (characters also at portrait scale). */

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
  }

  async create(): Promise<void> {
    await rasterize(this, [...allSceneArt(), ...allItemArt(), ...allCharacterArt()]);
    await rasterize(this, allCharacterArt(), TIERS.portrait);
    this.scene.start(new URLSearchParams(location.search).has('lab') ? 'ArtLab' : 'Menu');
  }
}
