import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import { MAX_SOCIAL_POSTS } from '@rp/shared/social';
import { POST_LINK_PROBLEM } from '@rp/shared/content';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import type { CoverStore } from '../src/catalog/covers';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const stored = new Map<string, { body: Buffer; contentType: string }>();
let failRemoval = false;
const covers: CoverStore = {
  put: async (path, body, contentType) => void stored.set(path, { body, contentType }),
  remove: async (path) => {
    if (failRemoval) throw new Error('Storage is down');
    stored.delete(path);
  },
};
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, covers });
const noStorage: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await Promise.all([app.close(), noStorage.close()]);
  await db.$disconnect();
});

let made = 0;
const jpegFile = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, ++made)]);
const jpeg = { 'content-type': 'image/jpeg' };
const A = '/api/v1/admin/social';
type Post = { id: string; imagePath: string; url: string; label: string };

let staff: Browser;
const upload = async (file = jpegFile()) => {
  const res = await staff('POST', `${A}/images`, file, jpeg);
  expect(res.statusCode).toBe(201);
  return (res.json() as { imagePath: string }).imagePath;
};
const addPost = async (label: string, url = 'https://www.instagram.com/p/C1a2b3c4d5/') => {
  const res = await staff('POST', A, { imagePath: await upload(), url, label });
  expect(res.statusCode).toBe(201);
  return (res.json() as { posts: Post[] }).posts;
};
const feed = async () => {
  const res = await app.inject({ url: '/api/v1/social' });
  expect(res.headers['cache-control']).toBe('public, max-age=60');
  return (res.json() as { posts: Post[] }).posts;
};

beforeEach(async () => {
  await resetTables(db);
  stored.clear();
  failRemoval = false;
  staff = await enrolledStaff(app, db);
});

describe('social posts', () => {
  it('are a stored picture, the post’s link and a label, added at the end; the home page gets the first six', async () => {
    const file = jpegFile();
    const imagePath = await upload(file);
    expect(imagePath).toMatch(/^social\/[0-9a-f]{16}\.jpg$/);
    expect(stored.get(imagePath)).toEqual({ body: file, contentType: 'image/jpeg' });
    const added = await staff('POST', A, {
      imagePath,
      url: 'https://www.instagram.com/p/C1a2b3c4d5/',
      label: '  New arrivals this week ',
    });
    expect(added.json().posts).toEqual([
      {
        id: expect.any(String),
        imagePath,
        url: 'https://www.instagram.com/p/C1a2b3c4d5/',
        label: 'New arrivals this week',
      },
    ]);
    for (const n of [2, 3, 4, 5, 6, 7]) await addPost(`Post ${n}`, 'https://www.tiktok.com/@readersplanet/video/1');

    const shown = await feed();
    expect(shown.map((p) => p.label)).toEqual([
      'New arrivals this week',
      'Post 2',
      'Post 3',
      'Post 4',
      'Post 5',
      'Post 6',
    ]);
    const all = (await staff('GET', A)).json().posts as Post[];
    expect(all).toHaveLength(7);
  });

  it('change their link or label, take a new order, or go (their picture leaves the bucket)', async () => {
    await addPost('First');
    await addPost('Second');
    const [a, b, c] = await addPost('Third');

    const edited = await staff('PATCH', `${A}/${b!.id}`, { label: 'December reading list' });
    expect(edited.statusCode).toBe(200);
    expect(edited.json().posts[1]).toEqual({ ...b, label: 'December reading list' });
    const relinked = await staff('PATCH', `${A}/${b!.id}`, { url: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(relinked.json().posts[1].url).toBe('https://youtu.be/dQw4w9WgXcQ');

    const ordered = await staff('PUT', `${A}/order`, { ids: [c!.id, a!.id, b!.id] });
    expect(ordered.statusCode).toBe(200);
    expect((await feed()).map((p) => p.id)).toEqual([c!.id, a!.id, b!.id]);

    const removed = await staff('DELETE', `${A}/${a!.id}`);
    expect(removed.statusCode).toBe(200);
    expect(removed.json().posts.map((p: Post) => p.id)).toEqual([c!.id, b!.id]);
    expect(stored.has(a!.imagePath)).toBe(false);
    // Storage down: the post still goes.
    failRemoval = true;
    expect((await staff('DELETE', `${A}/${b!.id}`)).statusCode).toBe(200);
    expect((await feed()).map((p) => p.id)).toEqual([c!.id]);
  });

  it('keep a picture two posts share until the last of them goes', async () => {
    const imagePath = await upload();
    const url = 'https://www.instagram.com/p/C1a2b3c4d5/';
    await staff('POST', A, { imagePath, url, label: 'One' });
    const [one, two] = (await staff('POST', A, { imagePath, url, label: 'Two' })).json().posts as Post[];
    await staff('DELETE', `${A}/${one!.id}`);
    expect(stored.has(imagePath)).toBe(true);
    await staff('DELETE', `${A}/${two!.id}`);
    expect(stored.has(imagePath)).toBe(false);
  });

  it('refuse a link that isn’t a post on the shop’s networks, a blank label, and a picture not stored here', async () => {
    const imagePath = await upload();
    const other = await staff('POST', A, { imagePath, url: 'https://example.com/post', label: 'Post' });
    expect(other.statusCode).toBe(400);
    expect(other.json().error.issues[0]).toMatchObject({ path: 'body.url', message: POST_LINK_PROBLEM });
    const blank = await staff('POST', A, { imagePath, url: 'https://www.instagram.com/p/1', label: ' ' });
    expect(blank.json().error.issues[0]).toMatchObject({ path: 'body.label' });
    const elsewhere = await staff('POST', A, {
      imagePath: 'editions/x/0123456789abcdef.jpg',
      url: 'https://www.instagram.com/p/1',
      label: 'Post',
    });
    expect(elsewhere.statusCode).toBe(400);
    expect((await staff('PATCH', `${A}/00000000-0000-4000-8000-000000000000`, { label: 'x' })).statusCode).toBe(404);
    expect((await staff('DELETE', `${A}/00000000-0000-4000-8000-000000000000`)).statusCode).toBe(404);
    expect(await feed()).toEqual([]);
  });

  it('stop at the limit, and refuse an order that isn’t every post once', async () => {
    const [first] = await addPost('First');
    await db.socialPost.createMany({
      data: Array.from({ length: MAX_SOCIAL_POSTS - 1 }, (_, i) => ({
        imagePath: `social/${String(i).padStart(16, '0')}.jpg`,
        url: 'https://www.instagram.com/p/1',
        label: `Filler ${i}`,
        position: i + 1,
      })),
    });
    const full = await staff('POST', A, {
      imagePath: await upload(),
      url: 'https://www.instagram.com/p/2',
      label: 'One more',
    });
    expect(full.statusCode).toBe(409);
    expect(full.json()).toMatchObject({ error: { code: 'TOO_MANY_POSTS' } });
    const partial = await staff('PUT', `${A}/order`, { ids: [first!.id] });
    expect(partial.statusCode).toBe(409);
    expect(partial.json()).toMatchObject({ error: { code: 'POSTS_CHANGED' } });
  });

  it('take a picture as JPEG, PNG or WebP only, checked from the file, up to 5 MB; 503 without storage', async () => {
    const svg = await staff('POST', `${A}/images`, Buffer.from('<svg/>'), { 'content-type': 'image/svg+xml' });
    expect(svg.statusCode).toBe(415);
    const disguised = await staff('POST', `${A}/images`, Buffer.from('<svg onload="x()"/>'), jpeg);
    expect(disguised.json()).toMatchObject({ error: { code: 'NOT_AN_IMAGE' } });
    const big = await staff('POST', `${A}/images`, Buffer.concat([jpegFile(), Buffer.alloc(5 * 1024 * 1024)]), jpeg);
    expect(big.statusCode).toBe(413);
    expect(big.json()).toMatchObject({ error: { message: expect.stringMatching(/5 MB/) } });
    expect(stored.size).toBe(0);
    const elsewhere = await enrolledStaff(noStorage, db);
    const res = await elsewhere('POST', `${A}/images`, jpegFile(), jpeg);
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: { code: 'COVERS_UNAVAILABLE' } });
  });

  it('are changed by staff only; anyone can see the home page’s six', async () => {
    const [post] = await addPost('First');
    const routes = [
      ['GET', A, undefined, {}],
      ['POST', `${A}/images`, jpegFile(), jpeg],
      ['POST', A, { imagePath: post!.imagePath, url: post!.url, label: 'Another' }, {}],
      ['PATCH', `${A}/${post!.id}`, { label: 'Changed' }, {}],
      ['PUT', `${A}/order`, { ids: [post!.id] }, {}],
      ['DELETE', `${A}/${post!.id}`, undefined, {}],
    ] as const;
    const guest = browserFor(app);
    const shopper = await signedUpCustomer(app);
    for (const [method, url, body, headers] of routes) {
      expect((await guest(method, url, body, headers)).statusCode, `${method} ${url} as a guest`).toBe(401);
      expect((await shopper(method, url, body, headers)).statusCode, `${method} ${url} as a customer`).toBe(401);
      if (method !== 'GET') {
        const crossSite = await staff(method, url, body, { ...headers, origin: 'https://evil.example' });
        expect(crossSite.statusCode, `${method} ${url} from another site`).toBe(403);
      }
    }
    expect(await feed()).toEqual([post]);
    expect(stored.size).toBe(1);
  });
});
