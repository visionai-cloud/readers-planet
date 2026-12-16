'use client';

import type { AdminEdition, AdminWork } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { Button, buttonVariants } from '@/components/ui/button';
import { coverContentType, coverFileProblem } from '@/lib/admin-books';
import { adminSend, adminUpload } from '@/lib/admin-client';
import { cn } from '@/lib/utils';
import { SaveStatus } from '@/components/forms/fields';

/**
 * An edition's front cover: shown as the store shows it, uploaded the moment a file is chosen (apart from the
 * edition's other fields), replaced, or removed to go back to the drawn cover.
 */
export function CoverField({ work, edition }: { work: AdminWork; edition: AdminEdition }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [coverPath, setCoverPath] = useState(edition.coverPath);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const run = async (
    kind: 'upload' | 'remove',
    send: () => ReturnType<typeof adminSend<{ coverPath: string | null }>>,
  ) => {
    setBusy(kind);
    setError(null);
    setDone(null);
    const res = await send();
    setBusy(null);
    if (input.current) input.current.value = '';
    if (!res.ok) return setError(res.message);
    setCoverPath(res.data.coverPath);
    setDone(kind === 'upload' ? 'Cover saved.' : 'Cover removed.');
    router.refresh();
  };

  const upload = (file: File) => {
    const problem = coverFileProblem(file);
    if (problem) {
      setDone(null);
      setError(problem);
      if (input.current) input.current.value = '';
      return;
    }
    // Sent as plain bytes when the browser names the type oddly (image/pjpeg…): the API reads it from the file.
    const body = new Blob([file], { type: coverContentType(file.type) });
    void run('upload', () => adminUpload(`editions/${edition.id}/cover`, body));
  };

  return (
    <div className="flex items-start gap-4">
      <div className="w-24 shrink-0">
        <BookCover slug={work.slug} title={work.title} titleUr={work.titleUr} coverPath={coverPath} sizes="96px" />
      </div>
      <div className="flex min-w-0 flex-col items-start gap-2">
        <p className="text-sm font-bold">Front cover</p>
        <p id="cover-hint" className="text-[13px] text-ink-3">
          {coverPath ? 'Shown on the store.' : 'None yet: the store shows a drawn cover.'} JPEG, PNG or WebP, up to 5
          MB. At least 600 pixels wide looks sharp.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {/* The label is the button; the file input inside it takes the keyboard focus, shown on the label. */}
          <label
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'cursor-pointer has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50',
            )}
          >
            {busy === 'upload' ? 'Uploading…' : coverPath ? 'Replace cover' : 'Upload a cover'}
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="cover-hint"
              className="sr-only"
              disabled={busy !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload(file);
              }}
            />
          </label>
          {coverPath && (
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={busy !== null}
              onClick={() => void run('remove', () => adminSend('DELETE', `editions/${edition.id}/cover`))}
            >
              {busy === 'remove' ? 'Removing…' : 'Remove cover'}
            </Button>
          )}
        </div>
        <SaveStatus error={error} saved={done} />
      </div>
    </div>
  );
}
