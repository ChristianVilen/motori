import { describe, expect, it } from "vitest";
import { shouldNotifyByEmail, validateMessageBody } from "./messages";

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
