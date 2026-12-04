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

export const PLAYER = {
  width: 46,
  height: 124,
  runSpeed: 370,
  ballSpeedMult: 0.93,
  groundAccel: 3400,
  groundDecel: 4200,
  airAccel: 2000,
  airDecel: 900,
  gravity: 2450,
  fallGravityMult: 1.15,
  maxFall: 1500,
  jumpVel: 920,
  jumpCutMult: 0.5,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  respawnDelay: 0.9,
  pushStrength: 0.5,
  stumbleTime: 0.35,
  landHardSpeed: 950,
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
  /** seconds to fill the meter from 0 to 1 */
  chargeTime: 0.78,
  /** held past full for this long = forced (long, wild) release */
  overchargeTime: 0.22,
  sweetCenter: 0.84,
  sweetHalfNear: 0.11,
  sweetHalfFar: 0.045,
  farDistance: 900,
  movingWindowMult: 0.72,
  airborneWindowMult: 0.85,
  contestedWindowMult: 0.55,
  contestRange: 95,
  /** speed error per meter-unit outside the sweet window */
  powerErrorPerUnit: 1.35,
  momentumCarry: 0.12,
  apexMin: 64,
  apexPerDistance: 0.15,
  /** highest point a shot may reach (keeps long shots on screen) */
  apexCeiling: 28,
  /** shooting is blocked for this long after gaining possession (prevents insta-shots on pickup) */
  minHoldBeforeShot: 0.08,
  shotClock: 10,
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
  handBoxHalfW: 30,
  handBoxUp: 34,
  handBoxDown: 26,
  /** blocks only count while the shot is rising or within this time of release */
  blockWindow: 0.42,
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
  scoreFreeze: 1.25,
  readyTime: 0.7,
  collapseDelay: 0.12,
  collapseDuration: 0.42,
  /** final basket slow motion */
  finalSlowMo: 0.35,
  finalSlowMoTime: 0.9,
};

export const CPU_DIFFICULTY = {
  easy: { reaction: 0.38, meterNoise: 0.16, stealChance: 0.15, blockChance: 0.25, dunkChance: 0.1, shootRange: [160, 520], aggression: 0.5 },
  normal: { reaction: 0.22, meterNoise: 0.075, stealChance: 0.35, blockChance: 0.55, dunkChance: 0.35, shootRange: [120, 420], aggression: 0.75 },
  hard: { reaction: 0.12, meterNoise: 0.035, stealChance: 0.6, blockChance: 0.8, dunkChance: 0.55, shootRange: [90, 360], aggression: 1 },
} as const;
export type Difficulty = keyof typeof CPU_DIFFICULTY;
