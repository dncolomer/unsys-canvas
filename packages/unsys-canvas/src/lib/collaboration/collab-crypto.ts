import { bytesToUnsysCanvasCollabB64, unsysCanvasCollabB64ToBytes } from "@/lib/collaboration/collab-url";

const IV_BYTES = 12;
const MAGIC = 1;

function subtle(): SubtleCrypto {
  const api = globalThis.crypto?.subtle;
  if (!api) throw new Error("Web Crypto is required for board collaboration.");
  return api;
}

export async function importUnsysCanvasCollabCryptoKey(keyB64: string): Promise<CryptoKey> {
  const raw = unsysCanvasCollabB64ToBytes(keyB64);
  if (!raw || raw.byteLength < 16) throw new Error("Invalid collaboration key.");
  const material = raw.byteLength === 16 || raw.byteLength === 32 ? raw : raw.slice(0, 32);
  return subtle().importKey("raw", toBuffer(material), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptUnsysCanvasCollabBytes(
  keyB64: string,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const cryptoKey = await importUnsysCanvasCollabCryptoKey(keyB64);
  const iv = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(iv);
  const cipher = new Uint8Array(
    await subtle().encrypt({ name: "AES-GCM", iv }, cryptoKey, toBuffer(plaintext)),
  );
  const packed = new Uint8Array(1 + iv.byteLength + cipher.byteLength);
  packed[0] = MAGIC;
  packed.set(iv, 1);
  packed.set(cipher, 1 + iv.byteLength);
  return packed;
}

export async function decryptUnsysCanvasCollabBytes(
  keyB64: string,
  packed: Uint8Array,
): Promise<Uint8Array> {
  if (!packed.byteLength || packed[0] !== MAGIC) throw new Error("Unknown collaboration payload.");
  if (packed.byteLength < 1 + IV_BYTES + 16) throw new Error("Truncated collaboration payload.");
  const iv = packed.subarray(1, 1 + IV_BYTES);
  const cipher = packed.subarray(1 + IV_BYTES);
  const cryptoKey = await importUnsysCanvasCollabCryptoKey(keyB64);
  const plain = await subtle().decrypt({ name: "AES-GCM", iv: toBuffer(iv) }, cryptoKey, toBuffer(cipher));
  return new Uint8Array(plain);
}

export async function encryptUnsysCanvasCollabJson(keyB64: string, value: unknown): Promise<Uint8Array> {
  return encryptUnsysCanvasCollabBytes(keyB64, new TextEncoder().encode(JSON.stringify(value)));
}

export async function decryptUnsysCanvasCollabJson(keyB64: string, packed: Uint8Array): Promise<unknown> {
  const bytes = await decryptUnsysCanvasCollabBytes(keyB64, packed);
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

export function unsysCanvasCollabPackedToB64(packed: Uint8Array): string {
  return bytesToUnsysCanvasCollabB64(packed);
}

function toBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}
