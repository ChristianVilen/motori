// Migration 033: the seller can leave the condition out.
import { type Kysely, sql } from "kysely";

const TABLES = ["listing_sale", "listing_gear", "listing_part"] as const;

export async function up(db: Kysely<unknown>): Promise<void> {
	for (const table of TABLES) {
		await sql`ALTER TABLE ${sql.table(table)} ALTER COLUMN condition DROP NOT NULL`.execute(db);
	}
}

export async function down(db: Kysely<unknown>): Promise<void> {
	// The old schema cannot store "not given". "good" is the value the old edit form fell back to.
	for (const table of TABLES) {
		await sql`UPDATE ${sql.table(table)} SET condition = 'good' WHERE condition IS NULL`.execute(
			db,
		);
		await sql`ALTER TABLE ${sql.table(table)} ALTER COLUMN condition SET NOT NULL`.execute(db);
	}
}
