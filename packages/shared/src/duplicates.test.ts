import { describe, expect, it } from 'vitest';
import { distinctContributorsSchema, duplicateReason, mergeContributorSchema } from './duplicates';

const A = '0190f0a0-0000-7000-8000-000000000001';
const B = '0190f0a0-0000-7000-8000-000000000002';

describe('duplicate people', () => {
  it('says why two records look like one person', () => {
    expect(duplicateReason('spacing')).toBe('Same name, spaced or punctuated differently');
    expect(duplicateReason('urdu')).toBe('Same Urdu name');
    expect(duplicateReason('sound')).toBe('Sounds alike: other vowels or doubled letters');
    expect(duplicateReason('spelling')).toBe('Close spelling');
  });

  it('takes the person to merge into, and two different people to keep apart', () => {
    expect(mergeContributorSchema.parse({ into: A })).toEqual({ into: A });
    expect(mergeContributorSchema.safeParse({ into: 'x' }).success).toBe(false);
    expect(distinctContributorsSchema.parse({ a: A, b: B })).toEqual({ a: A, b: B });
    expect(distinctContributorsSchema.safeParse({ a: A, b: A }).success).toBe(false);
    expect(distinctContributorsSchema.safeParse({ a: A }).success).toBe(false);
  });
});
