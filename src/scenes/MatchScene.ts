import Phaser from 'phaser';
import { Sound } from '../audio/Sound';
import { CHARACTERS } from '../config/characters';
import { COURT, MATCH, MODES, SIM, VIEW } from '../config/gameplay';
import { CourtView, DEPTH } from '../render/CourtView';
import { Effects } from '../render/Effects';
import { PlayerView } from '../render/PlayerView';
import { ART, RS, setupCamera } from '../render/scale';
import { CPUController } from '../sim/CPU';
import { GameEvent, Input, Item, NO_INPUT, World } from '../sim/World';
import { modifierById } from '../sim/modifiers';
import { ComboHud, Hud, ModifierChip, TouchControls, UltBadges } from '../ui/Hud';
import { comic, PAL } from '../ui/ui';
import { ballKey } from '../art/svgArt';
import { getSettings, matchSetup, setSettings } from '../util/settings';
import { AppState, Lifecycle } from '../util/lifecycle';
import { Tutorial } from './Tutorial';
import { POWER_NAMES, POWER_COLORS } from '../art/itemArt';

type Keys = Record<'w' | 'a' | 's' | 'd' | 'e' | 'up' | 'down' | 'left' | 'right' | 'space' | 'shift', Phaser.Input.Keyboard.Key>;

const ULT_NAMES = { jet: 'SKYBREAKER', brick: 'EARTHSHAKER' } as const;

interface ItemView { c: Phaser.GameObjects.Container; ring?: Phaser.GameObjects.Image; sparks: Phaser.GameObjects.Arc[]; }

export class MatchScene extends Phaser.Scene {
  world!: World;
  private court!: CourtView;
  views: PlayerView[] = [];
  private ball!: Phaser.GameObjects.Image;
  private ballTrail!: Phaser.GameObjects.Graphics;
  private ballArrow!: Phaser.GameObjects.Triangle;
  private trail: { x: number; y: number }[] = [];
  /** visual offset of a just-released ball from its simulated position, so it leaves from the hand */
  private ballOff = { x: 0, y: 0 };
  fx!: Effects;
  hud!: Hud;
  private chip!: ModifierChip;
  private ultBadges!: UltBadges;
  private combo!: ComboHud;
  private touch!: TouchControls;
  private keys!: Keys;
  private cpu: CPUController | null = null;
  /** test hook (window.__cc.autoplay): a second CPU drives player 1 */
  private cpu0: CPUController | null = null;
  private acc = 0;
  private hitstop = 0;
  private slowmo = 0;
  private banner!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private hint?: Phaser.GameObjects.Container;
  private tutorial: Tutorial | null = null;
  private itemViews = new Map<number, ItemView>();
  private lastVx = [0, 0];
  private resultsShown = false;
  private lastNow = 0;
  private framed = false;
  private chars: readonly ['jet' | 'brick', 'jet' | 'brick'] = ['jet', 'brick'];
  private visHandler = () => { if (document.hidden) this.openPause(); };
  /** Phaser can't tell left and right Shift apart, so track Right Shift from the raw key code */
  private rshift = false;
  private keyHandler = (e: Event) => { const k = e as KeyboardEvent; if (k.code === 'ShiftRight') this.rshift = k.type === 'keydown'; };
  /** Match lifecycle state (see util/lifecycle.ts). */
  mstate: AppState = 'MATCH_INITIALIZING';
  /** Real seconds since the winning basket; drives the bounded ending. */
  private endT = -1;
  private onResume = () => { this.lastNow = 0; };

  constructor() { super('Match'); }

  create(): void {
    Lifecycle.liveMatches++;
    Lifecycle.matchesStarted++;
    this.setState('MATCH_INITIALIZING');
    this.endT = -1;
    this.rshift = false;
    setupCamera(this);
    const setup = matchSetup;
    const tut = setup.mode === 'tutorial';
    this.cameras.main.fadeIn(200, 24, 27, 40);
    const touch = this.sys.game.device.input.touch || new URLSearchParams(location.search).has('touch');
    this.world = new World(tut ? { active: [true, false], pointsToWin: 99, mode: 'classic' }
      : { mode: setup.gameMode, seed: (Date.now() & 0xffffff) + 1, touchCombo: [touch, setup.mode === 'versus' ? false : false] });
    this.court = new CourtView(this, this.world);
    this.fx = new Effects(this);
    const labels: [string, string] = setup.mode === 'cpu' ? ['P1', 'CPU'] : ['P1', 'P2'];
    this.chars = tut ? (['jet', 'brick'] as const) : setup.chars;
    this.views = [0, 1].map((i) => new PlayerView(this, this.world, i as 0 | 1, this.chars[i], labels[i]));
    this.ball = this.add.image(0, 0, 'ball_14').setDepth(DEPTH.ball).setScale(ART);
    this.ballTrail = this.add.graphics().setDepth(DEPTH.ball - 1);
    this.ballArrow = this.add.triangle(0, 14, 0, 12, 10, 0, 20, 12, 0xf88a24).setStrokeStyle(3, 0x20212b).setDepth(DEPTH.hud).setVisible(false);
    this.hud = new Hud(this, [this.chars[0], this.chars[1]], labels, () => this.openPause(), tut, this.world.pointsToWin);
    this.chip = new ModifierChip(this);
    this.touch = new TouchControls(this, new URLSearchParams(location.search).has('touch'));
    const keyLabels: [string, string] = [this.touch.visible ? 'TAP ULT' : 'PRESS  E', setup.mode === 'cpu' ? '' : 'R-SHIFT'];
    this.ultBadges = new UltBadges(this, keyLabels);
    this.combo = new ComboHud(this);
    this.banner = comic(this, VIEW.w / 2, 230, '', 76, '#FFF5E7', 10).setDepth(DEPTH.fx + 5).setVisible(false);
    this.sub = comic(this, VIEW.w / 2, 285, '', 24, '#FFF5E7', 5).setDepth(DEPTH.fx + 5).setVisible(false);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ w: K.W, a: K.A, s: K.S, d: K.D, e: K.E, up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, space: K.SPACE, shift: K.SHIFT }) as Keys;
    kb.addCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.SPACE]);
    kb.on('keydown-ESC', () => this.openPause());
    kb.on('keydown-P', () => this.openPause());

    this.cpu = setup.mode === 'cpu' ? new CPUController(1, setup.difficulty, (Date.now() & 0xffff) + 1) : null;
    this.cpu0 = !tut && (window as any).__cc?.autoplay ? new CPUController(0, 'hard', (Date.now() & 0xfff) + 7) : null;
    this.tutorial = tut ? new Tutorial(this, this.world) : null;
    this.acc = 0; this.hitstop = 0; this.slowmo = 0; this.resultsShown = false; this.lastNow = 0; this.framed = false;
    this.itemViews.clear();
    this.events.on('resume', this.onResume);
    this.trail = [];
    if (!tut && !this.touch.visible && (getSettings().matchesPlayed ?? 0) < 3) this.showControlsHint();
    Sound.music('match');
    Sound.setIntensity(0);
    Lifecycle.listen('Match', document, 'visibilitychange', this.visHandler);
    Lifecycle.listen('Match', window, 'keydown', this.keyHandler);
    Lifecycle.listen('Match', window, 'keyup', this.keyHandler);
    // Teardown. Phaser's own plugins (cameras, tweens, timers, keyboard, display
    // list) clean themselves up on shutdown and may already be gone when this
    // runs, so it must only release what this scene owns outside Phaser.
    // (V3 touched the camera here; the camera manager had already been torn
    // down, the handler threw inside Phaser's scene queue and every exit from
    // a match froze the game.)
    this.events.once('shutdown', () => {
      Lifecycle.release('Match');
      this.events.off('resume', this.onResume);
      this.cpu = null; this.cpu0 = null;
      this.tutorial = null;
      this.itemViews.clear();
      this.views = [];
      Lifecycle.liveMatches--;
    });
    this.handleEvents(this.world.drainEvents());
  }

  /** Controls reminder for a player's first few matches; it disappears after the first basket. */
  private showControlsHint(): void {
    const c = this.add.container(VIEW.w / 2, VIEW.h - 34).setDepth(DEPTH.hud);
    const g = this.add.graphics();
    g.fillStyle(PAL.uiDark, 0.92).fillRoundedRect(-330, -22, 660, 44, 12);
    g.lineStyle(3, PAL.outline).strokeRoundedRect(-330, -22, 660, 44, 12);
    const versus = matchSetup.mode === 'versus';
    const txt = versus ? 'P1  A D  W jump  S shoot  E ult        P2  ← →  ↑ jump  ↓ shoot  R-SHIFT ult'
      : 'A D MOVE    W JUMP    TAP S QUICK SHOT    HOLD S TIMED SHOT    E ULT';
    c.add([g, comic(this, 0, 1, txt, versus ? 18 : 20, '#FFF5E7', 0)]);
    this.hint = c;
  }

  private setState(next: AppState, why = ''): void {
    this.mstate = next;
    Lifecycle.set(next, why);
  }

  /** True while the match is being played (pause and player input allowed). */
  get live(): boolean {
    return this.mstate === 'ROUND_START' || this.mstate === 'PLAYING' || this.mstate === 'ROUND_END' || this.mstate === 'ULTIMATE_CINEMATIC';
  }

  openPause(): void {
    if (!this.scene.isActive() || !this.live) return;
    Sound.play('back');
    this.scene.pause();
    this.scene.launch('Pause');
  }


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
        ult: k.e.isDown || !!t.ult || (solo && this.rshift),
      };
    }
    return { left: k.left.isDown, right: k.right.isDown, jump: k.up.isDown, shoot: k.down.isDown, ult: this.rshift };
  }

  update(): void {
    const now = performance.now();
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 1 / 60;
    this.lastNow = now;
    this.touch.update();
    const reduced = getSettings().reducedMotion;
    if (this.mstate === 'MATCH_ENDING') this.updateEnding(dt);
    // once the results are up the simulation is frozen; the scene keeps rendering
    // (idle and victory animation) and the results scene owns all input
    const simulate = this.mstate !== 'RESULTS' && this.mstate !== 'TRANSITIONING';
    if (!simulate) { /* nothing to step */ }
    else if (this.hitstop > 0) this.hitstop -= dt;
    else {
      let scale = 1;
      if (this.slowmo > 0) { this.slowmo -= dt; scale = reduced ? 1 : MATCH.finalSlowMo; }
      this.acc += dt * scale * ((window as any).__cc?.timeScale ?? 1);
      let steps = 0;
      while (this.acc >= SIM.dt && steps < SIM.maxStepsPerFrame) {
        const playing = this.live;
        const i0 = !playing ? NO_INPUT : this.cpu0 ? this.cpu0.update(this.world, SIM.dt) : this.readInput(0);
        const i1 = !playing ? NO_INPUT : this.cpu ? this.cpu.update(this.world, SIM.dt) : this.readInput(1);
        this.world.step([i0, i1]);
        this.handleEvents(this.world.drainEvents());
        this.acc -= SIM.dt;
        steps++;
      }
      if (steps === SIM.maxStepsPerFrame) this.acc = 0;
    }
    if (this.live || this.mstate === 'MATCH_INITIALIZING') this.trackPhase();
    this.render(dt);
    this.tutorial?.update(dt);
  }

  private render(dt: number): void {
    const w = this.world;
    const t = this.time.now / 1000;
    this.court.update(t, getSettings().reducedMotion);
    for (const v of this.views) v.update(dt);
    this.fx.update(dt);
    for (const p of w.players) {
      if (p.grounded && Math.abs(p.vx) > 150 && Math.sign(p.vx) !== Math.sign(this.lastVx[p.idx]) && this.lastVx[p.idx] !== 0) Sound.play('squeak');
      this.lastVx[p.idx] = p.vx;
    }
    this.renderItems(t);
    // Skybreaker energy ribbon follows JET's ball hand through the spin
    if (w.ult && w.ult.stage === 'launch' && !w.ult.slammed && this.chars[w.ult.player] === 'jet') {
      const v = this.views[w.ult.player];
      const hp = v.rig.toWorld(v.rig.fistF);
      this.fx.trail(hp.x, hp.y, [0x17b5b4, 0xff8035], t);
    }
    // the one and only basketball
    const b = w.ball;
    let bx = b.x, by = b.y, visible = true;
    if (b.owner >= 0) {
      const pos = this.views[b.owner].ballPos;
      if (pos) { bx = pos.x; by = pos.y; } else visible = false;
    }
    if (w.ult && w.ult.player === b.owner && !this.views[b.owner].ballPos) visible = false;
    // a released shot starts exactly where the hands were and eases onto its true path in a few frames
    if (b.owner < 0 && (this.ballOff.x || this.ballOff.y)) {
      const k = Math.exp(-dt * 24);
      this.ballOff.x *= k; this.ballOff.y *= k;
      if (Math.abs(this.ballOff.x) + Math.abs(this.ballOff.y) < 0.3) this.ballOff = { x: 0, y: 0 };
      bx += this.ballOff.x; by += this.ballOff.y;
    } else if (b.owner >= 0) this.ballOff = { x: 0, y: 0 };
    const r = w.cfg.b.radius;
    // the ball variant for this round, drawn at exactly its collision radius
    const ids = w.modifier.parts.map((d) => d.id);
    const bk = ballKey(ids.includes('heavy') ? 'heavy' : ids.includes('bounce') ? 'bounce' : 'normal', r);
    if (this.ball.texture.key !== bk.key) this.ball.setTexture(bk.key);
    this.ball.setVisible(visible).setPosition(bx, by).setScale(ART * bk.scale);
    if (b.owner < 0) this.ball.rotation += (b.vx / r) * dt * (w.ballSlowT > 0 && b.state === 'loose' ? 0.35 : 1);
    else this.ball.rotation += dt * 4 * w.players[b.owner as 0 | 1].facing;
    this.ballTrail.clear();
    if (w.ballSlowT > 0 && b.state === 'loose') this.ballTrail.lineStyle(4, 0x8fd3ff, 0.9).strokeCircle(bx, by, r + 6);
    if (b.state === 'flight' || (b.state === 'scored' && this.trail.length)) {
      this.trail.push({ x: bx, y: by });
      if (this.trail.length > 9) this.trail.shift();
      const col = b.perfect ? 0x83e96c : 0xfff5e7;
      for (let i = 1; i < this.trail.length; i++) {
        const a = i / this.trail.length;
        this.ballTrail.lineStyle(a * (b.perfect ? 12 : 7) * r / 14, col, a * (b.perfect ? 0.6 : 0.25));
        this.ballTrail.lineBetween(this.trail[i - 1].x, this.trail[i - 1].y, this.trail[i].x, this.trail[i].y);
      }
    } else this.trail = [];
    this.ballArrow.setVisible(visible && by < -12).setX(Phaser.Math.Clamp(bx, 20, VIEW.w - 20));
    // HUD bits
    const owns: [boolean, boolean] = [b.owner === 0, b.owner === 1];
    this.ultBadges.update(t, [w.players[0].ultCharge, w.players[1].ultCharge], owns);
    this.touch.setContext(w.players[0].ultCharge && owns[0] && w.phase === 'play', !!w.ult && w.ult.player === 0 && w.ult.stage === 'combo');
    if (w.ult && w.ult.stage === 'combo') this.combo.update(w.ult.seq, w.ult.idx, w.ult.timeLeft, w.ult.total, w.ult.mistakes, t);
  }

  /** Power-up tokens bob gently; the Collapse Ball gets a spinning flame ring and a few sparks. */
  private renderItems(t: number): void {
    const w = this.world;
    const live = new Set(w.items.map((i) => i.id));
    for (const [id, v] of this.itemViews) if (!live.has(id)) { v.c.destroy(); this.itemViews.delete(id); }
    for (const it of w.items) {
      let v = this.itemViews.get(it.id);
      if (!v) v = this.makeItemView(it);
      const bob = Math.sin(t * 3 + it.id) * 5;
      v.c.setPosition(it.x, it.y + bob);
      const left = it.life - it.age;
      v.c.setAlpha(left < 2 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 10)) : 1);
      if (v.ring) v.ring.rotation += 0.03;
      v.sparks.forEach((s, i) => { const a = t * 2.2 + (i / v!.sparks.length) * Math.PI * 2; s.setPosition(Math.cos(a) * 40, Math.sin(a) * 40 * 0.6); });
    }
  }

  private makeItemView(it: Item): ItemView {
    const c = this.add.container(it.x, it.y).setDepth(DEPTH.ball - 2);
    const v: ItemView = { c, sparks: [] };
    if (it.kind === 'collapse') {
      v.ring = this.add.image(0, 0, 'flame_ring').setScale(ART * 0.95);
      const orb = this.add.image(0, 0, 'collapse_ball').setScale(ART * 0.95);
      for (let i = 0; i < 5; i++) v.sparks.push(this.add.circle(0, 0, 3.5, 0xffc647).setStrokeStyle(1.5, 0x20212b));
      c.add([v.ring, orb, ...v.sparks]);
    } else {
      c.add(this.add.image(0, 0, `pu_${it.kind}`).setScale(ART * 0.95));
    }
    c.setScale(0.2);
    this.tweens.add({ targets: c, scale: 1, duration: 260, ease: 'Back.out' });
    this.itemViews.set(it.id, v);
    return v;
  }

  /** Short camera push-in on the ultimate, always restored to the exact framing afterwards. */
  private frame(on: boolean, x = 640, y = 360, instant = false): void {
    const cam = this.cameras.main;
    if (instant) {
      // hard reset: cancel any running zoom/pan and restore the exact default framing
      this.framed = false;
      cam.zoomEffect.reset(); cam.panEffect.reset();
      setupCamera(this);
      return;
    }
    if (getSettings().reducedMotion) return;
    if (on && !this.framed) {
      this.framed = true;
      cam.zoomTo(RS * 1.06, 220, 'Sine.easeOut', true);
      cam.pan(Phaser.Math.Clamp(x, 610, 670), Phaser.Math.Clamp(y, 345, 375), 220, 'Sine.easeOut', true);
    } else if (!on && this.framed) {
      this.framed = false;
      cam.zoomTo(RS, 200, 'Sine.easeOut', true);
      cam.pan(VIEW.w / 2, VIEW.h / 2, 200, 'Sine.easeOut', true);
    }
  }

  // ------------------------------------------------------------ events -> feedback

  private handleEvents(evs: GameEvent[]): void {
    for (const e of evs) {
      this.tutorial?.onEvent(e);
      const p = typeof e.player === 'number' ? this.world.players[e.player] : null;
      const pi = e.player as 0 | 1;
      switch (e.type) {
        case 'jump': Sound.play('jump'); break;
        case 'doubleJump': Sound.play('doubleJump'); this.views[pi].spinOnce(); this.fx.dust(e.x as number, (e.y as number) + 4, 0.5); break;
        case 'land': Sound.play('land', (e.speed as number) / 900); if (p && (e.speed as number) > 700) this.fx.dust(p.x, p.y, 0.6); break;
        case 'floor': case 'wall': Sound.play('bounce', (e.impact as number) / 600); break;
        case 'rim': Sound.play('rim', (e.impact as number) / 700); break;
        case 'board': Sound.play('board', (e.impact as number) / 700); break;
        case 'shot': {
          Sound.play(e.shot === 'quick' ? 'quick' : 'shot');
          const hold = this.views[pi].lastHold;
          if (hold) this.ballOff = { x: hold.x - (e.x as number), y: hold.y - (e.y as number) };
          if (e.perfect && p) {
            Sound.play('perfect');
            this.fx.perfectRing(e.x as number, e.y as number);
            this.fx.callout('PERFECT RELEASE!', p.x, p.y - 220, '#83E96C', 30, -4);
          }
          break;
        }
        case 'pumpFake': Sound.play('pumpFake'); if (p) this.fx.callout('PUMP FAKE', p.x, p.y - 215, '#FFF5E7', 24, 3); break;
        case 'crossover': Sound.play('crossover'); if (p) { this.fx.dust(p.x, p.y, 0.55); this.fx.callout('CROSSOVER', p.x, p.y - 215, '#FFF5E7', 24, -3); } break;
        case 'swipe': Sound.play('swipe'); break;
        case 'steal':
          this.views[pi].reactWith('confident', 0.6); this.views[1 - pi].reactWith('surprised', 0.7);
          Sound.play('steal');
          this.fx.callout('STEAL!', e.x as number, (e.y as number) - 120, '#CBE739', 40);
          break;
        case 'block':
          this.views[pi].reactWith('celebrating', 0.5); this.views[1 - pi].reactWith('surprised', 0.8);
          Sound.play('block');
          this.fx.callout(e.stuff ? 'STUFFED!' : 'BLOCKED!', e.x as number, (e.y as number) - 50, '#FFC647', 48, 5);
          this.fx.swat(e.x as number, e.y as number, this.world.players[pi].facing);
          this.hitstop = 0.04;
          break;
        case 'dunkStart': Sound.play('jump'); break;
        case 'slam':
          Sound.play('slam');
          this.hitstop = getSettings().reducedMotion ? 0 : 0.07;
          this.fx.shake(8, 160);
          this.fx.burst(e.x as number, (e.y as number) - 6, 1.1);
          this.fx.ticks(e.x as number, (e.y as number) - 6, 0xff8035, 8, 26, 70, 5);
          break;
        case 'score': this.onScore(e); break;
        case 'collapseStart': Sound.play('crack'); break;
        case 'collapse':
          Sound.play('collapse');
          this.fx.shatter(e.x0 as number, e.x1 as number, e.y as number);
          break;
        case 'crumbleWarn': Sound.play('crumbleWarn'); this.fx.callout('!', e.x as number, (e.y as number) - 40, '#FFC647', 40, 0); break;
        case 'repairStart': Sound.play('repair'); break;
        case 'repaired': this.fx.dust((e.x0 as number) + 48, e.y as number, 0.8); this.fx.callout('REPAIRED!', (e.x0 as number) + 48, (e.y as number) - 50, '#FFC647', 28, 0); break;
        case 'pad':
          Sound.play('pad');
          this.fx.callout('STEPPING PAD', e.x as number, (e.y as number) - 60, '#FFC647', 26, 0);
          break;
        case 'itemSpawn': {
          const k = e.kind as string;
          Sound.play(k === 'collapse' ? 'collapseSpawn' : 'itemSpawn');
          if (k === 'collapse') this.fx.callout('COLLAPSE BALL!', e.x as number, (e.y as number) - 60, '#FFC647', 38, -3);
          break;
        }
        case 'itemCollect': {
          const k = e.kind as string;
          if (k === 'collapse') {
            Sound.play('ultReady');
            this.views[pi].reactWith('celebrating', 0.9);
            this.fx.pickup(e.x as number, e.y as number, 0xffc647);
            this.fx.callout('ULTIMATE READY!', e.x as number, (e.y as number) - 70, '#FFC647', 40, -3);
            this.views[pi].rig.root.setAlpha(1);
            this.flashPlayer(pi);
          } else {
            Sound.play('itemCollect');
            this.fx.pickup(e.x as number, e.y as number, POWER_COLORS[k]);
            this.views[pi].reactWith('confident', 0.6);
            this.fx.callout(POWER_NAMES[k] + '!', e.x as number, (e.y as number) - 50, '#' + POWER_COLORS[k].toString(16).padStart(6, '0'), 30, 0);
          }
          break;
        }
        case 'effectEnd': Sound.play('effectEnd'); break;
        case 'ultStart': {
          Sound.play('ultStart');
          const ch = this.chars[pi];
          const keys = this.isTouchPlayer(pi) ? 'USE THE ON-SCREEN BUTTONS' : pi === 0 ? 'W A S D' : '↑ ← ↓ →';
          this.combo.show(ULT_NAMES[ch] + '!', CHARACTERS[ch].css, matchSetup.mode === 'cpu' && pi === 1 ? '' : keys);
          if (p) this.frame(true, p.x, p.y - 100);
          this.fx.burst(p!.x, p!.y - 80, 1.4);
          break;
        }
        case 'comboHit': Sound.play('comboHit', (e.idx as number) / 2); this.fx.shake(2, 60); break;
        case 'comboMiss': Sound.play('comboMiss'); break;
        case 'ultLaunch':
          this.combo.hide(e.success ? 'ok' : 'fail');
          if (e.success && p) { this.fx.dust(p.x, p.y, 1); if (this.chars[pi] === 'brick') this.fx.shockwave(p.x, p.y, 0xc5e43c); }
          if (e.success) Sound.play('jump');
          break;
        case 'ultFail': Sound.play('ultFail'); Sound.play('rim', 1); this.fx.callout('CLANK!', e.x as number, (e.y as number) - 40, '#FF5A4D', 44, 6); break;
        case 'ultSlam': {
          Sound.play('ultSlam');
          this.hitstop = getSettings().reducedMotion ? 0 : 0.12;
          this.fx.shake(14, 320);
          const jetUlt = this.chars[pi] === 'jet';
          this.fx.endTrail();
          this.fx.impactFrame(e.x as number, e.y as number, jetUlt ? 0x17b5b4 : 0xc5e43c);
          this.fx.burst(e.x as number, e.y as number, 1.6);
          if (!jetUlt) this.fx.shockwave(e.x as number + (this.world.players[pi].attack === 'right' ? -60 : 60), COURT.floorY, 0xc5e43c);
          this.fx.callout(ULT_NAMES[this.chars[pi]] + '!', e.x as number + (this.world.players[pi].attack === 'right' ? -180 : 180), (e.y as number) - 90, CHARACTERS[this.chars[pi]].css, 58, -5);
          this.frame(false);
          break;
        }
        case 'ultEnd': this.frame(false); this.fx.endTrail(); break;
        case 'falling': Sound.play('fall'); break;
        case 'fall': Sound.play('groan', 0.35); this.views[pi].reactWith('frustrated', 1.6); break;
        case 'respawn': Sound.play('respawn'); break;
        case 'round': this.onRound(e); break;
        case 'ready': Sound.play('count'); break;
        case 'matchStart': this.hud.setScore([0, 0]); break;
        case 'go': this.showBanner('GO!', '#CBE739', '', 380); Sound.play('go'); break;
        case 'ballOut': Sound.play('whistle'); break;
        case 'shotClock':
          Sound.play('whistle');
          this.fx.callout(e.potato ? 'TOO HOT!' : 'SHOT CLOCK', VIEW.w / 2, 200, '#FFC647', 36, 0);
          break;
        case 'ballReset': Sound.play('whistle'); break;
        case 'matchOver': this.onMatchOver(); break;
      }
    }
  }

  private isTouchPlayer(i: number): boolean { return i === 0 && this.touch.visible; }

  private flashPlayer(i: 0 | 1): void {
    const r = this.views[i].rig.root;
    this.tweens.add({ targets: r, alpha: 0.4, duration: 70, yoyo: true, repeat: 3 });
  }

  /** New round: announce the modifier (short), tint the sky, update the HUD chip. */
  private onRound(e: GameEvent): void {
    const ids = (e.parts as string[]) ?? [];
    const head = modifierById(e.id as string)!;
    const mods = ids.map((id) => modifierById(id)!);
    const tint = mods.length ? mods[mods.length - 1].tint : 0x000000;
    this.court.setTint(tint, mods.length ? 0.14 : 0);
    if (!MODES[this.world.mode].modifiers) { this.showBanner('READY', '#FFF5E7', '', 450); return; }
    const icons = mods.length ? mods.map((m) => m.id) : ['normal'];
    const name = mods.length > 1 ? `${mods[0].name} + ${mods[1].name}` : head.name;
    this.chip.set(mods.length > 1 ? 'NO RULES' : head.name, icons, head.color);
    const desc = mods.length > 1 ? name : head.desc;
    this.showBanner(head.name + (head.id === 'normal' ? '' : '!'), '#' + head.color.toString(16).padStart(6, '0'), desc, 700);
    if (!e.opening) Sound.play('modifier');
  }

  private onScore(e: GameEvent): void {
    const side = e.side as 'left' | 'right';
    const h = this.court.hoopCenter(side);
    this.hud.setScore(e.score as [number, number], e.player as 0 | 1);
    this.court.swishNet(side, !!e.dunk);
    Sound.play('swish');
    if (e.dunk || e.final) Sound.play('cheer', e.ultimate ? 1 : 0.6);
    const txt = e.ultimate ? '+2 POINTS!' : e.dunk ? 'DUNK!' : e.perfect && e.swish ? 'PERFECT SWISH!' : e.swish ? 'SWISH!' : 'BUCKET!';
    const col = e.ultimate ? '#FFC647' : e.dunk ? '#FF8035' : e.perfect ? '#83E96C' : '#FFF5E7';
    this.fx.callout(txt, h.x + (side === 'left' ? 160 : -160), h.y - (e.ultimate ? 20 : 80), col, e.dunk ? 52 : 44, side === 'left' ? -6 : 6);
    if (this.hint) { const hint = this.hint; this.hint = undefined; this.tweens.add({ targets: hint, alpha: 0, duration: 300, onComplete: () => hint.destroy() }); }
    Sound.setIntensity(Math.max(...(e.score as number[])) / this.world.pointsToWin);
    if (e.final) { this.slowmo = MATCH.finalSlowMoTime; this.beginEnding(); }
  }

  private onMatchOver(): void {
    const w = this.world;
    const human = matchSetup.mode !== 'cpu' || w.winner === 0;
    Sound.play(human ? 'victory' : 'defeat');
    Sound.setIntensity(0);
    for (const v of this.views) v.setOutcome(v.idx === w.winner ? 'win' : 'lose');
    const wp = w.players[w.winner === 1 ? 1 : 0];
    this.fx.confetti(wp.x, wp.y - 140, [CHARACTERS[this.chars[wp.idx]].color, 0xffc647, 0xf4e9d8]);
  }

  /**
   * The winning basket has gone in. Lock the match down: no more player input or
   * CPU decisions, no ultimate framing, no pause. The simulation keeps running
   * (input-free) just long enough for the ball to drop and the world to report
   * 'over', then the results appear. A watchdog guarantees the results appear
   * within a bounded time no matter what state the world is in.
   */
  private beginEnding(): void {
    if (this.mstate === 'MATCH_ENDING' || this.mstate === 'RESULTS' || this.mstate === 'TRANSITIONING') return;
    this.setState('MATCH_ENDING', 'winning basket');
    this.endT = 0;
    this.cpu = null; this.cpu0 = null;
    this.combo.hide('ok');
    this.touch.setContext(false, false);
    this.frame(false);
    if (this.hint) { this.hint.destroy(); this.hint = undefined; }
    setSettings({ matchesPlayed: (getSettings().matchesPlayed ?? 0) + 1 });
  }

  private updateEnding(dt: number): void {
    this.endT += dt;
    const over = this.world.phase === 'over';
    if ((over && this.endT >= MATCH.resultsDelay) || this.endT >= MATCH.resultsWatchdog) this.showResults();
  }

  private showResults(): void {
    if (this.mstate !== 'MATCH_ENDING') return;
    const w = this.world;
    // restore normal time and framing before handing over
    this.slowmo = 0; this.hitstop = 0; this.acc = 0;
    this.time.timeScale = 1; this.tweens.timeScale = 1;
    this.frame(false, 0, 0, true);
    this.setState('RESULTS');
    const winner = w.winner >= 0 ? w.winner : (w.score[0] >= w.score[1] ? 0 : 1);
    this.scene.launch('Results', {
      winner, score: [...w.score], chars: [...this.chars],
      stats: w.players.map((p) => ({ ...p.stats })), mode: matchSetup.mode, gameMode: w.mode,
    });
  }

  /** Mirror the world's phase into the lifecycle state while the match is live. */
  private trackPhase(): void {
    const ph = this.world.phase;
    const next: AppState = ph === 'ready' ? 'ROUND_START' : ph === 'play' ? 'PLAYING' : ph === 'scored' ? 'ROUND_END' : ph === 'ultimate' ? 'ULTIMATE_CINEMATIC' : this.mstate;
    if (next !== this.mstate) this.setState(next);
  }

  /** Test hook: jump the score close to the end so a regression run reaches the results quickly. */
  debugSetScore(a: number, b: number): void { this.world.score = [a, b]; this.hud.setScore([a, b]); }

  /** Called by the results scene just before it leaves. */
  leaving(): void { this.setState('TRANSITIONING', 'leaving match'); }

  showBanner(text: string, color: string, sub = '', ms = 600): void {
    const b = this.banner, s = this.sub;
    this.tweens.killTweensOf([b, s]);
    b.setText(text).setColor(color).setVisible(true).setAlpha(1).setScale(0.5).setAngle(-3);
    s.setText(sub).setVisible(!!sub).setAlpha(1);
    this.tweens.add({ targets: b, scale: 1, duration: 160, ease: 'Back.out' });
    this.tweens.add({ targets: [b, s], alpha: 0, delay: ms, duration: 200, onComplete: () => { b.setVisible(false); s.setVisible(false); } });
  }
}

export { CHARACTERS };
