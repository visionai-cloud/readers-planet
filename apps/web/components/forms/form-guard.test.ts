import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusFirstError } from './form-guard';

// Frames run one at a time, by hand.
let frames: FrameRequestCallback[] = [];
const nextFrame = () => {
  const now = frames;
  frames = [];
  for (const f of now) f(0);
};
vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
afterEach(() => {
  frames = [];
});

const formWith = (found: (call: number) => { focus: () => void } | null) => {
  let calls = 0;
  return { current: { querySelector: () => found(++calls) } as unknown as HTMLFormElement };
};

describe('focusFirstError', () => {
  it('focuses the first invalid field once it has rendered, even a few frames after a save was refused', () => {
    const field = { focus: vi.fn() };
    // After an awaited request React may draw the errors a frame or two later.
    focusFirstError(formWith((call) => (call >= 3 ? field : null)));
    nextFrame();
    nextFrame();
    expect(field.focus).not.toHaveBeenCalled();
    nextFrame();
    expect(field.focus).toHaveBeenCalledTimes(1);
    nextFrame();
    expect(field.focus).toHaveBeenCalledTimes(1);
  });

  it('gives up after a while when nothing is marked invalid', () => {
    const form = formWith(() => null);
    focusFirstError(form);
    for (let i = 0; i < 30; i++) nextFrame();
    expect(frames).toEqual([]);
  });
});
