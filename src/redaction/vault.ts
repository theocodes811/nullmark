import type { PseudonymMappingEntry } from './pseudonymization';

export interface EncryptedVaultEnvelope {
  format: 'nullmark-vault-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
  entryCount: number;
  createdAt: string;
}

const PBKDF2_ITERATIONS = 100_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

/**
 * Encrypts pseudonym + synthetic mapping entries into a password-protected
 * AES-256-GCM .nullmark vault entirely inside browser memory.
 */
export async function encryptVault(
  entries: readonly PseudonymMappingEntry[],
  passphrase: string,
): Promise<string> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, ['encrypt']);
  const payload = new TextEncoder().encode(JSON.stringify(entries));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);

  const envelope: EncryptedVaultEnvelope = {
    format: 'nullmark-vault-v1',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
    entryCount: entries.length,
    createdAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

/**
 * Decrypts a .nullmark vault file using the user's passphrase.
 */
export async function decryptVault(
  rawJson: string,
  passphrase: string,
): Promise<PseudonymMappingEntry[]> {
  let parsed: EncryptedVaultEnvelope;
  try {
    parsed = JSON.parse(rawJson) as EncryptedVaultEnvelope;
  } catch {
    throw new Error('Invalid vault file: malformed JSON.');
  }

  if (parsed?.format !== 'nullmark-vault-v1' || !parsed.salt || !parsed.iv || !parsed.ciphertext) {
    throw new Error('Unsupported or corrupted .nullmark vault format.');
  }

  try {
    const salt = fromBase64(parsed.salt);
    const iv = fromBase64(parsed.iv);
    const ciphertext = fromBase64(parsed.ciphertext);
    const key = await deriveAesKey(passphrase, salt, ['decrypt']);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const entries = JSON.parse(new TextDecoder().decode(decrypted)) as PseudonymMappingEntry[];
    if (!Array.isArray(entries)) {
      throw new Error('Vault payload is not a mapping array.');
    }
    return entries;
  } catch {
    throw new Error('Decryption failed: wrong passphrase or tampered vault.');
  }
}
