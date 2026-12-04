import Phaser from 'phaser';
import '@fontsource/bangers';
import '@fontsource/permanent-marker';
import './style.css';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { CharSelectScene } from './scenes/SelectScenes';
import { MatchScene } from './scenes/MatchScene';
import { PauseScene, ResultsScene, SettingsScene } from './scenes/OverlayScenes';
import { VIEW } from './config/gameplay';
import { RS } from './render/scale';
import { matchSetup } from './util/settings';

async function boot(): Promise<void> {
  // make sure the arcade font is ready before any text is rasterised
  try {
    await Promise.race([
      Promise.all([document.fonts.load('48px Bangers'), document.fonts.load('24px "Permanent Marker"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* fall back to system fonts */ }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    // backing store at RS x the logical size; every camera zooms by RS (see render/scale.ts)
    width: Math.round(VIEW.w * RS),
    height: Math.round(VIEW.h * RS),
    backgroundColor: '#272D45',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    input: { activePointers: 4 },
    fps: { target: 60 },
    scene: [PreloadScene, MenuScene, CharSelectScene, MatchScene, PauseScene, SettingsScene, ResultsScene],
  });
  // handles for automated browser tests
  (window as any).__game = game;
  (window as any).__cc = { matchSetup, RS };
}
boot();
