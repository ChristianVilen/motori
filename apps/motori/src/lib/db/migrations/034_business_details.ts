// Migration 034: business details on profile, and the admin who added a listing (#294).
import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
	await db.schema
		.alterTable("profile")
		.addColumn("business_id", "text")
		.addColumn("business_website", "text")
		.execute();
	await sql`
		ALTER TABLE profile ADD CONSTRAINT profile_business_details_check CHECK (
			(account_type = 'business' AND business_name IS NOT NULL AND business_id IS NOT NULL)
			OR (
				account_type = 'private'
				AND business_name IS NULL AND business_id IS NULL AND business_website IS NULL
			)
		)
	`.execute(db);
	await db.schema
		.createTable("admin_added_listing")
		.addColumn("listing_id", "text", (col) =>
			col.primaryKey().references("listing.id").onDelete("cascade"),
		)
		.addColumn("admin_id", "text", (col) => col.references("user.id").onDelete("set null"))
		.addColumn("created_at", "timestamptz", (col) => col.notNull().defaultTo(sql`now()`))
		.execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
	await db.schema.dropTable("admin_added_listing").execute();
	await db.schema.alterTable("profile").dropConstraint("profile_business_details_check").execute();
	await db.schema
		.alterTable("profile")
		.dropColumn("business_website")
		.dropColumn("business_id")
		.execute();
}
