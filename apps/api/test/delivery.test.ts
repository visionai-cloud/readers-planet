import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { DeliveryZones } from '@rp/shared/checkout';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { enrolledStaff } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

beforeEach(async () => {
  await resetTables(db);
  await db.shippingZone.createMany({
    data: [
      {
        name: 'Rest of Pakistan',
        cities: [],
        firstKgPaisa: 30_000,
        extraKgPaisa: 12_000,
        codAllowed: false,
        etaMinDays: 3,
        etaMaxDays: 6,
        sortOrder: 2,
      },
      {
        name: 'Lahore',
        cities: ['Lahore'],
        firstKgPaisa: 15_000,
        extraKgPaisa: 5_000,
        freeOverPaisa: 300_000,
        etaMinDays: 1,
        etaMaxDays: 2,
        sortOrder: 1,
      },
    ],
  });
});

const lahore = {
  name: 'Lahore',
  cities: ['Lahore'],
  firstKgPaisa: 15_000,
  extraKgPaisa: 5_000,
  freeOverPaisa: 300_000,
  codAllowed: true,
  etaMinDays: 1,
  etaMaxDays: 2,
};

describe('GET /api/v1/delivery-zones', () => {
  it('lists the delivery rates staff set, in their order, for anyone', async () => {
    const res = await app.inject({ url: '/api/v1/delivery-zones' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    expect(res.json()).toEqual({
      zones: [
        lahore,
        {
          name: 'Rest of Pakistan',
          cities: [],
          firstKgPaisa: 30_000,
          extraKgPaisa: 12_000,
          freeOverPaisa: null,
          codAllowed: false,
          etaMinDays: 3,
          etaMaxDays: 6,
        },
      ],
    } satisfies DeliveryZones);
  });

  it('answers staff the same, and an empty list before any rates are set', async () => {
    const staff = await enrolledStaff(app, db);
    expect(((await staff('GET', '/api/v1/delivery-zones')).json() as DeliveryZones).zones[0]).toEqual(lahore);
    await db.shippingZone.deleteMany();
    expect((await app.inject({ url: '/api/v1/delivery-zones' })).json()).toEqual({ zones: [] });
  });
});
