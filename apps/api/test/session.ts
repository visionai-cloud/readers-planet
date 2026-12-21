import type { PrismaClient } from '@rp/db';
import type { FastifyInstance } from 'fastify';
import { createStaff } from '../src/staff';
import { secretOf, totp } from './totp';

export const SITE = 'http://localhost:3000';
export const PASSWORD = 'correct horse battery staple';
let clients = 0;

export type Browser = ReturnType<typeof browserFor>;

/** A browser: keeps cookies, sends the site's Origin, and has its own address (so rate limits don't spill over). */
export function browserFor(app: FastifyInstance) {
  const ip = `10.1.${Math.floor(++clients / 250)}.${clients % 250}`;
  const jar = new Map<string, string>();
  return async (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    /** An object is sent as JSON; a Buffer as is (set its content-type in `headers`). */
    payload?: object,
    headers: Record<string, string> = {},
  ) => {
    const res = await app.inject({
      method,
      url,
      ...(payload ? { payload } : {}),
      remoteAddress: ip,
      headers: { origin: SITE, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
    });
    for (const line of [res.headers['set-cookie'] ?? []].flat()) {
      const [pair] = line.split(';');
      const [name, ...value] = pair!.split('=');
      if (/max-age=0/i.test(line) || value.join('=') === '') jar.delete(name!);
      else jar.set(name!, value.join('='));
    }
    return Object.assign(res, { cookieNames: () => [...jar.keys()] });
  };
}

/** A staff member who has set up the authenticator app, signed in: the browser to call the admin API with. */
export async function enrolledStaff(app: FastifyInstance, db: PrismaClient, email = `staff-${++clients}@example.test`) {
  await createStaff(db, { email, name: 'Staff Member', password: PASSWORD });
  const b = browserFor(app);
  await b('POST', '/api/auth/sign-in/email', { email, password: PASSWORD });
  const enabled = await b('POST', '/api/auth/two-factor/enable', { password: PASSWORD });
  const { totpURI } = enabled.json() as { totpURI: string };
  const verified = await b('POST', '/api/auth/two-factor/verify-totp', { code: totp(secretOf(totpURI)) });
  if (verified.statusCode !== 200) throw new Error(`Staff set-up failed: ${verified.body}`);
  return b;
}

/** A customer who created an account (email and password) and is signed in: the browser to call /api/v1/account with. */
export async function signedUpCustomer(
  app: FastifyInstance,
  email = `customer-${++clients}@example.test`,
  name = 'Ayesha Khan',
) {
  const b = browserFor(app);
  const res = await b('POST', '/api/account/auth/sign-up/email', { email, password: PASSWORD, name });
  if (res.statusCode !== 200) throw new Error(`Sign-up failed: ${res.body}`);
  return b;
}
