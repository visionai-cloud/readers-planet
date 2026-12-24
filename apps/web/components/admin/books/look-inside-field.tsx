'use client';

import type { AdminEdition } from '@rp/shared/catalog-admin';
import { MAX_CAPTION_LENGTH, MAX_SAMPLE_PAGES, type SamplePage } from '@rp/shared/look-inside';
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState, type KeyboardEvent } from 'react';
import { SaveStatus, TextField } from '@/components/forms/fields';
import { Button, buttonVariants } from '@/components/ui/button';
import { coverContentType } from '@/lib/admin-books';
import { adminAddFile, adminApi, adminSend } from '@/lib/admin-client';
import { addedMessage, pageFileProblem, videoLinkProblem } from '@/lib/admin-look-inside';
import { moved } from '@/lib/move';
import { coverUrl } from '@/lib/covers';
import { cn } from '@/lib/utils';

type Pages = { pages: SamplePage[] };

/** Enter in one of these fields saves it, rather than sending the edition's form around it. */
const onEnter = (save: () => void) => (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  save();
};

/**
 * An edition's Look inside (design: book-edit.html's Media): sample pages, uploaded, captioned, ordered and removed
 * one change at a time, each saved at once like the cover; and the flip-through video, a YouTube link saved with its
 * own button. The edition's form around it is saved apart.
 */
export function LookInsideField({ edition }: { edition: AdminEdition }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState(edition.samplePages);
  const [captions, setCaptions] = useState<Record<string, string>>(() =>
    Object.fromEntries(edition.samplePages.map((p) => [p.id, p.caption ?? ''])),
  );
  const [video, setVideo] = useState(edition.videoUrl ?? '');
  const [savedVideo, setSavedVideo] = useState(edition.videoUrl);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const base = edition.id;

  const showPages = (next: SamplePage[]) => {
    setPages(next);
    setCaptions((c) => Object.fromEntries(next.map((p) => [p.id, c[p.id] ?? p.caption ?? ''])));
  };
  const start = (what: string) => {
    setBusy(what);
    setError(null);
    setDone(null);
  };
  /** Done: what changed (the editor's data is then refreshed), or what went wrong, or both. */
  const finish = (message: string | null, problem: string | null = null, changed = message !== null) => {
    setBusy(null);
    setError(problem && message ? `${message} ${problem}` : problem);
    setDone(message);
    if (changed) router.refresh();
  };

  const add = async (files: File[]) => {
    if (input.current) input.current.value = '';
    if (!files.length) return;
    start('add');
    const problems: string[] = [];
    let added = 0;
    for (const [i, file] of files.entries()) {
      setDone(files.length > 1 ? `Adding page ${i + 1} of ${files.length}…` : null);
      const problem = pageFileProblem(file);
      if (problem) {
        problems.push(`${file.name}: ${problem}`);
        continue;
      }
      const res = await adminAddFile<Pages>(
        `editions/${base}/pages`,
        new Blob([file], { type: coverContentType(file.type) }),
      );
      if (res.ok) {
        added++;
        showPages(res.data.pages);
      } else {
        problems.push(`${file.name}: ${res.message}`);
        // The rest would be refused the same way.
        if (res.code === 'TOO_MANY_PAGES') break;
      }
    }
    finish(addedMessage(added, files.length), problems.length ? problems.join(' ') : null);
  };

  const caption = async (page: SamplePage) => {
    const text = (captions[page.id] ?? '').trim();
    if (text === (page.caption ?? '') || busy) return;
    start(`caption:${page.id}`);
    const res = await adminSend<Pages>('PATCH', `editions/${base}/pages/${page.id}`, { caption: text || null });
    if (!res.ok) return finish(null, res.errors.caption ?? res.message);
    showPages(res.data.pages);
    finish('Caption saved.');
  };

  const move = async (i: number, by: -1 | 1) => {
    const ids = moved(
      pages.map((p) => p.id),
      i,
      by,
    );
    if (!ids || busy) return;
    start('order');
    const res = await adminApi<Pages>('PUT', `catalog/editions/${base}/pages/order`, { ids });
    if (!res.ok) return finish(null, res.message);
    showPages(res.data.pages);
    finish(`Page moved ${by < 0 ? 'earlier' : 'later'}.`);
  };

  const remove = async (page: SamplePage) => {
    if (busy) return;
    start(`remove:${page.id}`);
    const res = await adminSend<Pages>('DELETE', `editions/${base}/pages/${page.id}`);
    if (!res.ok) return finish(null, res.message);
    showPages(res.data.pages);
    finish('Page removed.');
  };

  const saveVideo = async (link: string) => {
    const problem = videoLinkProblem(link);
    if (problem) return finish(null, problem);
    if (busy) return;
    start('video');
    const res = await adminApi<{ videoUrl: string | null }>('PUT', `catalog/editions/${base}/video`, {
      videoUrl: link.trim() || null,
    });
    if (!res.ok) return finish(null, res.errors.videoUrl ?? res.message);
    setSavedVideo(res.data.videoUrl);
    setVideo(res.data.videoUrl ?? '');
    finish(res.data.videoUrl ? 'Video saved.' : 'Video removed.');
  };

  const full = pages.length >= MAX_SAMPLE_PAGES;
  const covers = process.env.COVERS_BASE_URL;

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-1 font-serif text-lg font-bold">Look inside</legend>
      <p className="text-sm text-ink-3">
        Sample pages and a flip-through video for this edition, shown on the book’s page. Pages and the video save as
        you change them, apart from Save edition.
      </p>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold">
          Sample pages{' '}
          <span className="font-normal text-ink-3">
            ({pages.length} of {MAX_SAMPLE_PAGES})
          </span>
        </p>
        {pages.length > 0 && (
          <p id="captions-hint" className="text-[13px] text-ink-3">
            Captions are optional, like “Contents” or “Chapter 1, p. 13”. Each saves when you leave its field.
          </p>
        )}
        {pages.length > 0 && (
          <ol className="flex flex-col divide-y divide-line rounded-xl border border-line">
            {pages.map((page, i) => {
              const src = coverUrl(page.path, covers);
              const id = `page-caption-${page.id}`;
              return (
                <li key={page.id} className="flex items-start gap-3 p-3">
                  <span className="relative flex h-[75px] w-14 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-line bg-paper text-xs font-bold text-ink-3">
                    {src ? <Image src={src} alt="" fill sizes="56px" className="object-contain" /> : i + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <TextField
                      id={id}
                      label={`Page ${i + 1} caption`}
                      aria-describedby="captions-hint"
                      maxLength={MAX_CAPTION_LENGTH}
                      value={captions[page.id] ?? ''}
                      onChange={(e) => setCaptions((c) => ({ ...c, [page.id]: e.target.value }))}
                      onBlur={() => void caption(page)}
                      onKeyDown={onEnter(() => void caption(page))}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={i === 0 || busy !== null}
                        onClick={() => void move(i, -1)}
                      >
                        <ArrowUpIcon aria-hidden data-icon="inline-start" />
                        Earlier<span className="sr-only">: move page {i + 1} up</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={i === pages.length - 1 || busy !== null}
                        onClick={() => void move(i, 1)}
                      >
                        <ArrowDownIcon aria-hidden data-icon="inline-start" />
                        Later<span className="sr-only">: move page {i + 1} down</span>
                      </Button>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => void remove(page)}
                      >
                        {busy === `remove:${page.id}` ? 'Removing…' : 'Remove'}
                        <span className="sr-only"> page {i + 1}</span>
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p id="pages-hint" className="text-[13px] text-ink-3">
          {full
            ? `This edition has the most pages it can show (${MAX_SAMPLE_PAGES}). Remove one to add another.`
            : 'Photos or scans of a few pages: the contents, the start of a chapter. JPEG, PNG or WebP, up to 5 MB each; choose several at once if you like.'}
        </p>
        {/* The label is the button; the file input inside it takes the keyboard focus, shown on the label. */}
        <label
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            'cursor-pointer self-start has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50',
          )}
        >
          {busy === 'add' ? 'Adding…' : 'Add pages'}
          <input
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            aria-describedby="pages-hint"
            className="sr-only"
            disabled={busy !== null || full}
            onChange={(e) => void add([...(e.target.files ?? [])])}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <TextField
          id="edition-video"
          label="Flip-through video"
          hint="A YouTube link: youtube.com/watch?v=…, youtu.be/… or a Short. Shoppers load it only when they press Play."
          inputMode="url"
          value={video}
          onChange={(e) => setVideo(e.target.value)}
          onKeyDown={onEnter(() => void saveVideo(video))}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy !== null || video.trim() === (savedVideo ?? '')}
            onClick={() => void saveVideo(video)}
          >
            {busy === 'video' ? 'Saving…' : 'Save video'}
          </Button>
          {savedVideo && (
            <Button type="button" variant="link" size="sm" disabled={busy !== null} onClick={() => void saveVideo('')}>
              Remove video
            </Button>
          )}
        </div>
      </div>
      <SaveStatus error={error} saved={done} />
    </fieldset>
  );
}
