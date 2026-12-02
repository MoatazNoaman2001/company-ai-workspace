import { describe, expect, it } from 'vitest';
import { isAllowedEmail } from './allowlist';

describe('isAllowedEmail (FR-01)', () => {
  const domains = ['gmail.com'];
  it('allows a verified address in an allowed domain', () => {
    expect(isAllowedEmail('Someone@Gmail.com', true, domains)).toBe(true);
  });
  it('refuses unverified addresses, other domains and look-alikes', () => {
    expect(isAllowedEmail('a@gmail.com', false, domains)).toBe(false);
    expect(isAllowedEmail('a@gmail.com', undefined, domains)).toBe(false);
    expect(isAllowedEmail('a@evil.com', true, domains)).toBe(false);
    expect(isAllowedEmail('a@gmail.com.evil.com', true, domains)).toBe(false);
    expect(isAllowedEmail(undefined, true, domains)).toBe(false);
  });
});
