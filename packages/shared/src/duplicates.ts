// Possible duplicate people (design: admin/authors.html, Possible duplicates): two contributor records that may be
// one person, typed differently on different books. Staff merge them, or say they are different people.
import { z } from 'zod';

export type DuplicateReason = 'spacing' | 'urdu' | 'sound' | 'spelling';

export interface DuplicatePerson {
  id: string;
  slug: string;
  name: string;
  nameUr: string | null;
  /** Books crediting them, in any role. */
  workCount: number;
}

/** GET /api/v1/admin/catalog/contributors/duplicates: the one with more books first, as the one to keep. */
export interface DuplicatePair {
  keep: DuplicatePerson;
  other: DuplicatePerson;
  why: DuplicateReason;
}

const WHY: Record<DuplicateReason, string> = {
  spacing: 'Same name, spaced or punctuated differently',
  urdu: 'Same Urdu name',
  sound: 'Sounds alike: other vowels or doubled letters',
  spelling: 'Close spelling',
};
export const duplicateReason = (why: DuplicateReason) => WHY[why];

/** POST …/contributors/:id/merge: this person's books, page address and spellings go to `into`, then they go. */
export const mergeContributorSchema = z.object({ into: z.uuid() }).strict();

/** POST …/contributors/distinct: two people staff say are different, not to be suggested again. */
export const distinctContributorsSchema = z
  .object({ a: z.uuid(), b: z.uuid() })
  .strict()
  .refine((p) => p.a !== p.b, 'Choose two different people');
