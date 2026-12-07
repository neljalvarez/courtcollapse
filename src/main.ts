import Phaser from 'phaser';
import '@fontsource/bangers';
import '@fontsource/permanent-marker';
import './style.css';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { CharSelectScene } from './scenes/SelectScenes';
import { MatchScene } from './scenes/MatchScene';
import { PauseScene, ResultsScene, SettingsScene } from './scenes/OverlayScenes';
import { ArtLabScene } from './scenes/ArtLab';
import { VIEW } from './config/gameplay';
import { RS } from './render/scale';
import { matchSetup } from './util/settings';
import { Lifecycle } from './util/lifecycle';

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
    scene: [PreloadScene, MenuScene, CharSelectScene, MatchScene, PauseScene, SettingsScene, ResultsScene, ArtLabScene],
  });
  // handles for automated browser tests
  (window as any).__game = game;
  (window as any).__cc = { matchSetup, RS, lifecycle: Lifecycle, probe: () => probe(game) };
}
boot();

/** Snapshot of lifecycle and resource counts, read by the automated regression tests. */
function probe(game: Phaser.Game): object {
  const count = (em: Phaser.Events.EventEmitter) => em.eventNames().reduce((a, n) => a + em.listenerCount(n), 0);
  const scenes = game.scene.getScenes(false);
  const m = game.scene.getScene('Match') as any;
  const live = m && (m.sys.isActive() || m.sys.isPaused());
  return {
    state: Lifecycle.state,
    active: scenes.filter((s) => s.sys.isActive() || s.sys.isPaused()).map((s) => s.sys.settings.key + (s.sys.isPaused() ? '(paused)' : '')),
    liveMatches: Lifecycle.liveMatches,
    matchesStarted: Lifecycle.matchesStarted,
    domListeners: Lifecycle.listenerCount(),
    frame: game.loop.frame,
    match: live ? {
      mstate: m.mstate, phase: m.world.phase, mode: m.world.mode, score: [...m.world.score], time: m.world.time,
      displayObjects: m.children.list.length,
      tweens: m.tweens.getTweens().length,
      timers: m.time._active.length + m.time._pendingInsertion.length,
      sceneEvents: count(m.sys.events),
      keyListeners: count(m.input.keyboard),
      balls: m.children.list.filter((o: any) => /^ball_/.test(o.texture?.key ?? '')).length,
      items: m.world.items.length, ult: !!m.world.ult, ultCharge: m.world.players.map((p: any) => p.ultCharge),
      effects: m.world.players.map((p: any) => Object.values(p.effects).some((v: any) => v > 0)),
      broken: m.world.platforms.filter((p: any) => p.state !== 'intact').length,
      zoom: m.cameras.main.zoom, scrollX: m.cameras.main.scrollX, timeScale: m.time.timeScale,
      modifier: m.world.modifier.parts.map((d: any) => d.id),
    } : null,
  };
}
