import { csrfMiddleware } from "@motori/server/csrf";
import { rateLimitMiddleware } from "@motori/server/rate-limit";
import { createServerFn } from "@tanstack/react-start";
import { db } from "~/lib/db/index";
import { requireUserId } from "~/lib/session";

export const exportMyData = createServerFn({ method: "POST" })
	.middleware([csrfMiddleware(), rateLimitMiddleware(3, 60, "data-export")])
	.handler(async () => {
		const userId = await requireUserId();

		const [user, profile, listings, favorites, savedSearches, reports] = await Promise.all([
			db
				.selectFrom("user")
				.select(["name", "email", "emailVerified", "createdAt"])
				.where("id", "=", userId)
				.executeTakeFirst(),
			db.selectFrom("profile").selectAll().where("user_id", "=", userId).executeTakeFirst(),
			db
				.selectFrom("listing")
				.select([
					"id",
					"short_id",
					"category",
					"title",
					"make_id",
					"model_id",
					"year",
					"engine_cc",
					"required_license",
					"motorcycle_type",
					"city",
					"region",
					"postal_code",
					"description",
					"status",
					"view_count",
					"phone_view_count",
					"created_at",
					"updated_at",
				])
				.where("owner_id", "=", userId)
				.execute(),
			db
				.selectFrom("favorite")
				.select(["listing_id", "created_at"])
				.where("user_id", "=", userId)
				.execute(),
			db
				.selectFrom("saved_search")
				.select(["category", "params", "alerts_enabled", "alerted_at", "created_at"])
				.where("user_id", "=", userId)
				.execute(),
			db
				.selectFrom("report")
				.select(["id", "target_type", "target_id", "reason", "status", "created_at"])
				.where("reporter_id", "=", userId)
				.execute(),
		]);

		const listingIds = listings.map((l) => l.id);

		const listingImages =
			listingIds.length > 0
				? await db
						.selectFrom("listing_image")
						.select(["listing_id", "url", "thumbnail_url", "order"])
						.where("listing_id", "in", listingIds)
						.execute()
				: [];

		return {
			exported_at: new Date().toISOString(),
			user: user ?? null,
			profile: profile ?? null,
			listings,
			listing_images: listingImages,
			favorites,
			saved_searches: savedSearches,
			reports,
		};
	});
