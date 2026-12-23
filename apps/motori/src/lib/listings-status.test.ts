import { describe, expect, it } from "vitest";
import { LISTING_EXPIRY_DAYS } from "~/lib/constants";
import { AppError } from "~/lib/errors";
import { buildStatusUpdate } from "~/lib/listings-commands";

const now = new Date("2026-08-17T12:00:00Z");

describe("buildStatusUpdate", () => {
	it("re-activation resets the expiry clock", () => {
		const update = buildStatusUpdate("active", now);
		expect(update.status).toBe("active");
		expect(update.expires_at).toEqual(
			new Date(now.getTime() + LISTING_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
		);
		expect(update.expiry_notified_at).toBeNull();
	});

	it("sold, paused and removed leave the expiry fields alone", () => {
		for (const status of ["sold", "paused", "removed"] as const) {
			const update = buildStatusUpdate(status, now);
			expect(update.status).toBe(status);
			expect(update).not.toHaveProperty("expires_at");
			expect(update).not.toHaveProperty("expiry_notified_at");
		}
	});

	it("rejects statuses outside the whitelist at runtime", () => {
		expect(() => buildStatusUpdate("expired" as never, now)).toThrow(AppError);
		expect(() => buildStatusUpdate("nonsense" as never, now)).toThrow(AppError);
	});
});
