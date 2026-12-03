import Phaser from 'phaser';
import { CHARACTERS, CharId } from '../config/characters';
import { COURT, PLAYER, SHOT } from '../config/gameplay';
import { Player, World } from '../sim/World';
import { charMeta } from '../scenes/PreloadScene';
import { DEPTH } from './CourtView';
import { comic, hex } from '../ui/ui';

/** Draws one player: picks the animation from simulation state, squash/stretch, shadow, marker, shot meter. */
export class PlayerView {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  marker: Phaser.GameObjects.Text;
  meter: Phaser.GameObjects.Graphics;
  clock: Phaser.GameObjects.Text;
  private anim = '';
  private sx = 1; private sy = 1;
  private wasGrounded = true;
  private def;
  /** true when the current frame already shows the ball in the character's hands */
  bakedBall = false;
  currentAnim = '';

  constructor(private scene: Phaser.Scene, private world: World, public idx: 0 | 1, public char: CharId, label: string) {
    this.def = CHARACTERS[char];
    const m = charMeta[char];
    this.shadow = scene.add.ellipse(0, 0, 54, 12, 0x000000, 0.35).setDepth(DEPTH.shadow);
    this.sprite = scene.add.sprite(0, 0, char, 0).setOrigin(m.pivotX / m.frameWidth, m.pivotY / m.frameHeight).setDepth(DEPTH.player + idx * 0.1);
    this.sprite.setScale(this.def.scale);
    this.marker = comic(scene, 0, 0, label + '\n▼', 18, hex(idx === 0 ? 0x16b8b3 : 0xdb247d), 5).setDepth(DEPTH.fx).setLineSpacing(-10);
    this.meter = scene.add.graphics().setDepth(DEPTH.fx);
    this.clock = comic(scene, 0, 0, '', 28, '#FF7849', 6).setDepth(DEPTH.fx);
  }

  private play(key: string, restart = false): void {
    const full = `${this.char}_${key}`;
    if (this.anim === full && !restart) return;
    this.anim = full; this.currentAnim = key;
    this.sprite.play(full, true);
  }

  private setFrameOf(key: string, i: number): void {
    const full = `${this.char}_${key}`;
    const a = this.scene.anims.get(full);
    if (!a) return;
    this.anim = full; this.currentAnim = key;
    this.sprite.anims.stop();
    const fr = a.frames[Math.max(0, Math.min(a.frames.length - 1, i))];
    this.sprite.setFrame(fr.frame.name);
  }

  update(dt: number): void {
    const w = this.world, p: Player = w.players[this.idx];
    const s = this.sprite;
    if (!p.active || p.dead) {
      s.setVisible(false); this.shadow.setVisible(false); this.marker.setVisible(false); this.meter.clear(); this.clock.setVisible(false);
      return;
    }
    s.setVisible(true); this.marker.setVisible(w.phase !== 'over');
    const b = w.ball;
    const hasBall = b.owner === this.idx;
    const op = w.players[1 - this.idx];
    const defending = (b.owner === op.idx) || (b.state === 'flight' && b.shooter === op.idx);

    // ---- choose animation
    if (w.phase === 'over') {
      this.play(w.winner === this.idx ? 'celebrate' : 'defeat');
    } else if (p.falling) {
      this.play('flail');
    } else if (p.dunking) {
      this.play('dunk');
    } else if (w.phase === 'scored' && p.grounded) {
      this.play(w.lastScorer === this.idx ? 'celebrate' : 'shocked');
    } else if (p.stumbleT > 0) {
      this.play('stumble');
    } else if (p.charging) {
      const n = this.scene.anims.get(`${this.char}_charge`).frames.length;
      this.setFrameOf('charge', Math.min(n - 1, Math.floor((p.charge / SHOT.sweetCenter) * (n - 1) + 0.2)));
    } else if (p.releaseT > 0) {
      this.play('release');
    } else if (p.stealActiveT > 0 || (p.stealCd > 0.55 && !hasBall)) {
      this.play('swipe');
    } else if (!p.grounded) {
      if (hasBall) this.play('airBall');
      else if (defending && p.vy < 200) this.play('block');
      else if (p.vy < 0) this.play('jumpUp');
      else this.play('fall');
    } else if (p.landT > 0 && !hasBall) {
      this.play('land');
    } else if (hasBall) {
      this.play('dribble');
      s.anims.timeScale = Math.abs(p.vx) > 40 ? 1.1 : 0.7;
    } else if (Math.abs(p.vx) > 30) {
      this.play('run');
      s.anims.timeScale = 0.6 + 0.5 * Math.abs(p.vx) / PLAYER.runSpeed;
    } else {
      this.play('idle');
      s.anims.timeScale = 1;
    }
    if (this.currentAnim !== 'dribble' && this.currentAnim !== 'run') s.anims.timeScale = 1;

    // is the ball painted into this frame?
    const ad = this.def.anims[this.currentAnim];
    let fi = 0;
    if (s.anims.currentAnim && s.anims.currentFrame) fi = s.anims.currentFrame.index - 1;
    else if (this.currentAnim === 'charge') fi = this.sprite.frame ? this.scene.anims.get(`${this.char}_charge`).frames.findIndex((f) => f.frame.name === this.sprite.frame.name) : 0;
    this.bakedBall = hasBall && !!ad?.bakedBall?.includes(fi);

    // ---- squash & stretch
    if (p.grounded && !this.wasGrounded) { this.sx = 1.12; this.sy = 0.86; }
    if (!p.grounded && this.wasGrounded && p.vy < 0) { this.sx = 0.9; this.sy = 1.12; }
    this.wasGrounded = p.grounded;
    const k = Math.min(1, dt * 14);
    this.sx += (1 - this.sx) * k; this.sy += (1 - this.sy) * k;
    s.setScale(this.def.scale * this.sx, this.def.scale * this.sy);
    s.setFlipX(p.facing < 0);
    s.setPosition(p.x, p.y + 3);
    s.setAlpha(p.respawnT > 0 ? 0.5 + 0.5 * Math.sin(p.respawnT * 40) : 1);

    // ---- shadow on the surface below
    let floor = Infinity;
    for (const pl of w.platforms) if (pl.state !== 'gone' && p.x > pl.x0 - 10 && p.x < pl.x1 + 10 && pl.y >= p.y - 2 && pl.y < floor) floor = pl.y;
    if (floor < Infinity && !p.falling) {
      const hgt = floor - p.y;
      this.shadow.setVisible(true).setPosition(p.x, floor + 1).setScale(Math.max(0.35, 1 - hgt / 260)).setAlpha(Math.max(0.1, 0.4 - hgt / 700));
    } else this.shadow.setVisible(false);

    // ---- marker
    const top = p.y - PLAYER.height * 1.25;
    this.marker.setPosition(p.x, top - 30);

    // ---- shot meter (compact vertical bar beside the shooter)
    this.meter.clear();
    if (p.charging || p.meterFlashT > 0) {
      const half = p.charging ? w.shotWindow(p) : p.lastWindow;
      const val = p.charging ? p.charge : Math.min(1.05, p.lastMeter);
      const mx = p.x + (p.facing > 0 ? -44 : 44), my = p.y - 118, mh = 96, mw = 14;
      const g = this.meter;
      g.fillStyle(0x0b0d14, 0.9).fillRoundedRect(mx - mw / 2 - 4, my - 4, mw + 8, mh + 8, 5);
      g.fillStyle(0x2c3148, 1).fillRect(mx - mw / 2, my, mw, mh);
      const z0 = my + mh * (1 - (SHOT.sweetCenter + half)), z1 = my + mh * (1 - (SHOT.sweetCenter - half));
      g.fillStyle(0x3ddc84, 1).fillRect(mx - mw / 2, z0, mw, z1 - z0);
      g.fillStyle(0xf3bf50, 1).fillRect(mx - mw / 2, my + mh * (1 - SHOT.sweetCenter) - 1.5, mw, 3);
      const fillH = mh * Math.min(1, val);
      const col = !p.charging ? (p.lastPerfect ? 0xf3bf50 : 0xff5a4f) : 0xf5e6cb;
      g.fillStyle(col, p.charging ? 0.85 : 1).fillRect(mx - mw / 2 + 3, my + mh - fillH, mw - 6, fillH);
      g.lineStyle(3, 0x0b0d14, 1).strokeRect(mx - mw / 2, my, mw, mh);
      g.fillStyle(0xffffff, 1).fillTriangle(mx + mw / 2 + 2, my + mh - fillH, mx + mw / 2 + 10, my + mh - fillH - 6, mx + mw / 2 + 10, my + mh - fillH + 6);
    }

    // ---- shot clock warning
    if (hasBall && p.shotClock < 3.5 && w.phase === 'play') {
      this.clock.setVisible(true).setText(String(Math.ceil(p.shotClock))).setPosition(p.x + p.facing * 34, top - 6);
    } else this.clock.setVisible(false);
  }

  /** where the game ball should be drawn while held and not painted into the frame */
  heldBallPos(): { x: number; y: number } {
    const p = this.world.players[this.idx];
    const o = this.currentAnim === 'charge' || this.currentAnim === 'dunk' ? this.def.chargeOffset : this.def.holdOffset;
    return { x: p.x + p.facing * o.x, y: p.y + o.y };
  }

  destroy(): void {
    this.sprite.destroy(); this.shadow.destroy(); this.marker.destroy(); this.meter.destroy(); this.clock.destroy();
  }
}

export { COURT };
