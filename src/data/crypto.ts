/**
 * Cifrado de respaldos con WebCrypto.
 * AES-GCM 256 · clave derivada con PBKDF2-SHA-256, 600 000 iteraciones,
 * sal aleatoria de 16 bytes, IV de 12 bytes. Archivo: { v, kdf, salt, iv, ciphertext } en base64.
 */
export const KDF_ITERATIONS = 600_000;

export interface EncryptedFile {
  v: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number };
  salt: string;
  iv: string;
  ciphertext: string;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('La frase no coincide o el archivo está dañado.');
    this.name = 'WrongPassphraseError';
  }
}

export function toB64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/\s/g, ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(
  plain: string,
  passphrase: string,
  iterations = KDF_ITERATIONS,
): Promise<EncryptedFile> {
  if (!passphrase) throw new Error('Falta la frase de cifrado.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain)),
  );
  return {
    v: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations },
    salt: toB64(salt),
    iv: toB64(iv),
    ciphertext: toB64(ct),
  };
}

export function isEncryptedFile(x: unknown): x is EncryptedFile {
  const o = x as EncryptedFile;
  return (
    !!o &&
    o.v === 1 &&
    typeof o.salt === 'string' &&
    typeof o.iv === 'string' &&
    typeof o.ciphertext === 'string' &&
    o.kdf?.name === 'PBKDF2'
  );
}

export async function decryptText(file: EncryptedFile, passphrase: string): Promise<string> {
  if (!isEncryptedFile(file)) throw new Error('El archivo no es un respaldo de Loop.');
  const key = await deriveKey(passphrase, fromB64(file.salt), file.kdf.iterations);
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(file.iv) },
      key,
      fromB64(file.ciphertext),
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new WrongPassphraseError();
  }
}
