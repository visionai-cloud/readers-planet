import { describe, expect, it } from 'vitest';
import { addressKey } from '../src/client-address';

describe('addressKey', () => {
  it('counts an IPv6 network (/64) as one address, since one device can move inside it', () => {
    expect(addressKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:db8:1:2::9')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:DB8:1:2::9')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:0db8:0001:0002::9')).toBe('2001:db8:1:2::/64');
  });

  it('reads an IPv4 address written as IPv6 as the IPv4 address it is', () => {
    expect(addressKey('::ffff:203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('::ffff:c000:280')).toBe('192.0.2.128');
    expect(addressKey('203.0.113.5')).toBe('203.0.113.5');
  });
});
