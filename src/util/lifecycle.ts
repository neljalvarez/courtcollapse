// Explicit game states and a small ledger of everything a match registers
// outside Phaser (window / document listeners). Scenes report their state
// here, and automated browser tests read it through window.__cc.lifecycle to
// prove that rematches and menu round-trips leave nothing behind.

export type AppState =
  | 'BOOT' | 'MAIN_MENU' | 'MODE_SELECTION'
  | 'MATCH_INITIALIZING' | 'ROUND_START' | 'PLAYING' | 'ROUND_END' | 'ULTIMATE_CINEMATIC'
  | 'MATCH_ENDING' | 'RESULTS' | 'TRANSITIONING';

type Target = Window | Document;
interface Tracked { target: Target; type: string; fn: EventListener; owner: string }

class LifecycleImpl {
  state: AppState = 'BOOT';
  /** Last transitions, newest last (for debugging and tests). */
  history: string[] = [];
  /** Match scenes created minus match scenes shut down: must be 0 or 1. */
  liveMatches = 0;
  /** Total matches started this session. */
  matchesStarted = 0;
  private listeners: Tracked[] = [];

  set(next: AppState, why = ''): void {
    if (next === this.state) return;
    this.history.push(`${this.state}->${next}${why ? ` (${why})` : ''}`);
    if (this.history.length > 60) this.history.shift();
    this.state = next;
  }

  /** addEventListener that remembers who registered it, so it can always be removed. */
  listen(owner: string, target: Target, type: string, fn: EventListener): void {
    target.addEventListener(type, fn);
    this.listeners.push({ target, type, fn, owner });
  }

  /** Remove every DOM listener a scene registered. Safe to call more than once. */
  release(owner: string): void {
    this.listeners = this.listeners.filter((l) => {
      if (l.owner !== owner) return true;
      l.target.removeEventListener(l.type, l.fn);
      return false;
    });
  }

  listenerCount(owner?: string): number {
    return owner ? this.listeners.filter((l) => l.owner === owner).length : this.listeners.length;
  }
}

export const Lifecycle = new LifecycleImpl();
