import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { AppError } from "./errors";
import { supabaseAdmin } from "./auth/supabase";

/**
 * Image uploads for menu items and outlet banners.
 *  - Supabase Storage when NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set
 *    (bucket SUPABASE_STORAGE_BUCKET, default "menu-images", must be public-read).
 *  - Otherwise files go to .data/uploads and are served by /api/uploads/[name].
 * Files are checked by content (magic bytes), not by the name the browser sent.
 */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const UPLOAD_NAME_RE = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;

export function uploadDir() {
  // Runtime data, never bundled: keep the tracer from following this path.
  return process.env.VERCEL ? "/tmp/grabbit-uploads" : path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "uploads");
}

function sniff(buf: Uint8Array): { ext: "jpg" | "png" | "webp"; mime: string } | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (String.fromCharCode(...buf.slice(0, 4)) === "RIFF" && String.fromCharCode(...buf.slice(8, 12)) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

export const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function saveImage(file: File): Promise<string> {
  if (!file || typeof file.arrayBuffer !== "function") throw new AppError("Choose an image to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError("Images must be 2 MB or smaller.");
  const buf = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(buf);
  if (!kind) throw new AppError("Upload a JPG, PNG or WebP image.");
  const name = `${crypto.randomUUID()}.${kind.ext}`;

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "menu-images";
    const sb = supabaseAdmin();
    const { error } = await sb.storage.from(bucket).upload(name, buf, { contentType: kind.mime, upsert: false });
    if (error) throw new AppError("Upload failed. Check the storage bucket configuration.");
    return sb.storage.from(bucket).getPublicUrl(name).data.publicUrl;
  }

  await fs.mkdir(/*turbopackIgnore: true*/ uploadDir(), { recursive: true });
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ uploadDir(), name), buf);
  return `/api/uploads/${name}`;
}
