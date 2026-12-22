/** Random identifiers built on Web Crypto (available in Node 20+ and browsers). */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I: easy to read aloud and type

function randomChars(n: number, alphabet = ALPHABET): string {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  let s = "";
  for (let i = 0; i < n; i++) s += alphabet[bytes[i] % alphabet.length];
  return s;
}

/** Human-facing order number, e.g. GC-7KQ2MX */
export const newOrderNumber = () => `GC-${randomChars(6)}`;

/** 6-character code staff can type when the QR can't be scanned. */
export const newShortCode = () => randomChars(6);

/** Opaque, unguessable QR token (192 bits). */
export function newPickupToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 4-digit delivery OTP. */
export function newOtp(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 10000).padStart(4, "0");
}

export const QR_PREFIX = "GRABBIT-PICKUP:";
export const qrPayload = (token: string) => `${QR_PREFIX}${token}`;

/** Accepts a scanned QR payload, a raw token, or a typed short code. */
export function parsePickupInput(raw: string): { kind: "token"; value: string } | { kind: "short"; value: string } | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.startsWith(QR_PREFIX)) return { kind: "token", value: v.slice(QR_PREFIX.length) };
  const compact = v.replace(/[\s-]/g, "").toUpperCase();
  if (/^[A-Z0-9]{6}$/.test(compact)) return { kind: "short", value: compact };
  if (/^[A-Za-z0-9_-]{20,}$/.test(v)) return { kind: "token", value: v };
  return null;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 48);
}
