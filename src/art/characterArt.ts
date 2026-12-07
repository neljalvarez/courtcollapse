// Character art: JET and BRICK (V4 redesign).
//
// Construction guide (logical units, rig scale 1, standing):
//   sole -> hip 40, hip -> neck 34, head 58-62 tall above the neck
//   => about 132 tall plus hair, head = 44% of the height.
//   Big hands (12), oversized sneakers (34-37 long), short articulated legs.
//
// Every part is drawn facing RIGHT in a 3/4 view, pointing DOWN from the joint
// it rotates around (the torso points UP from the hip). Joints are hidden by
// overlap: shorts hems cover the knees, the torso's deltoid caps cover the
// shoulders, wristbands cover the wrists, the collar covers the neck.
//
// One light: from the upper front. Three tones per material (shadow / base /
// highlight), one outline colour and weight for every silhouette, a thinner
// inner line for details.

import type { SvgArt } from './svgArt';

export type CharId = 'jet' | 'brick';
export type Expr = 'neutral' | 'confident' | 'focused' | 'straining' | 'surprised' | 'frustrated' | 'celebrating' | 'defeated' | 'blink';
export const EXPRESSIONS: Expr[] = ['neutral', 'confident', 'focused', 'straining', 'surprised', 'frustrated', 'celebrating', 'defeated', 'blink'];
export type HandKind = 'fist' | 'open' | 'cup';

export const OL = '#20212B';
const OW = 2.6;      // silhouette outline
const IW = 1.6;      // inner detail line

interface Pal {
  skin: string; skinSh: string; skinHi: string;
  hair: string; hairHi: string; hairTip: string; hairTipSh: string;
  jersey: string; jerseySh: string; jerseyHi: string; trim: string; emblem: string;
  shorts: string; shortsSh: string; shortsHi: string; stripe: string;
  sock: string; sockStripe: string;
  shoe: string; shoeSh: string; shoeHi: string; shoeAccent: string; toe: string; sole: string; soleSh: string;
  band: string; bandSh: string;
  mouth: string; tongue: string; eye: string; iris: string;
}

export const PALETTES: Record<CharId, Pal> = {
  jet: {
    skin: '#C98A56', skinSh: '#A06538', skinHi: '#E3A877',
    hair: '#26243A', hairHi: '#45426A', hairTip: '#26243A', hairTipSh: '#26243A',
    jersey: '#17B5B4', jerseySh: '#0E8889', jerseyHi: '#5ED6CF', trim: '#FF8035', emblem: '#FFC647',
    shorts: '#2E3243', shortsSh: '#20232F', shortsHi: '#454A61', stripe: '#17B5B4',
    sock: '#F4E9D8', sockStripe: '#FF8035',
    shoe: '#FF8035', shoeSh: '#D45E1D', shoeHi: '#FFA766', shoeAccent: '#F4E9D8', toe: '#F4E9D8', sole: '#F4E9D8', soleSh: '#D6C7AE',
    band: '#FF8035', bandSh: '#CF5A18',
    mouth: '#5A1E24', tongue: '#E46A6A', eye: '#FFFDF7', iris: '#2B2233',
  },
  brick: {
    skin: '#8E593A', skinSh: '#6A3E25', skinHi: '#AE7650',
    hair: '#2C2231', hairHi: '#4A3A4F', hairTip: '#F3CF5A', hairTipSh: '#CFA233',
    jersey: '#DA347E', jerseySh: '#A9205E', jerseyHi: '#F06BA6', trim: '#C5E43C', emblem: '#C5E43C',
    shorts: '#DA347E', shortsSh: '#A9205E', shortsHi: '#F06BA6', stripe: '#C5E43C',
    sock: '#F4E9D8', sockStripe: '#DA347E',
    shoe: '#C5E43C', shoeSh: '#97B323', shoeHi: '#DDF27A', shoeAccent: '#2E3243', toe: '#F4E9D8', sole: '#F4E9D8', soleSh: '#D6C7AE',
    band: '#C5E43C', bandSh: '#97B323',
    mouth: '#4A1A22', tongue: '#E46A6A', eye: '#FFFDF7', iris: '#2A1F24',
  },
};

/** Rig lengths shared by both characters: identical reach and hitboxes. */
export const BODY = {
  thigh: 16, shin: 15, ankleToSole: 9, torso: 34, shoulderDown: 7,
  upperArm: 18, forearm: 16, hand: 7,
  hip: 40,
  /** neck pivot sits this far below the top of the torso (collar overlap) */
  neckDrop: 2,
};

export interface PartDef { key: string; pivotX: number; pivotY: number; w: number; h: number; }

interface Built { arts: SvgArt[]; parts: Record<string, PartDef>; }

const st = (w = OW) => `stroke="${OL}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

/** Draw a closed shape three times: base fill, clipped shading, outline on top. */
function shape(id: string, d: string, base: string, shading: string): string {
  return `<clipPath id="${id}"><path d="${d}"/></clipPath>
    <path d="${d}" fill="${base}"/>
    <g clip-path="url(#${id})">${shading}</g>
    <path d="${d}" fill="none" ${st()}/>`;
}

// ------------------------------------------------------------------ parts

export function characterParts(id: CharId): Built {
  const P = PALETTES[id];
  const big = id === 'brick';
  const arts: SvgArt[] = [];
  const parts: Record<string, PartDef> = {};
  let n = 0;
  const uid = () => `${id}${n++}`;
  const add = (name: string, w: number, h: number, px: number, py: number, body: string) => {
    const key = `${id}4_${name}`;
    arts.push({ key, w, h, body });
    parts[name] = { key, pivotX: px, pivotY: py, w, h };
  };

  // ---------------- thigh: a baggy basketball-shorts leg, hip at the pivot, hem just past the knee
  {
    const w = big ? 30 : 27, h = 32, cx = w / 2, py = 7;
    const hw = big ? 11.5 : 10;   // half width at the hip
    const bw = big ? 12.5 : 11;   // half width at the hem (flares)
    const hemY = py + BODY.thigh + 4;
    const d = `M${cx - hw} ${py - 5} L${cx + hw} ${py - 5} L${cx + bw} ${hemY - 2} Q${cx + bw} ${hemY + 2} ${cx + bw - 3} ${hemY + 1.5} Q${cx} ${hemY - 1} ${cx - bw + 3} ${hemY + 1.5} Q${cx - bw} ${hemY + 2} ${cx - bw} ${hemY - 2} Z`;
    add('thigh', w, h, cx, py, shape(uid(), d, P.shorts, `
      <path d="M${cx - bw - 2} ${py - 6} L${cx - hw + 6} ${py - 6} L${cx - bw + 6} ${hemY + 4} L${cx - bw - 2} ${hemY + 4} Z" fill="${P.shortsSh}"/>
      <path d="M${cx + hw - 3} ${py - 6} L${cx + hw + 2} ${py - 6} L${cx + bw + 2} ${hemY} L${cx + bw - 2} ${hemY}Z" fill="${P.shortsHi}"/>
      <path d="M${cx + 2} ${py - 6} L${cx + 6} ${py - 6} L${cx + 7} ${hemY + 4} L${cx + 3} ${hemY + 4} Z" fill="${P.stripe}"/>
      <path d="M${cx - bw} ${hemY - 3.5} Q${cx} ${hemY - 6} ${cx + bw} ${hemY - 3.5}" fill="none" stroke="${P.shortsSh}" stroke-width="2.2"/>`));
  }

  // ---------------- shin: calf curves out at the back, sock at the ankle
  {
    const w = big ? 20 : 18, h = 27, cx = w / 2, py = 3;
    const r = big ? 6.8 : 6;
    const a = py + BODY.shin;
    const d = `M${cx - r} ${py - 2} Q${cx - r - 2.6} ${py + 6} ${cx - r + 0.5} ${a - 3} L${cx - r + 1} ${a + 4} L${cx + r - 0.5} ${a + 4} L${cx + r - 0.5} ${a - 4} Q${cx + r + 0.6} ${py + 5} ${cx + r} ${py - 2} Z`;
    add('shin', w, h, cx, py, shape(uid(), d, P.skin, `
      <path d="M0 0 L${cx - r + 3.5} 0 Q${cx - r + 1} ${py + 8} ${cx - r + 3} ${a + 6} L0 ${a + 6}Z" fill="${P.skinSh}"/>
      <path d="M${cx + r - 2.6} ${py} Q${cx + r - 0.5} ${py + 6} ${cx + r - 2} ${a - 6}" fill="none" stroke="${P.skinHi}" stroke-width="1.8" stroke-linecap="round"/>
      <rect x="0" y="${a - 5}" width="${w}" height="12" fill="${P.sock}"/>
      <rect x="0" y="${a - 3.2}" width="${w}" height="2.2" fill="${P.sockStripe}"/>
      <rect x="0" y="${a - 5}" width="${cx - r + 3.5}" height="12" fill="#000" opacity="0.12"/>`));
  }

  // ---------------- shoe: chunky sneaker, ankle at the pivot, toe toward +x
  {
    const w = big ? 40 : 37, h = 24, ax = 12, ay = 5;
    const L = big ? 37 : 34;       // heel to toe
    const top = big ? -0.5 : 1.5;  // BRICK wears high-tops
    const sole = ay + 12.5;
    const x0 = ax - 10, x1 = x0 + L;
    const upper = `M${x0 + 1} ${sole} L${x0} ${ay + 3} Q${x0} ${top} ${ax - 1} ${top} L${ax + 7} ${top + 1} Q${ax + 9} ${ay + 3} ${ax + 13} ${ay + 3.5} Q${x1 - 3} ${ay + 4} ${x1} ${sole - 3} L${x1} ${sole} Z`;
    const toe = `M${ax + 16} ${sole} Q${ax + 16} ${ay + 5.5} ${ax + 21} ${ay + 4.5} Q${x1 - 2} ${ay + 5.5} ${x1} ${sole - 3} L${x1} ${sole}Z`;
    const accent = big
      ? `<path d="M${ax - 4} ${ay + 7} L${ax + 2} ${ay + 3} L${ax + 4} ${ay + 8} L${ax + 11} ${ay + 4}" fill="none" stroke="${P.shoeAccent}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`
      : `<path d="M${ax - 5} ${ay + 9} Q${ax + 4} ${ay + 8} ${ax + 12} ${ay + 5}" fill="none" stroke="${P.shoeAccent}" stroke-width="2.8" stroke-linecap="round"/>`;
    const solePath = `M${x0 - 0.5} ${sole - 0.5} L${x1 + 0.5} ${sole - 0.5} Q${x1 + 1.5} ${sole + 5.5} ${x1 - 3} ${sole + 5.5} L${x0 + 2} ${sole + 5.5} Q${x0 - 1.5} ${sole + 5.5} ${x0 - 0.5} ${sole - 0.5} Z`;
    const u1 = uid(), u2 = uid();
    add('shoe', w, h, ax, ay, `
      ${shape(u1, upper, P.shoe, `
        <path d="M0 0 L${ax - 2} 0 L${ax - 4} ${sole + 2} L0 ${sole + 2}Z" fill="${P.shoeSh}"/>
        <path d="M${ax + 3} ${ay + 1} Q${ax + 12} ${ay + 1.5} ${x1 - 4} ${ay + 5}" fill="none" stroke="${P.shoeHi}" stroke-width="2"/>
        <path d="${toe}" fill="${P.toe}"/>
        ${accent}
        <path d="M${ax + 1} ${top + 2.5} l4 1.2 M${ax + 1.5} ${top + 5.5} l4 1.2" stroke="${OL}" stroke-width="1.3" stroke-linecap="round"/>`)}
      <path d="${toe}" fill="none" stroke="${OL}" stroke-width="${IW}"/>
      ${shape(u2, solePath, P.sole, `<rect x="0" y="${sole + 2.6}" width="${w}" height="4" fill="${P.soleSh}"/>`)}`);
  }

  // ---------------- torso: jersey + waistband, hip at the pivot (bottom centre), neck at the top
  {
    const w = big ? 56 : 46, h = 54;
    const px = w / 2, py = 44;
    const neckY = py - BODY.torso;
    const sh = big ? 21 : 15.5;    // half shoulder width
    const ws = big ? 15.5 : 12;    // half waist width
    const shY = neckY + 4;
    // jersey body (tank top), slightly forward-facing 3/4: chest bulges toward +x
    const body = `M${px - ws} ${py + 2} L${px - ws - 1} ${shY + 12} Q${px - sh + 1} ${shY + 2} ${px - sh + 5} ${shY - 1} L${px - 6} ${neckY - 1} Q${px + 1} ${neckY + 6} ${px + 8} ${neckY} L${px + sh - 4} ${shY - 1} Q${px + sh + 1} ${shY + 3} ${px + sh - 1} ${shY + 12} Q${px + ws + 4} ${shY + 20} ${px + ws} ${py + 2} Z`;
    const waist = `M${px - ws - 1.5} ${py - 3} L${px + ws + 1.5} ${py - 3} L${px + ws + 2} ${py + 7} Q${px} ${py + 9} ${px - ws - 2} ${py + 7} Z`;
    // deltoid caps (skin) peeking out of the armholes
    const capR = big ? 7.5 : 6.2;
    const capB = `<circle cx="${px - sh + 3}" cy="${shY + 4}" r="${capR}" fill="${P.skinSh}" ${st()}/>`;
    const emblem = big
      ? `<path transform="translate(${px + 5} ${neckY + 17}) scale(1.05)" d="M0 -8.5 L2.5 -2.7 L8.6 -2.6 L3.9 1.4 L5.5 7.5 L0 4.1 L-5.5 7.5 L-3.9 1.4 L-8.6 -2.6 L-2.5 -2.7 Z" fill="${P.emblem}" stroke="${OL}" stroke-width="1.6" stroke-linejoin="round"/>`
      : `<path transform="translate(${px + 4} ${neckY + 16})" d="M-7 4 L-8 -5 L-3.5 -1 L0 -7 L3.5 -1 L8 -5 L7 4 Z" fill="${P.emblem}" stroke="${OL}" stroke-width="1.5" stroke-linejoin="round"/>`;
    const u1 = uid(), u2 = uid();
    add('torso', w, h, px, py, `
      ${capB}
      ${shape(u1, body, P.jersey, `
        <path d="M0 0 L${px - ws + 5} 0 L${px - ws + 3} ${py + 4} L0 ${py + 4}Z" fill="${P.jerseySh}"/>
        <path d="M${px + sh - 7} ${shY + 1} Q${px + sh} ${shY + 8} ${px + ws + 1} ${py - 6}" fill="none" stroke="${P.jerseyHi}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M${px - 6} ${neckY - 1} Q${px + 1} ${neckY + 6} ${px + 8} ${neckY}" fill="none" stroke="${P.trim}" stroke-width="5"/>
        <path d="M${px - sh + 5} ${shY - 1} Q${px - sh + 1} ${shY + 2} ${px - ws - 1} ${shY + 12}" fill="none" stroke="${P.trim}" stroke-width="4"/>
        <path d="M${px + sh - 4} ${shY - 1} Q${px + sh + 1} ${shY + 3} ${px + sh - 1} ${shY + 12}" fill="none" stroke="${P.trim}" stroke-width="4"/>
        ${emblem}`)}
      ${shape(u2, waist, P.shorts, `
        <rect x="0" y="${py - 4}" width="${px - ws + 5}" height="14" fill="${P.shortsSh}"/>
        <rect x="0" y="${py - 1.2}" width="${w}" height="2.2" fill="${P.stripe}"/>`)}`);
  }

  // ---------------- upper arm: shoulder at the pivot
  {
    const w = big ? 20 : 17, h = 28, cx = w / 2, py = 4;
    const r0 = big ? 7.2 : 6, r1 = big ? 5.8 : 4.9;
    const e = py + BODY.upperArm;
    const d = `M${cx - r0} ${py} Q${cx - r0} ${py - r0} ${cx} ${py - r0} Q${cx + r0 + 1.5} ${py - r0} ${cx + r0 + 1} ${py + 6} Q${cx + r1 + 1} ${e - 3} ${cx + r1} ${e} Q${cx + r1} ${e + r1} ${cx} ${e + r1} Q${cx - r1} ${e + r1} ${cx - r1} ${e} Z`;
    const band = big ? `<rect x="0" y="${py + 2}" width="${w}" height="4.5" fill="${P.band}"/><rect x="0" y="${py + 2}" width="${cx - 2}" height="4.5" fill="${P.bandSh}"/>` : '';
    add('upperArm', w, h, cx, py, shape(uid(), d, P.skin, `
      <path d="M0 0 L${cx - 2} 0 Q${cx - 3.5} ${py + 9} ${cx - 1} ${e + 8} L0 ${e + 8}Z" fill="${P.skinSh}"/>
      <path d="M${cx + r0 - 1.5} ${py - 1} Q${cx + r0} ${py + 6} ${cx + r1 - 1} ${e - 3}" fill="none" stroke="${P.skinHi}" stroke-width="1.8" stroke-linecap="round"/>
      ${band}`));
  }

  // ---------------- forearm: elbow at the pivot, wristband at the far end
  {
    const w = big ? 18 : 16, h = 25, cx = w / 2, py = 4;
    const r0 = big ? 5.8 : 4.9, r1 = big ? 5.2 : 4.4;
    const e = py + BODY.forearm;
    const d = `M${cx - r0} ${py} Q${cx - r0} ${py - r0} ${cx} ${py - r0} Q${cx + r0} ${py - r0} ${cx + r0 + 0.5} ${py + 3} Q${cx + r1 + 1.2} ${e - 5} ${cx + r1} ${e} L${cx - r1} ${e} Q${cx - r1 - 0.8} ${py + 6} ${cx - r0} ${py} Z`;
    const u = uid();
    add('forearm', w, h, cx, py, `${shape(u, d, P.skin, `
      <path d="M0 0 L${cx - 1.5} 0 Q${cx - 2.5} ${py + 8} ${cx - 1} ${e + 3} L0 ${e + 3}Z" fill="${P.skinSh}"/>`)}
      <rect x="${cx - r1 - 1.3}" y="${e - 5.5}" width="${2 * r1 + 2.6}" height="7" rx="2.4" fill="${P.band}" ${st(IW + 0.4)}/>
      <rect x="${cx - r1}" y="${e - 4.4}" width="${r1 - 0.6}" height="4.8" rx="1.4" fill="${P.bandSh}"/>`);
  }

  // ---------------- hands: wrist at the pivot, three shapes, slightly oversized
  {
    const s = big ? 1.12 : 1;
    const w = 22, h = 24, cx = 11, py = 4;
    const T = (body: string) => `<g transform="translate(${cx} ${py}) scale(${s}) translate(${-cx} ${-py})">${body}</g>`;
    // closed fist: a rounded block, thumb wrapping the front
    const fist = `M${cx - 6} ${py + 1} Q${cx - 7.5} ${py + 8} ${cx - 5} ${py + 12.5} Q${cx} ${py + 15.5} ${cx + 5.5} ${py + 12} Q${cx + 7.5} ${py + 7} ${cx + 5.5} ${py + 1} Z`;
    const u1 = uid();
    add('hand_fist', w, h, cx, py, T(`${shape(u1, fist, P.skin, `
      <path d="M0 0 L${cx - 2} 0 L${cx - 3} ${h} L0 ${h}Z" fill="${P.skinSh}"/>`)}
      <path d="M${cx + 5.5} ${py + 4} Q${cx + 1} ${py + 5} ${cx + 1} ${py + 9}" fill="none" stroke="${OL}" stroke-width="${IW}" stroke-linecap="round"/>
      <path d="M${cx - 4} ${py + 9.5} l5 0.5 M${cx - 4.2} ${py + 6.5} l3.5 0.4" stroke="${P.skinSh}" stroke-width="1.4" stroke-linecap="round"/>`));
    // open hand: palm + four fingers fanned, thumb out front (blocks, celebrations)
    const u2 = uid();
    const finger = (a: number, len: number) => {
      const dx = Math.sin(a), dy = Math.cos(a);
      const bx = cx + dx * 4.5, by = py + 7 + dy * 4.5;
      return `<line x1="${bx}" y1="${by}" x2="${bx + dx * len}" y2="${by + dy * len}" stroke="${OL}" stroke-width="5.6" stroke-linecap="round"/>
        <line x1="${bx}" y1="${by}" x2="${bx + dx * len}" y2="${by + dy * len}" stroke="${P.skin}" stroke-width="2.8" stroke-linecap="round"/>`;
    };
    add('hand_open', w, h, cx, py, T(`
      ${finger(-0.42, 7.5)}${finger(-0.12, 8.5)}${finger(0.18, 8.2)}${finger(0.46, 7)}
      ${shape(u2, `M${cx - 5.5} ${py} Q${cx - 6.8} ${py + 6} ${cx - 4} ${py + 10} Q${cx} ${py + 12} ${cx + 4.5} ${py + 9.5} Q${cx + 6.5} ${py + 5} ${cx + 5} ${py} Z`, P.skin, `
        <path d="M0 0 L${cx - 2} 0 L${cx - 3} ${h} L0 ${h}Z" fill="${P.skinSh}"/>`)}
      <path d="M${cx + 4.5} ${py + 3} Q${cx + 10} ${py + 3} ${cx + 10.5} ${py - 1}" fill="none" stroke="${OL}" stroke-width="5.4" stroke-linecap="round"/>
      <path d="M${cx + 4.5} ${py + 3} Q${cx + 10} ${py + 3} ${cx + 10.5} ${py - 1}" fill="none" stroke="${P.skin}" stroke-width="2.6" stroke-linecap="round"/>`));
    // cupped hand: fingers curled forward around a ball
    const u3 = uid();
    add('hand_cup', w, h, cx, py, T(`${shape(u3, `M${cx - 5.5} ${py} Q${cx - 7.5} ${py + 8} ${cx - 3} ${py + 13} Q${cx + 3} ${py + 16} ${cx + 8} ${py + 11} Q${cx + 9} ${py + 8} ${cx + 6.5} ${py + 7.5} Q${cx + 4} ${py + 9} ${cx + 3.5} ${py + 6} L${cx + 5} ${py} Z`, P.skin, `
        <path d="M0 0 L${cx - 2} 0 L${cx - 3} ${h} L0 ${h}Z" fill="${P.skinSh}"/>`)}
      <path d="M${cx - 2} ${py + 11.5} Q${cx + 2} ${py + 13} ${cx + 5} ${py + 10.5}" fill="none" stroke="${P.skinSh}" stroke-width="1.4" stroke-linecap="round"/>`));
  }

  // ---------------- head (skull, ear, hair) + face overlays, neck at the pivot
  head(id, P, add, uid);
  // ---------------- secondary-motion pieces
  if (!big) {
    // headband tails, knotted at the back of the head; they swing
    const w = 26, h = 22, px = 22, py = 5;
    const u = uid();
    add('tail', w, h, px, py, `${shape(u, `M${px} ${py - 2.5} Q${px - 9} ${py - 3} ${px - 19} ${py + 3} Q${px - 21} ${py + 7} ${px - 17} ${py + 7.5} Q${px - 9} ${py + 3} ${px} ${py + 2.5} Z`, P.band, `<path d="M0 ${py + 2} L${w} ${py + 2} L${w} ${h} L0 ${h}Z" fill="${P.bandSh}"/>`)}
      ${shape(uid(), `M${px - 1} ${py} Q${px - 7} ${py + 3} ${px - 13} ${py + 12} Q${px - 14} ${py + 16} ${px - 10} ${py + 15} Q${px - 5} ${py + 7} ${px + 1} ${py + 3} Z`, P.band, `<path d="M0 ${py + 8} L${w} ${py + 8} L${w} ${h} L0 ${h}Z" fill="${P.bandSh}"/>`)}
      <circle cx="${px}" cy="${py}" r="3.6" fill="${P.band}" ${st(IW + 0.6)}/>`);
  } else {
    // the blonde-tipped curls on top: a separate piece so they bounce.
    // Coordinates are head coordinates; the piece hangs from head point (32, 36).
    const w = 72, h = 68, px = 32, py = 54, oy = py - 36;
    const rows: [number, number, number, number][][] = [
      [[24, -3, 8.5, 0.85], [35, -7, 9.5, 0.85], [47, -4, 9, 0.85], [56, 4, 7.5, 0.8]],
      [[15, 7, 8.5, 0.75], [27, 4, 9.5, 0.75], [39, 3, 9.5, 0.75], [51, 9, 8.5, 0.72], [60, 15, 6.5, 0.65]],
      [[11, 19, 7.5, 0.45], [22, 15, 8, 0.5], [34, 14, 8, 0.5], [46, 17, 7.5, 0.45], [56, 22, 6.2, 0.4]],
    ];
    let body = '';
    for (const row of rows) for (const [x, y, r, tip] of row) {
      const cx = x, cy = y + oy, id = uid();
      body += `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.hair}"/>
        <g clip-path="url(#${id})">
          <circle cx="${cx + r * 0.2}" cy="${cy - r * (1.05 - tip)}" r="${r * 0.95}" fill="${P.hairTipSh}"/>
          <circle cx="${cx + r * 0.28}" cy="${cy - r * (1.2 - tip)}" r="${r * 0.82}" fill="${P.hairTip}"/>
          <path d="M${cx - r * 0.15} ${cy - r * 0.62} Q${cx + r * 0.3} ${cy - r * 0.78} ${cx + r * 0.6} ${cy - r * 0.4}" fill="none" stroke="#FFF2BF" stroke-width="1.7" stroke-linecap="round"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" ${st()}/>`;
    }
    add('curls', w, h, px, py, body);
  }
  return { arts, parts };
}

// ------------------------------------------------------------------ heads & faces

type Adder = (name: string, w: number, h: number, px: number, py: number, body: string) => void;

interface FaceGeo { ne: [number, number]; fe: [number, number]; mouth: [number, number]; nose: [number, number]; s: number; }

function head(id: CharId, P: Pal, add: Adder, uid: () => string): void {
  const big = id === 'brick';
  const w = 72, h = 88;
  const px = 32, py = 82;   // neck pivot (art is drawn 10 lower than the coordinates below)
  const Y = 10;
  // skull + jaw in 3/4 view looking right. JET: lean, pointed chin; BRICK: broad, square jaw.
  const skull = big
    ? `M10 40 C8 20 20 10 37 10 C53 10 63 20 63 35 C63 41 62 44 61 47 C62 55 59 62 52 66 C45 70 34 70 26 67 C17 63 11 54 10 40 Z`
    : `M12 40 C10 21 22 11 37 11 C51 11 60 21 60 35 C60 40 59 43 58 46 C58 54 55 60 49 64 C43 68 34 68 27 64 C19 60 13 52 12 40 Z`;
  // the neck is part of the head piece; the collar covers its base
  const neck = big ? `M24 60 L44 62 L43 ${py - Y + 2} L26 ${py - Y + 2} Z` : `M26 58 L42 60 L41 ${py - Y + 2} L28 ${py - Y + 2} Z`;
  const ear = big ? [21, 45] : [22, 44];
  const u = uid();
  let hairBack = '', hairFront = '';
  if (!big) {
    // JET: dark spiky hair swept back, orange headband across the forehead
    hairBack = `<path d="M15 47 C7 42 4 32 7 23 L-1 17 L10 15 L4 3 L18 9 L19 -5 L31 5 L38 -7 L44 6 L56 -1 L54 10 Q62 14 62.5 27 L47 24 C40 25 30 27 22 30 C17 34 15 40 16.5 47 Z" fill="${P.hair}" ${st()}/>
      <path d="M8 20 L3 17 M13 12 L8 6 M23 6 L21 0 M36 4 L38 -2 M48 7 L53 3" stroke="${P.hairHi}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M12 26 Q20 16 34 13 Q48 12 56 16" fill="none" stroke="${P.hairHi}" stroke-width="2" stroke-linecap="round"/>`;
    hairFront = `
      <path d="M13 30 Q36 21 61 27 L61.5 34 Q36 28 13.5 37.5 Z" fill="${P.band}" ${st(OW - 0.4)}/>
      <path d="M14 34.5 Q36 26 61.5 31.5" fill="none" stroke="${P.bandSh}" stroke-width="2"/>
      <path d="M40 26 Q47 13 57 15 Q51 19 50 26 Z" fill="${P.hair}" ${st(OW - 0.4)}/>
      <path d="M46 22 Q50 17 54 16.5" fill="none" stroke="${P.hairHi}" stroke-width="1.6" stroke-linecap="round"/>`;
  } else {
    // BRICK: dark curly base hugging the skull (the blonde curls are the separate 'curls' piece)
    hairBack = `<path d="M9 42 C4 30 8 16 20 11 C30 6 48 6 58 13 C64 18 65 26 63 31 C55 25 42 24 30 26 C22 28 17 34 16 46 Z" fill="${P.hair}" ${st()}/>
      <path d="M14 30 q3 -4 6 0 M22 20 q3 -4 6 0 M34 15 q3 -4 6 0 M47 16 q3 -4 6 0" fill="none" stroke="${P.hairHi}" stroke-width="2" stroke-linecap="round"/>`;
    hairFront = `<path d="M16 44 L16 52 Q14 47 13 44 Z" fill="${P.hair}"/>`;
  }
  add('head', w, h, px, py, `<g transform="translate(0 ${Y})">
    ${shape(uid(), neck, P.skin, `<rect x="0" y="0" width="${w}" height="${h}" fill="${P.skinSh}"/>`)}
    ${hairBack}
    ${shape(u, skull, P.skin, `
      <path d="M0 0 L22 0 C14 20 15 48 30 72 L0 72Z" fill="${P.skinSh}"/>
      <path d="M${big ? 52 : 50} 14 C${big ? 60 : 57} 20 ${big ? 62 : 59} 28 ${big ? 61 : 58} 36" fill="none" stroke="${P.skinHi}" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="${big ? 54 : 51}" cy="${big ? 55 : 53}" rx="5" ry="3" fill="#E8766B" opacity="0.28"/>`)}
    <path d="M${ear[0]} ${ear[1]} q-6 -6 -8 1 q-1 6 5 8 q3 1 4 -2" fill="${P.skin}" ${st(OW - 0.4)}/>
    <path d="M${ear[0] - 3} ${ear[1] + 0.5} q-2 2 0 4" fill="none" stroke="${P.skinSh}" stroke-width="1.6" stroke-linecap="round"/>
    ${hairFront}</g>`);

  const g: FaceGeo = big
    ? { ne: [44, 41], fe: [56.5, 40], mouth: [49, 56.5], nose: [61, 47.5], s: 1.12 }
    : { ne: [42.5, 40.5], fe: [54, 39.5], mouth: [47, 54.5], nose: [58.5, 46.5], s: 1.1 };
  for (const e of ['neutral', 'confident', 'focused', 'straining', 'surprised', 'frustrated', 'celebrating', 'defeated', 'blink'] as Expr[]) {
    add(`face_${e}`, w, h, px, py, `<g transform="translate(0 ${Y})">${face(e, g, P, big)}</g>`);
  }
}

/** Eyes, brows, nose and mouth for one expression. */
function face(e: Expr, g: FaceGeo, P: Pal, big: boolean): string {
  const [nx, ny] = g.ne, [fx, fy] = g.fe, [mx, my] = g.mouth;
  const brow = big ? 4 : 3.4;
  const line = (d: string, w = 2.2) => `<path d="${d}" fill="none" stroke="${OL}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // an open eye: white, iris, catchlight, heavy upper lid; lidTop/lidBot close it partway
  const eye = (cx: number, cy: number, rx: number, ry: number, look: number, lidTop = 0, lidBot = 0, pupil = 1) => {
    const id = `e${Math.round(cx * 10)}${Math.round(cy * 10)}${lidTop}${lidBot}${pupil}${e}`;
    const top = cy - ry + lidTop * 2 * ry, bot = cy + ry - lidBot * 2 * ry;
    return `<clipPath id="${id}"><rect x="${cx - rx - 2}" y="${top}" width="${2 * rx + 4}" height="${Math.max(0.5, bot - top)}"/></clipPath>
      <g clip-path="url(#${id})">
        <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${P.eye}"/>
        <ellipse cx="${cx + look}" cy="${cy + 0.4}" rx="${rx * 0.62 * pupil}" ry="${ry * 0.66 * pupil}" fill="${P.iris}"/>
        <circle cx="${cx + look + rx * 0.22}" cy="${cy - ry * 0.25}" r="${Math.max(0.7, rx * 0.2)}" fill="#fff"/>
      </g>
      ${line(`M${cx - rx - 0.6} ${top + (lidTop ? 0 : ry * 0.45)} Q${cx} ${top - (lidTop ? 0.6 : 1.6)} ${cx + rx + 0.6} ${top + (lidTop ? 0.2 : ry * 0.35)}`, 2.6)}
      ${lidBot ? line(`M${cx - rx + 0.5} ${bot} Q${cx} ${bot + 0.8} ${cx + rx - 0.5} ${bot}`, 1.4) : ''}`;
  };
  const both = (lidTop = 0, lidBot = 0, look = 1.2, pupil = 1, ry = 5.4) =>
    eye(nx, ny, 4.6 * g.s, ry * g.s, look, lidTop, lidBot, pupil) + eye(fx, fy, 2.9 * g.s, (ry - 0.4) * g.s, look * 0.8, lidTop, lidBot, pupil);
  const browPair = (nIn: number, nOut: number, fIn: number, fOut: number) =>
    line(`M${nx - 5} ${ny - 8 + nOut} Q${nx} ${ny - 10.5 + (nIn + nOut) / 2} ${nx + 4.5} ${ny - 8.5 + nIn}`, brow) +
    line(`M${fx - 2.5} ${fy - 8.5 + fIn} Q${fx + 0.5} ${fy - 10 + (fIn + fOut) / 2} ${fx + 3.2} ${fy - 8.2 + fOut}`, brow - 0.6);
  const nose = line(`M${g.nose[0] - 1.5} ${g.nose[1] - 3} Q${g.nose[0] + 1} ${g.nose[1] + 0.5} ${g.nose[0] - 2.2} ${g.nose[1] + 1.5}`, 1.8);
  const closed = (cx: number, cy: number, rx: number, up: boolean) =>
    line(up ? `M${cx - rx} ${cy + 1} Q${cx} ${cy - 3.5} ${cx + rx} ${cy + 1}` : `M${cx - rx} ${cy} Q${cx} ${cy + 2.5} ${cx + rx} ${cy}`, 2.6);
  const squeeze = (cx: number, cy: number, rx: number) => line(`M${cx - rx} ${cy - 2.5} L${cx + rx * 0.6} ${cy} L${cx - rx} ${cy + 2.5}`, 2.4);
  const open = (d: string, teeth = '', tongue = '') => `<path d="${d}" fill="${P.mouth}" ${st(2.2)}/>${teeth}${tongue}<path d="${d}" fill="none" ${st(2.2)}/>`;

  let eyes = '', brows = '', mouth = '', extra = '';
  switch (e) {
    case 'neutral':
      eyes = both(); brows = browPair(0, 0, 0, 0);
      mouth = line(`M${mx - 5} ${my} Q${mx} ${my + 2} ${mx + 4} ${my - 0.5}`);
      break;
    case 'blink':
      eyes = closed(nx, ny + 1, 4.4, false) + closed(fx, fy + 1, 2.8, false); brows = browPair(0, 0, 0, 0);
      mouth = line(`M${mx - 5} ${my} Q${mx} ${my + 2} ${mx + 4} ${my - 0.5}`);
      break;
    case 'confident':
      eyes = both(0.38, 0, 1.6); brows = browPair(1.2, -0.5, -2.6, -2);
      mouth = line(`M${mx - 6} ${my + 1.5} Q${mx - 1} ${my + 3} ${mx + 4.5} ${my - 2.5}`) + line(`M${mx + 3.5} ${my - 3.5} l1.6 1.4`, 1.6);
      break;
    case 'focused':
      eyes = both(0.42, 0.18, 1.8, 0.9); brows = browPair(3.2, -1, 3, -0.6);
      mouth = line(`M${mx - 4} ${my + 0.5} L${mx + 3.5} ${my}`);
      break;
    case 'straining':
      eyes = squeeze(nx, ny, 4.2) + squeeze(fx, fy, 2.6); brows = browPair(3.5, -2.5, 3.2, -2);
      mouth = open(`M${mx - 6.5} ${my - 2.5} L${mx + 5} ${my - 3.5} L${mx + 5} ${my + 3} L${mx - 6} ${my + 3} Z`,
        `<rect x="${mx - 6.3}" y="${my - 2.4}" width="11" height="5.2" fill="#FFFDF7"/>`) + line(`M${mx - 6} ${my + 0.3} L${mx + 5} ${my - 0.2} M${mx - 2.5} ${my - 2.8} v5.6 M${mx + 1.5} ${my - 3} v5.8`, 1.3);
      extra = line(`M${nx - 11} ${ny + 5} l3 1.5 M${nx - 11} ${ny + 9} l3 0.5`, 1.4);
      break;
    case 'surprised':
      eyes = both(0, 0, 0.4, 0.55, 6.2); brows = browPair(-4, -3.5, -4, -3.5);
      mouth = open(`M${mx - 3} ${my - 3} Q${mx + 4} ${my - 3.5} ${mx + 3.5} ${my + 2.5} Q${mx + 3} ${my + 6} ${mx - 1} ${my + 5.5} Q${mx - 4.5} ${my + 4} ${mx - 3} ${my - 3} Z`);
      break;
    case 'frustrated':
      eyes = both(0.45, 0.15, 1.4, 0.8); brows = browPair(4.2, -2.2, 4, -1.6);
      mouth = open(`M${mx - 6} ${my + 2.5} Q${mx - 1} ${my - 3} ${mx + 5} ${my + 1.5} L${mx + 4.5} ${my + 4} Q${mx - 1} ${my + 1.5} ${mx - 5.5} ${my + 5} Z`,
        `<path d="M${mx - 5.5} ${my + 2.5} Q${mx - 1} ${my - 2} ${mx + 4.8} ${my + 1.5} L${mx + 4.6} ${my + 3} Q${mx - 1} ${my} ${mx - 5.4} ${my + 4} Z" fill="#FFFDF7"/>`);
      extra = `<path d="M${nx - 9} ${ny - 18} l3 -3 m-1.5 4.5 l4.5 0 m-6 -3 l3 3" fill="none" stroke="#E0484E" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'celebrating':
      eyes = closed(nx, ny, 4.4, true) + closed(fx, fy - 0.5, 2.8, true); brows = browPair(-3, -2, -3, -2);
      mouth = open(`M${mx - 7} ${my - 3} L${mx + 6} ${my - 4.5} Q${mx + 6} ${my + 6} ${mx - 1} ${my + 6.5} Q${mx - 6} ${my + 5.5} ${mx - 7} ${my - 3} Z`,
        `<path d="M${mx - 6.6} ${my - 2.8} L${mx + 5.7} ${my - 4.2} L${mx + 5.5} ${my - 1.6} L${mx - 6.2} ${my - 0.6} Z" fill="#FFFDF7"/>`,
        `<path d="M${mx - 4} ${my + 4.5} Q${mx} ${my + 1} ${mx + 3.5} ${my + 4.5} Q${mx} ${my + 6.5} ${mx - 4} ${my + 4.5} Z" fill="${P.tongue}"/>`);
      break;
    case 'defeated':
      eyes = both(0.5, 0, -0.6, 0.85); brows = browPair(-2.8, 2.2, -2.4, 2);
      mouth = line(`M${mx - 5} ${my + 2} Q${mx} ${my - 2.5} ${mx + 4} ${my + 1.5}`);
      extra = `<path d="M${nx - 13} ${ny - 6} q-3 5 0 6 q3 -1 0 -6 Z" fill="#9EDBFF" stroke="${OL}" stroke-width="1.3"/>`;
      break;
  }
  const ms = big ? 1.3 : 1.22;
  return `${eyes}${brows}${nose}<g transform="translate(${mx} ${my}) scale(${ms}) translate(${-mx} ${-my})">${mouth}</g>${extra}`;
}

/** Ball art for V4 (one style, sized to the collision radius at draw time). */
export function allCharacterArt(): SvgArt[] {
  return [...characterParts('jet').arts, ...characterParts('brick').arts];
}
