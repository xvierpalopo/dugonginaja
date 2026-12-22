/** One requestAnimationFrame loop for every visible mascot on the page (spec §3.5). */

export interface Tickable {
  tick(now: number): void;
}

const active = new Set<Tickable>();
let handle = 0;
let watching = false;

const pageHidden = () => typeof document !== 'undefined' && document.hidden;

function start(): void {
  if (handle === 0 && active.size > 0 && !pageHidden() && typeof requestAnimationFrame === 'function') {
    handle = requestAnimationFrame(frame);
  }
}

function stop(): void {
  if (handle !== 0 && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(handle);
    handle = 0;
  }
}

/** Hidden tab: no pending frame at all. One listener for the page, installed with the first mascot. */
function watchVisibility(): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('visibilitychange', () => (pageHidden() ? stop() : start()));
}

function frame(now: number): void {
  handle = 0;
  for (const driver of active) {
    try {
      driver.tick(now);
    } catch (error) {
      // One broken rig must not freeze the others.
      active.delete(driver);
      console.error('[mascot] rig driver stopped', error);
    }
  }
  start();
}

export const rigScheduler = {
  add(driver: Tickable): void {
    active.add(driver);
    watchVisibility();
    start();
  },
  remove(driver: Tickable): void {
    active.delete(driver);
    if (active.size === 0) stop();
  },
  get size(): number {
    return active.size;
  },
};
