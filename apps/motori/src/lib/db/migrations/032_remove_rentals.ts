// Migration 032: remove motorcycle rentals, bookings and reviews.
import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
	// message.booking_id and booking.conversation_id tie the two tables together, so the
	// message side goes first.
	await sql`DELETE FROM message WHERE kind = 'booking_request'`.execute(db);
	await db.schema.alterTable("message").dropColumn("booking_id").execute();
	await db.schema.alterTable("message").dropConstraint("message_kind_check").execute();
	await db.schema.alterTable("message").dropColumn("kind").execute();

	await db.schema.dropTable("review").execute();
	await db.schema.dropTable("booking").execute();
	await db.schema.dropTable("listing_availability_exception").execute();

	await sql`DELETE FROM saved_search WHERE category = 'rental'`.execute(db);
	await sql`DELETE FROM listing WHERE category = 'rental'`.execute(db);
	await db.schema.dropTable("listing_rental").execute();

	await sql`UPDATE listing SET status = 'removed', updated_at = now() WHERE status = 'rented'`.execute(
		db,
	);
}

export async function down(): Promise<void> {
	throw new Error("Migration 032 is not reversible: it deletes the rental data.");
}
