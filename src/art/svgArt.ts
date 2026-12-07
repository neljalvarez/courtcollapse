// All V2 artwork except the character faces is generated here as SVG and
// rasterised at the render scale (see textures.ts), so every edge is crisp at
// any resolution. Coordinates are logical game units.

import { COURT, VIEW } from '../config/gameplay';
import { HOOPS } from '../config/courts';

export interface SvgArt { key: string; w: number; h: number; body: string; }

export const C = {
  // V4 palette
  outline: '#20212B', cream: '#F4E9D8', asphalt: '#353944', cityPurple: '#777C9C', peach: '#E9AB8B',
  jetTeal: '#17B5B4', jetTealDk: '#0E8889', jetOrange: '#FF8035', brickMag: '#DA347E', brickMagDk: '#A9205E', brickLime: '#C5E43C',
  ball: '#F58C35', ballDk: '#C9631F', ballHi: '#FFB774', gold: '#FFC647',
  // court
  court: '#D6C9B2', courtHi: '#EDE3D1', courtDk: '#BBAC92', courtKey: '#C9BBA2',
  slab: '#5E6484', slabHi: '#6F7697', slabDk: '#474C69', steel: '#2D3143', steelHi: '#454A60',
  // ui (kept for existing callers)
  navy: '#272D45', uiDark: '#181B28', uiWhite: '#FFF5E7', perfect: '#83E96C', warn: '#FFC647',
};
const OL = C.outline;
const OW = 2.6;

const art = (key: string, w: number, h: number, body: string): SvgArt => ({ key, w, h, body });

// ------------------------------------------------------------------ background

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Rooftop at sunset, four calm layers: sky, distant skyline, the rooftop's own
 * parapet and fence, and the drop below the court. Lower contrast than the
 * characters and the ball; nothing in the middle of the screen; nothing that
 * looks like something you could stand on.
 */
export function rooftopBackground(): SvgArt {
  const W = VIEW.w, H = VIEW.h, floor = COURT.floorY;
  const r = rng(11);
  const skyline = (seed: number, y0: number, y1: number, fill: string, minW: number, maxW: number, quietMid: boolean) => {
    const rr = rng(seed);
    let out = '', x = -20;
    while (x < W + 20) {
      const w = minW + Math.floor(rr() * (maxW - minW));
      const mid = Math.abs(x + w / 2 - W / 2) < 260 && quietMid;
      const top = Math.round(y0 + rr() * (y1 - y0) + (mid ? 28 : 0));
      out += `<rect x="${x}" y="${top}" width="${w + 1}" height="${floor - top + 2}" fill="${fill}"/>`;
      if (rr() < 0.3) out += `<rect x="${x + w * 0.2}" y="${top - 14}" width="${w * 0.35}" height="16" fill="${fill}"/>`;
      if (rr() < 0.18) out += `<rect x="${x + w * 0.6}" y="${top - 34}" width="2.5" height="34" fill="${fill}"/>`;
      x += w;
    }
    return out;
  };
  const tower = (x: number, y: number, fill: string) => `<g fill="${fill}">
      <path d="M${x - 22} ${y} Q${x - 22} ${y - 34} ${x} ${y - 40} Q${x + 22} ${y - 34} ${x + 22} ${y} Z"/>
      <path d="M${x - 26} ${y - 44} L${x} ${y - 58} L${x + 26} ${y - 44} Z"/>
      <rect x="${x - 18}" y="${y}" width="3" height="40"/><rect x="${x + 15}" y="${y}" width="3" height="40"/><rect x="${x - 2}" y="${y}" width="3" height="40"/>
      <path d="M${x - 17} ${y + 8} L${x + 17} ${y + 32} M${x + 17} ${y + 8} L${x - 17} ${y + 32}" stroke="${fill}" stroke-width="2"/></g>`;
  const clouds = [[170, 150, 1.1], [1120, 120, 0.9], [420, 210, 0.7]].map(([cx, cy, k]) =>
    `<path transform="translate(${cx} ${cy}) scale(${k})" d="M-90 10 Q-86 -8 -60 -6 Q-52 -26 -24 -22 Q-8 -40 22 -28 Q46 -36 58 -14 Q90 -14 92 10 Z" fill="#B79BB0" opacity="0.35"/>`).join('');
  // the rooftop: parapet wall with a cap, a faint chain-link fence above it
  const pTop = 470;
  let mesh = '';
  for (let fx = -40; fx < W + 40; fx += 16) mesh += `M${fx} ${pTop - 58} L${fx + 58} ${pTop} M${fx + 58} ${pTop - 58} L${fx} ${pTop} `;
  const posts = [60, 300, 540, 780, 1020, 1240].map((x) => `<rect x="${x}" y="${pTop - 64}" width="5" height="64" fill="#5D6185"/>`).join('');
  const parapet = `<path d="${mesh}" stroke="#6E7396" stroke-width="1.2" opacity="0.55" fill="none"/>
    <rect x="0" y="${pTop - 66}" width="${W}" height="4" fill="#5D6185"/>${posts}
    <rect x="0" y="${pTop}" width="${W}" height="${floor - pTop + 4}" fill="#4E5275"/>
    <rect x="0" y="${pTop}" width="${W}" height="7" fill="#5C6085"/>
    <rect x="0" y="${pTop + 7}" width="${W}" height="2" fill="#444867"/>
    ${[160, 400, 640, 880, 1120].map((x) => `<rect x="${x}" y="${pTop + 9}" width="2" height="${floor - pTop}" fill="#474B6C"/>`).join('')}
    <g opacity="0.22" fill="none" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M232 ${pTop + 52} l9 -26 l13 15 l11 -22 l11 22 l13 -15 l9 26 z" stroke="${C.jetOrange}"/>
      <path d="M1030 ${pTop + 16} l7 16 l17 2 l-13 11 l4 17 l-15 -9 l-15 9 l4 -17 l-13 -11 l17 -2 z" stroke="${C.brickMag}"/>
    </g>`;
  // below the court: the drop, dark and quiet so gaps read as gaps
  let below = `<rect x="0" y="${floor}" width="${W}" height="${H - floor}" fill="url(#voidg)"/>`;
  let x = -20;
  while (x < W) {
    const w = 70 + Math.floor(r() * 110);
    const top = floor + 70 + Math.floor(r() * 50);
    below += `<rect x="${x}" y="${top}" width="${w - 8}" height="${H - top}" fill="#1B1E30"/>`;
    for (let wy = top + 14; wy < H; wy += 22) for (let wx = x + 10; wx < x + w - 16; wx += 18)
      if (r() < 0.07) below += `<rect x="${wx}" y="${wy}" width="5" height="7" fill="#3A3F5E"/>`;
    x += w;
  }
  const body = `<defs>
      <linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5D628A"/><stop offset="0.42" stop-color="#857FA4"/><stop offset="0.74" stop-color="#CF9D93"/><stop offset="0.9" stop-color="${C.peach}"/>
      </linearGradient>
      <linearGradient id="voidg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A2E47"/><stop offset="1" stop-color="#14172A"/></linearGradient>
    </defs>
    <rect width="${W}" height="${floor}" fill="url(#skyg)"/>
    <circle cx="860" cy="372" r="78" fill="#F5CDA8" opacity="0.6"/>
    <circle cx="860" cy="372" r="110" fill="#F5CDA8" opacity="0.12"/>
    ${clouds}
    ${skyline(3, 318, 388, '#9C98B8', 46, 96, true)}
    ${tower(1010, 352, '#9C98B8')}
    ${skyline(5, 372, 420, '#7E80A3', 70, 140, true)}
    ${tower(236, 398, '#7E80A3')}
    ${parapet}${below}`;
  return art('bg_rooftop', W, H, body);
}

// ------------------------------------------------------------------ court

/**
 * One modular tile system. Every tile is 96 wide with the walkable line 10
 * below its top edge: an 18-unit court surface strip (seen slightly from
 * above) and a 26-unit slab face. Neighbouring tiles share one subtle seam;
 * a tile next to a gap gets a hard edge cap (edgeArt) so the break reads.
 */
export const TILE = { w: 96, h: 50, floorAt: 12, top: 24 };

function slab(w: number, opts: { team?: string; face?: string; faceHi?: string; faceDk?: string } = {}): string {
  const top = TILE.top, h = TILE.h;
  const face = opts.face ?? C.slab, faceHi = opts.faceHi ?? C.slabHi, faceDk = opts.faceDk ?? C.slabDk;
  return `
    <rect x="0" y="0" width="${w}" height="${top}" fill="${C.court}"/>
    <rect x="0" y="${top - 5}" width="${w}" height="5" fill="${C.courtHi}"/>
    <rect x="0" y="0" width="${w}" height="4" fill="${C.courtDk}"/>
    ${opts.team ? `<rect x="0" y="6" width="${w}" height="9" fill="${opts.team}" opacity="0.9"/>` : ''}
    <rect x="0" y="${top}" width="${w}" height="${h - top}" fill="${face}"/>
    <rect x="0" y="${top}" width="${w}" height="4" fill="${faceHi}"/>
    <rect x="0" y="${h - 7}" width="${w}" height="7" fill="${faceDk}"/>
    <line x1="0" y1="${top}" x2="${w}" y2="${top}" stroke="${OL}" stroke-width="2.2"/>
    <line x1="0" y1="1.3" x2="${w}" y2="1.3" stroke="${OL}" stroke-width="${OW}"/>
    <line x1="0" y1="${h - 1.3}" x2="${w}" y2="${h - 1.3}" stroke="${OL}" stroke-width="${OW}"/>
    <line x1="0.6" y1="2" x2="0.6" y2="${top}" stroke="${C.courtDk}" stroke-width="1.2"/>
    <line x1="${w - 0.6}" y1="2" x2="${w - 0.6}" y2="${top}" stroke="${C.courtDk}" stroke-width="1.2"/>
    <line x1="0.7" y1="${top}" x2="0.7" y2="${h}" stroke="#3A3F58" stroke-width="1.4"/>
    <line x1="${w - 0.7}" y1="${top}" x2="${w - 0.7}" y2="${h}" stroke="#3A3F58" stroke-width="1.4"/>`;
}

export function tileArt(variant: number): SvgArt {
  const r = rng(200 + variant);
  let marks = '';
  // a few bolts on the slab face and faint scuffs on the surface: same layout family, slightly varied
  for (const bx of [10, 86]) marks += `<circle cx="${bx}" cy="${TILE.top + 12}" r="2" fill="#3A3F58"/><circle cx="${bx - 0.6}" cy="${TILE.top + 11.4}" r="0.8" fill="#8A90AE"/>`;
  for (let i = 0; i < 2; i++) marks += `<path d="M${14 + r() * 60} ${5 + r() * 7} l${6 + r() * 8} ${r() * 2 - 1}" stroke="${C.courtDk}" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>`;
  return art(`tile_${variant}`, TILE.w, TILE.h, slab(TILE.w) + marks);
}

/** Hard edge shown on a tile side that borders a gap (left edge; mirrored for the right). */
export function edgeArt(): SvgArt {
  const h = TILE.h;
  return art('tile_edge', 8, h, `<rect x="0" y="0" width="5" height="${h}" fill="#2A2D3E"/><line x1="1.3" y1="0" x2="1.3" y2="${h}" stroke="${OL}" stroke-width="${OW}"/>
    <line x1="3.6" y1="3" x2="3.6" y2="${TILE.top - 3}" stroke="${C.courtDk}" stroke-width="1.6"/>`);
}

export function crackArt(stage: 1 | 2): SvgArt {
  const s = (w: number) => `stroke="${OL}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const hi = `stroke="${C.courtHi}" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"`;
  const a = `<path d="M34 1 L39 8 L35 14 L42 22 L38 32 L43 44" ${s(2.2)}/><path d="M39 8 L50 10" ${s(1.8)}/><path d="M35.8 2 L40.6 8.6" ${hi}/>`;
  const b = `<path d="M66 1 L60 9 L67 16 L61 26 L69 36 L65 45" ${s(2.4)}/><path d="M60 9 L49 12 L42 22" ${s(2.2)}/><path d="M61 26 L78 28 L88 22" ${s(2)}/><path d="M18 3 L24 14 L18 26 L24 40" ${s(2.2)}/>
    <path d="M42 22 L61 26 L58 36 L44 34 Z" fill="#2A2D3E" stroke="${OL}" stroke-width="1.8" stroke-linejoin="round"/>`;
  return art(`crack_${stage}`, TILE.w, TILE.h, stage === 1 ? a : a + b);
}

export function supportArt(): SvgArt {
  const w = TILE.w, h = 60;
  return art('tile_support', w, h, `
    <g fill="${C.steel}" stroke="${OL}" stroke-width="2.2" stroke-linejoin="round">
      <rect x="14" y="0" width="${w - 28}" height="7" rx="1.5"/>
      <path d="M${w / 2 - 6} 6 L${w / 2 + 6} 6 L${w / 2 + 5} ${h} L${w / 2 - 5} ${h} Z"/>
      <path d="M18 6 L${w / 2 - 5} 38 L${w / 2 - 5} 30 L28 6 Z"/>
      <path d="M${w - 18} 6 L${w / 2 + 5} 38 L${w / 2 + 5} 30 L${w - 28} 6 Z"/>
    </g>
    <line x1="${w / 2 - 2.5}" y1="9" x2="${w / 2 - 2.5}" y2="${h - 2}" stroke="${C.steelHi}" stroke-width="2"/>`);
}

/** Permanent end platform: same surface, a deeper slab and a concrete pillar to the ground. */
export function endPlatformArt(side: 'left' | 'right'): SvgArt {
  const w = COURT.permanentWidth, h = VIEW.h - COURT.floorY + TILE.floorAt;
  const team = side === 'left' ? C.jetTeal : C.brickMag;
  const mark = side === 'left'
    ? `<path d="M${w / 2 - 30} 150 l9 -30 l14 18 l11 -26 l11 26 l14 -18 l9 30 z" fill="none" stroke="${team}" stroke-width="5" stroke-linejoin="round" opacity="0.55"/>`
    : `<path d="M${w / 2} 108 l9 20 l22 2 l-16 14 l5 21 l-20 -12 l-20 12 l5 -21 l-16 -14 l22 -2 z" fill="none" stroke="${team}" stroke-width="5" stroke-linejoin="round" opacity="0.55"/>`;
  const pillar = `
    <rect x="18" y="${TILE.h - 4}" width="${w - 36}" height="${h}" fill="#3A3E55" stroke="${OL}" stroke-width="${OW}"/>
    <rect x="22" y="${TILE.h - 2}" width="12" height="${h}" fill="#464B64"/>
    <rect x="${w - 36}" y="${TILE.h - 2}" width="14" height="${h}" fill="#30344A"/>
    <rect x="18" y="${TILE.h + 8}" width="${w - 36}" height="6" fill="#30344A"/>${mark}`;
  // a deeper slab: the end platforms are visibly stronger than the tiles
  const deep = `<rect x="0" y="${TILE.h - 2}" width="${w}" height="12" fill="${C.slabDk}" stroke="${OL}" stroke-width="${OW}"/>`;
  const outer = side === 'left' ? 0.7 : w - 0.7;
  return art(`end_${side}`, w, h, pillar + deep + slab(w, { team }) + `<line x1="${outer}" y1="0" x2="${outer}" y2="${TILE.h + 10}" stroke="${OL}" stroke-width="${OW}"/>`);
}

/** All court markings as one strip matching the tiles' surface; each tile shows its own slice. */
export function courtLinesArt(): SvgArt {
  const W = VIEW.w, h = TILE.top - 4;
  const cy = h / 2 + 1.5;
  const st = `stroke="#FFFDF7" stroke-width="2.4" fill="none" opacity="0.95"`;
  const L = HOOPS.left.cx, R = HOOPS.right.cx;
  return art('court_lines', W, h, `
    <rect x="${L}" y="4" width="200" height="${h - 5}" fill="${C.jetTeal}" opacity="0.22"/>
    <rect x="${R - 200}" y="4" width="200" height="${h - 5}" fill="${C.brickMag}" opacity="0.2"/>
    <ellipse cx="${W / 2}" cy="${cy}" rx="62" ry="${h / 2 - 3}" fill="${C.jetOrange}" opacity="0.18"/>
    <line x1="${W / 2}" y1="2.5" x2="${W / 2}" y2="${h - 1}" ${st}/>
    <ellipse cx="${W / 2}" cy="${cy}" rx="62" ry="${h / 2 - 3}" ${st}/>
    <ellipse cx="${L}" cy="${cy}" rx="330" ry="${h / 2 - 1.5}" ${st}/>
    <ellipse cx="${R}" cy="${cy}" rx="330" ry="${h / 2 - 1.5}" ${st}/>
    <line x1="${L + 200}" y1="2.5" x2="${L + 200}" y2="${h - 1}" ${st}/>
    <line x1="${R - 200}" y1="2.5" x2="${R - 200}" y2="${h - 1}" ${st}/>
    <ellipse cx="${L + 200}" cy="${cy}" rx="44" ry="${h / 2 - 3.5}" ${st}/>
    <ellipse cx="${R - 200}" cy="${cy}" rx="44" ry="${h / 2 - 3.5}" ${st}/>`);
}

export function rescuePadArt(): SvgArt {
  const w = COURT.rescuePadWidth, h = 24;
  let stripes = '';
  for (let i = -2; i < w / 10 + 2; i++) stripes += `<path d="M${i * 14} 3 l9 0 l-7 9 l-9 0 z" fill="${OL}"/>`;
  return art('rescue_pad', w, h, `
    <defs><clipPath id="padc"><rect x="2" y="2" width="${w - 4}" height="10" rx="2"/></clipPath></defs>
    <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="3" fill="${C.steel}"/>
    <rect x="2" y="2" width="${w - 4}" height="10" rx="2" fill="${C.gold}"/>
    <g clip-path="url(#padc)">${stripes}</g>
    <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="3" fill="none" stroke="${OL}" stroke-width="${OW}"/>`);
}

// ------------------------------------------------------------------ hoops

/**
 * Pole, arm, backboard and the back half of the rim (drawn behind the ball),
 * in left-hoop coordinates; the right hoop is mirrored. The rim sits exactly
 * on HOOPS (the physics rim), so what you see is what scores.
 */
export function hoopBackArt(side: 'left' | 'right'): SvgArt {
  const h = HOOPS.left;
  const W = 200, H = COURT.floorY + 4;
  const team = side === 'left' ? C.jetTeal : C.brickMag;
  const teamDk = side === 'left' ? C.jetTealDk : C.brickMagDk;
  const rimY = h.rimY, rx = (h.xFront - h.xBack) / 2, cx = h.cx;
  const bx0 = 54, bx1 = h.xBack - 2, bt = 196, bb = 350;
  const body = `
    <rect x="18" y="${COURT.floorY - 16}" width="52" height="16" rx="3" fill="${teamDk}" stroke="${OL}" stroke-width="${OW}"/>
    <rect x="22" y="${COURT.floorY - 16}" width="44" height="4" fill="${team}"/>
    <rect x="34" y="194" width="18" height="${COURT.floorY - 208}" fill="${C.steel}" stroke="${OL}" stroke-width="${OW}"/>
    <rect x="37.5" y="198" width="4" height="${COURT.floorY - 216}" fill="${C.steelHi}"/>
    <rect x="31" y="${COURT.floorY - 116}" width="24" height="64" rx="4" fill="${team}" stroke="${OL}" stroke-width="${OW}"/>
    <rect x="34" y="${COURT.floorY - 112}" width="6" height="56" rx="2" fill="#FFFFFF" opacity="0.25"/>
    <path d="M43 210 L${bx0 + 4} 222 L${bx0 + 4} 238 L43 228 Z" fill="${C.steel}" stroke="${OL}" stroke-width="${OW}" stroke-linejoin="round"/>
    <path d="M${bx0} ${bt} L${bx1} ${bt + 14} L${bx1} ${bb} L${bx0} ${bb - 10} Z" fill="#E8EEF5" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M${bx0 + 4} ${bt + 6} L${bx1 - 5} ${bt + 18} L${bx1 - 5} ${bt + 30} L${bx0 + 4} ${bt + 19} Z" fill="#FFFFFF" opacity="0.7"/>
    <path d="M${bx0 + 3} ${bb - 26} L${bx1 - 3} ${bb - 15} L${bx1 - 3} ${bb - 3} L${bx0 + 3} ${bb - 13} Z" fill="${team}"/>
    <path d="M${bx0 + 10} ${rimY - 42} L${bx1 - 8} ${rimY - 37} L${bx1 - 8} ${rimY + 3} L${bx0 + 10} ${rimY - 2} Z" fill="none" stroke="${C.jetOrange}" stroke-width="3" stroke-linejoin="round"/>
    <rect x="${h.xBack - 6}" y="${rimY - 5}" width="10" height="10" rx="2" fill="#C9541A" stroke="${OL}" stroke-width="2.2"/>
    <path d="M${cx - rx} ${rimY} A ${rx} 7 0 0 1 ${cx + rx} ${rimY}" fill="none" stroke="${OL}" stroke-width="8"/>
    <path d="M${cx - rx} ${rimY} A ${rx} 7 0 0 1 ${cx + rx} ${rimY}" fill="none" stroke="#D9611E" stroke-width="3.6"/>`;
  const wrapped = side === 'left' ? body : `<g transform="translate(${W} 0) scale(-1 1)">${body}</g>`;
  return art(`hoop_back_${side}`, W, H, wrapped);
}

/** Front half of the rim (drawn over the ball). Pivot: rim centre. */
export function rimFrontArt(): SvgArt {
  const rx = (HOOPS.left.xFront - HOOPS.left.xBack) / 2;
  const w = rx * 2 + 12, h = 22;
  const cx = w / 2, cy = 6;
  return art('rim_front', w, h, `
    <path d="M${cx - rx} ${cy} A ${rx} 7 0 0 0 ${cx + rx} ${cy}" fill="none" stroke="${OL}" stroke-width="8.4" stroke-linecap="round"/>
    <path d="M${cx - rx} ${cy} A ${rx} 7 0 0 0 ${cx + rx} ${cy}" fill="none" stroke="${C.jetOrange}" stroke-width="4" stroke-linecap="round"/>
    <path d="M${cx - rx + 6} ${cy + 3.2} A ${rx} 7 0 0 0 ${cx + 4} ${cy + 7}" fill="none" stroke="#FFB27A" stroke-width="1.6" stroke-linecap="round"/>`);
}

/** Net hanging under the rim: a tapered diamond mesh. Pivot: top centre. */
export function netArt(): SvgArt {
  const rx = (HOOPS.left.xFront - HOOPS.left.xBack) / 2;
  const w = rx * 2 + 8, h = 50;
  const top = 3, bot = h - 5, tl = 4, tr = w - 4, bl = w / 2 - 14, br = w / 2 + 14;
  const n = 5, rows = 3;
  const at = (i: number, j: number) => {
    const v = j / rows, x0 = tl + (bl - tl) * v, x1 = tr + (br - tr) * v;
    return { x: x0 + (x1 - x0) * (i / n), y: top + (bot - top) * v + Math.sin((i / n) * Math.PI) * 2 * v };
  };
  let d = '';
  for (let j = 0; j < rows; j++) for (let i = 0; i <= n; i++) {
    const a = at(i, j);
    if (i < n) { const b = at(i + 1, j + 1); d += `M${a.x} ${a.y} L${(a.x + b.x) / 2 + 0.5} ${b.y}`; }
    if (i > 0) { const b = at(i - 1, j + 1); d += `M${a.x} ${a.y} L${(a.x + b.x) / 2 - 0.5} ${b.y}`; }
  }
  const hem = `M${at(0, rows).x} ${at(0, rows).y} L${at(n, rows).x} ${at(n, rows).y}`;
  return art('net', w, h, `<path d="${d}${hem}" stroke="${OL}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.85"/>
    <path d="${d}${hem}" stroke="${C.cream}" stroke-width="1.8" stroke-linecap="round" fill="none"/>`);
}

// ------------------------------------------------------------------ balls

/**
 * One basketball design in several variants, each rasterised at its own
 * collision radius (never scaled up): normal, heavy (darker, banded), super
 * bounce (bright, lime seams). Tiny and giant are the normal ball at 9 and 21.
 */
export function ballArt(style: 'normal' | 'heavy' | 'bounce' = 'normal', r = 14): SvgArt {
  const s = Math.ceil(r * 2 + 6), c = s / 2;
  const pal = style === 'heavy' ? { base: '#B8642D', dk: '#8A4520', hi: '#D9925D', seam: OL }
    : style === 'bounce' ? { base: '#FF9A3D', dk: '#E06F1F', hi: '#FFD08A', seam: '#4E6E10' }
    : { base: C.ball, dk: C.ballDk, hi: C.ballHi, seam: OL };
  const k = r / 14, sw = Math.max(1.4, 1.9 * k), ow = Math.max(2, 2.6 * Math.min(1.2, k));
  const extra = style === 'heavy'
    ? `<path d="M${c - r} ${c + r * 0.15} Q${c} ${c + r * 0.5} ${c + r} ${c + r * 0.15}" stroke="#4B2A1A" stroke-width="${3.4 * k}" fill="none"/>`
    : style === 'bounce' ? `<circle cx="${c}" cy="${c}" r="${r + 1.8}" fill="none" stroke="${C.brickLime}" stroke-width="1.6" opacity="0.8"/>` : '';
  const key = style === 'normal' ? `ball_${r}` : `ball_${style}_${r}`;
  return art(key, s, s, `
    <clipPath id="bc${key}"><circle cx="${c}" cy="${c}" r="${r}"/></clipPath>
    <circle cx="${c}" cy="${c}" r="${r}" fill="${pal.base}"/>
    <g clip-path="url(#bc${key})">
      <circle cx="${c + r * 0.35}" cy="${c + r * 0.4}" r="${r * 0.95}" fill="${pal.dk}" opacity="0.9"/>
      <circle cx="${c - r * 0.1}" cy="${c - r * 0.12}" r="${r * 0.82}" fill="${pal.base}"/>
      <ellipse cx="${c - r * 0.38}" cy="${c - r * 0.42}" rx="${r * 0.26}" ry="${r * 0.17}" transform="rotate(-35 ${c - r * 0.38} ${c - r * 0.42})" fill="${pal.hi}"/>
      <g stroke="${pal.seam}" stroke-width="${sw}" fill="none" stroke-linecap="round">
        <line x1="${c}" y1="${c - r}" x2="${c}" y2="${c + r}"/><line x1="${c - r}" y1="${c}" x2="${c + r}" y2="${c}"/>
        <path d="M${c - r * 0.6} ${c - r * 0.82} Q${c - r * 0.12} ${c} ${c - r * 0.6} ${c + r * 0.82}"/><path d="M${c + r * 0.6} ${c - r * 0.82} Q${c + r * 0.12} ${c} ${c + r * 0.6} ${c + r * 0.82}"/>
      </g>
      ${extra}
    </g>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${OL}" stroke-width="${ow}"/>`);
}

export function dustArt(): SvgArt {
  return art('dust', 60, 36, `<g fill="#EDE3D1" stroke="${OL}" stroke-width="2.4">
    <circle cx="16" cy="22" r="11"/><circle cx="31" cy="16" r="13"/><circle cx="46" cy="23" r="10"/></g>
    <g fill="#FFF8EC"><circle cx="13" cy="19" r="4"/><circle cx="28" cy="12" r="5"/></g>`);
}

export function burstArt(): SvgArt {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = i % 2 ? 15 : i % 4 === 0 ? 36 : 30;
    pts.push(`${(40 + Math.cos(a) * r).toFixed(1)},${(40 + Math.sin(a) * r).toFixed(1)}`);
  }
  return art('burst', 80, 80, `<polygon points="${pts.join(' ')}" fill="${C.gold}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="40" cy="40" r="10" fill="#FFF5E7"/>`);
}

export const BALL_RADII = [9, 14, 21] as const;
export const BALL_STYLES = ['normal', 'heavy', 'bounce'] as const;
/** Texture for a ball of this style, rasterised at the closest radius (exact for every modifier). */
export function ballKey(style: 'normal' | 'heavy' | 'bounce', r: number): { key: string; scale: number } {
  const base = BALL_RADII.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a));
  return { key: style === 'normal' ? `ball_${base}` : `ball_${style}_${base}`, scale: r / base };
}

export function allSceneArt(): SvgArt[] {
  return [
    rooftopBackground(), tileArt(0), tileArt(1), tileArt(2), crackArt(1), crackArt(2), supportArt(), edgeArt(),
    endPlatformArt('left'), endPlatformArt('right'), courtLinesArt(), rescuePadArt(),
    hoopBackArt('left'), hoopBackArt('right'), rimFrontArt(), netArt(), dustArt(), burstArt(),
    ...BALL_RADII.flatMap((r) => BALL_STYLES.map((st) => ballArt(st, r))),
  ];
}
