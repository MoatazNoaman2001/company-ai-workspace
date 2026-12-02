import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface Sealed {
  keyVersion: number;
  iv: Buffer;
  /** Ciphertext followed by the 16-byte GCM tag. */
  secret: Buffer;
}

/** The key for a stored record is gone (rotated out) or the record was tampered with. */
export class VaultKeyError extends Error {}

const TAG = 16;

/**
 * FR-17 encryption: AES-256-GCM, a random 12-byte IV per record, and a key version per record so keys can be
 * rotated (add a higher version, re-encrypt on the next write, drop the old line later).
 * The associated data binds a ciphertext to its row, so a record cannot be moved to another user.
 */
export class KeyRing {
  private readonly current: number;

  private constructor(private readonly keys: Map<number, Buffer>) {
    this.current = Math.max(...keys.keys());
  }

  /** Lines "<version>:<base64 of 32 bytes>"; blank lines and # comments are ignored. */
  static parse(text: string): KeyRing {
    const keys = new Map<number, Buffer>();
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = /^(\d+):([A-Za-z0-9+/=]+)$/.exec(line);
      const key = m ? Buffer.from(m[2], 'base64') : null;
      if (!m || key?.length !== 32) throw new Error('Invalid configuration: each vault key line must be "<version>:<base64 of 32 bytes>"');
      keys.set(Number(m[1]), key);
    }
    if (!keys.size) throw new Error('Invalid configuration: no vault key');
    return new KeyRing(keys);
  }

  get currentVersion(): number {
    return this.current;
  }

  seal(plain: string, aad: string): Sealed {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.keys.get(this.current)!, iv);
    c.setAAD(Buffer.from(aad));
    const secret = Buffer.concat([c.update(plain, 'utf8'), c.final(), c.getAuthTag()]);
    return { keyVersion: this.current, iv, secret };
  }

  open(s: Sealed, aad: string): string {
    const key = this.keys.get(s.keyVersion);
    if (!key) throw new VaultKeyError(`vault key version ${s.keyVersion} is not loaded`);
    try {
      const d = createDecipheriv('aes-256-gcm', key, s.iv);
      d.setAAD(Buffer.from(aad));
      d.setAuthTag(s.secret.subarray(s.secret.length - TAG));
      return Buffer.concat([d.update(s.secret.subarray(0, s.secret.length - TAG)), d.final()]).toString('utf8');
    } catch {
      throw new VaultKeyError('vault record failed authentication');
    }
  }
}
