// Migration 035: email alerts for saved searches (#295).
import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
	await db.schema
		.alterTable("saved_search")
		.addColumn("alerts_enabled", "boolean", (col) => col.notNull().defaultTo(true))
		.addColumn("alerted_at", "timestamptz", (col) => col.notNull().defaultTo(sql`now()`))
		.execute();
	await db.schema
		.createTable("saved_search_alert_send")
		.addColumn("user_id", "text", (col) =>
			col.primaryKey().references("user.id").onDelete("cascade"),
		)
		.addColumn("last_sent_at", "timestamptz", (col) => col.notNull())
		.execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
	await db.schema.dropTable("saved_search_alert_send").execute();
	await db.schema
		.alterTable("saved_search")
		.dropColumn("alerted_at")
		.dropColumn("alerts_enabled")
		.execute();
}
