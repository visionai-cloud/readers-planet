'use client';

import {
  MAX_POST_LABEL,
  MAX_SOCIAL_POSTS,
  SOCIAL_POSTS_SHOWN,
  socialNetwork,
  type SocialPost,
} from '@rp/shared/social';
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { SaveStatus, TextField } from '@/components/forms/fields';
import { Button, buttonVariants } from '@/components/ui/button';
import { coverContentType } from '@/lib/admin-books';
import { adminApi, adminPostFile } from '@/lib/admin-client';
import { postImageProblem, postLinkProblem, postPlace } from '@/lib/admin-social';
import { coverUrl } from '@/lib/covers';
import { moved } from '@/lib/move';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';

type Posts = { posts: SocialPost[] };

/** A post's picture in the admin: from the covers bucket, or a plain square where the bucket isn't set up. */
function Picture({ path, size }: { path: string; size: number }) {
  const src = coverUrl(path, process.env.COVERS_BASE_URL);
  return (
    <span
      className="relative block shrink-0 overflow-hidden rounded-lg border border-line bg-soft"
      style={{ width: size, height: size }}
    >
      {src && <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" />}
    </span>
  );
}

/**
 * The home page's social posts (design: merchandising.html's Social posts): the list in the order the home page shows
 * them, each to edit, move or remove; and the form for a new one. Every change saves at once.
 */
export function SocialPostsEditor({ initial }: { initial: SocialPost[] }) {
  const router = useRouter();
  const [posts, setPosts] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  /** Runs one change to the list; what it says when done, or why it couldn't. */
  const change = async (run: () => ReturnType<typeof adminApi<Posts>>, message: string) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    setDone(null);
    const res = await run();
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return false;
    }
    setPosts(res.data.posts);
    setDone(message);
    router.refresh();
    return true;
  };

  const move = (i: number, by: -1 | 1) => {
    const ids = moved(
      posts.map((p) => p.id),
      i,
      by,
    );
    if (ids)
      void change(() => adminApi<Posts>('PUT', 'social/order', { ids }), `Post moved ${by < 0 ? 'up' : 'down'}.`);
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-label="Posts" className="min-w-0 rounded-xl border border-line bg-surface">
        {posts.length === 0 ? (
          <p className="p-5 text-ink-2">
            No posts yet, so the home page leaves the section out. Add one with the form.
          </p>
        ) : (
          <ol className="divide-y divide-line">
            {posts.map((post, i) => (
              <PostRow
                key={post.id}
                post={post}
                place={i}
                last={i === posts.length - 1}
                busy={busy}
                onMove={(by) => move(i, by)}
                onRemove={() => void change(() => adminApi<Posts>('DELETE', `social/${post.id}`), 'Post removed.')}
                onSave={(patch) => change(() => adminApi<Posts>('PATCH', `social/${post.id}`, patch), 'Post saved.')}
              />
            ))}
          </ol>
        )}
        <div className="px-4 pb-3 first:pt-3">
          <SaveStatus error={error} saved={done} />
        </div>
      </section>
      <AddPost
        full={posts.length >= MAX_SOCIAL_POSTS}
        onAdded={(next) => {
          setPosts(next);
          setError(null);
          setDone(null);
          router.refresh();
        }}
      />
    </div>
  );
}

function PostRow({
  post,
  place,
  last,
  busy,
  onMove,
  onRemove,
  onSave,
}: {
  post: SocialPost;
  place: number;
  last: boolean;
  busy: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onSave: (patch: { url: string; label: string }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(post.label);
  const [url, setUrl] = useState(post.url);
  const [errors, setErrors] = useState<{ url?: string; label?: string }>({});
  const hydrated = useHydrated();
  const network = socialNetwork(post.url);
  const n = place + 1;

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const problems = {
      ...(postLinkProblem(url) ? { url: postLinkProblem(url)! } : {}),
      ...(!label.trim() ? { label: 'Write a few words to go on the picture' } : {}),
    };
    setErrors(problems);
    if (Object.keys(problems).length) return;
    if (await onSave({ url: url.trim(), label: label.trim() })) setEditing(false);
  };

  return (
    <li className="flex gap-3.5 p-4">
      <Picture path={post.imagePath} size={72} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {editing ? (
          <form onSubmit={save} noValidate aria-label={`Edit post ${n}`} className="flex flex-col gap-3">
            <TextField
              id={`post-label-${post.id}`}
              label="Words on the picture"
              maxLength={MAX_POST_LABEL}
              value={label}
              error={errors.label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <TextField
              id={`post-url-${post.id}`}
              label="Link to the post"
              inputMode="url"
              value={url}
              error={errors.url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={busy || !hydrated}>
                Save post
              </Button>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  setEditing(false);
                  setLabel(post.label);
                  setUrl(post.url);
                  setErrors({});
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-semibold">{post.label}</p>
              <a
                href={post.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-sm text-ink-2 underline underline-offset-2 hover:text-ink"
              >
                {network ? `On ${network}: ` : ''}
                {post.url}
              </a>
              <p className={cn('text-[13px] font-semibold', place < SOCIAL_POSTS_SHOWN ? 'text-ok-ink' : 'text-ink-3')}>
                {postPlace(place)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setEditing(true)}>
                Edit<span className="sr-only"> post {n}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || place === 0}
                onClick={() => onMove(-1)}
              >
                <ArrowUpIcon aria-hidden data-icon="inline-start" />
                Up<span className="sr-only">: move post {n} up</span>
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={busy || last} onClick={() => onMove(1)}>
                <ArrowDownIcon aria-hidden data-icon="inline-start" />
                Down<span className="sr-only">: move post {n} down</span>
              </Button>
              <Button type="button" variant="link" size="sm" disabled={busy} onClick={onRemove}>
                Remove<span className="sr-only"> post {n}</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

/** A new post: its picture goes up as soon as it is chosen; then the link and words, and Add post. */
function AddPost({ full, onAdded }: { full: boolean; onAdded: (posts: SocialPost[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [errors, setErrors] = useState<{ image?: string; url?: string; label?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();

  const choose = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    setDone(null);
    const problem = postImageProblem(file);
    if (problem) return setErrors((e) => ({ ...e, image: problem }));
    setUploading(true);
    setErrors((e) => ({ ...e, image: undefined }));
    const res = await adminPostFile<{ imagePath: string }>(
      'social/images',
      new Blob([file], { type: coverContentType(file.type) }),
    );
    setUploading(false);
    if (!res.ok) return setErrors((e) => ({ ...e, image: res.message }));
    setImagePath(res.data.imagePath);
  };

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending || uploading) return;
    setError(null);
    setDone(null);
    const problems = {
      ...(!imagePath ? { image: 'Choose the post’s picture first' } : {}),
      ...(postLinkProblem(url) ? { url: postLinkProblem(url)! } : {}),
      ...(!label.trim() ? { label: 'Write a few words to go on the picture' } : {}),
    };
    setErrors(problems);
    if (Object.keys(problems).length || !imagePath) return;
    setPending(true);
    const res = await adminApi<Posts>('POST', 'social', { imagePath, url: url.trim(), label: label.trim() });
    setPending(false);
    if (!res.ok) {
      setErrors({ url: res.errors.url, label: res.errors.label });
      return setError(res.message);
    }
    onAdded(res.data.posts);
    setImagePath(null);
    setUrl('');
    setLabel('');
    setDone('Post added.');
  };

  return (
    <section aria-labelledby="add-post" className="rounded-xl border border-line bg-surface p-5">
      <h2 id="add-post" className="mb-1 font-serif text-xl font-bold">
        Add a post
      </h2>
      {full ? (
        <p className="text-sm text-ink-2">
          The store keeps up to {MAX_SOCIAL_POSTS} posts. Remove an old one to add another.
        </p>
      ) : (
        <form onSubmit={add} noValidate aria-labelledby="add-post" className="flex flex-col gap-4">
          <p className="text-sm text-ink-3">
            Save the post’s picture (the photo you posted, or a screenshot), then paste its link.
          </p>
          <div className="flex items-center gap-3.5">
            {imagePath ? (
              <Picture path={imagePath} size={88} />
            ) : (
              <span
                aria-hidden
                className="block size-[88px] shrink-0 rounded-lg border border-dashed border-line-strong"
              />
            )}
            <div className="flex flex-col items-start gap-1.5">
              {/* The label is the button; the file input inside it takes the keyboard focus, shown on the label. */}
              <label
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'cursor-pointer has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50',
                )}
              >
                {uploading ? 'Uploading…' : imagePath ? 'Choose another picture' : 'Choose a picture'}
                <input
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-describedby="post-image-hint"
                  aria-invalid={errors.image ? true : undefined}
                  className="sr-only"
                  disabled={uploading || pending}
                  onChange={(e) => void choose(e.target.files?.[0])}
                />
              </label>
              <p id="post-image-hint" className="text-[13px] text-ink-3">
                {imagePath ? 'Picture ready.' : 'JPEG, PNG or WebP, up to 5 MB. Square looks best.'}
              </p>
              {errors.image && <p className="text-sm font-semibold text-bad">{errors.image}</p>}
            </div>
          </div>
          <TextField
            id="post-url"
            label="Link to the post"
            hint="From Instagram, TikTok, YouTube or Facebook: Share, then Copy link."
            inputMode="url"
            value={url}
            error={errors.url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <TextField
            id="post-label"
            label="Words on the picture"
            hint="Like “New arrivals this week”."
            maxLength={MAX_POST_LABEL}
            value={label}
            error={errors.label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <Button type="submit" className="self-start" disabled={pending || uploading || !hydrated}>
            {pending ? 'Adding…' : 'Add post'}
          </Button>
          <SaveStatus error={error} saved={done} />
        </form>
      )}
    </section>
  );
}
