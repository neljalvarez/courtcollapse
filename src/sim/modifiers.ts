// Round modifiers.
//
// The simulation never reads physics values straight from the base config:
// every round it builds an EffectiveRoundConfig = deep copy of the base values
// (+ mode adjustments), then lets the active modifier(s) edit that copy. When
// the round ends the copy is thrown away, so base values can never drift.

import { BALL, GameMode, MODES, PLAYER, SHOT } from '../config/gameplay';

export interface RoundConfig {
  p: typeof PLAYER & { maxJumps: number; traction: number };
  b: typeof BALL;
  /** seconds a player may hold the ball */
  possessionLimit: number;
  /** what happens when the possession timer runs out */
  possessionTurnover: 'opponent' | 'loose';
  hoopAmp: number;
  hoopPeriod: number;
  /** seconds between crumbling tiles (0 = off) */
  crumbleEvery: number;
  crumbleMax: number;
  ballTint: number;
  icy: boolean;
}

export function baseConfig(mode: GameMode): RoundConfig {
  const m = MODES[mode];
  const p = { ...PLAYER };
  p.runSpeed *= m.speedMult; p.groundAccel *= m.speedMult; p.groundDecel *= m.speedMult;
  return {
    p, b: { ...BALL },
    possessionLimit: SHOT.shotClock, possessionTurnover: 'opponent',
    hoopAmp: 0, hoopPeriod: 3.2, crumbleEvery: 0, crumbleMax: 0, ballTint: 0xffffff, icy: false,
  };
}

export interface ModifierDef {
  id: string;
  name: string;
  desc: string;
  /** HUD / announcement colour */
  color: number;
  /** sky tint used as the round's subtle visual treatment */
  tint: number;
  apply(c: RoundConfig, mode: GameMode): void;
  incompatible?: string[];
}

export const MODIFIERS: ModifierDef[] = [
  { id: 'normal', name: 'NORMAL', desc: 'Plain old basketball', color: 0xfff5e7, tint: 0x000000, apply: () => {} },
  {
    id: 'heavy', name: 'HEAVY BALL', desc: 'Low bounces, fast drops', color: 0x9aa0b8, tint: 0x2a2440,
    incompatible: ['bounce', 'moon'],
    apply: (c) => {
      c.b.gravity *= 1.6; c.b.restitutionFloor *= 0.5; c.b.restitutionRim *= 0.55; c.b.restitutionBoard *= 0.55;
      c.b.restitutionWall *= 0.6; c.b.maxSpeed *= 1.15; c.ballTint = 0x8c8c9a;
    },
  },
  {
    id: 'moon', name: 'MOON COURT', desc: 'Low gravity. Fly high.', color: 0xb9c3ff, tint: 0x3b4fa0,
    incompatible: ['heavy'],
    apply: (c) => {
      c.p.gravity *= 0.55; c.p.jumpVel *= 0.82; c.p.maxFall *= 0.7; c.p.airAccel *= 1.15;
      c.b.gravity *= 0.6;
    },
  },
  {
    id: 'speed', name: 'SPEED FREAK', desc: 'Everybody runs faster', color: 0xff782d, tint: 0x6a2a10,
    apply: (c) => { c.p.runSpeed *= 1.35; c.p.groundAccel *= 1.5; c.p.groundDecel *= 1.5; c.p.airAccel *= 1.3; },
  },
  {
    id: 'bounce', name: 'SUPER BOUNCE', desc: 'Everything bounces more', color: 0xcbe739, tint: 0x2f5a10,
    incompatible: ['heavy'],
    apply: (c) => {
      c.b.restitutionFloor = 0.88; c.b.restitutionRim = 0.72; c.b.restitutionBoard = 0.85; c.b.restitutionWall = 0.9;
      c.b.rollFriction = 0.8; c.b.maxSpeed = 1900;
    },
  },
  {
    id: 'tiny', name: 'TINY BALL', desc: 'Small ball, quick hands', color: 0xffd04a, tint: 0x5a4a10,
    incompatible: ['giant'],
    apply: (c) => { c.b.radius = 9; c.b.gravity *= 1.05; },
  },
  {
    id: 'giant', name: 'GIANT BALL', desc: 'Huge ball. Still fits!', color: 0xff9a4d, tint: 0x5a3010,
    incompatible: ['tiny'],
    apply: (c) => { c.b.radius = 21; c.b.gravity *= 0.92; },
  },
  {
    id: 'double', name: 'DOUBLE JUMP', desc: 'Jump again in mid-air', color: 0x19b8ba, tint: 0x104a5a,
    apply: (c) => { c.p.maxJumps = 2; },
  },
  {
    id: 'ice', name: 'ICE COURT', desc: 'Slippery floor', color: 0xbfeaff, tint: 0x5a8ab0,
    apply: (c) => { c.p.traction = 0.26; c.b.rollFriction = 0.85; c.icy = true; },
  },
  {
    id: 'hoops', name: 'MOVING HOOPS', desc: 'The rims ride up and down', color: 0xff6a3a, tint: 0x5a2030,
    apply: (c) => { c.hoopAmp = 44; c.hoopPeriod = 3.4; },
  },
  {
    id: 'potato', name: 'HOT POTATO', desc: '3.5 s to get rid of it', color: 0xff5a4d, tint: 0x6a1a10,
    apply: (c) => { c.possessionLimit = 3.5; c.possessionTurnover = 'loose'; },
  },
  {
    id: 'crumble', name: 'CRUMBLING COURT', desc: 'Watch for cracking tiles', color: 0xd8c7ae, tint: 0x4a3a2a,
    apply: (c, mode) => { c.crumbleEvery = 5.5 * MODES[mode].crumbleMult; c.crumbleMax = mode === 'mayhem' ? 3 : 2; },
  },
];

export const NO_RULES: ModifierDef = { id: 'norules', name: 'NO RULES', desc: '', color: 0xd92b77, tint: 0x5a1040, apply: () => {} };

export function modifierById(id: string): ModifierDef | undefined {
  return MODIFIERS.find((m) => m.id === id) ?? (id === 'norules' ? NO_RULES : undefined);
}

export interface ActiveRound {
  /** the announced modifier (NORMAL, a single one, or NO RULES) */
  head: ModifierDef;
  /** what actually applies (two entries for NO RULES) */
  parts: ModifierDef[];
}

/** Shuffled pool without repeats until it is exhausted; occasionally combines two (NO RULES). */
export class RoundModifierManager {
  private pool: string[] = [];
  private rng: () => number;
  current: ActiveRound;

  constructor(private mode: GameMode, seed: number) {
    let s = seed >>> 0 || 1;
    this.rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    this.current = { head: MODIFIERS[0], parts: [] };
  }

  reset(): void {
    this.pool = [];
    this.current = { head: MODIFIERS[0], parts: [] };
  }

  private draw(exclude: string[] = []): ModifierDef {
    if (!this.pool.filter((id) => !exclude.includes(id)).length) {
      this.pool = MODIFIERS.filter((m) => m.id !== 'normal').map((m) => m.id);
      for (let i = this.pool.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.pool[i], this.pool[j]] = [this.pool[j], this.pool[i]]; }
    }
    const idx = this.pool.findIndex((id) => !exclude.includes(id));
    const id = this.pool.splice(idx, 1)[0];
    return modifierById(id)!;
  }

  /** Pick the modifier for the next round. `opening` = the very first round of the match. */
  next(opening: boolean): ActiveRound {
    if (!MODES[this.mode].modifiers || opening) { this.current = { head: MODIFIERS[0], parts: [] }; return this.current; }
    const a = this.draw(this.current.parts.map((m) => m.id));
    if (this.rng() < MODES[this.mode].noRulesChance) {
      const blocked = [a.id, ...(a.incompatible ?? []), ...MODIFIERS.filter((m) => m.incompatible?.includes(a.id)).map((m) => m.id)];
      const b = this.draw(blocked);
      if (b && b.id !== a.id) { this.current = { head: NO_RULES, parts: [a, b] }; return this.current; }
    }
    this.current = { head: a, parts: [a] };
    return this.current;
  }

  /** Force a specific modifier (tests, debug). */
  force(ids: string[]): ActiveRound {
    const parts = ids.map((id) => modifierById(id)!).filter(Boolean);
    this.current = { head: parts.length > 1 ? NO_RULES : parts[0] ?? MODIFIERS[0], parts };
    return this.current;
  }

  build(): RoundConfig {
    const c = baseConfig(this.mode);
    for (const m of this.current.parts) m.apply(c, this.mode);
    return c;
  }
}
