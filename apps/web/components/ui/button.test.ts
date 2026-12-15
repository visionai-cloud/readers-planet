import { describe, expect, it } from 'vitest';
import { buttonVariants } from './button';

describe('buttonVariants', () => {
  it('lets a className override the size and variant classes it conflicts with (Links styled as buttons)', () => {
    const classes = buttonVariants({ variant: 'ghost', className: 'm-1.5 px-3' }).split(' ');
    expect(classes).toContain('px-3');
    expect(classes).not.toContain('px-5');
    expect(classes).toContain('h-12');
  });
});
