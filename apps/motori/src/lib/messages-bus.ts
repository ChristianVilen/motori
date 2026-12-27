/**
 * In-memory pub/sub keyed by conversation_id.
 * SINGLE-PROCESS ONLY: subscribers in another Node instance won't see publishes.
 * Replace with Postgres LISTEN/NOTIFY before horizontal scaling.
 */
import type { Message } from "~/lib/db/schema";

type Subscriber = (msg: Message) => void;

/** Each conversation's subscribers, with the id of the user behind each one. */
const channels = new Map<string, Map<Subscriber, string>>();

export function subscribe(conversationId: string, userId: string, fn: Subscriber): () => void {
	let channel = channels.get(conversationId);
	if (!channel) {
		channel = new Map();
		channels.set(conversationId, channel);
	}
	channel.set(fn, userId);
	return () => {
		const c = channels.get(conversationId);
		if (!c) {
			return;
		}
		c.delete(fn);
		if (c.size === 0) {
			channels.delete(conversationId);
		}
	};
}

/** The page keeps its subscription only while it is visible, so this means "is looking now". */
export function isSubscribed(conversationId: string, userId: string): boolean {
	return [...(channels.get(conversationId)?.values() ?? [])].includes(userId);
}

export function publish(conversationId: string, msg: Message): void {
	const channel = channels.get(conversationId);
	if (!channel) {
		return;
	}
	for (const fn of channel.keys()) {
		try {
			fn(msg);
		} catch {
			// subscriber error must not break other subscribers
		}
	}
}
