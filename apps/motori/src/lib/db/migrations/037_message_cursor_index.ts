import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
	await sql`CREATE INDEX message_conversation_created_id_idx ON message(conversation_id, created_at DESC, id DESC)`.execute(
		db,
	);
	await sql`DROP INDEX IF EXISTS message_conversation_created_idx`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
	await sql`CREATE INDEX message_conversation_created_idx ON message(conversation_id, created_at)`.execute(
		db,
	);
	await sql`DROP INDEX IF EXISTS message_conversation_created_id_idx`.execute(db);
}
