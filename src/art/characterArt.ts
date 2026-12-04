// Vector body parts for the character rigs. Every part is drawn pointing
// DOWN from its pivot joint (the torso points UP from the hip), facing right,
// with the same 3px outline and two-tone cel shading. The heads are the
// supplied face art (see tools/extract_heads.py).

import type { SvgArt } from './svgArt';
import { C } from './svgArt';

const OL = C.outline;

export interface PartDef { key: string; pivotX: number; pivotY: number; w: number; h: number; }

export interface CharPalette {
  skin: string; skinDk: string;
  top: string; topDk: string; trim: string; trim2: string;
  shorts: string; shortsDk: string; stripe: string;
  sock: string; shoe: string; shoeAccent: string; sole: string; band: string; armband?: string;
}

export const PALETTES: Record<'jet' | 'brick', CharPalette> = {
  jet: {
    skin: '#C9834F', skinDk: '#A4643A', top: C.jetTeal, topDk: C.jetTealDk, trim: '#262A36', trim2: C.jetOrange,
    shorts: '#2A2E3C', shortsDk: '#1E212C', stripe: C.jetOrange, sock: '#F4EEE4', shoe: '#F7F2EA', shoeAccent: C.jetOrange,
    sole: '#DCCFBC', band: '#262A36',
  },
  brick: {
    skin: '#B57047', skinDk: '#8E512D', top: C.brickMag, topDk: C.brickMagDk, trim: C.brickLime, trim2: C.brickLime,
    shorts: C.brickMag, shortsDk: C.brickMagDk, stripe: C.brickLime, sock: '#F4EEE4', shoe: C.brickLime, shoeAccent: '#F7F2EA',
    sole: '#DCCFBC', band: C.brickLime, armband: '#262A36',
  },
};

/** Body dimensions shared by both characters (identical hitboxes; only widths differ visually). */
export const BODY = {
  thigh: 22, shin: 22, ankleToSole: 10, torso: 42, shoulderDown: 6,
  upperArm: 22, forearm: 20, fist: 27,
  /** hip height when standing straight */
  hip: 54,
};

const art = (key: string, w: number, h: number, body: string): SvgArt => ({ key, w, h, body });

export function characterParts(id: 'jet' | 'brick'): { arts: SvgArt[]; parts: Record<string, PartDef> } {
  const P = PALETTES[id];
  const big = id === 'brick';
  const arts: SvgArt[] = [];
  const parts: Record<string, PartDef> = {};
  const add = (name: string, w: number, h: number, px: number, py: number, body: string) => {
    const key = `${id}_${name}`;
    arts.push(art(key, w, h, body));
    parts[name] = { key, pivotX: px, pivotY: py, w, h };
  };

  // ---- thigh (shorts), pivot at hip, knee at y = pivot + 22
  {
    const w = big ? 26 : 22, h = 32;
    add('thigh', w, h, w / 2, 5, `
      <rect x="2" y="1.5" width="${w - 4}" height="${h - 4}" rx="9" fill="${P.shorts}"/>
      <rect x="2" y="1.5" width="${(w - 4) * 0.32}" height="${h - 4}" rx="6" fill="${P.shortsDk}"/>
      <rect x="${w - 8}" y="3" width="4" height="${h - 9}" fill="${P.stripe}"/>
      <rect x="2" y="1.5" width="${w - 4}" height="${h - 4}" rx="9" fill="none" stroke="${OL}" stroke-width="3"/>`);
  }
  // ---- shin, pivot at knee, ankle at +22
  {
    const w = big ? 17 : 15, h = 30;
    add('shin', w, h, w / 2, 4, `
      <rect x="2" y="1.5" width="${w - 4}" height="${h - 4}" rx="6" fill="${P.skin}"/>
      <rect x="2" y="1.5" width="${(w - 4) * 0.35}" height="${h - 4}" rx="4" fill="${P.skinDk}"/>
      <rect x="2" y="${h - 13}" width="${w - 4}" height="10.5" rx="3" fill="${P.sock}"/>
      <rect x="2" y="1.5" width="${w - 4}" height="${h - 4}" rx="6" fill="none" stroke="${OL}" stroke-width="3"/>`);
  }
  // ---- shoe, pivot at ankle; sole bottom 10 below the ankle, toe pointing +x
  {
    const w = big ? 40 : 36, h = 20;
    const ax = 11, ay = 4;
    add('shoe', w, h, ax, ay, `
      <path d="M3 ${ay + 2} Q 3 1.5 ${ax + 6} 1.5 L ${w - 14} 6 Q ${w - 2} 8 ${w - 2} 14 L ${w - 2} 16 L 3 16 Z" fill="${P.shoe}"/>
      <path d="M${ax + 4} 7 Q ${w - 16} 6 ${w - 6} 12" stroke="${P.shoeAccent}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <rect x="3" y="13" width="${w - 5}" height="5" rx="2" fill="${P.sole}"/>
      <path d="M3 ${ay + 2} Q 3 1.5 ${ax + 6} 1.5 L ${w - 14} 6 Q ${w - 2} 8 ${w - 2} 14 L ${w - 2} 18 L 3 18 Z" fill="none" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>
      <line x1="4" y1="13" x2="${w - 3}" y2="13" stroke="${OL}" stroke-width="2"/>`);
  }
  // ---- torso, pivot at hip (bottom centre), neck 42 above
  if (!big) {
    const w = 42, h = 54, px = 21, py = 50;
    add('torso', w, h, px, py, `
      <ellipse cx="10" cy="12" rx="11" ry="10" fill="${P.topDk}" stroke="${OL}" stroke-width="3"/>
      <rect x="5" y="6" width="32" height="44" rx="11" fill="${P.top}"/>
      <rect x="5" y="6" width="10" height="44" rx="6" fill="${P.topDk}"/>
      <path d="M19 12 L33 12 Q 36 30 33 46 L19 46 Z" fill="${P.trim}"/>
      <path d="M19 12 L33 12 Q 36 30 33 46 L19 46 Z" fill="none" stroke="${P.trim2}" stroke-width="2.4"/>
      <path d="M22 26 l2.5 -7 l3.5 4 l3 -6 l3 6 l-1 0 l1.5 3" fill="none" stroke="${P.trim2}" stroke-width="2" stroke-linejoin="round"/>
      <rect x="5" y="44" width="32" height="7" rx="3" fill="${P.topDk}"/>
      <rect x="5" y="6" width="32" height="46" rx="11" fill="none" stroke="${OL}" stroke-width="3"/>`);
  } else {
    const w = 52, h = 54, px = 26, py = 50;
    add('torso', w, h, px, py, `
      <ellipse cx="13" cy="13" rx="9" ry="8" fill="${P.skin}" stroke="${OL}" stroke-width="3"/>
      <ellipse cx="39" cy="13" rx="9" ry="8" fill="${P.skin}" stroke="${OL}" stroke-width="3"/>
      <path d="M8 16 Q 12 8 20 9 Q 26 18 32 9 Q 40 8 44 16 L 45 50 L 7 50 Z" fill="${P.top}"/>
      <path d="M8 16 Q 12 8 20 9 L 17 50 L 7 50 Z" fill="${P.topDk}"/>
      <path d="M20 9 Q 26 18 32 9" fill="none" stroke="${P.trim}" stroke-width="3.5"/>
      <path d="M8 16 Q 12 8 20 9 M32 9 Q 40 8 44 16" fill="none" stroke="${P.trim}" stroke-width="3"/>
      <path d="M30 22 l2.4 5 l5.4 .6 l-4 3.7 l1.2 5.4 l-5 -2.9 l-5 2.9 l1.2 -5.4 l-4 -3.7 l5.4 -.6 z" fill="${P.trim}" stroke="${OL}" stroke-width="1.6" stroke-linejoin="round"/>
      <rect x="7" y="44" width="38" height="7" fill="${P.topDk}"/>
      <path d="M8 16 Q 12 8 20 9 Q 26 18 32 9 Q 40 8 44 16 L 45 51 L 7 51 Z" fill="none" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>`);
  }
  // ---- upper arm, pivot at shoulder, elbow at +22
  {
    const w = big ? 20 : 17, h = 30;
    const fill = big ? P.skin : P.top, dk = big ? P.skinDk : P.topDk;
    const band = big ? `<rect x="2" y="7" width="${w - 4}" height="6" fill="${P.armband}"/>` : `<rect x="2" y="${h - 9}" width="${w - 4}" height="6" rx="2" fill="${dk}"/>`;
    add('upperArm', w, h, w / 2, 5, `
      <rect x="2" y="1.5" width="${w - 4}" height="${h - 4}" rx="${(w - 4) / 2}" fill="${fill}"/>
      <rect x="2" y="1.5" width="${(w - 4) * 0.35}" height="${h - 4}" rx="4" fill="${dk}"/>${band}
      <rect x="2" y="1.5" width="${w - 4}" height="${h - 4}" rx="${(w - 4) / 2}" fill="none" stroke="${OL}" stroke-width="3"/>`);
  }
  // ---- forearm + fist, pivot at elbow, fist centre at +27
  {
    const w = big ? 22 : 20, h = 40;
    const fw = big ? 15 : 13, cx = w / 2, fr = big ? 9 : 8;
    add('forearm', w, h, cx, 4, `
      <rect x="${cx - fw / 2}" y="1.5" width="${fw}" height="26" rx="${fw / 2}" fill="${P.skin}"/>
      <rect x="${cx - fw / 2}" y="1.5" width="${fw * 0.35}" height="26" rx="3" fill="${P.skinDk}"/>
      <rect x="${cx - fw / 2}" y="1.5" width="${fw}" height="26" rx="${fw / 2}" fill="none" stroke="${OL}" stroke-width="3"/>
      <rect x="${cx - fw / 2 - 1}" y="17" width="${fw + 2}" height="7" rx="2" fill="${P.band}" stroke="${OL}" stroke-width="2.2"/>
      <circle cx="${cx}" cy="31" r="${fr}" fill="${P.skin}" stroke="${OL}" stroke-width="3"/>
      <path d="M${cx + 1} ${31 - fr + 3} Q ${cx + fr - 1} 31 ${cx + 1} ${31 + fr - 3}" fill="none" stroke="${P.skinDk}" stroke-width="2"/>`);
  }
  return { arts, parts };
}
