import { describe, expect, it, vi } from "vitest";
import type { Message } from "~/lib/db/schema";
import { isSubscribed, publish, subscribe } from "./messages-bus";

describe("messages-bus", () => {
	it("delivers published messages to subscribers of that conversation", () => {
		const onMessage = vi.fn();
		const unsub = subscribe("conv-1", "buyer", onMessage);
		publish("conv-1", { id: "m1" } as unknown as Message);
		expect(onMessage).toHaveBeenCalledWith({ id: "m1" });
		unsub();
	});

	it("does not deliver to subscribers of other conversations", () => {
		const onMessage = vi.fn();
		const unsub = subscribe("conv-1", "buyer", onMessage);
		publish("conv-2", { id: "m1" } as unknown as Message);
		expect(onMessage).not.toHaveBeenCalled();
		unsub();
	});

	it("stops delivering after unsubscribe", () => {
		const onMessage = vi.fn();
		const unsub = subscribe("conv-1", "buyer", onMessage);
		unsub();
		publish("conv-1", { id: "m1" } as unknown as Message);
		expect(onMessage).not.toHaveBeenCalled();
	});

	it("knows which users are subscribed to a conversation", () => {
		const closeFirstTab = subscribe("conv-1", "buyer", vi.fn());
		const closeSecondTab = subscribe("conv-1", "buyer", vi.fn());
		expect(isSubscribed("conv-1", "buyer")).toBe(true);
		expect(isSubscribed("conv-1", "seller")).toBe(false);
		expect(isSubscribed("conv-2", "buyer")).toBe(false);

		closeFirstTab();
		expect(isSubscribed("conv-1", "buyer")).toBe(true);
		closeSecondTab();
		expect(isSubscribed("conv-1", "buyer")).toBe(false);
	});
});
