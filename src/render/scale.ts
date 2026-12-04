// Sharp rendering.
//
// The game is laid out in a fixed 1280x720 logical space, but the canvas
// backing store is created at RS times that size, where RS is chosen from the
// window size and devicePixelRatio. Every scene's camera is zoomed by RS, all
// vector art is rasterised at RS, and text is rendered at RS, so nothing is
// ever upscaled: a 1920x1080 or a retina display gets real pixels instead of
// a stretched 1280x720 canvas.

import { VIEW } from '../config/gameplay';

function pickScale(): number {
  if (typeof window === 'undefined') return 1;
  const q = new URLSearchParams(location.search).get('rs');
  if (q) return Math.max(1, Math.min(3, parseFloat(q) || 1));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const fit = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  // round up to the next half step so the canvas is never smaller than the screen area it covers
  const want = Math.ceil(fit * dpr * 2) / 2;
  return Math.max(1, Math.min(2.5, want));
}

/** Render scale: canvas pixels per logical unit. Fixed for the session. */
export const RS = pickScale();

/** Zoom a scene's main camera so logical 0..1280 x 0..720 fills the canvas. */
export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RS);
  cam.centerOn(VIEW.w / 2, VIEW.h / 2);
}

/** Scale for an image whose texture was rasterised at RS. */
export const ART = 1 / RS;
