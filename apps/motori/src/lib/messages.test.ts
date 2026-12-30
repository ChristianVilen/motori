import { describe, expect, it } from "vitest";
import type { Message } from "~/lib/db/schema";
import {
	type LiveMessage,
	mergeMessages,
	shouldNotifyByEmail,
	validateMessageBody,
} from "./messages";

function makeMessage(id: string, createdAt: string, body = id): Message {
	return {
		id,
		conversation_id: "conv-1",
		sender_id: "user-1",
		body,
		created_at: new Date(createdAt),
	};
}

function makeLiveMessage(id: string, createdAt: string, body = id): LiveMessage {
	return {
		id,
		conversation_id: "conv-1",
		sender_id: "user-1",
		body,
		created_at: createdAt,
	};
}

describe("validateMessageBody", () => {
	it("accepts a normal body", () => {
		expect(validateMessageBody("hello")).toBe("hello");
	});
	it("trims surrounding whitespace", () => {
		expect(validateMessageBody("  hi  ")).toBe("hi");
	});
	it("rejects empty after trim", () => {
		expect(() => validateMessageBody("   ")).toThrow();
	});
	it("rejects over 4000 chars", () => {
		expect(() => validateMessageBody("a".repeat(4001))).toThrow();
	});
});

describe("shouldNotifyByEmail", () => {
	const now = new Date("2026-05-14T10:00:00Z");
	const earlier = new Date("2026-05-14T09:00:00Z");
	const muchEarlier = new Date("2026-05-14T08:00:00Z");

	const away = { recipientIsLooking: false };

	it("notifies about the first message from the sender", () => {
		expect(
			shouldNotifyByEmail({ ...away, recipientLastReadAt: null, priorFromSenderAt: null }),
		).toBe(true);
	});
	it("notifies when the recipient has read the sender's previous message", () => {
		for (const recipientLastReadAt of [earlier, now]) {
			expect(
				shouldNotifyByEmail({ ...away, recipientLastReadAt, priorFromSenderAt: earlier }),
			).toBe(true);
		}
	});
	it("suppresses when the sender's previous message is still unread", () => {
		for (const recipientLastReadAt of [null, muchEarlier]) {
			expect(
				shouldNotifyByEmail({ ...away, recipientLastReadAt, priorFromSenderAt: earlier }),
			).toBe(false);
		}
	});
	it("suppresses while the recipient is looking at the conversation", () => {
		expect(
			shouldNotifyByEmail({
				recipientIsLooking: true,
				recipientLastReadAt: now,
				priorFromSenderAt: earlier,
			}),
		).toBe(false);
	});
});

describe("mergeMessages", () => {
	it("merges older pages, loaded window, and live messages in ascending order", () => {
		const older = [
			makeMessage("m1", "2026-05-14T10:00:00.000Z"),
			makeMessage("m2", "2026-05-14T10:01:00.000Z"),
		];
		const loaded = [
			makeMessage("m3", "2026-05-14T10:02:00.000Z"),
			makeMessage("m4", "2026-05-14T10:03:00.000Z"),
		];
		const live = [makeLiveMessage("m5", "2026-05-14T10:04:00.000Z")];

		const merged = mergeMessages(older, loaded, live);
		expect(merged.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4", "m5"]);
		expect(merged[4]?.created_at).toBeInstanceOf(Date);
		expect(merged[4]?.created_at.toISOString()).toBe("2026-05-14T10:04:00.000Z");
	});

	it("deduplicates overlapping messages and keeps server rows over live duplicates", () => {
		const serverLoaded = makeMessage("m3", "2026-05-14T10:02:00.000Z", "from-server");
		const older = [
			makeMessage("m1", "2026-05-14T10:00:00.000Z"),
			makeMessage("m2", "2026-05-14T10:01:00.000Z", "from-older"),
		];
		const loaded = [makeMessage("m2", "2026-05-14T10:01:00.000Z", "from-loaded"), serverLoaded];
		const live = [
			makeLiveMessage("m3", "2026-05-14T10:02:00.000Z", "from-live"),
			makeLiveMessage("m4", "2026-05-14T10:03:00.000Z", "new-live"),
		];

		const merged = mergeMessages(older, loaded, live);
		expect(merged.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4"]);
		expect(merged[1]?.body).toBe("from-loaded");
		expect(merged[2]).toBe(serverLoaded);
		expect(merged[3]?.body).toBe("new-live");
	});

	it("sorts messages by created_at across older, loaded, and live regardless of input order", () => {
		const older = [
			makeMessage("m3", "2026-05-14T10:03:00.000Z"),
			makeMessage("m1", "2026-05-14T10:01:00.000Z"),
		];
		const loaded = [
			makeMessage("m5", "2026-05-14T10:05:00.000Z"),
			makeMessage("m2", "2026-05-14T10:02:00.000Z"),
		];
		const live = [
			makeLiveMessage("m6", "2026-05-14T10:06:00.000Z"),
			makeLiveMessage("m4", "2026-05-14T10:04:00.000Z"),
		];

		const merged = mergeMessages(older, loaded, live);
		expect(merged.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4", "m5", "m6"]);
	});

	it("preserves SQL order for messages within the same JavaScript millisecond", () => {
		const sameMs = "2026-05-14T10:00:00.000Z";
		// Deliberately non-alphabetical IDs to verify insertion order is preserved.
		const older = [
			makeMessage("id-z", sameMs),
			makeMessage("id-a", sameMs),
			makeMessage("id-m", sameMs),
		];
		const loaded = [makeMessage("id-m", sameMs), makeMessage("id-b", sameMs)];
		const live = [makeLiveMessage("id-b", sameMs), makeLiveMessage("id-0", sameMs)];

		const merged = mergeMessages(older, loaded, live);
		expect(merged.map((m) => m.id)).toEqual(["id-z", "id-a", "id-m", "id-b", "id-0"]);
	});
});
