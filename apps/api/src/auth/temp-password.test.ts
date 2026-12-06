import { describe, expect, it } from 'vitest';
import { generateTemporaryPassword } from './temp-password.js';

describe('generateTemporaryPassword', () => {
  it('tem tamanho, variedade e é única', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateTemporaryPassword();
      expect(p).toHaveLength(20);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[0-9]/);
      expect(p).toMatch(/[!@#$%*\-_+=]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });
});
