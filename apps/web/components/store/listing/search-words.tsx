import { inArabicScript } from '@/lib/script';

/** The words searched for, in quotes: Urdu ones in their own face, with the room it needs. */
export const SearchWords = ({ q }: { q: string }) =>
  inArabicScript(q) ? (
    <>
      “
      <span lang="ur" dir="rtl" className="inline-block max-w-full font-urdu text-[0.7em] leading-[2.1] font-medium">
        {q}
      </span>
      ”
    </>
  ) : (
    <>“{q}”</>
  );
