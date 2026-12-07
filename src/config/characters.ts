// Character presentation. Gameplay stats are identical for both characters
// (same collision box, speed, jump and reach) - only the art and colours differ.
// The art itself lives in art/characterArt.ts.

export interface CharacterDef {
  id: 'jet' | 'brick';
  name: string;
  tagline: string;
  /** signature colour (jersey) */
  color: number;
  /** secondary accent */
  accent: number;
  css: string;
}

export const CHARACTERS: Record<'jet' | 'brick', CharacterDef> = {
  jet: { id: 'jet', name: 'JET', tagline: 'Quick hands. Quicker mouth.', color: 0x17b5b4, accent: 0xff8035, css: '#17B5B4' },
  brick: { id: 'brick', name: 'BRICK', tagline: 'Big drama. Bigger dunks.', color: 0xda347e, accent: 0xc5e43c, css: '#DA347E' },
};

export type CharId = keyof typeof CHARACTERS;
export const CHAR_IDS: CharId[] = ['jet', 'brick'];
