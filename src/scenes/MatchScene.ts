import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS } from '../config/characters';
import { COURTS } from '../config/courts';
import { MATCH, SIM } from '../config/gameplay';
import { CourtView, DEPTH } from '../render/CourtView';
import { Effects } from '../render/Effects';
import { PlayerView } from '../render/PlayerView';
import { CPUController } from '../sim/CPU';
import { GameEvent, Input, World } from '../sim/World';
import { Hud, TouchControls } from '../ui/Hud';
import { comic } from '../ui/ui';
import { getSettings, matchSetup, setSettings } from '../util/settings';
import { Tutorial } from './Tutorial';

type Keys = Record<'w' | 'a' | 's' | 'd' | 'up' | 'down' | 'left' | 'right' | 'space', Phaser.Input.Keyboard.Key>;

export class MatchScene extends Phaser.Scene {
  world!: World;
  private court!: CourtView;
  private views: PlayerView[] = [];
  private ball!: Phaser.GameObjects.Image;
  private ballTrail!: Phaser.GameObjects.Graphics;
  private ballArrow!: Phaser.GameObjects.Text;
  private trail: { x: number; y: number }[] = [];
  fx!: Effects;
  private hud!: Hud;
  private touch!: TouchControls;
  private keys!: Keys;
  private cpu: CPUController | null = null;
  private acc = 0;
  private hitstop = 0;
  private slowmo = 0;
  private timeScale = 1;
  private banner!: Phaser.GameObjects.Text;
  private tutorial: Tutorial | null = null;
  private lastVx = [0, 0];
  private resultsShown = false;
  private visHandler = () => { if (document.hidden) this.openPause(); };

  constructor() { super('Match'); }

  create(): void {
    const setup = matchSetup;
    const tut = setup.mode === 'tutorial';
    this.cameras.main.fadeIn(220, 11, 13, 20);
    this.world = new World(tut ? { active: [true, false], pointsToWin: 99 } : {});
    const court = COURTS.find((c) => c.id === (tut ? 'rooftop' : setup.court)) ?? COURTS[0];
    this.court = new CourtView(this, court, this.world);
    this.fx = new Effects(this);
    const labels: [string, string] = setup.mode === 'cpu' ? ['P1', 'CPU'] : ['P1', 'P2'];
    const chars = tut ? (['jet', 'brick'] as const) : setup.chars;
    this.views = [0, 1].map((i) => new PlayerView(this, this.world, i as 0 | 1, chars[i], labels[i]));
    this.ball = this.add.image(0, 0, 'atlas', 'ball').setDepth(DEPTH.ball).setDisplaySize(28, 28);
    this.ballTrail = this.add.graphics().setDepth(DEPTH.ball - 1);
    this.ballArrow = comic(this, 0, 18, '▲', 30, '#FF7849', 5).setDepth(DEPTH.hud).setVisible(false);
    this.hud = new Hud(this, [chars[0], chars[1]], labels, () => this.openPause(), () => {
      const m = !getSettings().muted; setSettings({ muted: m }); this.hud.setMuted(m);
    });
    this.hud.setMuted(getSettings().muted);
    if (tut) this.hud.names[1].setVisible(false);
    this.touch = new TouchControls(this, new URLSearchParams(location.search).has('touch'));
    this.banner = comic(this, 640, 330, '', 96, '#F5E6CB', 12).setDepth(DEPTH.fx + 5).setVisible(false);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ w: K.W, a: K.A, s: K.S, d: K.D, up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, space: K.SPACE }) as Keys;
    kb.addCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.SPACE]);
    kb.on('keydown-ESC', () => this.openPause());
    kb.on('keydown-P', () => this.openPause());

    this.cpu = setup.mode === 'cpu' ? new CPUController(1, setup.difficulty, (Date.now() & 0xffff) + 1) : null;
    this.tutorial = tut ? new Tutorial(this, this.world) : null;
    this.lastNow = 0;
    this.events.on('resume', () => { this.lastNow = 0; });
    this.acc = 0; this.hitstop = 0; this.slowmo = 0; this.timeScale = 1; this.resultsShown = false;
    this.trail = [];
    Sound.music('match');
    Sound.setIntensity(0);
    document.addEventListener('visibilitychange', this.visHandler);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', this.visHandler));
    this.handleEvents(this.world.drainEvents());
  }

  openPause(): void {
    if (!this.scene.isActive() || this.world.phase === 'over') return;
    Sound.play('back');
    this.scene.pause();
    this.scene.launch('Pause');
  }

  rematch(): void {
    this.scene.restart();
  }

  private readInput(idx: 0 | 1): Input {
    const k = this.keys;
    const solo = matchSetup.mode !== 'versus';
    if (idx === 0) {
      const t = this.touch.state;
      const both = solo;
      return {
        left: k.a.isDown || (both && k.left.isDown) || t.left,
        right: k.d.isDown || (both && k.right.isDown) || t.right,
        jump: k.w.isDown || (both && (k.up.isDown || k.space.isDown)) || t.jump,
        shoot: k.s.isDown || (both && k.down.isDown) || t.shoot,
      };
    }
    return { left: k.left.isDown, right: k.right.isDown, jump: k.up.isDown, shoot: k.down.isDown };
  }

  private lastNow = 0;

  update(): void {
    // real elapsed time (Phaser's smoothed delta under-reports on slow devices)
    const now = performance.now();
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 1 / 60;
    this.lastNow = now;
    this.touch.update();
    const reduced = getSettings().reducedMotion;
    if (this.hitstop > 0) this.hitstop -= dt;
    else {
      if (this.slowmo > 0) { this.slowmo -= dt; this.timeScale = reduced ? 1 : MATCH.finalSlowMo; } else this.timeScale = 1;
      this.acc += dt * this.timeScale;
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
    const time = this.time.now / 1000;
    this.court.update(dt, time, getSettings().reducedMotion);
    for (const v of this.views) v.update(dt);
    this.fx.update(dt);

    // squeaks on hard direction changes
    for (const p of w.players) {
      if (p.grounded && Math.abs(p.vx) > 120 && Math.sign(p.vx) !== Math.sign(this.lastVx[p.idx]) && this.lastVx[p.idx] !== 0) Sound.play('squeak');
      this.lastVx[p.idx] = p.vx;
    }

    // ball
    const b = w.ball;
    let bx = b.x, by = b.y, visible = true;
    if (b.owner >= 0) {
      const v = this.views[b.owner];
      const o = w.players[b.owner as 0 | 1];
      if (v.bakedBall || o.dead) visible = false;
      else { const hp = v.heldBallPos(); bx = hp.x; by = hp.y; }
    }
    this.ball.setVisible(visible).setPosition(bx, by);
    if (b.owner < 0) this.ball.rotation += (b.vx / 13) * dt;
    this.ballTrail.clear();
    if (b.state === 'flight' || (b.state === 'scored' && this.trail.length)) {
      this.trail.push({ x: bx, y: by });
      if (this.trail.length > 14) this.trail.shift();
      const col = b.perfect ? 0xf3bf50 : 0xf5e6cb;
      for (let i = 1; i < this.trail.length; i++) {
        const a = i / this.trail.length;
        this.ballTrail.lineStyle(a * (b.perfect ? 16 : 9), col, a * (b.perfect ? 0.7 : 0.3));
        this.ballTrail.lineBetween(this.trail[i - 1].x, this.trail[i - 1].y, this.trail[i].x, this.trail[i].y);
      }
    } else this.trail = [];
    this.ballArrow.setVisible(visible && by < -14).setX(Phaser.Math.Clamp(bx, 20, 1260));
    this.hud.update(bx, by);
  }

  // ------------------------------------------------------------ events -> feedback

  private handleEvents(evs: GameEvent[]): void {
    for (const e of evs) {
      this.tutorial?.onEvent(e);
      const p = typeof e.player === 'number' ? this.world.players[e.player] : null;
      switch (e.type) {
        case 'jump': Sound.play('jump'); if (p) this.fx.dust(p.x, p.y, 0.4); break;
        case 'land': Sound.play('land', (e.speed as number) / 900); if (p) this.fx.dust(p.x, p.y, (e.speed as number) > 900 ? 0.7 : 0.45); break;
        case 'floor': case 'wall': Sound.play('bounce', (e.impact as number) / 600); break;
        case 'rim': Sound.play('rim', (e.impact as number) / 700); break;
        case 'board': Sound.play('board', (e.impact as number) / 700); break;
        case 'shot':
          Sound.play('shot');
          if (e.perfect && p) {
            Sound.play('perfect');
            this.fx.callout('PERFECT!', p.x, p.y - 170, '#F3BF50', 34, -4);
          }
          break;
        case 'swipe': Sound.play('swipe'); break;
        case 'steal':
          Sound.play('steal');
          this.fx.callout('STOLEN!', e.x as number, (e.y as number) - 70, '#C9E52A', 46);
          this.fx.burst('star_big', e.x as number, e.y as number, 0.8);
          break;
        case 'block':
          Sound.play('block');
          this.fx.callout(e.stuff ? 'STUFFED!' : 'BLOCKED!', e.x as number, (e.y as number) - 40, '#DB247D', 58, 6);
          this.fx.burst('burst_pow', e.x as number, e.y as number, 0.7);
          this.fx.shake(5);
          this.hitstop = 0.05;
          break;
        case 'dunkStart': Sound.play('jump'); break;
        case 'slam':
          Sound.play('slam');
          this.hitstop = getSettings().reducedMotion ? 0 : 0.08;
          this.fx.shake(11, 200);
          this.fx.burst('rim_burst', e.x as number, (e.y as number) + 4, 0.8);
          this.fx.burst('burst_pow', e.x as number, (e.y as number) - 20, 1.0);
          break;
        case 'score': this.onScore(e); break;
        case 'collapseStart': Sound.play('crack'); break;
        case 'collapse':
          Sound.play('collapse');
          this.fx.collapse(e.x0 as number, e.x1 as number, e.y as number);
          break;
        case 'pad':
          Sound.play('pad');
          this.fx.burst('burst_crown', e.x as number, (e.y as number) - 20, 0.5);
          this.fx.callout('RESCUE PAD!', e.x as number, (e.y as number) - 70, '#7FE6FF', 30, 0);
          break;
        case 'falling':
          Sound.play('fall');
          if (p) this.fx.burst('exclaim', p.x, p.y - 130, 0.6);
          break;
        case 'fall': Sound.play('groan', 0.5); break;
        case 'respawn':
          Sound.play('respawn');
          if (p) this.fx.burst('burst_crown', p.x, 400, 0.45);
          break;
        case 'ready': this.showBanner('READY', '#F5E6CB'); Sound.play('count'); break;
        case 'matchStart': this.showBanner('READY', '#F5E6CB'); Sound.play('count'); this.hud.setScore([0, 0]); break;
        case 'go': this.showBanner('GO!', '#C9E52A', 500); Sound.play('go'); break;
        case 'ballOut': Sound.play('whistle'); this.fx.callout('OUT!', 640, 300, '#F5E6CB', 40, 0); break;
        case 'shotClock': Sound.play('whistle'); this.fx.callout('SHOT CLOCK!', 640, 300, '#FF7849', 44, 0); break;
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
    if (e.swish) Sound.play('swish'); else { Sound.play('swish'); }
    Sound.play('cheer', e.dunk || e.perfect ? 1 : 0.7);
    this.fx.crowd(!!(e.dunk || e.final));
    const txt = e.dunk ? 'SLAM!' : e.perfect && e.swish ? 'SPLASH!' : e.swish ? 'SWISH!' : 'BUCKET!';
    const col = e.dunk ? '#FF7849' : e.perfect ? '#F3BF50' : '#F5E6CB';
    this.fx.callout(txt, h.x + (side === 'left' ? 120 : -120), h.y - 60, col, e.dunk ? 76 : 64, side === 'left' ? -8 : 8);
    if (e.perfect) this.fx.burst('burst_crown', h.x, h.y + 20, 0.7);
    const mx = Math.max(...(e.score as number[]));
    Sound.setIntensity(mx / MATCH.pointsToWin);
    if (e.final) {
      this.slowmo = MATCH.finalSlowMoTime;
      this.fx.shake(8, 300);
    }
  }

  private onMatchOver(): void {
    const w = this.world;
    const human = matchSetup.mode !== 'cpu' || w.winner === 0;
    Sound.play(human ? 'victory' : 'defeat');
    Sound.setIntensity(0);
    const wp = w.players[w.winner as 0 | 1];
    this.fx.confetti(wp.x, wp.y - 120);
    if (this.resultsShown) return;
    this.resultsShown = true;
    this.time.delayedCall(1300, () => {
      this.scene.launch('Results', {
        winner: w.winner, score: [...w.score], chars: [...matchSetup.chars],
        stats: w.players.map((p) => ({ ...p.stats })), mode: matchSetup.mode,
      });
    });
  }

  showBanner(text: string, color: string, ms = 650): void {
    const b = this.banner;
    this.tweens.killTweensOf(b);
    b.setText(text).setColor(color).setVisible(true).setAlpha(1).setScale(0.4).setAngle(-4);
    this.tweens.add({ targets: b, scale: 1, duration: 180, ease: 'Back.out' });
    this.tweens.add({ targets: b, alpha: 0, delay: ms, duration: 220, onComplete: () => b.setVisible(false) });
  }
}

export { CHARACTERS };
