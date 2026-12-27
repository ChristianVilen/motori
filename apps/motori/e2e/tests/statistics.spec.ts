import type { Browser, BrowserContext, Page, Request } from "@playwright/test";
import { sql } from "kysely";
import { expect, test } from "../fixtures";
import { ADMIN_AUTH_STATE_PATH, VIEWER_AUTH_STATE_PATH } from "../global-setup";
import { deleteUser, registerUser, uniqueEmail } from "../helpers";
import { AdminStatsPage } from "../pages/admin-stats.page";
import { AdminUsersPage } from "../pages/admin-users.page";
import { BusinessStatsPage } from "../pages/business-stats.page";
import { DashboardPage } from "../pages/dashboard.page";
import { ListingDetailPage } from "../pages/listing-detail.page";

const PHONE = "+358401234567";
const BUSINESS_NAME = "Tilastokauppa Oy";
const today = sql<Date>`(now() at time zone 'Europe/Helsinki')::date`;

const users: string[] = [];

const getDb = async () => (await import("../../src/lib/db/index")).db;

const uniqueWord = () => `stat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** A browser with its own address, because the counters remember who was here a moment ago. */
function newVisitor(browser: Browser, options: { storageState?: string; userAgent?: string } = {}) {
	const [a, b, c] = crypto.getRandomValues(new Uint8Array(3));
	return browser.newContext({
		...options,
		extraHTTPHeaders: { "X-Forwarded-For": `10.${a}.${b}.${c}` },
	});
}

async function createSeller(request: Parameters<typeof registerUser>[0]) {
	const email = uniqueEmail();
	users.push(email);
	const id = await registerUser(request, email);
	const db = await getDb();
	await db
		.insertInto("profile")
		.values({
			user_id: id,
			display_name: BUSINESS_NAME,
			language: "fi",
			phone: PHONE,
			show_phone: true,
			account_type: "business",
			business_name: BUSINESS_NAME,
			business_id: "1234567-1",
		})
		.execute();
	return { id, email };
}

async function addListing(
	ownerId: string,
	values: {
		status?: "active" | "paused" | "sold" | "expired";
		view_count?: number;
		phone_view_count?: number;
	} = {},
) {
	const db = await getDb();
	const { generateShortId } = await import("../../src/lib/slug");
	const listing = { id: crypto.randomUUID(), short_id: generateShortId() };
	await db
		.insertInto("listing")
		.values({
			...listing,
			...values,
			owner_id: ownerId,
			category: "gear",
			title: `Tilastokypärä ${listing.short_id}`,
			city: "Helsinki",
			region: "uusimaa",
			description: "",
			expires_at: new Date(Date.now() + 90 * 86_400_000),
		})
		.execute();
	await db
		.insertInto("listing_gear")
		.values({ listing_id: listing.id, gear_type: "helmet", price: 12000 })
		.execute();
	return listing;
}

async function addDay(listingId: string, daysAgo: number, views: number, phoneViews: number) {
	await sql`
		insert into listing_daily_stat (listing_id, day, views, phone_views)
		values (${listingId}, ${today} - ${daysAgo}::int, ${views}, ${phoneViews})
	`.execute(await getDb());
}

/** A conversation that started when the given day began in Finland, or a moment before that. */
async function addConversation(listingId: string, sellerId: string, daysAgo: number, before = 0) {
	const db = await getDb();
	const email = uniqueEmail();
	users.push(email);
	const buyer = { id: crypto.randomUUID(), name: "Ostaja", email, emailVerified: true };
	await db
		.insertInto("user")
		.values({ ...buyer, createdAt: new Date(), updatedAt: new Date() })
		.execute();
	await db
		.insertInto("conversation")
		.values({
			listing_id: listingId,
			buyer_id: buyer.id,
			seller_id: sellerId,
			created_at: sql<Date>`((${today} - ${daysAgo}::int)::timestamp at time zone 'Europe/Helsinki')
				- make_interval(secs => ${before})`,
		})
		.execute();
}

async function countersOf(listingId: string) {
	const db = await getDb();
	const { rows } = await sql`
		select l.view_count, l.phone_view_count, s.views, s.phone_views
		from listing l
		left join listing_daily_stat s on s.listing_id = l.id and s.day = ${today}
		where l.id = ${listingId}
	`.execute(db);
	return rows[0];
}

async function siteRow(kind: "total" | "source" | "page" | "campaign", value: string) {
	const db = await getDb();
	const row = await db
		.selectFrom("site_daily_stat")
		.select(["visits", "visitors"])
		.where("kind", "=", kind)
		.where("value", "=", value)
		.where(sql<boolean>`day = ${today}`)
		.executeTakeFirst();
	return row ?? { visits: 0, visitors: 0 };
}

async function clearCampaigns() {
	const db = await getDb();
	await sql`delete from site_daily_stat where kind = 'campaign' and day = ${today}`.execute(db);
}

// The cap test needs the campaigns of the day for itself.
test.describe("Statistics", () => {
	test.describe.configure({ mode: "default" });

	// A run that stopped halfway can leave the day full of campaigns.
	test.beforeAll(clearCampaigns);

	test.afterAll(async () => {
		await clearCampaigns();
		for (const email of users) {
			await deleteUser(email);
		}
	});

	test("visits from a campaign link are saved, but not an admin's, and the admin sees them", async ({
		browser,
		adminPage,
	}) => {
		const word = uniqueWord();
		const before = await siteRow("total", "");
		const context = await newVisitor(browser);
		const page = await context.newPage();
		const link = `/turvallinen-kauppa?utm_source=${word}&utm_medium=e2e&utm_campaign=${word}`;
		await page.goto(link);
		await expect.poll(() => siteRow("source", word)).toEqual({ visits: 1, visitors: 0 });
		await page.goto(link);
		await context.close();

		const admin = await newVisitor(browser, { storageState: ADMIN_AUTH_STATE_PATH });
		await (await admin.newPage()).goto(link);
		await admin.close();

		const other = await newVisitor(browser);
		await (await other.newPage()).goto(link);
		await other.close();
		await expect
			.poll(() => siteRow("campaign", `${word} / e2e / ${word}`))
			.toMatchObject({ visits: 2 });
		expect((await siteRow("page", "/turvallinen-kauppa")).visits).toBeGreaterThanOrEqual(2);
		const after = await siteRow("total", "");
		expect(after.visits).toBeGreaterThanOrEqual(before.visits + 2);
		expect(after.visitors).toBeGreaterThanOrEqual(before.visitors + 2);

		// Enough visits to be in the top 10, outside the 7 days.
		const db = await getDb();
		await sql`
			insert into site_daily_stat (day, kind, value, visits)
			values (${today} - 7, 'source', ${word}, 1000000)
		`.execute(db);
		try {
			const stats = new AdminStatsPage(adminPage);
			await stats.goto();
			await expect(stats.statValue("Visits")).toHaveText(/^[\d,]+$/);
			await expect(stats.statCard("Estimated visitors")).toContainText("Sum of daily visitors");
			await expect(stats.topRows("Sources").filter({ hasText: "1,000,002" })).toHaveCount(0);
			await stats.selectVisitorPeriod("30d");
			await expect(stats.topRows("Sources").first()).toContainText(word);
			await expect(stats.topRows("Sources").first()).toContainText("1,000,002");
			await expect(stats.topRows("First pages").first()).toBeVisible();
			await adminPage.goto("/admin?visitors=broken");
			await expect(stats.visitorPeriodSelect).toHaveValue("7d");
		} finally {
			await db.deleteFrom("site_daily_stat").where("value", "=", word).execute();
		}
	});

	test("a day has at most 200 different campaigns, and the rest is counted together", async () => {
		const { saveVisit } = await import("../../src/lib/statistics.server");
		const db = await getDb();
		const word = uniqueWord();
		const campaigns = () =>
			db
				.selectFrom("site_daily_stat")
				.select(["value", "visits"])
				.where("kind", "=", "campaign")
				.where(sql<boolean>`day = ${today}`)
				.execute();
		const save = (campaign: string) =>
			saveVisit({ newVisitor: false, source: "direct", page: "/", campaign });
		await clearCampaigns();

		// The pool has 20 connections. A longer queue can wait past its connection timeout.
		const names = Array.from({ length: 205 }, (_, n) => `${word} ${n}`);
		for (let start = 0; start < names.length; start += 20) {
			await Promise.all(names.slice(start, start + 20).map(save));
		}

		const rows = await campaigns();
		expect(rows.filter((row) => row.value !== "other")).toHaveLength(200);
		expect(rows.find((row) => row.value === "other")?.visits).toBe(5);

		const known = rows.find((row) => row.value !== "other")?.value ?? "";
		await save(known);
		await save(`${word} new`);
		const later = await campaigns();
		expect(later.find((row) => row.value === known)?.visits).toBe(2);
		expect(later.find((row) => row.value === "other")?.visits).toBe(6);
		expect(later).toHaveLength(201);
	});

	test("counts buyers but not the owner, an admin or a bot", async ({ browser }) => {
		const owner = await newVisitor(browser);
		const seller = await createSeller(owner.request);
		const listing = await addListing(seller.id);
		const path = `/varusteet/${listing.short_id}/x`;
		const db = await getDb();
		const updatedAt = () =>
			sql`select updated_at::text from listing where id = ${listing.id}`.execute(db);
		const updatedBefore = (await updatedAt()).rows;

		async function open(context: BrowserContext, revealPhone = false) {
			const page = await context.newPage();
			await page.goto(path);
			const detail = new ListingDetailPage(page);
			await detail.waitUntilReady();
			if (revealPhone) {
				await detail.revealPhone(PHONE);
			}
			const html = await page.content();
			await page.close();
			return html;
		}

		await open(owner);
		await owner.close();
		const admin = await newVisitor(browser, { storageState: ADMIN_AUTH_STATE_PATH });
		await open(admin, true);
		await admin.close();
		const bot = await newVisitor(browser, {
			userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
		});
		await open(bot, true);
		await bot.close();

		const viewer = await newVisitor(browser, { storageState: VIEWER_AUTH_STATE_PATH });
		const html = await open(viewer, true);
		await open(viewer, true);
		await viewer.close();
		const signedOut = await newVisitor(browser);
		await open(signedOut, true);
		await open(signedOut, true);
		await signedOut.close();

		await expect
			.poll(() => countersOf(listing.id))
			.toEqual({ view_count: 2, phone_view_count: 2, views: 2, phone_views: 2 });
		expect((await updatedAt()).rows).toEqual(updatedBefore);
		expect(html).toContain(listing.short_id);
		expect(html).not.toContain("phone_view");
	});

	test.describe("numbers of a seller", () => {
		let seller: { id: string; email: string };
		let context: BrowserContext;
		let main: { id: string; short_id: string };
		let empty: { id: string; short_id: string };

		test.beforeAll(async ({ browser }) => {
			context = await newVisitor(browser);
			seller = await createSeller(context.request);
			main = await addListing(seller.id, { view_count: 100, phone_view_count: 50 });
			empty = await addListing(seller.id, { status: "paused" });
			await addDay(main.id, 0, 1, 0);
			await addDay(main.id, 6, 2, 3);
			await addDay(main.id, 7, 4, 5);
			await addDay(main.id, 29, 8, 7);
			await addDay(main.id, 30, 16, 11);
			await addConversation(main.id, seller.id, 6);
			await addConversation(main.id, seller.id, 6, 1);
			await addConversation(main.id, seller.id, 29);
			await addConversation(main.id, seller.id, 29, 1);
			const sold = await addListing(seller.id, { status: "sold", view_count: 1000 });
			await addDay(sold.id, 1, 200, 0);
			await addConversation(sold.id, seller.id, 0);
			await addListing(seller.id, { status: "expired", phone_view_count: 400 });
		});

		test.afterAll(async () => {
			await context.close();
		});

		test("the seller sees them for each listing", async () => {
			const page = await context.newPage();
			const dashboard = new DashboardPage(page);
			await dashboard.goto();
			const numbers = (name: string) => dashboard.listingNumbers(main.short_id, name);
			await expect(numbers("Näytöt")).toHaveText(["3", "15", "100"]);
			await expect(numbers("Numeron katselut")).toHaveText(["3", "15", "50"]);
			await expect(numbers("Keskustelut")).toHaveText(["1", "3", "4"]);
			for (const name of ["Näytöt", "Numeron katselut", "Keskustelut"]) {
				await expect(dashboard.listingNumbers(empty.short_id, name)).toHaveText(["0", "0", "0"]);
			}
			await page.close();
		});

		test("the admin sees the sum over all listings of the business", async ({ adminPage }) => {
			const admin = new AdminUsersPage(adminPage);
			await admin.goto();
			await admin.search(seller.email);
			await admin.statisticsLink(seller.email).click();
			const stats = new BusinessStatsPage(adminPage);
			await expect(stats.heading).toContainText(BUSINESS_NAME);
			await expect(stats.row("Views").first()).toBeVisible();
			await expect(stats.row("Views")).toHaveText(["203", "215", "1,100"]);
			await expect(stats.row("Phone number views")).toHaveText(["3", "15", "450"]);
			await expect(stats.row("Conversations")).toHaveText(["2", "4", "5"]);
		});

		test("only an admin gets an answer from the admin statistics", async ({
			browser,
			adminPage,
		}) => {
			const requests = await collectServerFnRequests(adminPage, async () => {
				const stats = new AdminStatsPage(adminPage);
				await stats.goto();
				await stats.selectPeriod("30d");
				await stats.selectVisitorPeriod("30d");
				const admin = new AdminUsersPage(adminPage);
				await admin.goto();
				await admin.search(seller.email);
				await admin.statisticsLink(seller.email).click();
				await expect(new BusinessStatsPage(adminPage).heading).toContainText(BUSINESS_NAME);
			});
			const viewer = await browser.newContext({ storageState: VIEWER_AUTH_STATE_PATH });
			const signedOut = await browser.newContext();

			for (const field of ["totalUsers", "topSources", "phoneViews"]) {
				const answers = await Promise.all(
					requests.map(async (request) => ({
						request,
						body: await replay(adminPage.context(), request),
					})),
				);
				const matching = answers.filter(({ body }) => body.includes(field));
				expect(matching, `an admin request answers with ${field}`).not.toHaveLength(0);
				for (const { request } of matching) {
					expect.soft(await replay(viewer, request)).not.toContain(field);
					expect.soft(await replay(signedOut, request)).not.toContain(field);
				}
			}
			await viewer.close();
			await signedOut.close();
		});
	});

	test("the daily job deletes numbers that are older than 2 years", async ({ request }) => {
		const seller = await createSeller(request);
		const listing = await addListing(seller.id);
		const db = await getDb();
		const word = uniqueWord();
		for (const [table, columns, values] of [
			["site_daily_stat", "kind, value", sql`'source', ${word}`],
			["listing_daily_stat", "listing_id", sql`${listing.id}`],
		] as const) {
			await sql`
				insert into ${sql.table(table)} (${sql.raw(columns)}, day)
				values (${values}, (${today} - interval '2 years')::date),
					(${values}, (${today} - interval '2 years')::date - 1)
			`.execute(db);
		}

		const { purgeOldStatistics } = await import("../../src/lib/statistics.server");
		const deleted = await purgeOldStatistics();

		expect(deleted.siteRows).toBeGreaterThanOrEqual(1);
		expect(deleted.listingRows).toBeGreaterThanOrEqual(1);
		const left = await sql`
			select day = (${today} - interval '2 years')::date as "onLimit" from site_daily_stat where value = ${word}
			union all
			select day = (${today} - interval '2 years')::date from listing_daily_stat where listing_id = ${listing.id}
		`.execute(db);
		expect(left.rows).toEqual([{ onLimit: true }, { onLimit: true }]);
		await db.deleteFrom("site_daily_stat").where("value", "=", word).execute();
	});
});

async function collectServerFnRequests(page: Page, run: () => Promise<void>) {
	const requests: Request[] = [];
	const collect = (request: Request) => {
		if (request.method() === "GET" && request.url().includes("/_serverFn/")) {
			requests.push(request);
		}
	};
	page.on("request", collect);
	await run();
	page.off("request", collect);
	return requests;
}

/** Sends a request that the admin made once more, with the cookies of the given context. */
async function replay(context: BrowserContext, request: Request) {
	const { host: _, cookie: __, ...headers } = await request.allHeaders();
	const response = await context.request.get(request.url(), {
		headers: Object.fromEntries(Object.entries(headers).filter(([key]) => !key.startsWith(":"))),
		maxRedirects: 0,
		failOnStatusCode: false,
	});
	return response.text();
}
