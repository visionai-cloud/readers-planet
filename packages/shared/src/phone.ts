/** Pakistani mobile numbers are stored in E.164 form (`+923001234567`) and shown the local way (`0300 1234567`). */

const E164 = /^\+923\d{9}$/;

/** Accepts `0300 1234567`, `0300-1234567`, `+92 300 1234567`, `923001234567` or `0092…`; returns E.164 or null. */
export function normalizePakistaniMobile(input: string): string | null {
  const digits = input.trim().replace(/^\+/, '').replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const national = digits.startsWith('0092')
    ? digits.slice(4)
    : digits.startsWith('92')
      ? digits.slice(2)
      : digits.startsWith('0')
        ? digits.slice(1)
        : null;
  if (national === null || !/^3\d{9}$/.test(national)) return null;
  return '+92' + national;
}

export function formatPakistaniMobile(e164: string): string {
  if (!E164.test(e164)) throw new RangeError(`Not a normalized Pakistani mobile number: ${e164}`);
  return '0' + e164.slice(3, 6) + ' ' + e164.slice(6);
}
