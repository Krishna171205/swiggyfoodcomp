import fs from "node:fs/promises";
import path from "node:path";
import { MIME_BY_EXT, UPLOAD_NAME_RE, uploadDir } from "@/server/storage";

/** Serves locally stored menu images (demo mode). Names are server-generated UUIDs; anything else is a 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!UPLOAD_NAME_RE.test(name)) return new Response("Not found", { status: 404 });
  try {
    const file = await fs.readFile(path.join(/*turbopackIgnore: true*/ uploadDir(), name));
    const ext = name.split(".").pop()!;
    return new Response(new Uint8Array(file), {
      headers: { "content-type": MIME_BY_EXT[ext], "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
