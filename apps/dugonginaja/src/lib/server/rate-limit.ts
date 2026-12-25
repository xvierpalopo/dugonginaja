export interface RateRule {
  max: number;
  windowMs: number;
}

/**
 * Sliding window per visitor, kept in the memory of one server instance. It stops a runaway tab or a script;
 * a spending cap on the key itself has to be set where the key was made.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly longest: number;

  constructor(
    private readonly rules: readonly RateRule[],
    private readonly maxKeys = 5000,
    private readonly now: () => number = Date.now
  ) {
    this.longest = Math.max(...rules.map(({ windowMs }) => windowMs));
  }

  /** Counts this request and returns 0, or returns the seconds until the next one is allowed. */
  take(key: string): number {
    const now = this.now();
    const hits = (this.hits.get(key) ?? []).filter((at) => at > now - this.longest);
    let wait = 0;
    for (const { max, windowMs } of this.rules) {
      const inside = hits.filter((at) => at > now - windowMs);
      if (inside.length >= max) wait = Math.max(wait, inside[inside.length - max] + windowMs - now);
    }
    if (wait === 0) hits.push(now);
    // Moves the visitor to the end, so the one that was quiet the longest is forgotten first.
    this.hits.delete(key);
    this.hits.set(key, hits);
    if (this.hits.size > this.maxKeys) this.hits.delete(this.hits.keys().next().value!);
    return Math.ceil(wait / 1000);
  }

  /** Gives the last request back, when it turned out to cost nothing. */
  refund(key: string): void {
    this.hits.get(key)?.pop();
  }
}

/** Vercel writes the address of the visitor itself, so it cannot be made up there. IPv6 counts per network. */
export function visitorOf(headers: Headers): string {
  const ip = (headers.get('x-forwarded-for') ?? headers.get('x-real-ip') ?? '').split(',')[0].trim();
  return ip.split(':').slice(0, 4).join(':') || 'local';
}
