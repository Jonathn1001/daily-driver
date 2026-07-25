import type Redis from 'ioredis';

export const OTP_STORE = 'OTP_STORE';

export interface OtpRecord {
  otp: string;
  /** Absolute expiry, epoch milliseconds. */
  expires: number;
  attempts: number;
}

/**
 * Where pending registration OTPs live between `send-otp` and `register`.
 * Records carry an absolute expiry so a rewrite — incrementing the attempt
 * counter — never extends the original window.
 */
export interface OtpStore {
  save(email: string, record: OtpRecord): Promise<void>;
  find(email: string): Promise<OtpRecord | null>;
  remove(email: string): Promise<void>;
}

/**
 * Process-local fallback used when REDIS_URL is not configured. Correct for a
 * single instance; entries are lost on restart and invisible to replicas.
 */
export class InMemoryOtpStore implements OtpStore {
  private readonly records = new Map<string, OtpRecord>();

  /** Test seam: how many records are currently held. */
  get size(): number {
    return this.records.size;
  }

  save(email: string, record: OtpRecord): Promise<void> {
    // Sweep on write rather than on a timer: an interval would keep the
    // process alive and hang the test runner.
    this.purgeExpired();
    this.records.set(email, record);
    return Promise.resolve();
  }

  find(email: string): Promise<OtpRecord | null> {
    const record = this.records.get(email);
    if (!record) {
      return Promise.resolve(null);
    }
    if (record.expires < Date.now()) {
      this.records.delete(email);
      return Promise.resolve(null);
    }
    return Promise.resolve(record);
  }

  remove(email: string): Promise<void> {
    this.records.delete(email);
    return Promise.resolve();
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [key, record] of this.records) {
      if (record.expires < now) {
        this.records.delete(key);
      }
    }
  }
}

/**
 * Redis-backed store: survives a restart, shared across instances, and expiry
 * is enforced by Redis itself rather than by a sweep.
 */
export class RedisOtpStore implements OtpStore {
  constructor(private readonly redis: Redis) {}

  async save(email: string, record: OtpRecord): Promise<void> {
    const ttl = record.expires - Date.now();
    if (ttl <= 0) {
      return;
    }
    await this.redis.set(this.key(email), JSON.stringify(record), 'PX', ttl);
  }

  async find(email: string): Promise<OtpRecord | null> {
    const raw = await this.redis.get(this.key(email));
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as OtpRecord;
    } catch {
      // Unreadable data is treated as no data — the caller requests a new OTP.
      return null;
    }
  }

  async remove(email: string): Promise<void> {
    await this.redis.del(this.key(email));
  }

  private key(email: string): string {
    return `otp:${email}`;
  }
}
