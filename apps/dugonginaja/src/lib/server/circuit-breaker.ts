/** A provider that fails this often in a row is left alone for a while. */
const FAILURES_TO_OPEN = 3;
const PAUSE_MS = 60_000;
/** "403 Forbidden" is an answer, not a hiccup: asking again soon would only cost time. */
const REFUSED_PAUSE_MS = 15 * 60_000;

interface Circuit {
  failures: number;
  openUntil: number;
}

/** Keeps a provider that is down or has shut us out from slowing every lookup down. One per warm server instance. */
export class CircuitBreaker {
  private readonly circuits = new Map<string, Circuit>();

  constructor(private readonly now: () => number = Date.now) {}

  isOpen(name: string): boolean {
    return (this.circuits.get(name)?.openUntil ?? 0) > this.now();
  }

  succeeded(name: string): void {
    this.circuits.delete(name);
  }

  failed(name: string, status?: number): void {
    const failures = (this.circuits.get(name)?.failures ?? 0) + 1;
    const refused = status === 401 || status === 403 || status === 451;
    const pause = refused ? REFUSED_PAUSE_MS : failures >= FAILURES_TO_OPEN ? PAUSE_MS : 0;
    // After the pause one more failure is enough to close the door again.
    this.circuits.set(name, { failures, openUntil: pause ? this.now() + pause : 0 });
  }
}
