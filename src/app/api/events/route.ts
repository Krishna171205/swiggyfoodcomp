import { getActor } from "@/server/auth/session";
import { eventMatches, subscribe } from "@/server/realtime/bus";

export const dynamic = "force-dynamic";

/**
 * Server-Sent Events stream of live changes for the signed-in user.
 * Each event carries only a title/body/link already meant for that user;
 * the browser then re-fetches the page it is on (with normal auth checks).
 */
export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (s: string) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          cleanup();
        }
      };
      send(`retry: 5000\n: connected\n\n`);
      const unsubscribe = subscribe((e) => {
        if (!eventMatches(e, actor)) return;
        const personal = e.userIds.includes(actor.id);
        send(`data: ${JSON.stringify({ type: e.type, title: personal ? e.title : undefined, body: personal ? e.body : undefined, link: personal ? e.link : undefined, toast: Boolean(e.toast && personal) })}\n\n`);
      });
      const heartbeat = setInterval(() => send(`: ping\n\n`), 25_000);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
