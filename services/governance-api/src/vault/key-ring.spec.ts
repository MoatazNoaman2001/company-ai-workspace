import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { KeyRing, VaultKeyError } from './key-ring.js';

const key = () => randomBytes(32).toString('base64');

describe('KeyRing', () => {
  it('round-trips, with a fresh IV each time and no plaintext in the output', () => {
    const ring = KeyRing.parse(`1:${key()}`);
    const a = ring.seal('secret-token-123', 'row-a');
    const b = ring.seal('secret-token-123', 'row-a');
    expect(a.iv.equals(b.iv)).toBe(false);
    expect(a.secret.toString('latin1')).not.toContain('secret-token');
    expect(ring.open(a, 'row-a')).toBe('secret-token-123');
  });

  it('refuses a record moved to another row (associated data) or tampered with', () => {
    const ring = KeyRing.parse(`1:${key()}`);
    const s = ring.seal('t', 'alice|erpnext');
    expect(() => ring.open(s, 'bob|erpnext')).toThrow(VaultKeyError);
    const bad = { ...s, secret: Buffer.from(s.secret) };
    bad.secret[0] ^= 1;
    expect(() => ring.open(bad, 'alice|erpnext')).toThrow(VaultKeyError);
  });

  it('rotates: the highest version encrypts, older versions still decrypt, removed versions fail', () => {
    const k1 = key();
    const old = KeyRing.parse(`1:${k1}`).seal('t', 'x');
    const rotated = KeyRing.parse(`# rotated\n1:${k1}\n2:${key()}\n`);
    expect(rotated.currentVersion).toBe(2);
    expect(rotated.seal('t', 'x').keyVersion).toBe(2);
    expect(rotated.open(old, 'x')).toBe('t');
    expect(() => KeyRing.parse(`2:${key()}`).open(old, 'x')).toThrow(/version 1 is not loaded/);
  });

  it('rejects malformed key files', () => {
    expect(() => KeyRing.parse('')).toThrow(/no vault key/);
    expect(() => KeyRing.parse(`1:${Buffer.alloc(16).toString('base64')}`)).toThrow(/32 bytes/);
    expect(() => KeyRing.parse('one:abc')).toThrow(/32 bytes/);
  });
});
