import { notFound } from 'next/navigation';

/** Any address the store has no page for: its own 404, with the header and footer (not-found.tsx beside it). */
export default function Missing() {
  notFound();
}
