import type { AccountTable, SessionTable, UserTable, VerificationTable } from "@motori/db";
import type {
	ColumnType,
	Generated,
	Insertable,
	JSONColumnType,
	Selectable,
	Updateable,
} from "kysely";
import type { SavedSearchParams } from "~/lib/validators";

export type { AccountTable, SessionTable, UserTable, VerificationTable };

export type DbUser = Selectable<UserTable>;
export type DbSession = Selectable<SessionTable>;
export type DbAccount = Selectable<AccountTable>;
export type DbVerification = Selectable<VerificationTable>;

// ─── App tables ───────────────────────────────────────────────────────────────
// Column names are snake_case — idiomatic PostgreSQL for app-owned tables.
// updated_at: defaultTo(now()) fires only on INSERT. Every UPDATE query must
// explicitly set updated_at = new Date() in application code.

export interface ProfileTable {
	user_id: string;
	display_name: string;
	city: string | null;
	phone: string | null;
	show_phone: Generated<boolean>; // DB default false — omit on insert to use default
	language: "fi" | "en";
	account_type: Generated<"private" | "business">;
	business_name: string | null;
	business_id: string | null; // Y-tunnus
	business_website: string | null;
	terms_accepted_at: ColumnType<Date, Date | undefined, Date> | null;
	created_at: ColumnType<Date, Date | undefined, Date>;
	updated_at: ColumnType<Date, Date | undefined, Date>;
}

export type Profile = Selectable<ProfileTable>;
export type NewProfile = Insertable<ProfileTable>;
export type ProfileUpdate = Updateable<ProfileTable>;

export interface MotorcycleMakeTable {
	id: string;
	name: string;
	slug: string;
	approved: Generated<boolean>;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export interface MotorcycleModelTable {
	id: string;
	make_id: string;
	name: string;
	approved: Generated<boolean>;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export type MotorcycleMake = Selectable<MotorcycleMakeTable>;
export type MotorcycleModel = Selectable<MotorcycleModelTable>;

export type ListingCategory = "sale" | "gear" | "part";

export interface ListingTable {
	id: string;
	owner_id: string;
	short_id: string;
	category: ListingCategory;
	title: string;
	make_id: string | null;
	model_id: string | null;
	year: number | null;
	engine_cc: number | null;
	required_license: "A1" | "A2" | "A" | null;
	motorcycle_type: string | null;
	city: string;
	region: string;
	postal_code: string | null;
	description: string;
	status: Generated<"active" | "paused" | "sold" | "removed" | "expired">;
	view_count: Generated<number>;
	phone_view_count: Generated<number>;
	expires_at: ColumnType<Date, Date | undefined, Date> | null;
	expiry_notified_at: ColumnType<Date, Date | undefined, Date> | null;
	search_vector: Generated<string>; // tsvector, maintained by trigger
	reviewed_at: ColumnType<Date, Date | undefined, Date> | null;
	created_at: ColumnType<Date, Date | undefined, Date>;
	updated_at: ColumnType<Date, Date | undefined, Date>;
}

/** The columns that a public page may send. Only the owner and admins see phone_view_count. */
export type Listing = Omit<Selectable<ListingTable>, "phone_view_count">;
export type NewListing = Insertable<ListingTable>;
export type ListingUpdate = Updateable<ListingTable>;

// `day` in the statistics tables is the calendar day in Finland. pg reads a date as a local
// JS Date, so write and compare the day in SQL only.
export interface ListingDailyStatTable {
	listing_id: string;
	day: ColumnType<Date, never, never>;
	views: Generated<number>;
	phone_views: Generated<number>;
}

// One row for each value of each kind. Nothing here is about one person.
export interface SiteDailyStatTable {
	day: ColumnType<Date, never, never>;
	kind: "total" | "source" | "page" | "campaign";
	value: string;
	visits: Generated<number>;
	visitors: Generated<number>; // counted only for the kind "total"
}

// Which admin added a listing for a business. A table of its own, so that a
// selectAll("listing") on a public page can never send the admin's id.
export interface AdminAddedListingTable {
	listing_id: string;
	admin_id: string | null;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export interface ListingImageTable {
	id: string;
	listing_id: string;
	url: string;
	thumbnail_url: string | null;
	order: Generated<number>;
}

export type ListingImage = Selectable<ListingImageTable>;
export type NewListingImage = Insertable<ListingImageTable>;

export interface ListingSaleTable {
	listing_id: string;
	price: number; // EUR cents
	condition: "new" | "excellent" | "good" | "fair" | "poor" | null;
	km_driven: number | null; // required by the validator since #166; null only on pre-#166 rows
	color: string | null;
	owner_count: number | null;
	power_kw: number | null;
	trade_possible: Generated<boolean>;
	negotiable: Generated<boolean>;
}

export type ListingSale = Selectable<ListingSaleTable>;
export type NewListingSale = Insertable<ListingSaleTable>;
export type ListingSaleUpdate = Updateable<ListingSaleTable>;

export type GearType = "helmet" | "jacket" | "pants" | "boots" | "gloves" | "other";
export type GearSize = "XS" | "S" | "M" | "L" | "XL" | "XXL" | "muu";

export interface ListingGearTable {
	listing_id: string;
	gear_type: GearType;
	size: GearSize | null;
	brand: string | null;
	condition: "new" | "excellent" | "good" | "fair" | "poor" | null;
	price: number; // EUR cents
}

export type ListingGear = Selectable<ListingGearTable>;
export type NewListingGear = Insertable<ListingGearTable>;
export type ListingGearUpdate = Updateable<ListingGearTable>;

export interface ListingPartTable {
	listing_id: string;
	part_category: string;
	compatible_make_id: string | null;
	compatible_model_id: string | null;
	oem_number: string | null;
	condition: "new" | "excellent" | "good" | "fair" | "poor" | null;
	price: number; // EUR cents
}

export type ListingPart = Selectable<ListingPartTable>;
export type NewListingPart = Insertable<ListingPartTable>;
export type ListingPartUpdate = Updateable<ListingPartTable>;

export interface FavoriteTable {
	user_id: string;
	listing_id: string;
	created_at: ColumnType<Date, Date | undefined, never>;
}

export type Favorite = Selectable<FavoriteTable>;

export interface SavedSearchTable {
	id: string;
	user_id: string;
	category: ListingCategory | "all";
	params: JSONColumnType<SavedSearchParams, SavedSearchParams, SavedSearchParams>;
	created_at: ColumnType<Date, Date | undefined, never>;
	alerts_enabled: Generated<boolean>;
	alerted_at: ColumnType<Date, Date | undefined, Date>; // listings up to this time are handled
}

export type SavedSearch = Selectable<SavedSearchTable>;

// The last claim to send a user's alert email. It keeps two runs from sending on the same day.
export interface SavedSearchAlertSendTable {
	user_id: string;
	last_sent_at: Date;
}

export interface ReportTable {
	id: string;
	reporter_id: string;
	target_type: "listing" | "user";
	target_id: string;
	reason: string;
	status: Generated<"pending" | "resolved" | "dismissed">;
	admin_note: string | null;
	resolved_by: string | null;
	resolved_at: ColumnType<Date, Date, Date> | null;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export type Report = Selectable<ReportTable>;
export type NewReport = Insertable<ReportTable>;

export interface ConversationTable {
	id: Generated<string>;
	listing_id: string;
	buyer_id: string;
	seller_id: string;
	last_message_at: ColumnType<Date, Date | undefined, Date>;
	buyer_last_read_at: ColumnType<Date, Date | undefined, Date> | null;
	seller_last_read_at: ColumnType<Date, Date | undefined, Date> | null;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export type Conversation = Selectable<ConversationTable>;
export type NewConversation = Insertable<ConversationTable>;
export type ConversationUpdate = Updateable<ConversationTable>;

export interface MessageTable {
	id: Generated<string>;
	conversation_id: string;
	sender_id: string;
	body: string;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export type Message = Selectable<MessageTable>;
export type NewMessage = Insertable<MessageTable>;

export interface UserBlockTable {
	blocker_id: string;
	blocked_id: string;
	created_at: ColumnType<Date, Date | undefined, Date>;
}

export type UserBlock = Selectable<UserBlockTable>;
export type NewUserBlock = Insertable<UserBlockTable>;

// ─── Database interface ───────────────────────────────────────────────────────

export interface Database {
	user: UserTable;
	session: SessionTable;
	account: AccountTable;
	verification: VerificationTable;
	profile: ProfileTable;
	motorcycle_make: MotorcycleMakeTable;
	motorcycle_model: MotorcycleModelTable;
	listing: ListingTable;
	admin_added_listing: AdminAddedListingTable;
	listing_daily_stat: ListingDailyStatTable;
	site_daily_stat: SiteDailyStatTable;
	listing_image: ListingImageTable;
	listing_sale: ListingSaleTable;
	listing_gear: ListingGearTable;
	listing_part: ListingPartTable;
	favorite: FavoriteTable;
	saved_search: SavedSearchTable;
	saved_search_alert_send: SavedSearchAlertSendTable;
	report: ReportTable;
	conversation: ConversationTable;
	message: MessageTable;
	user_block: UserBlockTable;
}
