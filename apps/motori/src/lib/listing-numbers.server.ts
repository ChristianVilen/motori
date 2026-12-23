import { getClientIp } from "@motori/server/rate-limit";
import { sql } from "kysely";
import { isAdmin } from "~/lib/admin";
import { log } from "~/lib/log";
import { finnishToday, isBotRequest } from "~/lib/statistics.server";

const getDb = async () => (await import("~/lib/db/index")).db;

const COLUMNS = {
	view: { total: "view_count", daily: "views" },
	phone: { total: "phone_view_count", daily: "phone_views" },
} as const;

type Kind = keyof typeof COLUMNS;

const DEDUP_MAX = 10_000;
const countedRecently = new Set<string>();

/** Counts that a buyer looked at a listing or at its phone number. The caller does not wait. */
export function recordListingView(
	kind: Kind,
	listing: { id: string; owner_id: string },
	viewer: { id: string; role?: string | null } | undefined,
	request: Request,
): void {
	if (viewer?.id === listing.owner_id || isAdmin(viewer) || isBotRequest(request)) {
		return;
	}
	const dedupKey = `${kind}:${listing.id}:${viewer?.id ?? getClientIp(request) ?? "unknown"}`;
	if (countedRecently.has(dedupKey)) {
		return;
	}
	if (countedRecently.size < DEDUP_MAX) {
		countedRecently.add(dedupKey);
		setTimeout(() => countedRecently.delete(dedupKey), 60_000);
	}
	addOne(kind, listing.id).catch((err) => log.warn("listing view not counted", { err }));
}

async function addOne(kind: Kind, listingId: string) {
	const total = sql.ref(COLUMNS[kind].total);
	const daily = sql.ref(COLUMNS[kind].daily);
	await sql`
		with counted as (
			update listing set ${total} = ${total} + 1 where id = ${listingId} returning id
		)
		insert into listing_daily_stat as stat (listing_id, day, ${daily})
		select id, ${finnishToday}, 1 from counted
		on conflict (listing_id, day) do update set ${daily} = stat.${daily} + 1
	`.execute(await getDb());
}

/** For today and the 6 days before it, today and the 29 days before it, and in total. */
export type PeriodNumbers = [week: number, month: number, total: number];

export interface ListingNumbers {
	views: PeriodNumbers;
	phoneViews: PeriodNumbers;
	conversations: PeriodNumbers;
}

/** The numbers of all listings of an owner, by listing id. Only for the owner and admins. */
export async function getOwnerNumbers(ownerId: string): Promise<Record<string, ListingNumbers>> {
	const startOf = (days: number) =>
		sql`(${finnishToday} - ${days - 1}::int)::timestamp at time zone 'Europe/Helsinki'`;
	const { rows } = await sql<ListingNumbers & { id: string }>`
		with own as (
			select id, view_count, phone_view_count from listing where owner_id = ${ownerId}
		), daily as (
			select listing_id,
				sum(views) filter (where day > ${finnishToday} - 7) as views_week,
				sum(views) as views_month,
				sum(phone_views) filter (where day > ${finnishToday} - 7) as phone_week,
				sum(phone_views) as phone_month
			from listing_daily_stat
			where listing_id in (select id from own) and day > ${finnishToday} - 30
			group by listing_id
		), started as (
			select listing_id,
				count(*) filter (where created_at >= ${startOf(7)}) as week,
				count(*) filter (where created_at >= ${startOf(30)}) as month,
				count(*) as total
			from conversation
			where listing_id in (select id from own)
			group by listing_id
		)
		select own.id,
			json_build_array(
				coalesce(views_week, 0), coalesce(views_month, 0), view_count
			) as views,
			json_build_array(
				coalesce(phone_week, 0), coalesce(phone_month, 0), phone_view_count
			) as "phoneViews",
			json_build_array(
				coalesce(week, 0), coalesce(month, 0), coalesce(total, 0)
			) as conversations
		from own
		left join daily on daily.listing_id = own.id
		left join started on started.listing_id = own.id
	`.execute(await getDb());
	return Object.fromEntries(rows.map(({ id, ...numbers }) => [id, numbers]));
}

export function sumNumbers(all: ListingNumbers[]): ListingNumbers {
	const sum = (key: keyof ListingNumbers) =>
		all.reduce<PeriodNumbers>(
			(acc, { [key]: [week, month, total] }) => [acc[0] + week, acc[1] + month, acc[2] + total],
			[0, 0, 0],
		);
	return {
		views: sum("views"),
		phoneViews: sum("phoneViews"),
		conversations: sum("conversations"),
	};
}
