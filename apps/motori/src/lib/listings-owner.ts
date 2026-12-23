const getDb = async () => (await import("~/lib/db/index")).db;

import { type Kysely, sql } from "kysely";
import type { Condition } from "~/lib/constants";
import type { Database, Listing, ListingImage } from "~/lib/db/schema";

export type ListingSummary = Awaited<
	ReturnType<ReturnType<typeof listingSummaryQuery>["execute"]>
>[number];

export type OwnerListingsResult = {
	listings: ListingSummary[];
	images: ListingImage[];
};

// Listed one by one, because public pages send these rows to buyers: a new column stays
// private until someone adds it here.
export const listingColumns = [
	"listing.id",
	"listing.owner_id",
	"listing.short_id",
	"listing.category",
	"listing.title",
	"listing.make_id",
	"listing.model_id",
	"listing.year",
	"listing.engine_cc",
	"listing.required_license",
	"listing.motorcycle_type",
	"listing.city",
	"listing.region",
	"listing.postal_code",
	"listing.description",
	"listing.status",
	"listing.view_count",
	"listing.expires_at",
	"listing.expiry_notified_at",
	"listing.search_vector",
	"listing.reviewed_at",
	"listing.created_at",
	"listing.updated_at",
] as const satisfies `listing.${keyof Listing}`[];

/** Shared base for card/row collections: listing + make/model labels + cross-category price/facts + business flag. */
export function listingSummaryQuery(db: Kysely<Database>) {
	return db
		.selectFrom("listing")
		.leftJoin("motorcycle_make", "motorcycle_make.id", "listing.make_id")
		.leftJoin("motorcycle_model", "motorcycle_model.id", "listing.model_id")
		.leftJoin("listing_sale", "listing_sale.listing_id", "listing.id")
		.leftJoin("listing_gear", "listing_gear.listing_id", "listing.id")
		.leftJoin("listing_part", "listing_part.listing_id", "listing.id")
		.leftJoin("profile as owner_profile", "owner_profile.user_id", "listing.owner_id")
		.select(listingColumns)
		.select([
			"motorcycle_make.slug as makeSlug",
			"motorcycle_model.name as modelName",
			sql<number | null>`coalesce(listing_sale.price, listing_gear.price, listing_part.price)`.as(
				"price",
			),
			"listing_sale.km_driven",
			"listing_gear.size",
			"listing_gear.gear_type",
			"listing_part.part_category",
			sql<Condition | null>`coalesce(listing_sale.condition, listing_gear.condition, listing_part.condition)`.as(
				"condition",
			),
			sql<boolean>`coalesce(owner_profile.account_type = 'business', false)`.as("ownerIsBusiness"),
		]);
}

export async function fetchListingImages(
	db: Kysely<Database>,
	listingIds: string[],
): Promise<ListingImage[]> {
	if (listingIds.length === 0) {
		return [];
	}
	return db
		.selectFrom("listing_image")
		.selectAll()
		.where("listing_id", "in", listingIds)
		.orderBy("order", "asc")
		.execute();
}

export async function getOwnerListings(ownerId: string): Promise<OwnerListingsResult> {
	return queryOwnerListings(ownerId, false);
}

/** Public-profile view: active listings only. */
export async function getOwnerActiveListings(ownerId: string): Promise<OwnerListingsResult> {
	return queryOwnerListings(ownerId, true);
}

async function queryOwnerListings(
	ownerId: string,
	activeOnly: boolean,
): Promise<OwnerListingsResult> {
	const db = await getDb();
	const listings = await listingSummaryQuery(db)
		.where("owner_id", "=", ownerId)
		.where("listing.status", activeOnly ? "=" : "!=", activeOnly ? "active" : "removed")
		.orderBy("listing.created_at", "desc")
		.execute();

	return {
		listings,
		images: await fetchListingImages(
			db,
			listings.map((l) => l.id),
		),
	};
}
