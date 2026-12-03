// Character presentation. Gameplay stats are identical for both characters
// (same collision box, speed and jump) - only the art and colours differ.

export interface AnimDef {
  /** source animation in <id>_anims.json */
  src: string;
  /** frame indices inside that source animation */
  frames?: number[];
  fps: number;
  loop: boolean;
  /** source frames (by position in `frames`) that already have a basketball drawn in */
  bakedBall?: number[];
}

export interface CharacterDef {
  id: 'jet' | 'brick';
  name: string;
  tagline: string;
  color: number;
  accent: number;
  css: string;
  /** display scale applied to the exported frames */
  scale: number;
  anims: Record<string, AnimDef>;
  /** where to draw the game ball when the pose shows empty hands holding it */
  holdOffset: { x: number; y: number };
  chargeOffset: { x: number; y: number };
}

const all = (n: number) => Array.from({ length: n }, (_, i) => i);

export const CHARACTERS: Record<'jet' | 'brick', CharacterDef> = {
  jet: {
    id: 'jet', name: 'JET', tagline: 'Crown of the court', color: 0x16b8b3, accent: 0xff7849, css: '#16B8B3',
    scale: 0.97,
    holdOffset: { x: 25, y: -74 },
    chargeOffset: { x: 16, y: -126 },
    anims: {
      idle: { src: 'idle', fps: 7, loop: true },
      run: { src: 'run', fps: 15, loop: true },
      dribble: { src: 'dribble', fps: 13, loop: true, bakedBall: all(8) },
      jumpUp: { src: 'jump', frames: [2, 3, 4], fps: 10, loop: false },
      fall: { src: 'jump', frames: [5, 6], fps: 6, loop: false },
      land: { src: 'jump', frames: [7, 0], fps: 22, loop: false },
      airBall: { src: 'dunk', frames: [3, 4], fps: 6, loop: false, bakedBall: [0, 1] },
      charge: { src: 'shoot', frames: [0, 1, 2, 3, 4], fps: 1, loop: false, bakedBall: [0, 1, 2, 3, 4] },
      release: { src: 'shoot', frames: [5, 6, 7], fps: 14, loop: false },
      dunk: { src: 'dunk', frames: [4, 5, 6, 7], fps: 14, loop: false, bakedBall: [0, 1] },
      block: { src: 'block', frames: [3, 4, 5], fps: 12, loop: false },
      swipe: { src: 'block', frames: [1, 2, 1], fps: 18, loop: false },
      stumble: { src: 'stumble', frames: [1, 2, 3, 4, 5, 6], fps: 18, loop: false },
      flail: { src: 'defeat', frames: [1, 2, 3], fps: 8, loop: true },
      celebrate: { src: 'celebrate', fps: 10, loop: true },
      defeat: { src: 'defeat', fps: 9, loop: false },
      shocked: { src: 'stumble', frames: [1, 2], fps: 6, loop: true },
    },
  },
  brick: {
    id: 'brick', name: 'BRICK', tagline: 'Star-powered wall', color: 0xdb247d, accent: 0xc9e52a, css: '#DB247D',
    scale: 0.97,
    holdOffset: { x: 25, y: -72 },
    chargeOffset: { x: 18, y: -132 },
    anims: {
      idle: { src: 'idle', fps: 7, loop: true },
      run: { src: 'run', fps: 15, loop: true },
      dribble: { src: 'dribble', fps: 13, loop: true, bakedBall: all(8) },
      jumpUp: { src: 'jump', frames: [2, 3, 4], fps: 10, loop: false },
      fall: { src: 'jump', frames: [5, 6], fps: 6, loop: false },
      land: { src: 'jump', frames: [7, 0], fps: 22, loop: false },
      airBall: { src: 'dunk', frames: [3, 4], fps: 6, loop: false },
      charge: { src: 'shoot', frames: [0, 1, 2, 3, 4], fps: 1, loop: false },
      release: { src: 'shoot', frames: [5, 6, 7], fps: 14, loop: false },
      dunk: { src: 'dunk', frames: [5, 6, 7], fps: 12, loop: false },
      block: { src: 'block', frames: [3, 4, 5], fps: 12, loop: false },
      swipe: { src: 'block', frames: [1, 2, 1], fps: 18, loop: false },
      stumble: { src: 'defeat', frames: [1, 2, 3, 2], fps: 14, loop: false },
      flail: { src: 'defeat', frames: [1, 2, 3], fps: 8, loop: true },
      celebrate: { src: 'celebrate', fps: 10, loop: true },
      defeat: { src: 'defeat', fps: 9, loop: false },
      shocked: { src: 'defeat', frames: [1, 0], fps: 5, loop: true },
    },
  },
};

export type CharId = keyof typeof CHARACTERS;
export const CHAR_IDS: CharId[] = ['jet', 'brick'];
