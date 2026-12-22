'use client';

import { Button } from '@/components/ui/button';

/** Opens the browser's print dialog for the page (packing slips). */
export function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()}>
      Print
    </Button>
  );
}
