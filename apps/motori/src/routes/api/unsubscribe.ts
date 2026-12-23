import { createFileRoute } from "@tanstack/react-router";
import { handleUnsubscribe } from "~/lib/unsubscribe.server";

export const Route = createFileRoute("/api/unsubscribe")({
	server: {
		handlers: {
			POST: ({ request }) => handleUnsubscribe(request),
		},
	},
});
