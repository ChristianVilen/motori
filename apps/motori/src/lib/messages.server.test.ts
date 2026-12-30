import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	executeQueue,
	executeTakeFirstOrThrowQueue,
	executeTakeFirstQueue,
	orderByCalls,
	resetDbMock,
	valuesCalls,
	whereCalls,
} from "~/test/kysely-mock";

vi.mock("~/lib/db/index", async () => (await import("~/test/kysely-mock")).dbModuleMock());

vi.mock("~/lib/log", () => ({
	log: { event: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("kysely", async () => (await import("~/test/kysely-mock")).kyselyModuleMock());

vi.mock("~/lib/email-templates/new-message", () => ({
	sendNewMessageEmail: vi.fn(async () => {}),
}));

import { sendNewMessageEmail } from "./email-templates/new-message";
import { AppError } from "./errors";
import {
	blockUserServer,
	getConversationServer,
	listMessagesServer,
	sendMessageServer,
	startConversationServer,
} from "./messages.server";
import { subscribe } from "./messages-bus";

function makeConversationRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "C1",
		buyer_id: "B",
		seller_id: "S",
		buyer_last_read_at: null,
		seller_last_read_at: null,
		listing_id: "L1",
		listing_title: "Bike",
		listing_status: "active",
		buyer_email: "b@example.com",
		buyer_email_verified: true,
		seller_email: "s@example.com",
		seller_email_verified: true,
		buyer_language: "fi",
		seller_language: "fi",
		...overrides,
	};
}

function makeConversationDetailRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "C1",
		buyer_id: "B",
		seller_id: "S",
		listing_id: "L1",
		listing_title: "Bike",
		listing_status: "active",
		listing_owner_id: "S",
		buyer_name: "B name",
		seller_name: "S name",
		...overrides,
	};
}

function makeDbMessage(id: string, createdAt: string) {
	return {
		id,
		conversation_id: "C1",
		sender_id: "S",
		body: id,
		created_at: new Date(createdAt),
	};
}

beforeEach(resetDbMock);

describe("startConversationServer", () => {
	it("throws own_listing when the user owns the listing", async () => {
		executeTakeFirstQueue.push({ id: "L1", owner_id: "U1", status: "active" });

		const err = await startConversationServer({ listingId: "L1", userId: "U1" }).catch(
			(e: unknown) => e,
		);
		expect(err).toBeInstanceOf(AppError);
		expect(err).toMatchObject({ code: "messages.own_listing" });
	});

	it("throws listing_not_found when the listing does not exist", async () => {
		executeTakeFirstQueue.push(undefined);

		await expect(
			startConversationServer({ listingId: "missing", userId: "U1" }),
		).rejects.toMatchObject({ code: "messages.listing_not_found" });
	});

	it("throws listing_unavailable when the listing is removed", async () => {
		executeTakeFirstQueue.push({ id: "L1", owner_id: "OTHER", status: "removed" });

		await expect(startConversationServer({ listingId: "L1", userId: "U1" })).rejects.toMatchObject({
			code: "messages.listing_unavailable",
		});
	});

	it("throws blocked when a block exists in either direction", async () => {
		executeTakeFirstQueue.push({ id: "L1", owner_id: "OTHER", status: "active" });
		executeTakeFirstQueue.push({ blocker_id: "OTHER" });

		await expect(startConversationServer({ listingId: "L1", userId: "U1" })).rejects.toMatchObject({
			code: "messages.blocked",
		});
	});

	it("throws profile_required and inserts nothing when the user has no profile", async () => {
		executeTakeFirstQueue.push({ id: "L1", owner_id: "OTHER", status: "active" });
		executeTakeFirstQueue.push(undefined); // block lookup
		executeTakeFirstQueue.push(undefined); // profile lookup
		executeTakeFirstQueue.push({ id: "C1" }); // would be the inserted conversation

		await expect(startConversationServer({ listingId: "L1", userId: "U1" })).rejects.toMatchObject({
			code: "messages.profile_required",
		});
		expect(valuesCalls).toEqual([]);
	});

	it("returns the existing conversation id when one already exists (idempotent)", async () => {
		executeTakeFirstQueue.push({ id: "L1", owner_id: "OTHER", status: "active" });
		executeTakeFirstQueue.push(undefined); // block lookup
		executeTakeFirstQueue.push({ user_id: "U1" }); // profile lookup
		executeTakeFirstQueue.push({ id: "C1" }); // existing conversation

		const result = await startConversationServer({ listingId: "L1", userId: "U1" });
		expect(result).toEqual({ conversationId: "C1" });
	});

	it("rate-limits after 10 new conversations / hour", async () => {
		const userId = `RL-${Date.now()}-${Math.random()}`;
		for (let i = 0; i < 10; i++) {
			await expect(startConversationServer({ listingId: "L1", userId })).rejects.toBeInstanceOf(
				AppError,
			);
		}
		await expect(startConversationServer({ listingId: "L1", userId })).rejects.toMatchObject({
			code: "messages.rate_limited",
		});
	});
});

describe("sendMessageServer", () => {
	it("throws conversation_not_found when no conversation exists", async () => {
		executeTakeFirstQueue.push(undefined);

		await expect(
			sendMessageServer({ conversationId: "missing", userId: "U1", body: "hi" }),
		).rejects.toMatchObject({ code: "messages.conversation_not_found" });
	});

	it("throws forbidden when the user is not a participant", async () => {
		executeTakeFirstQueue.push(makeConversationRow());

		await expect(
			sendMessageServer({ conversationId: "C1", userId: "STRANGER", body: "hi" }),
		).rejects.toMatchObject({ code: "messages.forbidden" });
	});

	it("throws listing_readonly when the listing is removed", async () => {
		executeTakeFirstQueue.push(makeConversationRow({ listing_status: "removed" }));

		await expect(
			sendMessageServer({ conversationId: "C1", userId: "B", body: "hi" }),
		).rejects.toMatchObject({ code: "messages.listing_readonly" });
	});

	it("throws blocked when the sender is the blocker", async () => {
		executeTakeFirstQueue.push(
			makeConversationRow({ buyer_id: "U1", buyer_email: "u1@example.com" }),
		);
		executeTakeFirstQueue.push({ blocker_id: "U1" });

		await expect(
			sendMessageServer({ conversationId: "C1", userId: "U1", body: "hello" }),
		).rejects.toMatchObject({ code: "messages.blocked" });
	});

	it("throws blocked when the sender is the blocked party", async () => {
		executeTakeFirstQueue.push(
			makeConversationRow({ buyer_id: "U1", buyer_email: "u1@example.com" }),
		);
		executeTakeFirstQueue.push({ blocker_id: "S" });

		await expect(
			sendMessageServer({ conversationId: "C1", userId: "U1", body: "hello" }),
		).rejects.toMatchObject({ code: "messages.blocked" });
	});
});

describe("email about a reply from the seller", () => {
	beforeEach(() => {
		vi.mocked(sendNewMessageEmail).mockClear();
		executeTakeFirstQueue.push(makeConversationRow());
		executeTakeFirstQueue.push(undefined); // block lookup
		executeTakeFirstQueue.push(undefined); // the seller's previous message
		executeTakeFirstOrThrowQueue.push({ id: "M2", created_at: new Date() });
	});

	const reply = () => sendMessageServer({ conversationId: "C1", userId: "S", body: "Kyllä" });

	it("goes to a buyer who wrote first and left", async () => {
		await reply();

		expect(whereCalls).toContainEqual(["sender_id", "=", "S"]);
		expect(sendNewMessageEmail).toHaveBeenCalledWith(
			expect.objectContaining({ to: "b@example.com", messageId: "M2" }),
		);
	});

	it("does not go to a buyer who is looking at the conversation", async () => {
		const close = subscribe("C1", "B", vi.fn());
		await reply();
		close();

		expect(sendNewMessageEmail).not.toHaveBeenCalled();
	});

	it("goes to the buyer when only the seller is looking", async () => {
		const close = subscribe("C1", "S", vi.fn());
		await reply();
		close();

		expect(sendNewMessageEmail).toHaveBeenCalledOnce();
	});
});

describe("block/unblock guards", () => {
	it("blockUserServer rejects self-block", async () => {
		await expect(blockUserServer({ userId: "U1", targetUserId: "U1" })).rejects.toMatchObject({
			code: "messages.cannot_block_self",
		});
	});
});

describe("getConversationServer", () => {
	it("rejects non-participant", async () => {
		executeTakeFirstQueue.push(makeConversationDetailRow());
		await expect(
			getConversationServer({ conversationId: "C1", userId: "STRANGER" }),
		).rejects.toMatchObject({ code: "messages.forbidden" });
	});
});

describe("listMessagesServer", () => {
	it("returns rows in ascending order with hasMore false when rows.length equals limit", async () => {
		executeTakeFirstQueue.push(makeConversationDetailRow());
		const newest = makeDbMessage("m2", "2026-05-14T10:02:00.000Z");
		const oldest = makeDbMessage("m1", "2026-05-14T10:01:00.000Z");
		executeQueue.push([newest, oldest]);

		const page = await listMessagesServer({ conversationId: "C1", userId: "B", limit: 2 });

		expect(page).toEqual({ messages: [oldest, newest], hasMore: false });
		expect(orderByCalls).toContainEqual(["message.created_at", "desc"]);
		expect(orderByCalls).toContainEqual(["message.id", "desc"]);
	});

	it("drops the extra oldest row and sets hasMore true when rows.length equals limit + 1", async () => {
		executeTakeFirstQueue.push(makeConversationDetailRow());
		const m3 = makeDbMessage("m3", "2026-05-14T10:03:00.000Z");
		const m2 = makeDbMessage("m2", "2026-05-14T10:02:00.000Z");
		const m1 = makeDbMessage("m1", "2026-05-14T10:01:00.000Z");
		executeQueue.push([m3, m2, m1]);

		const page = await listMessagesServer({ conversationId: "C1", userId: "B", limit: 2 });

		expect(page).toEqual({ messages: [m2, m3], hasMore: true });
	});

	it("adds a cursor filter only when beforeCursor is provided", async () => {
		executeTakeFirstQueue.push(makeConversationDetailRow());
		executeQueue.push([]);
		await listMessagesServer({ conversationId: "C1", userId: "B" });
		const withoutCursorCount = whereCalls.length;

		resetDbMock();
		executeTakeFirstQueue.push(makeConversationDetailRow());
		executeQueue.push([]);
		await listMessagesServer({ conversationId: "C1", userId: "B", beforeCursor: "cursor-id" });
		const withCursorCount = whereCalls.length;

		expect(withCursorCount).toBe(withoutCursorCount + 1);
	});

	it("rejects non-participant with forbidden", async () => {
		executeTakeFirstQueue.push(makeConversationDetailRow());

		await expect(
			listMessagesServer({ conversationId: "C1", userId: "STRANGER" }),
		).rejects.toMatchObject({ code: "messages.forbidden" });
	});
});
