import type { Difficulty, GameMode } from '../config/gameplay';
import type { CharId } from '../config/characters';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
  shake: boolean;
  reducedMotion: boolean;
  tutorialDone: boolean;
  difficulty: Difficulty;
  matchesPlayed: number;
}

const KEY = 'courtcollapse.settings.v1';
const DEFAULTS: Settings = {
  master: 0.8, music: 0.55, sfx: 0.9, muted: false, shake: true,
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  tutorialDone: false, difficulty: 'normal', matchesPlayed: 0,
};

let cache: Settings | null = null;
const listeners: ((s: Settings) => void)[] = [];

export function getSettings(): Settings {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache!;
}

export function setSettings(patch: Partial<Settings>): Settings {
  cache = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage unavailable: keep in memory */ }
  for (const l of listeners) l(cache);
  return cache;
}

export function onSettings(fn: (s: Settings) => void): () => void {
  listeners.push(fn);
  return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
}

/** Match setup shared between menu scenes (not persisted). */
export interface MatchSetup {
  mode: 'cpu' | 'versus' | 'tutorial';
  gameMode: GameMode;
  chars: [CharId, CharId];
  court: string;
  difficulty: Difficulty;
}
export const matchSetup: MatchSetup = { mode: 'cpu', gameMode: 'chaos', chars: ['jet', 'brick'], court: 'rooftop', difficulty: 'normal' };
