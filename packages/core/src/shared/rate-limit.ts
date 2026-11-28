export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

export interface RateLimitPort {
  check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

/** Default adapter for tests and single-process runtimes; swap for Redis in production. */
export class InMemoryRateLimiter implements RateLimitPort {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  async check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const current = this.now();
    const windowMs = windowSeconds * 1000;
    const recent = (this.hits.get(key) ?? []).filter((timestamp) => current - timestamp < windowMs);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      const oldest = Math.min(...recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - current) / 1000)),
      };
    }
    recent.push(current);
    this.hits.set(key, recent);
    return { allowed: true, remaining: Math.max(0, limit - recent.length), retryAfterSeconds: 0 };
  }
}
