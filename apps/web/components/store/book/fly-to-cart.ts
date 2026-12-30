const FLIGHT_MS = 620;

/**
 * Sends a copy of the book's cover from its table to the cart in the header, so it is plain where it went. Ends at once
 * for people who turn motion off, and where the book or the cart can't be seen.
 */
export async function flyToCart(): Promise<void> {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cover = document.querySelector<HTMLElement>('[data-front-cover]');
  const stage = cover?.closest('[data-stage]')?.getBoundingClientRect();
  const cart = [...document.querySelectorAll<HTMLElement>('a[data-cart]')].find((a) => a.offsetWidth > 0);
  if (!cover || !stage || !cart || stage.bottom < 80 || stage.top > window.innerHeight) return;

  // Flat, whichever way the book is turned.
  const width = cover.offsetWidth;
  const height = cover.offsetHeight;
  const left = stage.left + (stage.width - width) / 2;
  const top = stage.top + (stage.height - height) / 2;
  const to = cart.getBoundingClientRect();
  const x = to.left + to.width / 2 - left - width / 2;
  const y = to.top + to.height / 2 - top - height / 2;

  const copy = cover.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-front-cover');
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    position: 'fixed',
    inset: 'auto',
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    zIndex: '60',
    pointerEvents: 'none',
  });
  document.body.append(copy);
  try {
    await copy.animate(
      [
        { transform: 'none', opacity: 0 },
        { transform: 'scale(.98)', opacity: 1, offset: 0.12 },
        {
          transform: `translate(${x * 0.4}px, ${y * 0.5 - 50}px) rotate(-8deg) scale(.55)`,
          opacity: 1,
          offset: 0.55,
        },
        { transform: `translate(${x}px, ${y}px) rotate(5deg) scale(.08)`, opacity: 0.9 },
      ],
      { duration: FLIGHT_MS, easing: 'cubic-bezier(.5,.05,.3,1)' },
    ).finished;
  } finally {
    copy.remove();
  }
}
