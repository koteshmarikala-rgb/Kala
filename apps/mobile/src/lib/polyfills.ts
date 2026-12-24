import { CryptoDigestAlgorithm, digest, getRandomValues, randomUUID } from 'expo-crypto';

// The shared code and Supabase use the browser's crypto. Phones don't have it, so this fills in the parts they need.
const g = globalThis as { crypto?: Partial<Crypto> };
if (!g.crypto?.subtle) {
  const subtle = { digest: (_: string, data: ArrayBuffer) => digest(CryptoDigestAlgorithm.SHA256, data) };
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues, randomUUID, subtle } });
}
