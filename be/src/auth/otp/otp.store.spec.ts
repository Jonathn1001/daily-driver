import type Redis from 'ioredis';
import { InMemoryOtpStore, RedisOtpStore } from './otp.store';

describe('InMemoryOtpStore', () => {
  let store: InMemoryOtpStore;
  const email = 'owner@example.test';

  beforeEach(() => {
    store = new InMemoryOtpStore();
  });

  it('returns what was saved', async () => {
    const record = { otp: '123456', expires: Date.now() + 60_000, attempts: 0 };
    await store.save(email, record);

    await expect(store.find(email)).resolves.toEqual(record);
  });

  it('returns null for an unknown key', async () => {
    await expect(store.find('nobody@example.test')).resolves.toBeNull();
  });

  it('removes a record', async () => {
    await store.save(email, {
      otp: '123456',
      expires: Date.now() + 60_000,
      attempts: 0,
    });
    await store.remove(email);

    await expect(store.find(email)).resolves.toBeNull();
  });

  it('treats an expired record as absent and drops it', async () => {
    await store.save(email, {
      otp: '123456',
      expires: Date.now() - 1,
      attempts: 0,
    });

    await expect(store.find(email)).resolves.toBeNull();
    expect(store.size).toBe(0);
  });

  it('purges expired records so the map does not grow unbounded', async () => {
    await store.save('stale@example.test', {
      otp: '111111',
      expires: Date.now() - 1,
      attempts: 0,
    });
    await store.save(email, {
      otp: '222222',
      expires: Date.now() + 60_000,
      attempts: 0,
    });

    await store.save('another@example.test', {
      otp: '333333',
      expires: Date.now() + 60_000,
      attempts: 0,
    });

    expect(store.size).toBe(2);
  });
});

describe('RedisOtpStore', () => {
  const email = 'owner@example.test';
  let redis: { set: jest.Mock; get: jest.Mock; del: jest.Mock };
  let store: RedisOtpStore;

  beforeEach(() => {
    redis = {
      set: jest.fn().mockResolvedValue('OK'),
      get: jest.fn().mockResolvedValue(null),
      del: jest.fn().mockResolvedValue(1),
    };
    store = new RedisOtpStore(redis as unknown as Redis);
  });

  it('writes with a TTL derived from the absolute expiry', async () => {
    const record = { otp: '123456', expires: Date.now() + 90_000, attempts: 0 };
    await store.save(email, record);

    const [key, value, mode, ttl] = redis.set.mock.calls[0] as [
      string,
      string,
      string,
      number,
    ];
    expect(key).toBe(`otp:${email}`);
    expect(JSON.parse(value)).toEqual(record);
    expect(mode).toBe('PX');
    // Rewriting after a failed attempt must not extend the original window.
    expect(ttl).toBeGreaterThan(80_000);
    expect(ttl).toBeLessThanOrEqual(90_000);
  });

  it('does not write a record that has already expired', async () => {
    await store.save(email, {
      otp: '123456',
      expires: Date.now() - 1,
      attempts: 0,
    });

    expect(redis.set).not.toHaveBeenCalled();
  });

  it('parses a stored record', async () => {
    const record = { otp: '123456', expires: Date.now() + 60_000, attempts: 2 };
    redis.get.mockResolvedValue(JSON.stringify(record));

    await expect(store.find(email)).resolves.toEqual(record);
    expect(redis.get).toHaveBeenCalledWith(`otp:${email}`);
  });

  it('returns null when the key is gone', async () => {
    await expect(store.find(email)).resolves.toBeNull();
  });

  it('returns null rather than throwing on unreadable data', async () => {
    redis.get.mockResolvedValue('not json');

    await expect(store.find(email)).resolves.toBeNull();
  });

  it('deletes by key', async () => {
    await store.remove(email);

    expect(redis.del).toHaveBeenCalledWith(`otp:${email}`);
  });
});
