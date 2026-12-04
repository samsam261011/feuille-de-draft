import { describe, it, expect } from 'vitest';
import { normalizeTag } from '../src/shared/tag';

describe('normalizeTag', () => {
  it('upper-cases, maps O to 0 and adds #', () => expect(normalizeTag('abc0o')).toBe('#ABC00'));
  it('keeps an existing # and trims spaces', () => expect(normalizeTag('  #2pp ')).toBe('#2PP'));
  it('returns empty string for empty input', () => expect(normalizeTag(' # ')).toBe(''));
});
