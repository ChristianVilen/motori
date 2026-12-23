import { sendEmail } from "@motori/server/email";
import { type SqlBool, sql } from "kysely";
import { db } from "~/lib/db/index";
import { getCoverImages, matchingListings, searchExpression } from "~/lib/listings-search.server";
import { log, withLogContext } from "~/lib/log";
import { EVENTS } from "~/lib/log/events";
import { type AlertSection, savedSearchAlertEmail } from "~/lib/saved-search-alert-email.server";
import { savedSearchSchemaFor } from "~/lib/validators";

const LISTINGS_PER_SEARCH = 5;

type Recipient = Awaited<ReturnType<typeof getRecipients>>[number];

/** Sends each user at most one email with the new listings in their saved searches. */
export async function sendSavedSearchAlerts(): Promise<number> {
	return withLogContext({ task: "saved-search-alerts" }, async () => {
		// Times stay as text on their way through here, because a JS Date drops the microseconds.
		const { rows } = await sql<{ now: string }>`select now()::text as now`.execute(db);
		const runAt = rows[0].now;
		const makes = await db.selectFrom("motorcycle_make").select(["slug", "name"]).execute();

		let sent = 0;
		// One at a time, to stay below the rate limit of the email provider.
		for (const recipient of await getRecipients()) {
			try {
				if (await alertUser(recipient, runAt, makes)) {
					sent++;
				}
			} catch (err) {
				log.event(EVENTS.notification.search_alert_failed, { userId: recipient.id, err });
			}
		}
		return sent;
	});
}

function getRecipients() {
	return db
		.selectFrom("user")
		.leftJoin("profile", "profile.user_id", "user.id")
		.select(["user.id", "user.email", "profile.language"])
		.where("user.emailVerified", "=", true)
		.where("user.banned", "=", false)
		.where("user.id", "in", (eb) =>
			eb.selectFrom("saved_search").select("user_id").where("alerts_enabled", "=", true),
		)
		.execute();
}

async function alertUser(
	user: Recipient,
	runAt: string,
	makes: { slug: string; name: string }[],
): Promise<boolean> {
	const { sections, searchIds, total } = await findNewListings(user.id, runAt);
	if (total > 0) {
		const email = savedSearchAlertEmail({
			to: user.email,
			userId: user.id,
			language: user.language ?? "fi",
			sections,
			total,
			makes,
		});
		if (!(await claimSend(user.id, runAt))) {
			return false;
		}
		await sendEmail(email);
		log.event(EVENTS.notification.search_alert_sent, { userId: user.id, listings: total });
	}
	if (searchIds.length > 0) {
		await db
			.updateTable("saved_search")
			.set({ alerted_at: sql<Date>`${runAt}::timestamptz` })
			.where("id", "in", searchIds)
			// The user can turn alerts off and on during the run, and that starts from a later time.
			.where(sql<SqlBool>`alerted_at < ${runAt}::timestamptz`)
			.execute();
	}
	return total > 0;
}

async function findNewListings(userId: string, runAt: string) {
	const searches = await db
		.selectFrom("saved_search")
		.select(["id", "category", "params", sql<string>`alerted_at::text`.as("alertedAt")])
		.where("user_id", "=", userId)
		.where("alerts_enabled", "=", true)
		.orderBy("created_at", "desc")
		.execute();

	const seen = new Set<string>();
	const searchIds: string[] = [];
	const sections: AlertSection[] = [];
	for (const { id, category, params: stored, alertedAt } of searches) {
		const parsed = savedSearchSchemaFor(category).safeParse(stored);
		if (!parsed.success) {
			log.warn("saved search has invalid filters", { savedSearchId: id });
			continue;
		}
		searchIds.push(id);
		const params = parsed.data;
		const matches = await matchingListings(
			db,
			{ ...params, category },
			params.q ? await searchExpression(db, params.q) : null,
		)
			.select([
				"card.id",
				"card.short_id",
				"card.category",
				"card.title",
				"card.city",
				"card.price",
				"card.makeSlug",
				"card.modelName",
			])
			.where(sql<SqlBool>`card.created_at > ${alertedAt}::timestamptz`)
			.where(sql<SqlBool>`card.created_at <= ${runAt}::timestamptz`)
			.where(sql<SqlBool>`(card.expires_at is null or card.expires_at > ${runAt}::timestamptz)`)
			.where("card.owner_id", "!=", userId)
			.orderBy("card.created_at", "desc")
			.orderBy("card.id", "desc")
			.execute();
		const listings = matches.filter((listing) => !seen.has(listing.id));
		for (const listing of listings) {
			seen.add(listing.id);
		}
		if (listings.length > 0) {
			sections.push({
				category,
				params,
				listings: listings.slice(0, LISTINGS_PER_SEARCH),
				total: listings.length,
			});
		}
	}

	const shown = sections.flatMap((section) => section.listings);
	const covers = await getCoverImages(
		db,
		shown.map((listing) => listing.id),
	);
	for (const listing of shown) {
		const cover = covers.get(listing.id)?.[0];
		listing.photo = cover?.thumbnail_url ?? cover?.url;
	}
	return { sections, searchIds, total: seen.size };
}

/**
 * False when the user already got an email in the last 20 hours, or another run is sending it.
 * A failed send keeps the claim: the provider may have sent the email before the error.
 */
async function claimSend(userId: string, runAt: string): Promise<boolean> {
	const claimed = await db
		.insertInto("saved_search_alert_send")
		.values({ user_id: userId, last_sent_at: sql<Date>`${runAt}::timestamptz` })
		.onConflict((oc) =>
			oc
				.column("user_id")
				.doUpdateSet({ last_sent_at: (eb) => eb.ref("excluded.last_sent_at") })
				.where(
					sql<SqlBool>`saved_search_alert_send.last_sent_at <= excluded.last_sent_at - interval '20 hours'`,
				),
		)
		.returning("user_id")
		.executeTakeFirst();
	return claimed !== undefined;
}
