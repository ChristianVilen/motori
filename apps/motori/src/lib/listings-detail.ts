import { rateLimitMiddleware } from "@motori/server/rate-limit";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import type { Kysely } from "kysely";
import { sql } from "kysely";
import { type BusinessDetails, toBusinessDetails } from "~/lib/business";
import type {
	Database,
	Listing,
	ListingGear,
	ListingImage,
	ListingPart,
	ListingSale,
} from "~/lib/db/schema";
import { z } from "~/lib/zod";

const getDb = async () => (await import("~/lib/db/index")).db;

export type ListingPartWithCompat = ListingPart & {
	compatible_make_name: string | null;
	compatible_model_name: string | null;
};

export type ListingForDisplay = {
	listing: Listing;
	sale: ListingSale | null;
	gear: ListingGear | null;
	part: ListingPartWithCompat | null;
	images: ListingImage[];
	makeName: string | null;
	makeSlug: string | null;
	modelName: string | null;
	/** The business name when the owner is a business. */
	ownerName: string | null;
	ownerBusiness: BusinessDetails | null;
	ownerCity: string | null;
	ownerSince: Date | null;
	ownerPhoneVisible: boolean;
};

type ListingChildren = {
	images: ListingImage[];
	sale: ListingSale | null;
	gear: ListingGear | null;
	part: ListingPartWithCompat | null;
};

const orNull = <T>(p: Promise<T | undefined>): Promise<T | null> => p.then((row) => row ?? null);

// Images plus the single populated child table for this listing's category.
// Only the matching child query fires; the others resolve to null without a round-trip.
// (selectFrom needs a literal table name to type the row, so the three cases stay inline.)
async function fetchListingChildren(
	db: Kysely<Database>,
	listing: { id: string; category: string },
): Promise<ListingChildren> {
	const [images, sale, gear, part] = await Promise.all([
		db
			.selectFrom("listing_image")
			.selectAll()
			.where("listing_id", "=", listing.id)
			.orderBy("order", "asc")
			.execute(),
		listing.category === "sale"
			? orNull(
					db
						.selectFrom("listing_sale")
						.selectAll()
						.where("listing_id", "=", listing.id)
						.executeTakeFirst(),
				)
			: null,
		listing.category === "gear"
			? orNull(
					db
						.selectFrom("listing_gear")
						.selectAll()
						.where("listing_id", "=", listing.id)
						.executeTakeFirst(),
				)
			: null,
		listing.category === "part"
			? orNull(
					db
						.selectFrom("listing_part")
						.leftJoin(
							"motorcycle_make as compat_make",
							"compat_make.id",
							"listing_part.compatible_make_id",
						)
						.leftJoin(
							"motorcycle_model as compat_model",
							"compat_model.id",
							"listing_part.compatible_model_id",
						)
						.selectAll("listing_part")
						.select([
							"compat_make.name as compatible_make_name",
							"compat_model.name as compatible_model_name",
						])
						.where("listing_id", "=", listing.id)
						.executeTakeFirst(),
				)
			: null,
	]);
	return { images, sale, gear, part };
}

export async function getListingForDisplay(shortId: string): Promise<ListingForDisplay | null> {
	const db = await getDb();
	const row = await db
		.selectFrom("listing")
		.leftJoin("motorcycle_make", "motorcycle_make.id", "listing.make_id")
		.leftJoin("motorcycle_model", "motorcycle_model.id", "listing.model_id")
		.selectAll("listing")
		.select([
			"motorcycle_make.name as makeName",
			"motorcycle_make.slug as makeSlug",
			"motorcycle_model.name as modelName",
		])
		.where("listing.short_id", "=", shortId)
		.where("listing.status", "!=", "removed")
		.executeTakeFirst();

	if (!row) {
		return null;
	}
	const { makeName, makeSlug, modelName, ...listing } = row;

	// Member-since comes from the auth user row: profile rows are created lazily, so
	// profile.created_at can be years after sign-up.
	const [children, owner] = await Promise.all([
		fetchListingChildren(db, listing),
		db
			.selectFrom("user")
			.leftJoin("profile", "profile.user_id", "user.id")
			.select([
				"user.createdAt",
				"profile.display_name",
				"profile.city",
				"profile.business_name",
				"profile.business_id",
				"profile.business_website",
				sql<boolean>`coalesce(profile.show_phone and nullif(trim(profile.phone), '') is not null, false)`.as(
					"phoneVisible",
				),
			])
			.where("user.id", "=", listing.owner_id)
			.executeTakeFirst(),
	]);

	const ownerBusiness = owner ? toBusinessDetails(owner) : null;

	return {
		listing,
		...children,
		makeName: makeName ?? null,
		makeSlug: makeSlug ?? null,
		modelName: modelName ?? null,
		ownerName: ownerBusiness?.name ?? owner?.display_name ?? null,
		ownerBusiness,
		ownerCity: owner?.city ?? null,
		ownerSince: owner?.createdAt ?? null,
		ownerPhoneVisible: owner?.phoneVisible ?? false,
	};
}

export const revealListingPhone = createServerFn({ method: "GET" })
	.middleware([rateLimitMiddleware(30, 60, "listing-phone")])
	.validator(z.string().uuid())
	.handler(async ({ data: id }) => {
		setResponseHeader("Cache-Control", "no-store");
		const db = await getDb();
		const contact = await db
			.selectFrom("listing")
			.innerJoin("profile", "profile.user_id", "listing.owner_id")
			.select("profile.phone")
			.where("listing.id", "=", id)
			.where("listing.status", "=", "active")
			.where("profile.show_phone", "=", true)
			.executeTakeFirst();
		return contact?.phone?.trim() || null;
	});

export type ListingForEdit = {
	listing: Listing;
	sale: ListingSale | null;
	gear: ListingGear | null;
	part: ListingPart | null;
	images: ListingImage[];
	makeSlug: string | null;
	modelName: string | null;
};

export async function getListingForEdit(
	shortId: string,
	ownerId: string,
): Promise<ListingForEdit | null> {
	const db = await getDb();
	const row = await db
		.selectFrom("listing")
		.leftJoin("motorcycle_make", "motorcycle_make.id", "listing.make_id")
		.leftJoin("motorcycle_model", "motorcycle_model.id", "listing.model_id")
		.selectAll("listing")
		.select(["motorcycle_make.slug as makeSlug", "motorcycle_model.name as modelName"])
		.where("listing.short_id", "=", shortId)
		.where("listing.owner_id", "=", ownerId)
		.executeTakeFirst();

	if (!row) {
		return null;
	}

	const { makeSlug, modelName, ...listing } = row;
	const children = await fetchListingChildren(db, listing);

	return {
		listing,
		...children,
		makeSlug: makeSlug ?? null,
		modelName: modelName ?? null,
	};
}

const VIEW_DEDUP_MAX = 10_000;
const viewedRecently = new Set<string>();

export function recordView(shortId: string, viewerId: string | undefined, ip: string): void {
	const dedupKey = viewerId ? `view:${shortId}:${viewerId}` : `view:${shortId}:${ip}`;
	if (viewedRecently.has(dedupKey)) {
		return;
	}
	if (viewedRecently.size < VIEW_DEDUP_MAX) {
		viewedRecently.add(dedupKey);
		setTimeout(() => viewedRecently.delete(dedupKey), 60_000);
	}
	void getDb().then((db) =>
		db
			.updateTable("listing")
			.set({ view_count: sql`view_count + 1` })
			.where("short_id", "=", shortId)
			.execute()
			.catch(() => {}),
	);
}
