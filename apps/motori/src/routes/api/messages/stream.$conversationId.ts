import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/lib/auth";
import { getConversationServer } from "~/lib/messages.server";
import { subscribe } from "~/lib/messages-bus";

export const Route = createFileRoute("/api/messages/stream/$conversationId")({
	server: {
		handlers: {
			GET: async ({ params, request }) => {
				const session = await auth.api.getSession({ headers: request.headers });
				if (!session) {
					return new Response("Unauthorized", { status: 401 });
				}

				try {
					await getConversationServer({
						conversationId: params.conversationId,
						userId: session.user.id,
					});
				} catch {
					return new Response("Forbidden", { status: 403 });
				}

				const encoder = new TextEncoder();
				let stop = () => {};
				const stream = new ReadableStream({
					start(controller) {
						const send = (data: unknown) =>
							controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
						const heartbeat = setInterval(
							() => controller.enqueue(encoder.encode(`: hb\n\n`)),
							25_000,
						);
						const unsub = subscribe(params.conversationId, session.user.id, send);
						stop = () => {
							clearInterval(heartbeat);
							unsub();
						};
						// The server sends the headers with the first chunk, and the browser reports
						// the connection as open only then.
						controller.enqueue(encoder.encode(": open\n\n"));
					},
					// Runs also when the client left before the stream started. An abort listener on
					// the request misses that, and the user would count as looking for ever.
					cancel: () => stop(),
				});

				return new Response(stream, {
					headers: {
						"content-type": "text/event-stream",
						"cache-control": "no-cache, no-transform",
						connection: "keep-alive",
						// Dokku's nginx buffers responses, which can hold back live messages.
						"x-accel-buffering": "no",
					},
				});
			},
		},
	},
});
