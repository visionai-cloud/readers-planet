import { settle } from '@/lib/book-pages';

// Holding the book: a small spring follows the hand, then settles on the front or the back. Plain DOM, outside React:
// it writes a transform on every frame. Until the first touch it writes nothing (stage.module.css has the resting pose).

/** How far the front turns away from the reader at rest, in degrees, so its spine shows. */
const REST = 26;
const LEAN = -3;
/** Movement under this many pixels is a tap, not a drag. */
const TAP = 6;
/** With the book open, a drag this long turns a page. */
const SWIPE = 34;

export interface Turntable {
  /** Half turns: even numbers have the front up, odd ones the back. */
  side: () => number;
  turnTo: (side: number) => void;
  /** Lays the book flat and moves it over to make room for the open cover, and back. */
  setOpen: (open: boolean) => void;
  destroy: () => void;
}

interface Options {
  stage: HTMLElement;
  /** What the hand takes hold of. */
  zone: HTMLElement;
  book: HTMLElement;
  shade: HTMLElement;
  /** 1 for a book bound on the left, -1 on the right. */
  dir: 1 | -1;
  onTurn: (side: number) => void;
  /** The first time it is moved by hand. */
  onDrag: () => void;
  /** A tap on the book: on its left or its right half. */
  onTap: (half: 'left' | 'right') => void;
  /** A swipe across the open book: 1 to the right, -1 to the left. */
  onSwipe: (way: 1 | -1) => void;
}

const clamp = (n: number, most: number) => Math.max(-most, Math.min(most, n));
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function turntable({ stage, zone, book, shade, dir, onTurn, onDrag, onTap, onSwipe }: Options): Turntable {
  const rest = REST * dir;
  type Pose = { y: number; x: number; scale: number; aside: number };
  const now: Pose = { y: rest, x: LEAN, scale: 1, aside: 0 };
  const goal: Pose = { ...now };
  const speed: Pose = { y: 0, x: 0, scale: 0, aside: 0 };
  let up = 0;
  let open = false;
  let frame = 0;
  let last = 0;
  let hand: { id: number; x: number; y: number; at: number; time: number; speed: number; far: number } | null = null;

  const paint = () => {
    book.style.transform = `translate(${now.aside}px, 0) scale3d(${now.scale}, ${now.scale}, ${now.scale}) rotateX(${now.x}deg) rotateY(${now.y}deg)`;
    const across = open ? 2 * now.scale : Math.abs(Math.cos((now.y * Math.PI) / 180)) + 0.2;
    shade.style.transform = `translateX(-50%) scaleX(${(book.offsetWidth * across) / 100})`;
  };
  const step = (time: number) => {
    const dt = Math.min(0.032, (time - last) / 1000 || 0.016);
    last = time;
    let moving = false;
    for (const k of Object.keys(now) as (keyof Pose)[]) {
      if (hand && k === 'y') {
        now.y = goal.y;
        continue;
      }
      speed[k] += ((goal[k] - now[k]) * 120 - speed[k] * 19) * dt;
      now[k] += speed[k] * dt;
      const near = k === 'scale' ? 0.001 : 0.02;
      if (Math.abs(goal[k] - now[k]) > near || Math.abs(speed[k]) > near * 2.5) moving = true;
      else {
        now[k] = goal[k];
        speed[k] = 0;
      }
    }
    paint();
    frame = moving || hand ? requestAnimationFrame(step) : 0;
  };
  const wake = () => {
    if (calm()) {
      Object.assign(now, goal);
      paint();
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  };

  const turnTo = (side: number) => {
    up = side;
    goal.y = rest + 180 * side;
    // Never more than a turn from the start, whichever way it has been spun.
    if (Math.abs(side) > 1) {
      const whole = side > 0 ? -2 : 2;
      up += whole;
      now.y += whole * 180;
      goal.y += whole * 180;
    }
    onTurn(up);
    wake();
  };

  const lay = () => {
    const width = book.offsetWidth;
    goal.scale = Math.min(1.12, (zone.clientWidth - 14) / (width * 2 + 8), (zone.clientHeight * 0.97) / (width * 1.5));
    goal.aside = ((width * goal.scale) / 2) * dir;
  };
  const setOpen = (next: boolean) => {
    open = next;
    goal.x = open ? 0 : LEAN;
    goal.y = (open ? 0 : rest) + 180 * up;
    if (open) lay();
    else Object.assign(goal, { scale: 1, aside: 0 });
    wake();
  };

  const move = (e: PointerEvent) => {
    if (!hand || e.pointerId !== hand.id) return;
    const moved = e.clientX - hand.x;
    hand.far = Math.max(hand.far, Math.abs(moved));
    if (e.timeStamp > hand.time)
      hand.speed = 0.6 * hand.speed + (0.4 * (e.clientX - hand.at)) / (e.timeStamp - hand.time);
    hand.at = e.clientX;
    hand.time = e.timeStamp;
    if (hand.far < TAP || open) return;
    if (!zone.hasPointerCapture(e.pointerId)) zone.setPointerCapture(e.pointerId);
    goal.y = hand.y + moved * 0.62;
    onDrag();
    wake();
  };
  const release = (e: PointerEvent) => {
    if (!hand || e.pointerId !== hand.id) return;
    const { x, y, at, time, far, speed: flick } = hand;
    hand = null;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
    const lifted = e.type === 'pointerup';
    if (far < TAP) {
      const box = zone.getBoundingClientRect();
      const off = e.clientX - box.left - box.width / 2;
      const width = book.offsetWidth;
      const onBook = Math.abs(off) < width * (open ? now.scale : 0.56) && box.bottom - e.clientY < width * 1.6;
      if (lifted && onBook) onTap(off > 0 ? 'right' : 'left');
      return;
    }
    if (open) {
      if (lifted && far > SWIPE) onSwipe(at > x ? 1 : -1);
      return;
    }
    const v = e.timeStamp - time > 90 ? 0 : flick;
    speed.y = clamp(v * 620, 900);
    turnTo(settle({ from: up, turned: goal.y - y, moved: at - x, speed: v }));
  };
  const hold = (e: PointerEvent) => {
    if (e.button) return;
    hand = { id: e.pointerId, x: e.clientX, at: e.clientX, y: goal.y, time: e.timeStamp, speed: 0, far: 0 };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  };

  // With a mouse nearby it turns a little towards it.
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const follow = (e: PointerEvent) => {
    if (hand || open || calm()) return;
    const box = stage.getBoundingClientRect();
    goal.y = rest + 180 * up + ((e.clientX - box.left) / box.width - 0.5) * 9;
    goal.x = LEAN - ((e.clientY - box.top) / box.height - 0.5) * 5;
    wake();
  };
  const leave = () => {
    if (hand || open || calm()) return;
    goal.y = rest + 180 * up;
    goal.x = LEAN;
    wake();
  };

  zone.addEventListener('pointerdown', hold);
  if (mouse) {
    stage.addEventListener('pointermove', follow);
    stage.addEventListener('pointerleave', leave);
  }
  const resized = new ResizeObserver(() => {
    if (!open) return;
    lay();
    wake();
  });
  resized.observe(zone);

  return {
    side: () => up,
    turnTo,
    setOpen,
    destroy() {
      cancelAnimationFrame(frame);
      resized.disconnect();
      zone.removeEventListener('pointerdown', hold);
      stage.removeEventListener('pointermove', follow);
      stage.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    },
  };
}
