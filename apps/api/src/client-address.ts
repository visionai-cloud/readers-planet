import { isIPv4, isIPv6 } from 'node:net';

/**
 * A client address for per-address limits (orders, tracking): an IPv4 address as it is (also when written as IPv6),
 * and an IPv6 network (/64) as one address, since one device can move inside it.
 */
export function addressKey(ip: string): string {
  const address = ip.toLowerCase();
  const mapped = /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(address);
  if (mapped?.[1] && isIPv4(mapped[1])) return mapped[1];
  if (mapped?.[2] && mapped[3]) {
    const [hi, lo] = [parseInt(mapped[2], 16), parseInt(mapped[3], 16)];
    return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
  }
  if (!isIPv6(address)) return address;
  const [head = '', tail = ''] = address.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = address.includes('::')
    ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
    : left;
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}
