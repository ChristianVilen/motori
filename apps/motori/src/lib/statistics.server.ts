import { isbot } from "isbot";
import { sql } from "kysely";
import type { SiteDailyStatTable } from "~/lib/db/schema";
import type { Visit } from "~/lib/visits.server";

const getDb = async () => (await import("~/lib/db/index")).db;

/** Today's date in Finland. Every day in the statistics tables is such a date. */
export const finnishToday = sql<Date>`(now() at time zone 'Europe/Helsinki')::date`;

export function isBotRequest(request: Request) {
	const userAgent = request.headers.get("user-agent");
	return !userAgent || isbot(userAgent);
}

const VALUES_PER_DAY = 200;

export async function saveVisit({ newVisitor, source, page, campaign }: Visit) {
	const db = await getDb();
	await db.transaction().execute(async (trx) => {
		// Every visit updates this row first. Its lock makes the visits of a day wait for each
		// other, so two of them cannot both add value number 200.
		await sql`
			insert into site_daily_stat (day, kind, value, visits, visitors)
			values (${finnishToday}, 'total', '', 1, ${newVisitor ? 1 : 0})
			on conflict (day, kind, value) do update set
				visits = site_daily_stat.visits + 1,
				visitors = site_daily_stat.visitors + excluded.visitors
		`.execute(trx);
		for (const [kind, value] of Object.entries({ source, page, campaign })) {
			if (value) {
				await sql`
					with today as (
						select value from site_daily_stat
						where day = ${finnishToday} and kind = ${kind} and value <> 'other'
					)
					insert into site_daily_stat (day, kind, value, visits)
					select ${finnishToday}, ${kind}, case
						when exists (select from today where value = ${value})
							or (select count(*) from today) < ${VALUES_PER_DAY}
						then ${value} else 'other' end, 1
					on conflict (day, kind, value) do update set visits = site_daily_stat.visits + 1
				`.execute(trx);
			}
		}
	});
}

/** The numbers for today and the days before it, `days` days altogether. */
export async function getSiteStatistics(days: number) {
	const db = await getDb();
	const inPeriod = db
		.selectFrom("site_daily_stat")
		.where(sql<boolean>`day > ${finnishToday} - ${days}::int`);
	const top = (kind: SiteDailyStatTable["kind"]) =>
		inPeriod
			.select(["value", sql<number>`sum(visits)::int`.as("visits")])
			.where("kind", "=", kind)
			.groupBy("value")
			.orderBy("visits", "desc")
			.orderBy("value")
			.limit(10)
			.execute();
	const [total, topSources, topPages, topCampaigns] = await Promise.all([
		inPeriod
			.select([
				sql<number>`coalesce(sum(visits), 0)::int`.as("visits"),
				sql<number>`coalesce(sum(visitors), 0)::int`.as("visitors"),
			])
			.where("kind", "=", "total")
			.executeTakeFirstOrThrow(),
		top("source"),
		top("page"),
		top("campaign"),
	]);
	return { ...total, topSources, topPages, topCampaigns };
}

export async function purgeOldStatistics() {
	const db = await getDb();
	const tooOld = sql<boolean>`day < (${finnishToday} - interval '2 years')::date`;
	const site = await db.deleteFrom("site_daily_stat").where(tooOld).executeTakeFirst();
	const listings = await db.deleteFrom("listing_daily_stat").where(tooOld).executeTakeFirst();
	return {
		siteRows: Number(site.numDeletedRows),
		listingRows: Number(listings.numDeletedRows),
	};
}
