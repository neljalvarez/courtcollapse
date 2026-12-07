// Every balancing value lives here. Units: pixels, seconds, pixels/second.
// The view is a fixed 1280x720 logical space (Phaser scales it to the window).

export const VIEW = { w: 1280, h: 720 };

export const SIM = {
  /** Fixed physics step. Rendering may run at any refresh rate. */
  dt: 1 / 120,
  maxStepsPerFrame: 10,
  /** Ball gets extra substeps so fast shots can't tunnel through the rim. */
  ballSubsteps: 4,
};

export const COURT = {
  /** walkable surface of every platform */
  floorY: 540,
  platformThickness: 40,
  /** permanent end platforms reach the screen edges; 160 + 10 x 96 + 160 = 1280 */
  permanentWidth: 160,
  destructibleCount: 10,
  tileWidth: 96,
  /** y below which anything is considered fallen out of the arena */
  killY: 860,
  wallLeft: 0,
  wallRight: 1280,
  /** players stop at the hoop poles, so nobody can hide behind a backboard */
  playerWallLeft: 56,
  playerWallRight: 1224,
  /** Rescue pads appear in the middle of any run of >= this many missing tiles */
  rescueRunLength: 3,
  rescuePadWidth: 74,
  rescuePadDrop: 30,
  /**
   * If true, a basket released from an indestructible surface (the end
   * platforms under the hoops, or a rescue pad) breaks the nearest intact
   * tile. The V2 brief asks for the original rule - such baskets break
   * nothing - so this is off.
   */
  permanentShotBreaksNearest: false,
};

// V3 speed pass: run +19%, acceleration +32%, braking +38% over V2.
export const PLAYER = {
  width: 46,
  height: 124,
  runSpeed: 440,
  ballSpeedMult: 0.95,
  groundAccel: 4500,
  groundDecel: 5800,
  airAccel: 2500,
  airDecel: 1000,
  gravity: 2450,
  fallGravityMult: 1.15,
  maxFall: 1500,
  jumpVel: 920,
  jumpCutMult: 0.5,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  respawnDelay: 0.6,
  pushStrength: 0.5,
  stumbleTime: 0.32,
  landHardSpeed: 950,
  /** extra mid-air jumps come from round modifiers */
  maxJumps: 1,
  doubleJumpMult: 0.88,
  /** 1 = normal grip; lower = ice */
  traction: 1,
};

export const BALL = {
  radius: 14,
  gravity: 1900,
  restitutionFloor: 0.62,
  restitutionRim: 0.5,
  restitutionBoard: 0.55,
  restitutionWall: 0.6,
  rollFriction: 0.6, // fraction of vx kept per second while rolling
  maxSpeed: 2200,
  pickupRadius: 46,
  /** shooter can't re-grab own shot for this long unless it touched something */
  shooterRegrabDelay: 0.45,
  anyRegrabDelay: 0.12,
  looseResetTime: 7,
};

export const SHOT = {
  /** seconds to fill the meter from 0 to 1 (V3: 0.78 -> 0.52, sweet spot reached in ~0.44 s) */
  chargeTime: 0.52,
  /** held past full for this long = forced (long, wild) release */
  overchargeTime: 0.18,
  sweetCenter: 0.84,
  sweetHalfNear: 0.15,
  sweetHalfFar: 0.06,
  farDistance: 900,
  movingWindowMult: 0.8,
  airborneWindowMult: 0.85,
  contestedWindowMult: 0.6,
  /** shoot released sooner than this = quick shot (no meter) */
  quickTapTime: 0.12,
  /** quick shots are dead-on inside this range, then fall progressively short */
  quickPerfectRange: 420,
  quickFalloffPerPx: 0.0002,
  quickApexMult: 0.55,
  /** charged shot released while holding away from the hoop = high-arc fadeaway */
  fadeApexMin: 190,
  fadeApexPerDistance: 0.12,
  fadeWindowMult: 0.85,
  fadeKickback: 170,
  /** speed while charging (V2 froze you at 40%) */
  chargeMoveMult: 0.8,
  contestRange: 95,
  /** speed error per meter-unit outside the sweet window */
  powerErrorPerUnit: 1.35,
  momentumCarry: 0.12,
  apexMin: 64,
  apexPerDistance: 0.15,
  /** highest point a shot may reach (keeps long shots on screen) */
  apexCeiling: 28,
  /** shooting is blocked for this long after gaining possession (prevents insta-shots on pickup) */
  minHoldBeforeShot: 0.06,
  shotClock: 10,
};

export const MOVES = {
  pumpFakeCooldown: 0.55,
  pumpFakeTime: 0.28,
  crossDoubleTap: 0.24,
  crossTime: 0.2,
  crossSpeedMult: 1.65,
  crossCooldown: 0.75,
  crossStealImmunity: 0.22,
};

export const DUNK = {
  rangeX: 110,
  /** player's head must be at least this high relative to the rim (negative = above) */
  headAboveRim: 45,
  duration: 0.3,
  releaseAt: 0.14,
  stuffWindow: 0.14,
};

export const DEFENSE = {
  // Blocking hands, measured from the feet. V4 moved this box (was 102-158
  // high and centred on the body) onto the redesigned characters' raised
  // hands, which reach forward-up; tests/v4 checks the drawn hands of the
  // block pose are inside it.
  handBoxHalfW: 30,
  handBoxForward: 20,
  handBoxTop: 142,
  handBoxBottom: 80,
  /** blocks only count while the shot is rising or within this time of release */
  blockWindow: 0.42,
  /** a jump only blocks between these times after take-off (~200 ms window) */
  blockActiveFrom: 0.05,
  blockActiveTo: 0.26,
  /** after landing from a defensive jump: no jumping, slower movement */
  blockRecovery: 0.42,
  blockRecoveryMoveMult: 0.6,
  blockVx: 330,
  blockVy: 120,
  stealReachX: 60,
  stealReachY: 70,
  stealActive: 0.16,
  stealCooldown: 0.75,
  stealImmunity: 0.6,
  whiffSlow: 0.35,
};

export const MATCH = {
  pointsToWin: 5,
  /** V3: whole between-points transition is ~1.1 s (was ~2 s) */
  scoreFreeze: 0.55,
  readyTime: 0.6,
  collapseDelay: 0.08,
  collapseDuration: 0.38,
  /** final basket slow motion */
  finalSlowMo: 0.35,
  finalSlowMoTime: 0.9,
  /** real seconds after the winning basket before the results appear (once the world reports 'over') */
  resultsDelay: 1.2,
  /** hard upper bound: the results appear by then whatever state the match is in */
  resultsWatchdog: 3.5,
};

export const CPU_DIFFICULTY = {
  easy: { reaction: 0.36, meterNoise: 0.16, stealChance: 0.15, blockChance: 0.3, blockTiming: 0.09, dunkChance: 0.12, shootRange: [160, 520], aggression: 0.5, fakeChance: 0.05, quickChance: 0.25, comboDelay: 0.42, comboMistake: 0.22, itemGreed: 0.4 },
  normal: { reaction: 0.2, meterNoise: 0.075, stealChance: 0.32, blockChance: 0.55, blockTiming: 0.05, dunkChance: 0.35, shootRange: [120, 440], aggression: 0.75, fakeChance: 0.18, quickChance: 0.45, comboDelay: 0.3, comboMistake: 0.1, itemGreed: 0.7 },
  hard: { reaction: 0.11, meterNoise: 0.035, stealChance: 0.5, blockChance: 0.75, blockTiming: 0.025, dunkChance: 0.5, shootRange: [90, 380], aggression: 1, fakeChance: 0.3, quickChance: 0.6, comboDelay: 0.2, comboMistake: 0.04, itemGreed: 0.9 },
} as const;
export type Difficulty = keyof typeof CPU_DIFFICULTY;

export type GameMode = 'classic' | 'chaos' | 'mayhem';

/** What each mode turns on. Everything else comes from the base values above. */
export const MODES: Record<GameMode, {
  name: string; tagline: string; pointsToWin: number; modifiers: boolean; powerUps: boolean; ultimate: boolean;
  speedMult: number; powerUpEvery: [number, number]; noRulesChance: number; ultCooldown: number; crumbleMult: number;
}> = {
  classic: { name: 'CLASSIC', tagline: 'Pure basketball. The court still breaks.', pointsToWin: 5, modifiers: false, powerUps: false, ultimate: false, speedMult: 1, powerUpEvery: [0, 0], noRulesChance: 0, ultCooldown: 0, crumbleMult: 1 },
  chaos: { name: 'CHAOS', tagline: 'New rules every point. Power-ups. Ultimates.', pointsToWin: 7, modifiers: true, powerUps: true, ultimate: true, speedMult: 1, powerUpEvery: [7, 11], noRulesChance: 0.12, ultCooldown: 24, crumbleMult: 1 },
  mayhem: { name: 'MAYHEM', tagline: 'Faster, wilder, more of everything.', pointsToWin: 9, modifiers: true, powerUps: true, ultimate: true, speedMult: 1.1, powerUpEvery: [4, 6.5], noRulesChance: 0.45, ultCooldown: 14, crumbleMult: 0.65 },
};

export const POWERUPS = {
  life: 9,
  firstSpawn: [3.5, 5.5] as [number, number],
  floatHeight: 72,
  radius: 22,
  minPlayerDistance: 110,
  durations: { turbo: 6, spring: 6, magnet: 7, ghost: 6, freeze: 3.2 },
  turboSpeed: 1.3, turboAccel: 1.4,
  springJump: 1.18, springAir: 1.5,
  magnetReach: 46, magnetPull: 1600, magnetRange: 210,
  freezeScale: 0.35,
  repairTime: 0.8,
};

export const ULT = {
  /** Collapse Ball can appear once this many points have been scored in total */
  minTotalPoints: 2,
  spawnDelay: [2.5, 5.5] as [number, number],
  life: 11,
  floatHeight: 105,
  radius: 26,
  comboLength: [4, 6] as [number, number],
  /** seconds per required input (+ a small base) */
  comboPerInput: 0.5,
  comboBase: 0.25,
  touchComboMult: 1.25,
  mistakesAllowed: 1,
  mistakePenalty: 0.35,
  launchTime: 0.95,
  slamAt: 0.78,
  failTime: 0.75,
  points: 2,
};
