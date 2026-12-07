// Match lifecycle regression tests, run in a real browser.
//
//   npm run test:browser            (starts its own Vite server)
//   CHROME=/path/to/chrome npm run test:browser
//
// Every test drives the game the way a player does: real mouse clicks on the
// results buttons, real key presses, real touch taps. Matches are played by the
// CPU (and, where a test needs player 1 to win by a normal basket, by a second
// CPU through the __cc.autoplay hook). To keep the run short the score is
// moved close to the target first; the winning basket itself is always scored
// through normal play.

import { createServer } from 'vite';
import { chromium } from 'playwright';

const ROOT = new URL('../../', import.meta.url).pathname;
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199, host: '127.0.0.1' } });
await server.listen();
const launch = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] };
if (process.env.CHROME) launch.executablePath = process.env.CHROME;
const browser = await chromium.launch(launch);

const results = [];
let page, errors;

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: !!opts.touch });
  page = await ctx.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('courtcollapse.settings.v1', JSON.stringify({ tutorialDone: true, matchesPlayed: 9, muted: true }));
  });
  await page.goto('http://127.0.0.1:5199/' + (opts.touch ? '?touch' : ''));
  await page.waitForFunction(() => window.__game?.scene.isActive('Menu'), null, { timeout: 30000 });
  await page.evaluate((ts) => { window.__cc.timeScale = ts; }, opts.timeScale ?? 4);
  return ctx;
}

const probe = () => page.evaluate(() => window.__cc.probe());
const waitState = (s, timeout = 60000) => page.waitForFunction((s) => window.__cc.lifecycle.state === s, s, { timeout });
const waitMatchState = (s, timeout = 60000) => page.waitForFunction((s) => window.__game.scene.getScene('Match').mstate === s && window.__cc.lifecycle.state === s, s, { timeout });

/** Screen position of a ComicButton (by label) in a scene. */
async function buttonXY(sceneKey, label) {
  return page.evaluate(([k, label]) => {
    const g = window.__game, s = g.scene.getScene(k);
    const b = s.children.list.find((o) => o.label?.text === label);
    if (!b) return null;
    const cam = s.cameras.main, r = g.canvas.getBoundingClientRect();
    const sx = r.width / g.scale.width, sy = r.height / g.scale.height;
    return { x: r.left + (b.x - cam.worldView.x) * cam.zoom * sx, y: r.top + (b.y - cam.worldView.y) * cam.zoom * sy };
  }, [sceneKey, label]);
}
async function click(sceneKey, label) {
  const p = await buttonXY(sceneKey, label);
  if (!p) throw new Error(`no button ${label} in ${sceneKey}`);
  await page.mouse.click(p.x, p.y);
}

/** Start a match straight from the menu (the menu path itself is covered by the menu-cycle test). */
async function startMatch(setup) {
  await page.evaluate((setup) => {
    Object.assign(window.__cc.matchSetup, { mode: 'cpu', gameMode: 'classic', difficulty: 'hard', chars: ['jet', 'brick'] }, setup);
    window.__cc.autoplay = !!setup.autoplay;
    const g = window.__game;
    const cur = g.scene.getScenes(true)[0];
    cur.scene.start('Match');
  }, setup);
  await waitMatchState('PLAYING');
}

/** Put the score one basket (or one ultimate) from the end. */
async function nearWin(a, b) {
  await page.evaluate(([a, b]) => window.__game.scene.getScene('Match').debugSetScore(a, b), [a, b]);
}

/** Checks that a freshly started match is clean: one of everything, nothing left over. */
let baseline = null;
async function assertFreshMatch(label) {
  await waitMatchState('PLAYING');
  const p = await probe();
  const m = p.match;
  const bad = [];
  if (p.liveMatches !== 1) bad.push(`liveMatches=${p.liveMatches}`);
  if (p.active.join() !== 'Match') bad.push(`active=${p.active.join()}`);
  if (p.domListeners !== 3) bad.push(`domListeners=${p.domListeners}`);
  if (m.balls !== 1) bad.push(`balls=${m.balls}`);
  if (m.score.join() !== '0,0') bad.push(`score=${m.score}`);
  if (m.broken !== 0) bad.push(`broken=${m.broken}`);
  if (m.ult || m.ultCharge.some(Boolean)) bad.push('ultimate state leaked');
  if (m.effects.some(Boolean)) bad.push('power-up effect leaked');
  if (Math.abs(m.zoom - (await page.evaluate(() => window.__cc.RS))) > 1e-6) bad.push(`zoom=${m.zoom}`);
  if (m.timeScale !== 1) bad.push(`timeScale=${m.timeScale}`);
  const sig = { sceneEvents: m.sceneEvents, keyListeners: m.keyListeners };
  if (!baseline) baseline = sig;
  else for (const k of Object.keys(sig)) if (sig[k] !== baseline[k]) bad.push(`${k} ${baseline[k]} -> ${sig[k]}`);
  if (bad.length) throw new Error(`${label}: ${bad.join(', ')}`);
  return p;
}

async function finishAndWaitResults(timeout = 90000) {
  await waitState('RESULTS', timeout);
  await page.waitForFunction(() => window.__game.scene.isActive('Results'));
  await page.waitForTimeout(320); // results ignore input for the first 250 ms
}

async function test(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').some((k) => name.includes(k))) return;
  const t0 = Date.now();
  let ctx;
  try {
    ctx = await fn();
    if (errors.length) throw new Error('page errors: ' + errors.slice(0, 3).join(' | '));
    results.push({ name, ok: true, s: (Date.now() - t0) / 1000 });
    console.log(`  ok   ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`  FAIL ${name}\n       ${e.message.split('\n')[0]}`);
    try { await page.screenshot({ path: `/tmp/fail-${name.replace(/\W+/g, '_')}.png` }); } catch {}
  } finally {
    try { await (ctx ?? page?.context())?.close(); } catch {}
  }
}

console.log('Court Collapse lifecycle tests');

await test('classic: CPU wins by a normal basket, results interactive, rematch', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'classic' });
  await assertFreshMatch('first match');
  await nearWin(0, 4);
  await finishAndWaitResults();
  const p = await probe();
  if (p.match.mstate !== 'RESULTS' || p.match.phase !== 'over') throw new Error('expected RESULTS/over, got ' + p.match.mstate + '/' + p.match.phase);
  await click('Results', 'REMATCH');
  await assertFreshMatch('after rematch');
  return ctx;
});

await test('chaos: player 1 wins by a normal basket with a modifier active', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'chaos', autoplay: true });
  await page.evaluate(() => window.__game.scene.getScene('Match').world.forceModifier(['hoops']));
  await nearWin(6, 0);
  await page.evaluate(() => { window.__game.scene.getScene('Match').cpu = null; }); // P2 stands still so P1 scores
  await finishAndWaitResults();
  const p = await probe();
  if (p.match.score[0] !== 7) throw new Error('P1 should have won 7-x, got ' + p.match.score);
  if (!p.match.modifier.includes('hoops')) throw new Error('modifier was not active at the end: ' + p.match.modifier);
  await click('Results', 'REMATCH');
  await assertFreshMatch('after rematch');
  return ctx;
});

await test('win while a power-up is active', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'chaos' });
  await page.evaluate(() => { const w = window.__game.scene.getScene('Match').world; w.players[1].effects.turbo = 30; });
  await nearWin(0, 6);
  await finishAndWaitResults();
  const p = await probe();
  if (!p.match.effects[1]) throw new Error('turbo should still be active when the match ended');
  await click('Results', 'REMATCH');
  await assertFreshMatch('after rematch (effects must be cleared)');
  return ctx;
});

await test('player 1 wins with an ultimate dunk (keyboard combo)', async () => {
  const ctx = await open({ timeScale: 1 });
  await startMatch({ gameMode: 'chaos' });
  await nearWin(5, 0);
  // hand P1 the Collapse Ball charge and the basketball, then do the combo with real key presses
  await page.evaluate(() => {
    const m = window.__game.scene.getScene('Match'); const w = m.world;
    m.cpu = null;
    w.players[0].ultCharge = true;
    w.ball.owner = 0; w.ball.state = 'held'; w.ball.lastTouch = 0;
  });
  await page.keyboard.press('e');
  await waitMatchState('ULTIMATE_CINEMATIC', 5000);
  const seq = await page.evaluate(() => window.__game.scene.getScene('Match').world.ult.seq);
  const key = { up: 'w', down: 's', left: 'a', right: 'd' };
  // hold each key like a person does (long enough to span a frame even in a slow software-rendered browser)
  for (const d of seq) { await page.keyboard.down(key[d]); await page.waitForTimeout(180); await page.keyboard.up(key[d]); await page.waitForTimeout(140); }
  await finishAndWaitResults(20000);
  const p = await probe();
  if (p.match.score[0] !== 7) throw new Error('ultimate should have won 7-0, got ' + p.match.score);
  if (Math.abs(p.match.zoom - (await page.evaluate(() => window.__cc.RS))) > 1e-6) throw new Error('camera still zoomed on results: ' + p.match.zoom);
  await click('Results', 'MAIN MENU');
  await waitState('MAIN_MENU');
  const q = await probe();
  if (q.liveMatches !== 0 || q.domListeners !== 0) throw new Error(`leaked match after menu: ${JSON.stringify(q)}`);
  return ctx;
});

await test('CPU wins with an ultimate dunk', async () => {
  const ctx = await open({ timeScale: 2 });
  await startMatch({ gameMode: 'chaos' });
  await nearWin(0, 5);
  await page.evaluate(() => {
    const w = window.__game.scene.getScene('Match').world;
    w.players[1].ultCharge = true; w.ball.owner = 1; w.ball.state = 'held'; w.ball.lastTouch = 1;
  });
  await page.waitForFunction(() => window.__game.scene.getScene('Match').world.players[1].stats.ultimates > 0 || window.__cc.lifecycle.state === 'RESULTS', null, { timeout: 30000 });
  await finishAndWaitResults(30000);
  await page.keyboard.press('Enter'); // REMATCH is focused by default
  await assertFreshMatch('rematch via Enter');
  return ctx;
});

await test('pause and resume before winning', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'classic' });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game.scene.isActive('Pause') && window.__game.scene.isPaused('Match'));
  const t1 = (await probe()).match.time;
  await page.waitForTimeout(400);
  if ((await probe()).match.time !== t1) throw new Error('simulation kept running while paused');
  await page.keyboard.press('p');
  await page.waitForFunction(() => window.__game.scene.isActive('Match') && !window.__game.scene.isActive('Pause'));
  await nearWin(0, 4);
  await finishAndWaitResults();
  // pausing must be impossible on the results screen
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if ((await probe()).active.includes('Pause')) throw new Error('pause opened over the results');
  await click('Results', 'REMATCH');
  await assertFreshMatch('after rematch');
  return ctx;
});

await test('rapid clicks: Rematch x6 and Rematch + Main Menu together start exactly one match', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'classic' });
  await nearWin(0, 4);
  await finishAndWaitResults();
  const before = (await probe()).matchesStarted;
  const r = await buttonXY('Results', 'REMATCH');
  for (let i = 0; i < 6; i++) await page.mouse.click(r.x, r.y, { delay: 5 });
  await assertFreshMatch('after rapid rematch');
  const after = (await probe()).matchesStarted;
  if (after !== before + 1) throw new Error(`expected 1 new match, got ${after - before}`);
  await nearWin(0, 4);
  await finishAndWaitResults();
  const r2 = await buttonXY('Results', 'REMATCH'), m2 = await buttonXY('Results', 'MAIN MENU');
  await Promise.all([page.mouse.click(r2.x, r2.y), page.keyboard.press('m'), page.mouse.click(m2.x, m2.y)]);
  await page.waitForTimeout(800);
  const p = await probe();
  if (p.liveMatches > 1) throw new Error('two matches alive');
  if (!(p.state === 'MAIN_MENU' || p.state === 'PLAYING' || p.state === 'ROUND_START')) throw new Error('stuck in ' + p.state);
  return ctx;
});

await test('10 consecutive match -> results -> rematch cycles', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'classic' });
  baseline = null;
  const heap = [];
  for (let i = 0; i < 10; i++) {
    await assertFreshMatch(`cycle ${i + 1}`);
    await nearWin(0, 4);
    await finishAndWaitResults();
    await click('Results', 'REMATCH');
    if (i === 1 || i === 9) heap.push(await page.evaluate(() => { window.gc?.(); return performance.memory?.usedJSHeapSize ?? 0; }));
  }
  await assertFreshMatch('after 10 rematches');
  const p = await probe();
  console.log(`       display objects ${p.match.displayObjects}, heap after cycle 2 ${(heap[0] / 1e6).toFixed(1)} MB, after cycle 10 ${(heap[1] / 1e6).toFixed(1)} MB`);
  if (heap[0] && heap[1] > heap[0] * 1.35 + 4e6) throw new Error('heap keeps growing across rematches');
  return ctx;
});

await test('10 consecutive match -> results -> main menu -> new match cycles (through the menus, all modes)', async () => {
  const ctx = await open();
  baseline = null;
  const modes = ['CLASSIC', 'CHAOS', 'MAYHEM'];
  const target = { CLASSIC: 5, CHAOS: 7, MAYHEM: 9 };
  for (let i = 0; i < 10; i++) {
    // through the real menus: PLAY VS CPU -> pick a mode -> LET'S GO
    await waitState('MAIN_MENU');
    await page.waitForTimeout(450);
    if (i === 0) { await page.mouse.click(640, 400); await page.waitForTimeout(300); } // "press any key" on first visit
    await click('Menu', 'PLAY VS CPU');
    await waitState('MODE_SELECTION');
    await page.waitForTimeout(300);
    const mode = modes[i % 3];
    await click('CharSelect', mode);
    await click('CharSelect', "LET'S GO!");
    await assertFreshMatch(`menu cycle ${i + 1}`);
    const p = await probe();
    if (p.match.mode !== mode.toLowerCase()) throw new Error(`mode ${p.match.mode}, expected ${mode}`);
    await nearWin(0, target[mode] - 1);
    await finishAndWaitResults();
    await click('Results', 'MAIN MENU');
  }
  await waitState('MAIN_MENU');
  const q = await probe();
  if (q.liveMatches !== 0 || q.domListeners !== 0 || q.active.join() !== 'Menu') throw new Error('menu not clean: ' + JSON.stringify(q));
  return ctx;
});

await test('touch: tap Rematch, then tap Main Menu', async () => {
  const ctx = await open({ touch: true });
  await startMatch({ gameMode: 'classic' });
  await nearWin(0, 4);
  await finishAndWaitResults();
  let b = await buttonXY('Results', 'REMATCH');
  await page.touchscreen.tap(b.x, b.y);
  await assertFreshMatch('after tap rematch');
  await nearWin(0, 4);
  await finishAndWaitResults();
  b = await buttonXY('Results', 'MAIN MENU');
  await page.touchscreen.tap(b.x, b.y);
  await waitState('MAIN_MENU');
  return ctx;
});

await test('pause menu: Restart and Quit to Menu', async () => {
  const ctx = await open();
  await startMatch({ gameMode: 'chaos' });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game.scene.isActive('Pause'));
  await page.waitForTimeout(150);
  await click('Pause', 'RESTART');
  await assertFreshMatch('after pause restart');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game.scene.isActive('Pause'));
  await page.waitForTimeout(150);
  await click('Pause', 'QUIT TO MENU');
  await waitState('MAIN_MENU');
  const q = await probe();
  if (q.liveMatches !== 0) throw new Error('match still alive after quit');
  return ctx;
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
await browser.close();
await server.close();
process.exit(failed.length ? 1 : 0);
