import { describe, expect, it } from 'vitest';
import { fileSize } from './file-size';

describe('fileSize', () => {
  it('says a file’s size in the unit people know it by', () => {
    expect(fileSize(900)).toBe('1 KB');
    expect(fileSize(340 * 1024)).toBe('340 KB');
    expect(fileSize(1024 * 1024)).toBe('1 MB');
    expect(fileSize(12.34 * 1024 * 1024)).toBe('12.3 MB');
    expect(fileSize(0)).toBe('0 KB');
  });
});
