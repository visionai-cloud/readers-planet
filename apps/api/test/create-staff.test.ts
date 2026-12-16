import { execFileSync } from 'node:child_process';
import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';

const db = createPrismaClient(inject('databaseUrl'));
afterAll(() => db.$disconnect());
beforeEach(() => resetTables(db));

/** Runs the real script, with the password piped in as automation would (a person is prompted instead). */
const run = (args: string[], password: string) =>
  execFileSync('pnpm', ['exec', 'tsx', 'src/scripts/create-staff.ts', ...args], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, DATABASE_URL: inject('databaseUrl') },
    input: password + '\n',
    stdio: 'pipe',
    encoding: 'utf8',
  });

describe('pnpm --filter @rp/api create-staff', () => {
  it('creates a staff account from a piped password, and says what to do next', () => {
    const out = run(['--email', 'ayesha@example.test', '--name', 'Ayesha Khan'], 'a long enough password');
    expect(out).toMatch(/ayesha@example\.test/);
    expect(out).toMatch(/authenticator app/);
    return expect(db.user.findUnique({ where: { email: 'ayesha@example.test' } })).resolves.toMatchObject({
      name: 'Ayesha Khan',
      role: 'ADMIN',
    });
  });

  it('fails without changing anything when the input is wrong, never printing the password', () => {
    let output = '';
    try {
      run(['--email', 'ayesha@example.test', '--name', 'Ayesha'], 'short');
    } catch (error) {
      output = String((error as { stderr?: string }).stderr);
    }
    expect(output).toMatch(/12 characters/);
    expect(output).not.toContain('short\n');
    return expect(db.user.count()).resolves.toBe(0);
  });

  it('needs an email and a name', () => {
    expect(() => run(['--name', 'Ayesha'], 'a long enough password')).toThrow();
    expect(() => run(['--email', 'ayesha@example.test'], 'a long enough password')).toThrow();
  });
});
