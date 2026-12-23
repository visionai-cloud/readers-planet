import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SignOutButton } from './sign-out-button';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, refresh: () => {} }) }));

describe('SignOutButton', () => {
  it('waits for the page’s script: a press before it runs would do nothing, and leave staff signed in', () => {
    expect(renderToStaticMarkup(<SignOutButton />)).toMatch(/<button[^>]*disabled=""[^>]*>Sign out<\/button>/);
  });
});
