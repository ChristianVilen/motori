import { createServerFn } from "@tanstack/react-start";
import { protectedMutation } from "~/lib/middleware";
import {
	deleteSavedSearch,
	getSavedSearches,
	saveSearch,
	setSavedSearchAlerts,
} from "~/lib/saved-searches";
import { requireUserId } from "~/lib/session";
import { savedSearchSchemaFor } from "~/lib/validators";
import { z } from "~/lib/zod";

const categorySchema = z.enum(["all", "sale", "gear", "part"]);

export const saveSearchFn = createServerFn({ method: "POST" })
	.middleware(protectedMutation("save-search", 20, 60))
	.validator((data: { category: string; params: unknown }) => {
		const category = categorySchema.parse(data.category);
		return { category, params: savedSearchSchemaFor(category).parse(data.params) };
	})
	.handler(async ({ data }) => saveSearch(await requireUserId(), data.category, data.params));

export const deleteSavedSearchFn = createServerFn({ method: "POST" })
	.middleware(protectedMutation("delete-saved-search", 20, 60))
	.validator((data: { id: string }) => {
		if (typeof data?.id !== "string" || data.id.length === 0) {
			throw new Error("Invalid id");
		}
		return data;
	})
	.handler(async ({ data }) => deleteSavedSearch(await requireUserId(), data.id));

export const setSavedSearchAlertsFn = createServerFn({ method: "POST" })
	.middleware(protectedMutation("saved-search-alerts", 60, 60))
	.validator(z.object({ id: z.string().min(1), enabled: z.boolean() }))
	.handler(async ({ data }) => setSavedSearchAlerts(await requireUserId(), data.id, data.enabled));

export const getSavedSearchesFn = createServerFn({ method: "GET" }).handler(async () =>
	getSavedSearches(await requireUserId()),
);
