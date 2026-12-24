'use client';

import { PHOTO_TOO_LARGE, type AdminContributor } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { SaveStatus } from '@/components/forms/fields';
import { AuthorAvatar } from '@/components/store/author-avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { coverContentType, coverFileProblem } from '@/lib/admin-books';
import { adminSend, adminUpload } from '@/lib/admin-client';
import { cn } from '@/lib/utils';

/**
 * A person's photo for their page (design: admin authors.html): shown as the store shows it, uploaded the moment a file
 * is chosen (apart from the details below), replaced, or removed to go back to their initials.
 */
export function PhotoField({ person }: { person: AdminContributor }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photoPath, setPhotoPath] = useState(person.photoPath);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const run = async (
    kind: 'upload' | 'remove',
    send: () => ReturnType<typeof adminSend<{ photoPath: string | null }>>,
  ) => {
    setBusy(kind);
    setError(null);
    setDone(null);
    const res = await send();
    setBusy(null);
    if (input.current) input.current.value = '';
    if (!res.ok) return setError(res.message);
    setPhotoPath(res.data.photoPath);
    setDone(kind === 'upload' ? 'Photo saved.' : 'Photo removed.');
    router.refresh();
  };

  const upload = (file: File) => {
    const problem = coverFileProblem(file, PHOTO_TOO_LARGE);
    if (problem) {
      setDone(null);
      setError(problem);
      if (input.current) input.current.value = '';
      return;
    }
    // Sent as plain bytes when the browser names the type oddly: the API reads it from the file.
    const body = new Blob([file], { type: coverContentType(file.type) });
    void run('upload', () => adminUpload(`contributors/${person.id}/photo`, body));
  };

  return (
    <section
      aria-labelledby="photo-heading"
      className="flex items-start gap-4 rounded-xl border border-line bg-surface p-5"
    >
      <AuthorAvatar
        name={person.name}
        slug={person.slug}
        photoPath={photoPath}
        sizes="96px"
        className="size-24 text-[32px]"
      />
      <div className="flex min-w-0 flex-col items-start gap-2">
        <h2 id="photo-heading" className="font-bold">
          Photo
        </h2>
        <p id="photo-hint" className="text-[13px] text-ink-3">
          {photoPath ? 'Shown on their page.' : 'None yet: their page shows their initials.'} JPEG, PNG or WebP, up to 5
          MB, square if you can. Use a photo the shop may show, such as the publisher’s.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {/* The label is the button; the file input inside it takes the keyboard focus, shown on the label. */}
          <label
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'cursor-pointer has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50',
            )}
          >
            {busy === 'upload' ? 'Uploading…' : photoPath ? 'Replace photo' : 'Upload a photo'}
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="photo-hint"
              className="sr-only"
              disabled={busy !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload(file);
              }}
            />
          </label>
          {photoPath && (
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={busy !== null}
              onClick={() => void run('remove', () => adminSend('DELETE', `contributors/${person.id}/photo`))}
            >
              {busy === 'remove' ? 'Removing…' : 'Remove photo'}
            </Button>
          )}
        </div>
        <SaveStatus error={error} saved={done} />
      </div>
    </section>
  );
}
