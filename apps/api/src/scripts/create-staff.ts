import { existsSync } from 'node:fs';
import { stdin, stdout } from 'node:process';
import { parseArgs } from 'node:util';
import { createPrismaClient } from '@rp/db';
import { createStaff } from '../staff';

/*
 * Creates a staff account: pnpm --filter @rp/api create-staff --email ayesha@example.com --name "Ayesha Khan"
 * The password is asked for (hidden, twice), or read from standard input when piped. Never as a flag: flags end up in
 * shell history. The new staff member sets up their authenticator app at first sign-in.
 */

const rootEnv = new URL('../../../../.env', import.meta.url);
if (process.env.NODE_ENV !== 'production' && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/** Reads a line without echoing it. */
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    let value = '';
    const finish = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return (finish(), resolve(value));
        if (ch === '\u0003') return (finish(), reject(new Error('Cancelled')));
        value = ch === '\u007f' ? value.slice(0, -1) : value + ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function readPassword(): Promise<string> {
  if (!stdin.isTTY) {
    let piped = '';
    for await (const chunk of stdin) piped += chunk;
    return piped.replace(/\r?\n$/, '');
  }
  const first = await askHidden('Password (12 characters or more): ');
  const again = await askHidden('Same password again: ');
  if (first !== again) throw new Error('The two passwords are different');
  return first;
}

async function main() {
  const { values } = parseArgs({ options: { email: { type: 'string' }, name: { type: 'string' } } });
  if (!values.email || !values.name) {
    throw new Error('Usage: create-staff --email <address> --name "<full name>"  (the password is asked for)');
  }
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Set DATABASE_URL');

  const password = await readPassword();
  const db = createPrismaClient(url);
  try {
    const staff = await createStaff(db, { email: values.email, name: values.name, password });
    stdout.write(
      `Staff account created for ${staff.email}.\n` +
        'At first sign-in they set up an authenticator app (Google Authenticator, Authy…) before the admin opens.\n',
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // The message only: never the password, never a stack with values in it.
  process.stderr.write(`create-staff: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
