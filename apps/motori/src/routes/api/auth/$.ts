import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/lib/auth";
import { publicAuthResponse } from "~/lib/public-session-user";

async function handleAuth({ request }: { request: Request }) {
	const response = await auth.handler(request);
	return response.ok ? publicAuthResponse(response) : response;
}

export const Route = createFileRoute("/api/auth/$")({
	server: { handlers: { GET: handleAuth, POST: handleAuth } },
});
