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

const RIM_Y = 242.7;
export const HOOPS: Record<'left' | 'right', HoopGeom> = {
  left: { side: 'left', rimY: RIM_Y, xBack: 108.7, xFront: 162.3, cx: 135.5, boardDir: -1, boardX: 103, boardTop: RIM_Y - 100, boardBottom: RIM_Y + 14 },
  right: { side: 'right', rimY: RIM_Y, xBack: 1170.5, xFront: 1116.9, cx: 1143.7, boardDir: 1, boardX: 1176, boardTop: RIM_Y - 100, boardBottom: RIM_Y + 14 },
};

export interface CourtDef {
  id: string;
  name: string;
  subtitle: string;
  bg: string;
  menu: string;
  netLeft: string;
  netRight: string;
  /** colours for the procedural void under the court */
  voidTop: number;
  voidBottom: number;
  cityLight: number;
  rain: boolean;
  tint: number;
}

export const COURTS: CourtDef[] = [
  {
    id: 'rooftop', name: 'ROOFTOP RUMBLE', subtitle: 'Sunset', bg: 'bg_sunset', menu: 'menu_sunset',
    netLeft: 'net_left_sunset', netRight: 'net_right_sunset',
    voidTop: 0x3a2348, voidBottom: 0x0e0a18, cityLight: 0xffb347, rain: false, tint: 0xffffff,
  },
  {
    id: 'rooftop_night', name: 'ROOFTOP RUMBLE', subtitle: 'Midnight Rain', bg: 'bg_night', menu: 'menu_night',
    netLeft: 'net_left_night', netRight: 'net_right_night',
    voidTop: 0x161d3c, voidBottom: 0x05060f, cityLight: 0x7fd6ff, rain: true, tint: 0xc8d4ff,
  },
];
