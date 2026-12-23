// Migration 036: daily statistics for the site (#78) and for listings (#22).
import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
	await db.schema
		.alterTable("listing")
		.addColumn("phone_view_count", "integer", (col) => col.notNull().defaultTo(0))
		.execute();
	await db.schema
		.createTable("listing_daily_stat")
		.addColumn("listing_id", "text", (col) =>
			col.notNull().references("listing.id").onDelete("cascade"),
		)
		.addColumn("day", "date", (col) => col.notNull())
		.addColumn("views", "integer", (col) => col.notNull().defaultTo(0))
		.addColumn("phone_views", "integer", (col) => col.notNull().defaultTo(0))
		.addPrimaryKeyConstraint("listing_daily_stat_pkey", ["listing_id", "day"])
		.execute();
	await db.schema
		.createTable("site_daily_stat")
		.addColumn("day", "date", (col) => col.notNull())
		.addColumn("kind", "text", (col) =>
			col.notNull().check(sql`kind in ('total', 'source', 'page', 'campaign')`),
		)
		.addColumn("value", "text", (col) => col.notNull())
		.addColumn("visits", "integer", (col) => col.notNull().defaultTo(0))
		.addColumn("visitors", "integer", (col) => col.notNull().defaultTo(0))
		.addPrimaryKeyConstraint("site_daily_stat_pkey", ["day", "kind", "value"])
		.execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
	await db.schema.dropTable("site_daily_stat").execute();
	await db.schema.dropTable("listing_daily_stat").execute();
	await db.schema.alterTable("listing").dropColumn("phone_view_count").execute();
}
