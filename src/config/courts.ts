// Court visuals. All courts share the same gameplay geometry (see COURT in
// gameplay.ts); only the art changes. Rim positions come from
// tools/prepare_court.py, which measured them on the supplied backdrop so the
// painted hoops line up with the real scoring rims.

export interface HoopGeom {
  side: 'left' | 'right';
  rimY: number;
  /** rim end attached to the backboard */
  xBack: number;
  /** rim end facing the court */
  xFront: number;
  cx: number;
  /** -1 if the backboard is to the left of the rim, +1 if to the right */
  boardDir: -1 | 1;
  boardX: number;
  boardTop: number;
  boardBottom: number;
}

// Rim height above the floor is calibrated against the jump: a standing
// player's raised hands are below the rim, a jumping one reaches over it.
const RIM_Y = 325;
const mirror = (x: number) => 1280 - x;
export const HOOPS: Record<'left' | 'right', HoopGeom> = {
  left: { side: 'left', rimY: RIM_Y, xBack: 96, xFront: 158, cx: 127, boardDir: -1, boardX: 92, boardTop: RIM_Y - 118, boardBottom: RIM_Y + 22 },
  right: { side: 'right', rimY: RIM_Y, xBack: mirror(96), xFront: mirror(158), cx: mirror(127), boardDir: 1, boardX: mirror(92), boardTop: RIM_Y - 118, boardBottom: RIM_Y + 22 },
};

export interface CourtDef { id: string; name: string; subtitle: string; bg: string; }

/** V2 ships the rooftop only; underground/midnight come once this court is final. */
export const COURTS: CourtDef[] = [{ id: 'rooftop', name: 'ROOFTOP', subtitle: 'Sunset', bg: 'bg_rooftop' }];
