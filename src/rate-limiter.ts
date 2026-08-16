const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

/**
 * Sliding-window rate limiter for the Reddit Data API.
 *
 * Reddit budgets requests per OAuth client per minute and reports the live
 * budget on every response through the X-Ratelimit-* headers. We enforce a
 * conservative local window first, then defer to the server's own numbers
 * whenever they say we are closer to the edge than we thought.
 */
export class RateLimiter {
  private readonly timestamps: number[] = [];
  private serverRemaining: number | null = null;
  private serverResetAt: number | null = null;

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs = 60_000
  ) {}

  async waitIfNeeded(): Promise<void> {
    // Reddit says we are out of budget - hold until its window rolls over.
    if (
      this.serverRemaining !== null &&
      this.serverRemaining <= 1 &&
      this.serverResetAt !== null
    ) {
      await sleep(this.serverResetAt - Date.now());
      this.serverRemaining = null;
      this.serverResetAt = null;
    }

    this.prune(Date.now());
    const oldest = this.timestamps[0];
    if (this.timestamps.length >= this.maxRequests && oldest !== undefined) {
      await sleep(oldest + this.windowMs - Date.now());
      this.prune(Date.now());
    }

    this.timestamps.push(Date.now());
  }

  /** Absorb the live budget Reddit reports on every response. */
  observeHeaders(headers: Record<string, unknown>): void {
    const remaining = Number(headers['x-ratelimit-remaining']);
    const resetSeconds = Number(headers['x-ratelimit-reset']);

    if (Number.isFinite(remaining)) {
      this.serverRemaining = remaining;
    }
    if (Number.isFinite(resetSeconds)) {
      this.serverResetAt = Date.now() + resetSeconds * 1000;
    }
  }

  private prune(now: number): void {
    for (;;) {
      const oldest = this.timestamps[0];
      if (oldest === undefined || now - oldest < this.windowMs) break;
      this.timestamps.shift();
    }
  }
}
