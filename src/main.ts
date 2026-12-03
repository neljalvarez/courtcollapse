import Phaser from 'phaser';
import '@fontsource/bangers';
import '@fontsource/permanent-marker';
import './style.css';
import { BootScene, PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { CharSelectScene, CourtSelectScene } from './scenes/SelectScenes';
import { MatchScene } from './scenes/MatchScene';
import { PauseScene, ResultsScene, SettingsScene } from './scenes/OverlayScenes';
import { VIEW } from './config/gameplay';
import { matchSetup } from './util/settings';

async function boot(): Promise<void> {
  // make sure the comic fonts are ready before any Phaser text is rasterised
  try {
    await Promise.race([
      Promise.all([document.fonts.load('48px Bangers'), document.fonts.load('24px "Permanent Marker"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* fall back to system fonts */ }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: VIEW.w,
    height: VIEW.h,
    backgroundColor: '#181D2B',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    input: { activePointers: 4 },
    fps: { target: 60 },
    scene: [BootScene, PreloadScene, MenuScene, CharSelectScene, CourtSelectScene, MatchScene, PauseScene, SettingsScene, ResultsScene],
  });
  // handle for automated browser tests (tools/qa_browser.mjs)
  (window as any).__game = game;
  (window as any).__cc = { matchSetup };
}
boot();
