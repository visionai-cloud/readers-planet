import type { ReactNode } from 'react';

// The departments' emblems on their covers, from the approved drawing. A department added later gets the open book.
const ICONS: Record<string, ReactNode> = {
  fiction: (
    <>
      <path d="M20 4c-7 .5-12 5.5-13.5 12.5L5 20l3.5-1.5C15.5 17 20.5 12 21 5c0-.6-.4-1-1-1z" />
      <path d="M7 17 14 10" />
    </>
  ),
  'non-fiction': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" />
    </>
  ),
  islamic: (
    <>
      <rect x="6" y="6" width="12" height="12" />
      <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" />
    </>
  ),
  children: (
    <>
      <path d="M12 2 19 9l-7 9-7-9z" />
      <path d="M12 2v16M5 9h14M12 18c-1 2 1 2.5 0 4" />
    </>
  ),
  'young-adult': <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  'exam-and-academic': (
    <>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6" />
    </>
  ),
  'comics-and-graphic-novels': (
    <>
      <path d="M4 5h16v10H9l-5 4z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
};
const OPEN_BOOK = <path d="M12 6.5C10 4.8 7 4 3 4v14c4 0 7 .8 9 2.5 2-1.7 5-2.5 9-2.5V4c-4 0-7 .8-9 2.5zM12 6.5v14" />;

/** A department's emblem, for a category at `path`: its size and place come from `className`. */
export function DepartmentIcon({ path, className }: { path: string; className?: string }) {
  const department = path.split('/')[0]!;
  // Urdu books wear their own name.
  if (department === 'urdu-books')
    return (
      <span lang="ur" dir="rtl" className={className} data-letters>
        اردو
      </span>
    );
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {ICONS[department] ?? OPEN_BOOK}
    </svg>
  );
}
