import { Prisma, type PrismaClient } from '@rp/db';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';

export const MIN_PASSWORD_LENGTH = 12;

interface NewUser {
  email: string;
  name: string;
  password: string;
}

/**
 * A user who signs in with email and password: the User row and a Better Auth "credential" account holding the scrypt
 * hash (accountId = user id, as Better Auth expects). The email is stored lowercase, as Better Auth looks it up.
 */
export async function createUserWithPassword(
  db: PrismaClient,
  { email, name, password, role }: NewUser & { role: 'ADMIN' | 'CUSTOMER' },
) {
  const address = email.trim().toLowerCase();
  if (!z.email().safeParse(address).success) throw new Error(`Not an email address: ${email}`);
  if (!name.trim()) throw new Error('A name is required');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Passwords need at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (await db.user.findUnique({ where: { email: address } }))
    throw new Error(`An account for ${address} already exists`);

  const hash = await hashPassword(password);
  try {
    return await db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { email: address, name: name.trim(), role, emailVerified: true } });
      await tx.account.create({
        data: { userId: user.id, accountId: user.id, providerId: 'credential', password: hash },
      });
      return user;
    });
  } catch (error) {
    // Two runs for the same email at once: the unique email decides, and the loser gets the same answer as above.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new Error(`An account for ${address} already exists`, { cause: error });
    }
    throw error;
  }
}

/** A staff account. They set up their authenticator app at first sign-in, before the admin opens. */
export const createStaff = (db: PrismaClient, input: NewUser) =>
  createUserWithPassword(db, { ...input, role: 'ADMIN' });
