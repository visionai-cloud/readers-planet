import { SOCIAL_POSTS_SHOWN, type SocialPost } from '@rp/shared/social';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SocialPostsEditor } from '@/components/admin/social/social-posts-editor';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Social posts' };

/**
 * The home page's "From our shelves to your feed" (design: merchandising.html's Social posts): posts from the shop's
 * pages, each a picture kept here that opens the post. The first six show, in this order.
 */
export default async function SocialPostsPage() {
  const { posts } = await adminGet<{ posts: SocialPost[] }>('v1/admin/social');
  return (
    <div className="flex flex-col gap-5">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-[28px] font-bold">Social posts</h1>
        <p className="text-ink-2">
          “From our shelves to your feed” on the home page shows the first {SOCIAL_POSTS_SHOWN} posts here. Each is its
          picture, kept by the store so the page stays fast, and opens the post. The buttons beside it go to your pages,
          set in{' '}
          <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
            Store details
          </Link>
          .
        </p>
      </div>
      <SocialPostsEditor initial={posts} />
    </div>
  );
}
