import "server-only";
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { sessionSecret } from "../../auth/config";

/** 256-bit key for Swiggy tokens, derived from the server's session secret (never stored). */
function key(): Buffer {
  return Buffer.from(hkdfSync("sha256", Buffer.from(sessionSecret()), Buffer.alloc(0), "grabbit:swiggy-mcp:v1", 32));
}

/** AES-256-GCM. Output: `v1.<iv>.<tag>.<ciphertext>`, base64url parts. */
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

/** Throws if the value was tampered with or sealed under another secret. */
export function unseal(sealed: string): string {
  const [v, iv, tag, ct] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Unrecognised sealed value");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

/** PKCE (RFC 7636, S256), as Swiggy's docs show it. */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

export const randomState = () => randomBytes(16).toString("base64url");

export const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");
