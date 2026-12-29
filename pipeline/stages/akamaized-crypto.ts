/**
 * Pure TypeScript cryptographic & URL utilities for Umamusume JP's
 * encrypted `meta` database and Akamaized CDN Unity AssetBundles.
 *
 * Key material and XOR algorithm mirror `umamusu-translate` (croakfang).
 */

export const UMA_AKAMAIZED_DEFAULT_BASE_URL =
  "https://prd-storage-game-umamusume.akamaized.net/dl/resources";

export const UMA_AKAMAIZED_DEFAULT_PLATFORM = "Windows";

/** Hex key used by SQLite3MultipleCiphers to open `<Persistent>/meta`. */
export const UMA_META_DB_KEY =
  "9C2BAB97BCF8C0C4F1A9EA7881A213F6C9EBF9D8D4C6A8E43CE5A259BDE7E9FD";

/** 11-byte base key combined with each bundle's 64-bit signed `e` column. */
export const UMA_BUNDLE_BASE_KEY_HEX = "532B4631E4A7B9473E7CFB";

const BUNDLE_BASE_KEY_BYTES = hexToBytes(UMA_BUNDLE_BASE_KEY_HEX);

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) {
    throw new Error(`Invalid hex string length: ${clean.length}`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Derive the 88-byte repeating XOR key for a Unity AssetBundle from its
 * 64-bit signed integer `e` column in `meta.a`.
 */
export function createBundleFinalKey(bundleKey: bigint): Uint8Array {
  const keyBuf = new ArrayBuffer(8);
  new DataView(keyBuf).setBigInt64(0, bundleKey, true); // little-endian signed int64
  const keyBytes = new Uint8Array(keyBuf);

  const finalKey = new Uint8Array(BUNDLE_BASE_KEY_BYTES.length * 8);
  for (let i = 0; i < BUNDLE_BASE_KEY_BYTES.length; i++) {
    const baseByte = BUNDLE_BASE_KEY_BYTES[i];
    const baseOffset = i << 3;
    for (let j = 0; j < 8; j++) {
      finalKey[baseOffset + j] = baseByte ^ keyBytes[j];
    }
  }
  return finalKey;
}

/**
 * Decrypt (or re-encrypt, since XOR is symmetric) an Umamusume Unity AssetBundle.
 * Bytes [0..256) remain untouched; bytes [256..len) are XORed against the 88-byte key.
 */
export function decryptUmaBundle(raw: Uint8Array, bundleKey: bigint): Uint8Array {
  if (bundleKey === BigInt(0) || raw.length <= 256) {
    return raw;
  }
  const finalKey = createBundleFinalKey(bundleKey);
  const keyLen = finalKey.length;
  const out = new Uint8Array(raw);
  for (let i = 256; i < out.length; i++) {
    out[i] ^= finalKey[i % keyLen];
  }
  return out;
}

/**
 * Build the Akamaized CDN download URL for a `meta.a` entry.
 * Mirrors `umamusu-translate/src/restore.py`.
 */
export function buildAkamaizedUrl(
  baseUrl: string,
  platform: string,
  assetModule: string,
  hash: string,
): string {
  const cleanBase = baseUrl.replace(/\/$/, "");
  const prefix = hash.slice(0, 2);
  const mod = assetModule.toLowerCase();
  if (mod === "sound" || mod === "movie" || mod === "font") {
    return `${cleanBase}/Generic/${prefix}/${hash}`;
  }
  if (mod.startsWith("manifest")) {
    return `${cleanBase}/Manifest/${prefix}/${hash}`;
  }
  return `${cleanBase}/${platform}/assetbundles/${prefix}/${hash}`;
}
