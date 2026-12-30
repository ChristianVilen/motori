/** Pure helpers — safe for client and server bundles. */

import { csrfMiddleware } from "@motori/server/csrf";
import { createServerFn } from "@tanstack/react-start";
import type { Message } from "~/lib/db/schema";
import { AppError } from "~/lib/errors";
import {
	blockUserServer,
	getConversationServer,
	listConversationsServer,
	listMessagesServer,
	markReadServer,
	sendMessageServer,
	startConversationServer,
	unblockUserServer,
} from "~/lib/messages.server";
import { getSession, requireUserId } from "~/lib/session";
import { z } from "~/lib/zod";

export const MESSAGE_MAX_LENGTH = 4000;

export function validateMessageBody(input: string): string {
	const trimmed = input.trim();
	if (trimmed.length === 0) {
		throw new AppError("messages.body_empty");
	}
	if (trimmed.length > MESSAGE_MAX_LENGTH) {
		throw new AppError("messages.body_too_long");
	}
	return trimmed;
}

export function shouldNotifyByEmail(args: {
	recipientIsLooking: boolean;
	recipientLastReadAt: Date | null;
	/** The sender's previous message. The recipient's own messages never matter. */
	priorFromSenderAt: Date | null;
}): boolean {
	if (args.recipientIsLooking) {
		return false;
	}
	if (args.priorFromSenderAt === null) {
		return true;
	}
	if (args.recipientLastReadAt === null) {
		return false;
	}
	return args.recipientLastReadAt.getTime() >= args.priorFromSenderAt.getTime();
}

// A live message comes as JSON, so its created_at is a string and not a Date.
export type LiveMessage = Omit<Message, "created_at"> & { created_at: string };

export function mergeMessages(older: Message[], loaded: Message[], live: LiveMessage[]): Message[] {
	const byId = new Map<string, Message>();
	for (const m of older) {
		byId.set(m.id, m);
	}
	for (const m of loaded) {
		byId.set(m.id, m);
	}
	for (const m of live) {
		if (!byId.has(m.id)) {
			byId.set(m.id, { ...m, created_at: new Date(m.created_at) });
		}
	}
	return [...byId.values()].sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
}

export interface ConversationListRow {
	id: string;
	listingId: string;
	listingTitle: string;
	listingThumbnailUrl: string | null;
	otherPartyId: string;
	otherPartyDisplayName: string;
	lastMessageAt: string; // ISO
	lastMessagePreview: string;
	unreadCount: number;
}

export const startConversation = createServerFn({ method: "POST" })
	.middleware([csrfMiddleware()])
	.validator((d: unknown) => z.object({ listingId: z.string().min(1) }).parse(d))
	.handler(async ({ data }) =>
		startConversationServer({ listingId: data.listingId, userId: await requireUserId() }),
	);

export const listConversations = createServerFn({ method: "GET" }).handler(async () =>
	listConversationsServer({ userId: await requireUserId() }),
);

export const getUnreadTotal = createServerFn({ method: "GET" }).handler(async () => {
	const session = await getSession();
	if (!session) {
		return { unread: 0 };
	}
	const rows = await listConversationsServer({ userId: session.user.id });
	return { unread: rows.reduce((n, c) => n + c.unreadCount, 0) };
});

export const getConversation = createServerFn({ method: "GET" })
	.validator((d: unknown) => z.object({ conversationId: z.string().uuid() }).parse(d))
	.handler(async ({ data }) =>
		getConversationServer({ conversationId: data.conversationId, userId: await requireUserId() }),
	);

export const listMessages = createServerFn({ method: "GET" })
	.validator((d: unknown) =>
		z
			.object({
				conversationId: z.string().uuid(),
				beforeCursor: z.string().uuid().optional(),
			})
			.parse(d),
	)
	.handler(async ({ data }) => listMessagesServer({ ...data, userId: await requireUserId() }));

export const sendMessage = createServerFn({ method: "POST" })
	.middleware([csrfMiddleware()])
	.validator((d: unknown) =>
		z
			.object({
				conversationId: z.string().uuid(),
				body: z.string().min(1).max(MESSAGE_MAX_LENGTH),
			})
			.parse(d),
	)
	.handler(async ({ data }) => sendMessageServer({ ...data, userId: await requireUserId() }));

export const markRead = createServerFn({ method: "POST" })
	.middleware([csrfMiddleware()])
	.validator((d: unknown) => z.object({ conversationId: z.string().uuid() }).parse(d))
	.handler(async ({ data }) =>
		markReadServer({ conversationId: data.conversationId, userId: await requireUserId() }),
	);

export const blockUser = createServerFn({ method: "POST" })
	.middleware([csrfMiddleware()])
	.validator((d: unknown) => z.object({ targetUserId: z.string().min(1) }).parse(d))
	.handler(async ({ data }) => {
		await blockUserServer({ userId: await requireUserId(), targetUserId: data.targetUserId });
	});

export const unblockUser = createServerFn({ method: "POST" })
	.middleware([csrfMiddleware()])
	.validator((d: unknown) => z.object({ targetUserId: z.string().min(1) }).parse(d))
	.handler(async ({ data }) => {
		await unblockUserServer({ userId: await requireUserId(), targetUserId: data.targetUserId });
	});
