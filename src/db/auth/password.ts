import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH =
  '00'.repeat(SCRYPT_KEY_LENGTH);

export async function hashPassword(plainPassword: string): Promise<string> {
  if (typeof plainPassword !== 'string' || plainPassword.length < 8 || plainPassword.length > 128) {
    throw new Error('A senha deve ter entre 8 e 128 caracteres.');
  }

  const salt = randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(plainPassword, salt, SCRYPT_KEY_LENGTH)) as Buffer;
  return `scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(
  plainPassword: string,
  storedHash: string
): Promise<boolean> {
  if (!plainPassword || plainPassword.length > 128) {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt') {
    return false;
  }

  const salt = parts[2];
  const expectedHex = parts[3];
  if (!salt || !expectedHex) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = (await scryptAsync(plainPassword, salt, expectedBuf.length)) as Buffer;

  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(derivedBuf, expectedBuf);
}

/**
 * Executa derivação dummy para equilibrar o tempo de resposta quando o e-mail não existe.
 */
export async function runDummyPasswordWork(plainPassword: string): Promise<void> {
  await verifyPassword(plainPassword, `scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${DUMMY_SALT}$${DUMMY_HASH}`);
}

export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}
