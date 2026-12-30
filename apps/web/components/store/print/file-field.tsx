'use client';

import { FileTextIcon } from 'lucide-react';
import { useState } from 'react';
import { FieldShell } from '@/components/forms/fields';
import { fileSize } from '@/lib/file-size';
import { cn } from '@/lib/utils';
import styles from './file-field.module.css';

/**
 * A file to send, as an empty place for a sheet of paper: choose one, or drop it there. Once chosen, the sheet has its
 * name and size. The browser's own file input lies over it all, so the keyboard, phones and dropping work as they do
 * anywhere.
 */
export function FileField({
  id,
  label,
  hint,
  choose,
  accept,
  error,
}: {
  id: string;
  label: string;
  hint: string;
  /** On the empty place: "Choose a PDF". */
  choose: string;
  accept: string;
  error?: string;
}) {
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className={cn(styles.place, file && styles.filled)} data-invalid={error ? true : undefined}>
        <input
          id={id}
          name={id}
          type="file"
          accept={accept}
          aria-invalid={error ? true : undefined}
          aria-describedby={[`${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')}
          onChange={(e) => {
            const f = e.target.files?.[0];
            setFile(f ? { name: f.name, size: f.size } : null);
          }}
          className={styles.input}
        />
        <span aria-hidden className={styles.sheet}>
          <FileTextIcon className="size-7 text-brand" strokeWidth={1.8} />
        </span>
        <span aria-hidden className="min-w-0">
          <span className="line-clamp-2 font-bold [overflow-wrap:anywhere]">{file ? file.name : choose}</span>
          <span className="block text-[15px] text-ink-3">
            {file ? `${fileSize(file.size)}, press to change` : 'or drop it here'}
          </span>
        </span>
      </div>
    </FieldShell>
  );
}
