/** One requestAnimationFrame loop for every visible mascot on the page (spec §3.5). */

export interface Tickable {
  tick(now: number): void;
}

const active = new Set<Tickable>();
let handle = 0;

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
  if (active.size > 0) handle = requestAnimationFrame(frame);
}

export const rigScheduler = {
  add(driver: Tickable): void {
    active.add(driver);
    if (handle === 0 && typeof requestAnimationFrame === 'function') handle = requestAnimationFrame(frame);
  },
  remove(driver: Tickable): void {
    active.delete(driver);
    if (active.size === 0 && handle !== 0 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(handle);
      handle = 0;
    }
  },
  get size(): number {
    return active.size;
  },
};
