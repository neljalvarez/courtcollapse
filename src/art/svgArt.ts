// All V2 artwork except the character faces is generated here as SVG and
// rasterised at the render scale (see textures.ts), so every edge is crisp at
// any resolution. Coordinates are logical game units.

import { COURT, VIEW } from '../config/gameplay';
import { HOOPS } from '../config/courts';

export interface SvgArt { key: string; w: number; h: number; body: string; }

export const C = {
  // background
  sky: '#72769C', navy: '#272D45', skyline: '#525B80', sunset: '#E7A18A',
  // court
  concrete: '#D8C7AE', concreteTop: '#E7DAC4', concreteShadow: '#A99A88', outline: '#252330', steel: '#454858', steelHi: '#5C6074',
  // characters
  jetTeal: '#19B8BA', jetTealDk: '#118A8C', jetOrange: '#FF782D', brickMag: '#D92B77', brickMagDk: '#A81D5B', brickLime: '#CBE739',
  // gameplay
  ball: '#F88A24', ballDk: '#D2681A', perfect: '#83E96C', warn: '#FFD04A', uiDark: '#181B28', uiWhite: '#FFF5E7',
};
const OL = C.outline;

const art = (key: string, w: number, h: number, body: string): SvgArt => ({ key, w, h, body });

// ------------------------------------------------------------------ background

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function rooftopBackground(): SvgArt {
  const W = VIEW.w, H = VIEW.h, floor = COURT.floorY;
  const r = rng(7);
  let skyline = '';
  let x = -10;
  while (x < W + 10) {
    const w = 40 + Math.floor(r() * 70);
    const top = 300 + Math.floor(r() * 120);
    skyline += `<rect x="${x}" y="${top}" width="${w - 3}" height="${floor - top}" fill="${C.skyline}"/>`;
    if (r() < 0.35) skyline += `<rect x="${x + w * 0.25}" y="${top - 18}" width="${w * 0.3}" height="18" fill="${C.skyline}"/>`;
    for (let wy = top + 14; wy < 440; wy += 22) for (let wx = x + 8; wx < x + w - 14; wx += 16)
      if (r() < 0.12) skyline += `<rect x="${wx}" y="${wy}" width="6" height="8" fill="#6B7399"/>`;
    x += w;
  }
  // a second, nearer and slightly darker row
  let skyline2 = '';
  x = -30;
  while (x < W + 10) {
    const w = 70 + Math.floor(r() * 90);
    const top = 380 + Math.floor(r() * 50);
    skyline2 += `<rect x="${x}" y="${top}" width="${w - 4}" height="${floor - top}" fill="#4A5275"/>`;
    x += w;
  }
  // chain-link fence (low contrast)
  const fenceTop = 418, fenceBot = 470;
  let fence = `<g opacity="0.55">`;
  for (let fx = -20; fx < W + 40; fx += 14) {
    fence += `<line x1="${fx}" y1="${fenceTop}" x2="${fx + 52}" y2="${fenceBot}" stroke="#5F6589" stroke-width="1.4"/>`;
    fence += `<line x1="${fx + 52}" y1="${fenceTop}" x2="${fx}" y2="${fenceBot}" stroke="#5F6589" stroke-width="1.4"/>`;
  }
  fence += `</g>`;
  for (let fx = 40; fx < W; fx += 160) fence += `<rect x="${fx}" y="${fenceTop - 6}" width="7" height="${fenceBot - fenceTop + 6}" fill="#555B7E"/>`;
  fence += `<rect x="0" y="${fenceTop - 8}" width="${W}" height="6" fill="#555B7E"/>`;
  // low wall behind the court, plain, with two faded tags
  const wallTop = fenceBot, wallBot = floor + 6;
  const wall = `<rect x="0" y="${wallTop}" width="${W}" height="${wallBot - wallTop}" fill="#5B5E80"/>
    <rect x="0" y="${wallTop}" width="${W}" height="5" fill="#666A8C"/>
    ${[200, 520, 840, 1160].map((wx) => `<rect x="${wx}" y="${wallTop}" width="2" height="${wallBot - wallTop}" fill="#53567A"/>`).join('')}
    <g opacity="0.32" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="5">
      <path d="M262 ${wallTop + 54} l10 -30 l14 18 l12 -24 l12 24 l14 -18 l10 30 z" stroke="#E7B56A"/>
      <path d="M1010 ${wallTop + 20} l8 18 l20 2 l-15 13 l5 20 l-18 -11 l-18 11 l5 -20 l-15 -13 l20 -2 z" stroke="#D97AA8"/>
    </g>`;
  // void below the court: the drop off the roof, darker with distant blocks
  let below = `<rect x="0" y="${floor}" width="${W}" height="${H - floor}" fill="url(#voidg)"/>`;
  x = -20;
  while (x < W) {
    const w = 60 + Math.floor(r() * 100);
    const top = floor + 60 + Math.floor(r() * 60);
    below += `<rect x="${x}" y="${top}" width="${w - 6}" height="${H - top}" fill="#232843"/>`;
    for (let wy = top + 12; wy < H; wy += 20) for (let wx = x + 8; wx < x + w - 14; wx += 15)
      if (r() < 0.1) below += `<rect x="${wx}" y="${wy}" width="5" height="7" fill="#3B4366"/>`;
    x += w;
  }
  const clouds = [[160, 140, 1], [520, 96, 0.8], [930, 160, 1.1], [1170, 80, 0.7]].map(([cx, cy, s]) =>
    `<g transform="translate(${cx} ${cy}) scale(${s})" fill="#B48E9F" opacity="0.55"><ellipse cx="0" cy="0" rx="70" ry="16"/><ellipse cx="-22" cy="-10" rx="30" ry="16"/><ellipse cx="18" cy="-14" rx="34" ry="18"/></g>`).join('');
  const body = `<defs>
      <linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#6C6F98"/><stop offset="0.45" stop-color="#8F84A6"/><stop offset="0.78" stop-color="${C.sunset}"/><stop offset="1" stop-color="#E9B597"/>
      </linearGradient>
      <linearGradient id="voidg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#313858"/><stop offset="1" stop-color="${C.navy}"/></linearGradient>
    </defs>
    <rect width="${W}" height="${floor}" fill="url(#skyg)"/>
    <circle cx="760" cy="330" r="54" fill="#F2C3A0" opacity="0.7"/>
    ${clouds}${skyline}${skyline2}${fence}${wall}${below}`;
  return art('bg_rooftop', W, H, body);
}

// ------------------------------------------------------------------ court

export const TILE = { w: 96, h: 60, floorAt: 10, top: 20 };

function slab(w: number, h: number, top: number, topFill: string, faceFill: string, shade: string): string {
  const o = 1.75;
  return `<rect x="${o}" y="${o}" width="${w - 2 * o}" height="${h - 2 * o}" rx="4" fill="${faceFill}"/>
    <rect x="${o}" y="${o}" width="${w - 2 * o}" height="${top}" rx="4" fill="${topFill}"/>
    <rect x="${o + 2}" y="${h - 14}" width="${w - 2 * o - 4}" height="${12 - o}" fill="${shade}"/>
    <line x1="${o}" y1="${top + o}" x2="${w - o}" y2="${top + o}" stroke="${OL}" stroke-width="2.2"/>
    <line x1="${o + 5}" y1="${o + 3}" x2="${w - o - 5}" y2="${o + 3}" stroke="#FFF9EE" stroke-width="2" opacity="0.7"/>
    <rect x="${o}" y="${o}" width="${w - 2 * o}" height="${h - 2 * o}" rx="4" fill="none" stroke="${OL}" stroke-width="3.5"/>`;
}

export function tileArt(variant: number): SvgArt {
  const r = rng(100 + variant);
  let specks = '';
  for (let i = 0; i < 5; i++) specks += `<circle cx="${10 + r() * 76}" cy="${TILE.top + 8 + r() * 22}" r="${1 + r() * 1.4}" fill="#BFAF98"/>`;
  return art(`tile_${variant}`, TILE.w, TILE.h, slab(TILE.w, TILE.h, TILE.top, C.concreteTop, C.concrete, C.concreteShadow) + specks);
}

export function crackArt(stage: 1 | 2): SvgArt {
  const s = `stroke="${OL}" stroke-width="${stage === 1 ? 2.2 : 2.6}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const a = `<path d="M30 3 L36 12 L32 20 L40 30 L37 41" ${s}/><path d="M36 12 L48 15" ${s}/>`;
  const b = `<path d="M64 4 L58 14 L66 22 L60 34 L68 46 L64 56" ${s}/><path d="M58 14 L46 18 L40 30" ${s}/><path d="M60 34 L78 36 L86 30" ${s}/><path d="M20 22 L28 34 L22 48" ${s}/>
    <path d="M40 30 L60 34 L56 44 L42 42 Z" fill="#B9A991" stroke="${OL}" stroke-width="2"/>`;
  return art(`crack_${stage}`, TILE.w, TILE.h, stage === 1 ? a : a + b);
}

export function supportArt(): SvgArt {
  const w = TILE.w, h = 70;
  return art('tile_support', w, h, `
    <rect x="10" y="0" width="${w - 20}" height="10" rx="2" fill="${C.steel}" stroke="${OL}" stroke-width="3"/>
    <rect x="${w / 2 - 7}" y="6" width="14" height="${h - 8}" fill="${C.steel}" stroke="${OL}" stroke-width="3"/>
    <line x1="${w / 2 - 3}" y1="10" x2="${w / 2 - 3}" y2="${h - 4}" stroke="${C.steelHi}" stroke-width="3"/>
    <path d="M16 9 L${w / 2 - 6} 44" stroke="${C.steel}" stroke-width="7" stroke-linecap="round"/>
    <path d="M${w - 16} 9 L${w / 2 + 6} 44" stroke="${C.steel}" stroke-width="7" stroke-linecap="round"/>
    <path d="M16 9 L${w / 2 - 6} 44 M${w - 16} 9 L${w / 2 + 6} 44" stroke="${OL}" stroke-width="1.6" fill="none" opacity="0.6"/>`);
}

/** Permanent end platform with its concrete pillar (left version; mirrored for the right). */
export function endPlatformArt(side: 'left' | 'right'): SvgArt {
  const w = COURT.permanentWidth, h = VIEW.h - COURT.floorY + TILE.floorAt;
  const team = side === 'left' ? C.jetTeal : C.brickMag;
  const mark = side === 'left'
    ? `<path d="M${w / 2 - 34} 150 l10 -34 l16 20 l12 -28 l12 28 l16 -20 l10 34 z" fill="none" stroke="${team}" stroke-width="6" stroke-linejoin="round" opacity="0.85"/>`
    : `<path d="M${w / 2} 104 l10 22 l24 2 l-18 16 l6 24 l-22 -13 l-22 13 l6 -24 l-18 -16 l24 -2 z" fill="none" stroke="${team}" stroke-width="6" stroke-linejoin="round" opacity="0.85"/>`;
  const pillar = `<rect x="16" y="${TILE.h - 8}" width="${w - 32}" height="${h}" fill="#8A8094" stroke="${OL}" stroke-width="3.5"/>
    <rect x="22" y="${TILE.h - 2}" width="12" height="${h}" fill="#9A90A4"/>
    <rect x="${w - 36}" y="${TILE.h - 2}" width="12" height="${h}" fill="#776E82"/>
    <rect x="16" y="${TILE.h + 6}" width="${w - 32}" height="10" fill="#6E667A"/>${mark}`;
  const stripe = `<rect x="6" y="${TILE.top + 9}" width="${w - 12}" height="10" fill="${team}" opacity="0.9"/>`;
  return art(`end_${side}`, w, h, pillar + slab(w, TILE.h, TILE.top, '#E2D5C0', '#CDBEA7', C.concreteShadow) + stripe);
}

/** All court markings as one strip matching the tiles' top face; each tile shows its own slice. */
export function courtLinesArt(): SvgArt {
  const W = VIEW.w, h = TILE.top;
  const cy = h / 2 + 1;
  const st = `stroke="#FFF5E7" stroke-width="2.4" fill="none" opacity="0.85"`;
  const L = HOOPS.left.cx, R = HOOPS.right.cx;
  return art('court_lines', W, h, `
    <line x1="${W / 2}" y1="3" x2="${W / 2}" y2="${h - 2}" ${st}/>
    <ellipse cx="${W / 2}" cy="${cy}" rx="62" ry="6.2" ${st}/>
    <ellipse cx="${L}" cy="${cy}" rx="330" ry="7.5" ${st}/>
    <ellipse cx="${R}" cy="${cy}" rx="330" ry="7.5" ${st}/>
    <line x1="${L + 200}" y1="3" x2="${L + 200}" y2="${h - 2}" ${st}/>
    <line x1="${R - 200}" y1="3" x2="${R - 200}" y2="${h - 2}" ${st}/>
    <ellipse cx="${L + 200}" cy="${cy}" rx="46" ry="5.5" ${st}/>
    <ellipse cx="${R - 200}" cy="${cy}" rx="46" ry="5.5" ${st}/>`);
}

export function rescuePadArt(): SvgArt {
  const w = COURT.rescuePadWidth, h = 26;
  let stripes = '';
  for (let i = -2; i < w / 10 + 2; i++) stripes += `<path d="M${i * 14} 4 l10 0 l-8 10 l-10 0 z" fill="${C.uiDark}"/>`;
  return art('rescue_pad', w, h, `
    <defs><clipPath id="padc"><rect x="2" y="2" width="${w - 4}" height="12" rx="3"/></clipPath></defs>
    <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="4" fill="${C.steel}"/>
    <rect x="2" y="2" width="${w - 4}" height="12" rx="3" fill="${C.warn}"/>
    <g clip-path="url(#padc)">${stripes}</g>
    <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="4" fill="none" stroke="${OL}" stroke-width="3"/>`);
}

// ------------------------------------------------------------------ hoops

/** Pole, arm, backboard and the back half of the rim (drawn behind the ball). Left-hoop coordinates. */
export function hoopBackArt(side: 'left' | 'right'): SvgArt {
  const h = HOOPS.left;
  const W = 200, H = COURT.floorY + 4;
  const team = side === 'left' ? C.jetTeal : C.brickMag;
  const graffiti = side === 'left'
    ? `<path d="M64 272 l5 -18 l9 10 l7 -15 l7 15 l9 -10 l5 18 z" fill="none" stroke="${team}" stroke-width="4" stroke-linejoin="round"/>`
    : `<path d="M80 250 l5 11 l12 1 l-9 8 l3 12 l-11 -7 l-11 7 l3 -12 l-9 -8 l12 -1 z" fill="none" stroke="${team}" stroke-width="4" stroke-linejoin="round"/>`;
  const rimY = h.rimY, rx = (h.xFront - h.xBack) / 2, cx = h.cx;
  const body = `
    <rect x="22" y="${COURT.floorY - 14}" width="44" height="14" rx="2" fill="${C.steel}" stroke="${OL}" stroke-width="3"/>
    <rect x="34" y="196" width="18" height="${COURT.floorY - 204}" fill="${C.steel}" stroke="${OL}" stroke-width="3.5"/>
    <line x1="39" y1="200" x2="39" y2="${COURT.floorY - 12}" stroke="${C.steelHi}" stroke-width="4"/>
    <rect x="34" y="${COURT.floorY - 110}" width="18" height="40" fill="${team}" stroke="${OL}" stroke-width="3"/>
    <path d="M43 206 L60 220 L60 236 L43 224 Z" fill="${C.steel}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M54 196 L${h.xBack - 2} 210 L${h.xBack - 2} 350 L54 340 Z" fill="${C.uiWhite}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M60 204 L${h.xBack - 8} 216 L${h.xBack - 8} 230 L60 220 Z" fill="#E9DFD0"/>
    <path d="M66 ${rimY - 40} L${h.xBack - 10} ${rimY - 36} L${h.xBack - 10} ${rimY + 4} L66 ${rimY} Z" fill="none" stroke="#E8562A" stroke-width="3.2" stroke-linejoin="round"/>
    ${graffiti}
    <rect x="${h.xBack - 6}" y="${rimY - 4}" width="10" height="9" fill="#C9481F" stroke="${OL}" stroke-width="2.5"/>
    <path d="M${cx - rx} ${rimY} A ${rx} 7 0 0 1 ${cx + rx} ${rimY}" fill="none" stroke="${OL}" stroke-width="8"/>
    <path d="M${cx - rx} ${rimY} A ${rx} 7 0 0 1 ${cx + rx} ${rimY}" fill="none" stroke="#E8562A" stroke-width="4"/>`;
  const wrapped = side === 'left' ? body : `<g transform="translate(${W} 0) scale(-1 1)">${body}</g>`;
  return art(`hoop_back_${side}`, W, H, wrapped);
}

/** Front half of the rim (drawn over the ball). Pivot: rim centre. */
export function rimFrontArt(): SvgArt {
  const rx = (HOOPS.left.xFront - HOOPS.left.xBack) / 2;
  const w = rx * 2 + 12, h = 22;
  const cx = w / 2, cy = 6;
  return art('rim_front', w, h, `
    <path d="M${cx - rx} ${cy} A ${rx} 7 0 0 0 ${cx + rx} ${cy}" fill="none" stroke="${OL}" stroke-width="8" stroke-linecap="round"/>
    <path d="M${cx - rx} ${cy} A ${rx} 7 0 0 0 ${cx + rx} ${cy}" fill="none" stroke="#FF6A3A" stroke-width="4" stroke-linecap="round"/>`);
}

/** Net hanging under the rim. Pivot: top centre. */
export function netArt(): SvgArt {
  const rx = (HOOPS.left.xFront - HOOPS.left.xBack) / 2;
  const w = rx * 2 + 8, h = 50;
  const top = 4, bot = h - 4, tl = 4, tr = w - 4, bl = w / 2 - 16, br = w / 2 + 16;
  let lines = '';
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const xt = tl + (tr - tl) * t, xb = bl + (br - bl) * t;
    const xt2 = tl + (tr - tl) * Math.min(1, t + 1 / n), xb2 = bl + (br - bl) * Math.max(0, t - 1 / n);
    if (i < n) lines += `<line x1="${xt}" y1="${top}" x2="${xb2 + (xb - xb2) * 0}" y2="${bot}" />`;
    lines += `<line x1="${xt2}" y1="${top}" x2="${xb}" y2="${bot}" />`;
  }
  lines += `<line x1="${(tl + bl) / 2}" y1="${(top + bot) / 2}" x2="${(tr + br) / 2}" y2="${(top + bot) / 2}"/>`;
  return art('net', w, h, `<g stroke="${OL}" stroke-width="4" stroke-linecap="round" opacity="0.9">${lines}</g>
    <g stroke="${C.uiWhite}" stroke-width="2" stroke-linecap="round">${lines}</g>`);
}

// ------------------------------------------------------------------ ball + fx

export function ballArt(): SvgArt {
  const r = 14, s = 32, c = s / 2;
  return art('ball', s, s, `
    <circle cx="${c}" cy="${c}" r="${r}" fill="${C.ball}"/>
    <path d="M${c - r + 2} ${c + 4} A ${r} ${r} 0 0 0 ${c + r - 3} ${c + 6} A ${r * 1.2} ${r * 1.2} 0 0 1 ${c - r + 2} ${c + 4}" fill="${C.ballDk}"/>
    <circle cx="${c - 5}" cy="${c - 6}" r="3" fill="#FFB565"/>
    <g stroke="${OL}" stroke-width="2" fill="none">
      <line x1="${c}" y1="${c - r}" x2="${c}" y2="${c + r}"/><line x1="${c - r}" y1="${c}" x2="${c + r}" y2="${c}"/>
      <path d="M${c - 8} ${c - r + 2.5} Q ${c - 2} ${c} ${c - 8} ${c + r - 2.5}"/><path d="M${c + 8} ${c - r + 2.5} Q ${c + 2} ${c} ${c + 8} ${c + r - 2.5}"/>
    </g>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${OL}" stroke-width="3"/>`);
}

export function dustArt(): SvgArt {
  return art('dust', 60, 36, `<g fill="#EFE3CF" stroke="${OL}" stroke-width="2.5">
    <circle cx="16" cy="22" r="11"/><circle cx="31" cy="16" r="13"/><circle cx="46" cy="23" r="10"/></g>
    <g fill="#FFF8EC"><circle cx="13" cy="19" r="4"/><circle cx="28" cy="12" r="5"/></g>`);
}

export function burstArt(): SvgArt {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = i % 2 ? 16 : 34;
    pts.push(`${(40 + Math.cos(a) * r).toFixed(1)},${(40 + Math.sin(a) * r).toFixed(1)}`);
  }
  return art('burst', 80, 80, `<polygon points="${pts.join(' ')}" fill="${C.warn}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="40" cy="40" r="9" fill="#FFF5E7"/>`);
}

export function allSceneArt(): SvgArt[] {
  return [
    rooftopBackground(), tileArt(0), tileArt(1), tileArt(2), crackArt(1), crackArt(2), supportArt(),
    endPlatformArt('left'), endPlatformArt('right'), courtLinesArt(), rescuePadArt(),
    hoopBackArt('left'), hoopBackArt('right'), rimFrontArt(), netArt(), ballArt(), dustArt(), burstArt(),
  ];
}
