import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS } from '../config/characters';
import { BALL, MATCH, SIM, VIEW } from '../config/gameplay';
import { CourtView, DEPTH } from '../render/CourtView';
import { Effects } from '../render/Effects';
import { PlayerView } from '../render/PlayerView';
import { ART, setupCamera } from '../render/scale';
import { CPUController } from '../sim/CPU';
import { GameEvent, Input, World } from '../sim/World';
import { Hud, TouchControls } from '../ui/Hud';
import { comic, PAL } from '../ui/ui';
import { getSettings, matchSetup, setSettings } from '../util/settings';
import { Tutorial } from './Tutorial';
import type { HeadMeta } from '../render/Rig';

type Keys = Record<'w' | 'a' | 's' | 'd' | 'up' | 'down' | 'left' | 'right' | 'space', Phaser.Input.Keyboard.Key>;

export class MatchScene extends Phaser.Scene {
  world!: World;
  private court!: CourtView;
  views: PlayerView[] = [];
  private ball!: Phaser.GameObjects.Image;
  private ballTrail!: Phaser.GameObjects.Graphics;
  private ballArrow!: Phaser.GameObjects.Triangle;
  private trail: { x: number; y: number }[] = [];
  fx!: Effects;
  private hud!: Hud;
  private touch!: TouchControls;
  private keys!: Keys;
  private cpu: CPUController | null = null;
  private acc = 0;
  private hitstop = 0;
  private slowmo = 0;
  private banner!: Phaser.GameObjects.Text;
  private hint?: Phaser.GameObjects.Container;
  private tutorial: Tutorial | null = null;
  private lastVx = [0, 0];
  private resultsShown = false;
  private lastNow = 0;
  private visHandler = () => { if (document.hidden) this.openPause(); };

  constructor() { super('Match'); }

  create(): void {
    setupCamera(this);
    const setup = matchSetup;
    const tut = setup.mode === 'tutorial';
    this.cameras.main.fadeIn(200, 24, 27, 40);
    this.world = new World(tut ? { active: [true, false], pointsToWin: 99 } : {});
    this.court = new CourtView(this, this.world);
    this.fx = new Effects(this);
    const labels: [string, string] = setup.mode === 'cpu' ? ['P1', 'CPU'] : ['P1', 'P2'];
    const chars = tut ? (['jet', 'brick'] as const) : setup.chars;
    const heads = this.cache.json.get('heads') as Record<string, HeadMeta[]>;
    this.views = [0, 1].map((i) => new PlayerView(this, this.world, i as 0 | 1, chars[i], labels[i], heads[chars[i]]));
    this.ball = this.add.image(0, 0, 'ball').setDepth(DEPTH.ball).setScale(ART);
    this.ballTrail = this.add.graphics().setDepth(DEPTH.ball - 1);
    this.ballArrow = this.add.triangle(0, 14, 0, 12, 10, 0, 20, 12, 0xf88a24).setStrokeStyle(3, 0x252330).setDepth(DEPTH.hud).setVisible(false);
    this.hud = new Hud(this, [chars[0], chars[1]], labels, () => this.openPause(), tut);
    this.touch = new TouchControls(this, new URLSearchParams(location.search).has('touch'));
    this.banner = comic(this, VIEW.w / 2, 250, '', 84, '#FFF5E7', 10).setDepth(DEPTH.fx + 5).setVisible(false);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ w: K.W, a: K.A, s: K.S, d: K.D, up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, space: K.SPACE }) as Keys;
    kb.addCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.SPACE]);
    kb.on('keydown-ESC', () => this.openPause());
    kb.on('keydown-P', () => this.openPause());

    this.cpu = setup.mode === 'cpu' ? new CPUController(1, setup.difficulty, (Date.now() & 0xffff) + 1) : null;
    this.tutorial = tut ? new Tutorial(this, this.world) : null;
    this.acc = 0; this.hitstop = 0; this.slowmo = 0; this.resultsShown = false; this.lastNow = 0;
    this.events.on('resume', () => { this.lastNow = 0; });
    this.trail = [];
    if (!tut && !this.touch.visible && (getSettings().matchesPlayed ?? 0) < 3) this.showControlsHint();
    Sound.music('match');
    Sound.setIntensity(0);
    document.addEventListener('visibilitychange', this.visHandler);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', this.visHandler));
    this.handleEvents(this.world.drainEvents());
  }

  /** Controls reminder for a player's first few matches; it disappears after the first basket. */
  private showControlsHint(): void {
    const c = this.add.container(VIEW.w / 2, VIEW.h - 34).setDepth(DEPTH.hud);
    const g = this.add.graphics();
    g.fillStyle(PAL.uiDark, 0.92).fillRoundedRect(-300, -22, 600, 44, 12);
    g.lineStyle(3, PAL.outline).strokeRoundedRect(-300, -22, 600, 44, 12);
    const versus = matchSetup.mode === 'versus';
    const txt = versus ? 'P1  A D move  W jump  S shoot      P2  ← → move  ↑ jump  ↓ shoot' : 'A D  MOVE      W  JUMP      S  SHOOT (HOLD, RELEASE)';
    c.add([g, comic(this, 0, 1, txt, versus ? 19 : 22, '#FFF5E7', 0)]);
    this.hint = c;
  }

  openPause(): void {
    if (!this.scene.isActive() || this.world.phase === 'over') return;
    Sound.play('back');
    this.scene.pause();
    this.scene.launch('Pause');
  }

  rematch(): void { this.scene.restart(); }

  private readInput(idx: 0 | 1): Input {
    const k = this.keys;
    const solo = matchSetup.mode !== 'versus';
    if (idx === 0) {
      const t = this.touch.state;
      return {
        left: k.a.isDown || (solo && k.left.isDown) || t.left,
        right: k.d.isDown || (solo && k.right.isDown) || t.right,
        jump: k.w.isDown || (solo && (k.up.isDown || k.space.isDown)) || t.jump,
        shoot: k.s.isDown || (solo && k.down.isDown) || t.shoot,
      };
    }
    return { left: k.left.isDown, right: k.right.isDown, jump: k.up.isDown, shoot: k.down.isDown };
  }

  update(): void {
    // fixed-step simulation driven by real elapsed time
    const now = performance.now();
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 1 / 60;
    this.lastNow = now;
    this.touch.update();
    const reduced = getSettings().reducedMotion;
    if (this.hitstop > 0) this.hitstop -= dt;
    else {
      let scale = 1;
      if (this.slowmo > 0) { this.slowmo -= dt; scale = reduced ? 1 : MATCH.finalSlowMo; }
      this.acc += dt * scale * ((window as any).__cc?.timeScale ?? 1);
      let steps = 0;
      while (this.acc >= SIM.dt && steps < SIM.maxStepsPerFrame) {
        const i0 = this.readInput(0);
        const i1 = this.cpu ? this.cpu.update(this.world, SIM.dt) : this.readInput(1);
        this.world.step([i0, i1]);
        this.handleEvents(this.world.drainEvents());
        this.acc -= SIM.dt;
        steps++;
      }
      if (steps === SIM.maxStepsPerFrame) this.acc = 0;
    }
    this.render(dt);
    this.tutorial?.update(dt);
  }

  private render(dt: number): void {
    const w = this.world;
    this.court.update(this.time.now / 1000, getSettings().reducedMotion);
    for (const v of this.views) v.update(dt);
    this.fx.update(dt);
    for (const p of w.players) {
      if (p.grounded && Math.abs(p.vx) > 150 && Math.sign(p.vx) !== Math.sign(this.lastVx[p.idx]) && this.lastVx[p.idx] !== 0) Sound.play('squeak');
      this.lastVx[p.idx] = p.vx;
    }
    // the one and only basketball
    const b = w.ball;
    let bx = b.x, by = b.y, visible = true;
    if (b.owner >= 0) {
      const pos = this.views[b.owner].ballPos;
      if (pos) { bx = pos.x; by = pos.y; } else visible = false;
    }
    this.ball.setVisible(visible).setPosition(bx, by);
    if (b.owner < 0) this.ball.rotation += (b.vx / BALL.radius) * dt;
    else this.ball.rotation += dt * 4 * w.players[b.owner as 0 | 1].facing;
    this.ballTrail.clear();
    if (b.state === 'flight' || (b.state === 'scored' && this.trail.length)) {
      this.trail.push({ x: bx, y: by });
      if (this.trail.length > 9) this.trail.shift();
      const col = b.perfect ? 0x83e96c : 0xfff5e7;
      for (let i = 1; i < this.trail.length; i++) {
        const a = i / this.trail.length;
        this.ballTrail.lineStyle(a * (b.perfect ? 12 : 7), col, a * (b.perfect ? 0.6 : 0.25));
        this.ballTrail.lineBetween(this.trail[i - 1].x, this.trail[i - 1].y, this.trail[i].x, this.trail[i].y);
      }
    } else this.trail = [];
    this.ballArrow.setVisible(visible && by < -12).setX(Phaser.Math.Clamp(bx, 20, VIEW.w - 20));
  }

  // ------------------------------------------------------------ events -> feedback

  private handleEvents(evs: GameEvent[]): void {
    for (const e of evs) {
      this.tutorial?.onEvent(e);
      const p = typeof e.player === 'number' ? this.world.players[e.player] : null;
      switch (e.type) {
        case 'jump': Sound.play('jump'); break;
        case 'land': Sound.play('land', (e.speed as number) / 900); if (p && (e.speed as number) > 700) this.fx.dust(p.x, p.y, 0.6); break;
        case 'floor': case 'wall': Sound.play('bounce', (e.impact as number) / 600); break;
        case 'rim': Sound.play('rim', (e.impact as number) / 700); break;
        case 'board': Sound.play('board', (e.impact as number) / 700); break;
        case 'shot':
          Sound.play('shot');
          if (e.perfect && p) {
            Sound.play('perfect');
            this.fx.perfectRing(this.world.ball.x, this.world.ball.y);
            this.fx.callout('PERFECT', p.x, p.y - 210, '#83E96C', 34, -4);
          }
          break;
        case 'swipe': Sound.play('swipe'); break;
        case 'steal':
          Sound.play('steal');
          this.fx.callout('STEAL!', e.x as number, (e.y as number) - 120, '#CBE739', 40);
          break;
        case 'block':
          Sound.play('block');
          this.fx.callout(e.stuff ? 'STUFFED!' : 'BLOCK!', e.x as number, (e.y as number) - 50, '#FFD04A', 48, 5);
          this.fx.burst(e.x as number, e.y as number, 0.7);
          this.hitstop = 0.04;
          break;
        case 'dunkStart': Sound.play('jump'); break;
        case 'slam':
          Sound.play('slam');
          this.hitstop = getSettings().reducedMotion ? 0 : 0.07;
          this.fx.shake(8, 160);
          this.fx.burst(e.x as number, (e.y as number) - 6, 1.1);
          break;
        case 'score': this.onScore(e); break;
        case 'collapseStart': Sound.play('crack'); break;
        case 'collapse':
          Sound.play('collapse');
          this.fx.shatter(e.x0 as number, e.x1 as number, e.y as number);
          break;
        case 'pad':
          Sound.play('pad');
          this.fx.callout('STEPPING PAD', e.x as number, (e.y as number) - 60, '#FFD04A', 26, 0);
          break;
        case 'falling': Sound.play('fall'); break;
        case 'fall': Sound.play('groan', 0.35); break;
        case 'respawn': Sound.play('respawn'); break;
        case 'ready': this.showBanner('READY', '#FFF5E7'); Sound.play('count'); break;
        case 'matchStart': this.showBanner('READY', '#FFF5E7'); Sound.play('count'); this.hud.setScore([0, 0]); break;
        case 'go': this.showBanner('GO!', '#CBE739', 420); Sound.play('go'); break;
        case 'ballOut': Sound.play('whistle'); break;
        case 'shotClock': Sound.play('whistle'); this.fx.callout('SHOT CLOCK', VIEW.w / 2, 200, '#FFD04A', 36, 0); break;
        case 'ballReset': Sound.play('whistle'); break;
        case 'matchOver': this.onMatchOver(); break;
      }
    }
  }

  private onScore(e: GameEvent): void {
    const side = e.side as 'left' | 'right';
    const h = this.court.hoopCenter(side);
    this.hud.setScore(e.score as [number, number], e.player as 0 | 1);
    this.court.swishNet(side, !!e.dunk);
    Sound.play('swish');
    if (e.dunk || e.final) Sound.play('cheer', 0.6);
    const txt = e.dunk ? 'DUNK!' : e.perfect && e.swish ? 'PERFECT SWISH!' : e.swish ? 'SWISH!' : 'BUCKET!';
    const col = e.dunk ? '#FF782D' : e.perfect ? '#83E96C' : '#FFF5E7';
    this.fx.callout(txt, h.x + (side === 'left' ? 150 : -150), h.y - 80, col, e.dunk ? 56 : 46, side === 'left' ? -6 : 6);
    if (this.hint) { const hint = this.hint; this.hint = undefined; this.tweens.add({ targets: hint, alpha: 0, duration: 300, onComplete: () => hint.destroy() }); }
    Sound.setIntensity(Math.max(...(e.score as number[])) / MATCH.pointsToWin);
    if (e.final) this.slowmo = MATCH.finalSlowMoTime;
  }

  private onMatchOver(): void {
    const w = this.world;
    const human = matchSetup.mode !== 'cpu' || w.winner === 0;
    Sound.play(human ? 'victory' : 'defeat');
    Sound.setIntensity(0);
    setSettings({ matchesPlayed: (getSettings().matchesPlayed ?? 0) + 1 });
    if (this.resultsShown) return;
    this.resultsShown = true;
    this.time.delayedCall(1100, () => {
      this.scene.launch('Results', {
        winner: w.winner, score: [...w.score], chars: [...matchSetup.chars],
        stats: w.players.map((p) => ({ ...p.stats })), mode: matchSetup.mode,
      });
    });
  }

  showBanner(text: string, color: string, ms = 600): void {
    const b = this.banner;
    this.tweens.killTweensOf(b);
    b.setText(text).setColor(color).setVisible(true).setAlpha(1).setScale(0.5).setAngle(-3);
    this.tweens.add({ targets: b, scale: 1, duration: 160, ease: 'Back.out' });
    this.tweens.add({ targets: b, alpha: 0, delay: ms, duration: 200, onComplete: () => b.setVisible(false) });
  }
}

export { CHARACTERS };
