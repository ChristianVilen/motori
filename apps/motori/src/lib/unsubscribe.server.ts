import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "~/lib/constants";
import { db } from "~/lib/db/index";
import { log } from "~/lib/log";
import { EVENTS } from "~/lib/log/events";

const PAGE_PATH = "/lopeta-sahkopostit";

function sign(userId: string): string {
	const secret = process.env.BETTER_AUTH_SECRET;
	if (!secret) {
		throw new Error("BETTER_AUTH_SECRET is not set");
	}
	return createHmac("sha256", secret)
		.update(`saved-search-alerts/unsubscribe/v1:${userId}`)
		.digest("base64url");
}

export function unsubscribeUrls(userId: string) {
	const query = `token=${encodeURIComponent(`${userId}.${sign(userId)}`)}`;
	return {
		page: `${SITE_URL}${PAGE_PATH}?${query}`,
		oneClick: `${SITE_URL}/api/unsubscribe?${query}`,
	};
}

function userIdFrom(token: string): string | null {
	const dot = token.lastIndexOf(".");
	const userId = token.slice(0, Math.max(dot, 0));
	if (!userId) {
		return null;
	}
	const given = Buffer.from(token.slice(dot + 1));
	const expected = Buffer.from(sign(userId));
	return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}

/**
 * Turns off all alerts of the user in the token. Mail providers post here without an Origin or
 * cookies (RFC 8058), so the token is the only authorization.
 */
export async function handleUnsubscribe(request: Request): Promise<Response> {
	const params = new URL(request.url).searchParams;
	const userId = userIdFrom(params.get("token") ?? "");
	if (userId) {
		await db
			.updateTable("saved_search")
			.set({ alerts_enabled: false })
			.where("user_id", "=", userId)
			.execute();
		log.event(EVENTS.notification.search_alerts_unsubscribed, { userId });
	}
	// The page's form without JavaScript needs a page back. A mail provider must not get a redirect.
	if (params.has("form")) {
		return new Response(null, {
			status: 303,
			headers: { Location: `${PAGE_PATH}?result=${userId ? "done" : "invalid"}` },
		});
	}
	return new Response(null, { status: userId ? 200 : 400 });
}
