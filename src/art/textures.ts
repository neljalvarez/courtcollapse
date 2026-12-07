import Phaser from 'phaser';
import { RS } from '../render/scale';
import type { SvgArt } from './svgArt';

/** Rasterise SVG art at the render scale and register it as Phaser textures. */
export async function rasterize(scene: Phaser.Scene, arts: SvgArt[], mult = 1): Promise<void> {
  await Promise.all(arts.map(async (a) => {
    const key = mult === 1 ? a.key : `${a.key}@${mult}`;
    if (scene.textures.exists(key)) return;
    const w = Math.ceil(a.w * RS * mult), h = Math.ceil(a.h * RS * mult);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${a.w} ${a.h}">${a.body}</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image(w, h);
    img.src = url;
    try {
      await img.decode();
      scene.textures.addImage(key, img);
    } catch (e) {
      console.error('could not rasterise', a.key, e);
    } finally {
      URL.revokeObjectURL(url);
    }
  }));
}
