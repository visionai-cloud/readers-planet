import type { StoreSettings } from '@rp/shared/content';
import { socialNetwork, type SocialPost } from '@rp/shared/social';
import Image from 'next/image';
import { coverUrl } from '@/lib/covers';

/** The shop's pages, as set in the admin's Store details, in the design's order. */
const PROFILES = [
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
  ['facebook', 'Facebook'],
] as const;

/** "Instagram", "Instagram and TikTok", "Instagram, TikTok and YouTube". */
const listed = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * "From our shelves to your feed" (design: Main.dc.html): the posts staff picked, each its picture from the store's
 * own bucket (not an embed, so the page stays fast) opening the post on its network, and the shop's pages. Nothing
 * when there are no posts, or no bucket to show their pictures from.
 */
export function SocialFeed({ posts, settings }: { posts: SocialPost[]; settings: StoreSettings }) {
  // Baked in at build time (next.config.ts), so it always matches the image allow-list.
  const base = process.env.COVERS_BASE_URL;
  const shown = posts.flatMap((p) => {
    const src = coverUrl(p.imagePath, base);
    return src ? [{ ...p, src, network: socialNetwork(p.url) }] : [];
  });
  if (!shown.length) return null;
  const networks = [...new Set(shown.flatMap((p) => (p.network ? [p.network] : [])))];
  const profiles = PROFILES.flatMap(([key, label]) => (settings[key] ? [{ label, href: settings[key] }] : []));

  return (
    <section aria-labelledby="feed-title" className="mx-auto w-full max-w-[1280px] px-4 pt-12 lg:px-8 lg:pt-[72px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="feed-title" className="font-serif text-[22px] font-semibold lg:text-[28px]">
            From our shelves to your feed
          </h2>
          {networks.length > 0 && <p className="text-[15px] text-ink-2">Our latest posts on {listed(networks)}</p>}
        </div>
        {profiles.length > 0 && (
          <ul aria-label="Our pages" className="flex flex-wrap gap-2.5">
            {profiles.map((p) => (
              <li key={p.label}>
                <a
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center rounded-full border-[1.5px] border-ink px-4 text-sm font-semibold hover:bg-ink hover:text-paper"
                >
                  {p.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Phones swipe a row, as the shelves do (relative: the hidden text inside can't widen the page); wider
          screens show a grid. */}
      <ul className="relative -mx-4 mt-5 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6 [&::-webkit-scrollbar]:hidden">
        {shown.map((p) => (
          <li key={p.id} className="w-[46%] shrink-0 snap-start sm:w-auto">
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative block aspect-square overflow-hidden rounded-xl bg-soft"
            >
              <Image
                src={p.src}
                alt=""
                fill
                sizes="(min-width: 1024px) 200px, (min-width: 640px) 33vw, 50vw"
                className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
              />
              {/* A dark foot under the words, so they read on any picture. */}
              <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/80 to-ink/0 px-3 pt-10 pb-2.5 text-[13px] leading-snug font-semibold text-paper">
                {p.label}
                <span className="sr-only">{p.network ? `, on ${p.network}` : ''} (opens in a new tab)</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
