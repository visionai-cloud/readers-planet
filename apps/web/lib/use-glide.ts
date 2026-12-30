'use client';

import { useEffect, useRef, useState } from 'react';

const MS = 280;

/**
 * Numbers that glide to their new values when they change, so a drawing made from them grows instead of jumping. At
 * once for people who ask for less motion.
 */
export function useGlide<T extends Record<string, number>>(target: T): T {
  const [now, setNow] = useState(target);
  const shown = useRef(target);
  const key = JSON.stringify(target);
  useEffect(() => {
    const to = JSON.parse(key) as T;
    const from = shown.current;
    if (Object.keys(to).every((k) => to[k] === from[k])) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const began = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const u = still ? 1 : Math.min(1, Math.max(0, (time - began) / MS));
      const eased = 1 - (1 - u) ** 3;
      const next = Object.fromEntries(
        Object.entries(to).map(([k, v]) => [k, u === 1 ? v : from[k]! + (v - from[k]!) * eased]),
      ) as T;
      shown.current = next;
      setNow(next);
      if (u < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return now;
}
