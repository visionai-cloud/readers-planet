import { describe, expect, it } from 'vitest';
import { addressKey, AttemptLimiter } from '../src/limiter';

describe('AttemptLimiter', () => {
  it('counts an attempt before it runs, so attempts sent together can’t all slip through', () => {
    let now = 0;
    const limiter = new AttemptLimiter({ max: 3, windowMs: 60_000, now: () => now });
    expect([1, 2, 3, 4, 5].map(() => limiter.take('a'))).toEqual([true, true, true, false, false]);
    expect(limiter.take('b')).toBe(true);
    now = 60_001;
    expect(limiter.take('a')).toBe(true);
  });

  it('gives back an attempt that succeeded, so a correct lookup never counts', () => {
    const limiter = new AttemptLimiter({ max: 2, windowMs: 60_000 });
    for (let i = 0; i < 10; i++) {
      expect(limiter.take('a')).toBe(true);
      limiter.giveBack('a');
    }
    expect(limiter.blocked('a')).toBe(false);
  });

  it('drops old keys in one sweep once it holds many, so each attempt stays cheap', () => {
    let now = 0;
    const limiter = new AttemptLimiter({ max: 3, windowMs: 1_000, now: () => now, maxKeys: 50 });
    for (let i = 0; i < 50; i++) limiter.take(`k${i}`);
    now = 2_000;
    limiter.take('fresh');
    expect(limiter.size).toBe(1);
  });
});

describe('addressKey', () => {
  it('counts an IPv6 network (/64) as one address, since one device can move inside it', () => {
    expect(addressKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:db8:1:2::9')).toBe('2001:db8:1:2::/64');
    expect(addressKey('::ffff:203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('203.0.113.5')).toBe('203.0.113.5');
  });
});
