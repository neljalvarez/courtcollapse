// Vector art for V3: power-up tokens, the Collapse Ball and round-modifier icons.
import type { SvgArt } from './svgArt';
import { C } from './svgArt';

const OL = C.outline;
const art = (key: string, w: number, h: number, body: string): SvgArt => ({ key, w, h, body });

export const POWER_COLORS: Record<string, number> = {
  turbo: 0xff8035, spring: 0xc5e43c, magnet: 0xda347e, ghost: 0x9fe8e9, repair: 0xffc647, freeze: 0x8fd3ff, collapse: 0xffc647,
};
export const POWER_NAMES: Record<string, string> = {
  turbo: 'TURBO', spring: 'SPRING SHOES', magnet: 'MAGNET', ghost: 'GHOST STEP', repair: 'REPAIR KIT', freeze: 'FREEZE BALL', collapse: 'COLLAPSE BALL',
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** glyphs drawn inside a 0..40 box */
const GLYPH: Record<string, string> = {
  turbo: `<path d="M23 3 L9 22 L19 22 L15 37 L31 16 L21 16 Z" fill="#FFC647" stroke="${OL}" stroke-width="2.8" stroke-linejoin="round"/>`,
  spring: `<path d="M8 33 L32 33 M10 28 L30 23 L10 18 L30 13 L10 8 M8 6 L32 6" fill="none" stroke="${OL}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M8 33 L32 33 M10 28 L30 23 L10 18 L30 13 L10 8 M8 6 L32 6" fill="none" stroke="#FFF5E7" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  magnet: `<path d="M9 8 L9 22 A11 11 0 0 0 31 22 L31 8 L24 8 L24 22 A4 4 0 0 1 16 22 L16 8 Z" fill="#FF4D5E" stroke="${OL}" stroke-width="2.8" stroke-linejoin="round"/>
    <rect x="9" y="5" width="7" height="7" fill="#FFF5E7" stroke="${OL}" stroke-width="2.4"/><rect x="24" y="5" width="7" height="7" fill="#FFF5E7" stroke="${OL}" stroke-width="2.4"/>`,
  ghost: `<path d="M8 34 L8 17 A12 12 0 0 1 32 17 L32 34 L27 30 L22 34 L18 30 L13 34 Z" fill="#FFF5E7" stroke="${OL}" stroke-width="2.8" stroke-linejoin="round"/>
    <circle cx="16" cy="18" r="2.6" fill="${OL}"/><circle cx="24" cy="18" r="2.6" fill="${OL}"/>`,
  repair: `<path d="M27 5 A8 8 0 0 0 20 16 L7 29 A3.5 3.5 0 0 0 12 34 L25 21 A8 8 0 0 0 36 13 L31 17 L26 15 L24 10 Z" fill="#B8BCC9" stroke="${OL}" stroke-width="2.8" stroke-linejoin="round"/>`,
  freeze: `<g stroke="${OL}" stroke-width="6.5" stroke-linecap="round"><path d="M20 4 L20 36 M6 12 L34 28 M6 28 L34 12"/></g>
    <g stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"><path d="M20 4 L20 36 M6 12 L34 28 M6 28 L34 12 M16 7 L20 11 L24 7 M16 33 L20 29 L24 33"/></g>`,
};

/** Round power-up token: coloured disc, white ring, glyph. Never orange-and-round like the basketball. */
export function powerArt(kind: string): SvgArt {
  const col = hex(POWER_COLORS[kind]);
  return art(`pu_${kind}`, 56, 56, `
    <circle cx="28" cy="28" r="25" fill="${OL}"/>
    <rect x="7" y="7" width="42" height="42" rx="12" transform="rotate(45 28 28)" fill="${col}" stroke="${OL}" stroke-width="3"/>
    <rect x="11" y="11" width="34" height="34" rx="9" transform="rotate(45 28 28)" fill="none" stroke="#FFF5E7" stroke-width="2" opacity="0.8"/>
    <g transform="translate(8 8)">${GLYPH[kind]}</g>`);
}

/**
 * The Collapse Ball: a gold basketball in the same cel style as the game ball,
 * with an original emblem - a court tile split by a lightning crack - and a
 * cream rim light. Three gold tones, no gradients.
 */
export function collapseBallArt(): SvgArt {
  const c = 32, r = 23;
  return art('collapse_ball', 64, 64, `
    <clipPath id="cbc"><circle cx="${c}" cy="${c}" r="${r}"/></clipPath>
    <circle cx="${c}" cy="${c}" r="${r}" fill="#FFC647"/>
    <g clip-path="url(#cbc)">
      <circle cx="${c + 8}" cy="${c + 9}" r="${r}" fill="#E39A1E"/>
      <circle cx="${c - 2}" cy="${c - 3}" r="${r - 4}" fill="#FFC647"/>
      <path d="M${c - r} ${c} L${c + r} ${c} M${c} ${c - r} L${c} ${c + r}" stroke="#A86A12" stroke-width="2.2"/>
      <path d="M${c - 14} ${c - 19} Q${c - 3} ${c} ${c - 14} ${c + 19} M${c + 14} ${c - 19} Q${c + 3} ${c} ${c + 14} ${c + 19}" fill="none" stroke="#A86A12" stroke-width="2.2"/>
      <ellipse cx="${c - 9}" cy="${c - 11}" rx="6" ry="3.6" transform="rotate(-35 ${c - 9} ${c - 11})" fill="#FFF0B8"/>
    </g>
    <rect x="${c - 13}" y="${c - 7}" width="26" height="14" rx="3" fill="#2E3243" stroke="${OL}" stroke-width="2.4"/>
    <path d="M${c + 1} ${c - 7} L${c - 3} ${c - 1} L${c + 2} ${c} L${c - 2} ${c + 7}" fill="none" stroke="#FFF5E7" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${OL}" stroke-width="3"/>
    <path d="M${c - r + 4} ${c - 8} A${r - 3} ${r - 3} 0 0 1 ${c - 6} ${c - r + 4}" fill="none" stroke="#FFF5E7" stroke-width="2" stroke-linecap="round"/>`);
}

/** Gold halo of short rays drawn around the Collapse Ball (rotated in game). */
export function flameRingArt(): SvgArt {
  let rays = '';
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, a1 = a - 0.12, a2 = a + 0.12;
    const p = (ang: number, rr: number) => `${(40 + Math.cos(ang) * rr).toFixed(1)},${(40 + Math.sin(ang) * rr).toFixed(1)}`;
    rays += `<polygon points="${p(a1, 28)} ${p(a, i % 2 ? 36 : 39)} ${p(a2, 28)}" fill="${i % 2 ? '#FF8035' : '#FFC647'}" stroke="${OL}" stroke-width="2.4" stroke-linejoin="round"/>`;
  }
  return art('flame_ring', 80, 80, `${rays}<circle cx="40" cy="40" r="28" fill="#FFC647" opacity="0.35"/>`);
}

const MOD_GLYPH: Record<string, string> = {
  normal: `<circle cx="20" cy="20" r="12" fill="#F88A24" stroke="${OL}" stroke-width="3"/><path d="M8 20 L32 20 M20 8 L20 32" stroke="${OL}" stroke-width="2"/>`,
  heavy: `<path d="M10 14 L30 14 L35 34 L5 34 Z" fill="#6E7385" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="10" r="4" fill="none" stroke="${OL}" stroke-width="3"/>`,
  moon: `<path d="M26 6 A14 14 0 1 0 34 26 A11 11 0 1 1 26 6 Z" fill="#E9ECFF" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>`,
  speed: `<path d="M6 8 L18 20 L6 32 M18 8 L30 20 L18 32" fill="none" stroke="${OL}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="M6 8 L18 20 L6 32 M18 8 L30 20 L18 32" fill="none" stroke="#FF782D" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`,
  bounce: `<path d="M4 30 Q 12 4 20 30 Q 28 12 36 30" fill="none" stroke="${OL}" stroke-width="3"/><circle cx="34" cy="10" r="5" fill="#F88A24" stroke="${OL}" stroke-width="2.5"/>`,
  tiny: `<circle cx="20" cy="22" r="6" fill="#F88A24" stroke="${OL}" stroke-width="2.6"/><path d="M6 8 L12 14 M34 8 L28 14 M6 34 L12 28 M34 34 L28 28" stroke="${OL}" stroke-width="3" stroke-linecap="round"/>`,
  giant: `<circle cx="20" cy="20" r="16" fill="#F88A24" stroke="${OL}" stroke-width="3"/><path d="M4 20 L36 20 M20 4 L20 36" stroke="${OL}" stroke-width="2.2"/>`,
  double: `<path d="M8 22 L20 10 L32 22 M8 34 L20 22 L32 34" fill="none" stroke="${OL}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 22 L20 10 L32 22 M8 34 L20 22 L32 34" fill="none" stroke="#19B8BA" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  ice: GLYPH.freeze,
  hoops: `<path d="M20 3 L28 12 L12 12 Z M20 37 L28 28 L12 28 Z" fill="#FF6A3A" stroke="${OL}" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="20" cy="20" rx="12" ry="4" fill="none" stroke="${OL}" stroke-width="3"/>`,
  potato: `<circle cx="20" cy="22" r="13" fill="#FFF5E7" stroke="${OL}" stroke-width="3"/><path d="M20 22 L20 13 M20 22 L27 26" stroke="${OL}" stroke-width="3" stroke-linecap="round"/><rect x="16" y="3" width="8" height="5" fill="${OL}"/>`,
  crumble: `<rect x="4" y="14" width="32" height="18" rx="3" fill="#D8C7AE" stroke="${OL}" stroke-width="3"/><path d="M18 14 L22 21 L17 26 L21 32" fill="none" stroke="${OL}" stroke-width="2.6"/>`,
  norules: `<path d="M20 3 L25 15 L38 15 L27 23 L31 36 L20 28 L9 36 L13 23 L2 15 L15 15 Z" fill="#D92B77" stroke="${OL}" stroke-width="2.8" stroke-linejoin="round"/>`,
};

export function modifierIconArt(id: string): SvgArt {
  return art(`mod_${id}`, 40, 40, MOD_GLYPH[id] ?? MOD_GLYPH.normal);
}

export function allItemArt(): SvgArt[] {
  return [
    ...['turbo', 'spring', 'magnet', 'ghost', 'repair', 'freeze'].map(powerArt),
    collapseBallArt(), flameRingArt(),
    ...Object.keys(MOD_GLYPH).map(modifierIconArt),
  ];
}
