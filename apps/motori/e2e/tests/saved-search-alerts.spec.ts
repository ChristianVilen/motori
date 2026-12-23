import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { json } from "node:stream/consumers";
import { sql } from "kysely";
import { expect, test } from "../fixtures";
import { deleteUser, registerUser, uniqueEmail } from "../helpers";
import { SavedSearchesPage } from "../pages/saved-searches.page";
import { UnsubscribePage } from "../pages/unsubscribe.page";

interface SentEmail {
	to: string;
	subject: string;
	html: string;
	text: string;
	headers: Record<string, string>;
}

const sent: SentEmail[] = [];
const failFor = new Set<string>();
const users: string[] = [];
let resend: Server;

const getDb = async () => (await import("../../src/lib/db/index")).db;

// The job runs in this process against the real database. A local server takes the place of
// Resend, so the tests can read the emails and make a send fail.
async function runJob() {
	const { sendSavedSearchAlerts } = await import("../../src/lib/saved-search-alerts.server");
	await sendSavedSearchAlerts();
}

const emailsTo = (email: string) => sent.filter((message) => message.to === email);

const uniqueWord = () =>
	`alert${Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => String.fromCharCode(97 + (b % 26))).join("")}`;

async function createUser(request: Parameters<typeof registerUser>[0]) {
	const email = uniqueEmail();
	users.push(email);
	return { email, id: await registerUser(request, email) };
}

async function addListing(
	ownerId: string,
	title: string,
	{ minutesOld = 60, status = "active" as "active" | "paused", expired = false } = {},
) {
	const db = await getDb();
	const { generateShortId } = await import("../../src/lib/slug");
	const id = crypto.randomUUID();
	await db
		.insertInto("listing")
		.values({
			id,
			short_id: generateShortId(),
			owner_id: ownerId,
			category: "gear",
			title,
			city: "Helsinki",
			region: "uusimaa",
			description: "",
			status,
			expires_at: new Date(Date.now() + (expired ? -1 : 90) * 86_400_000),
			// The database's clock, because the job compares with it.
			created_at: sql<Date>`now() - make_interval(mins => ${minutesOld})`,
		})
		.execute();
	await db
		.insertInto("listing_gear")
		.values({ listing_id: id, gear_type: "helmet", price: 12000 })
		.execute();
}

/** A search that was last handled one day ago. */
async function addSearch(userId: string, category: "all" | "gear", params: object) {
	const db = await getDb();
	await db
		.insertInto("saved_search")
		.values({
			id: crypto.randomUUID(),
			user_id: userId,
			category,
			params,
			alerted_at: new Date(Date.now() - 86_400_000),
		})
		.execute();
}

async function searchesOf(userId: string) {
	const db = await getDb();
	return db
		.selectFrom("saved_search")
		.select(["alerts_enabled", "alerted_at"])
		.where("user_id", "=", userId)
		.execute();
}

async function letOneDayPass(userId: string) {
	const db = await getDb();
	await db
		.updateTable("saved_search_alert_send")
		.set({ last_sent_at: sql<Date>`last_sent_at - interval '1 day'` })
		.where("user_id", "=", userId)
		.execute();
}

// The job handles every user in the database, so these tests must not run at the same time.
test.describe("Email alerts for saved searches", () => {
	test.describe.configure({ mode: "default" });

	test.beforeAll(async () => {
		resend = createServer(async (req, res) => {
			if (req.method !== "POST" || req.url !== "/emails") {
				res.writeHead(404).end();
				return;
			}
			const email = (await json(req)) as SentEmail;
			if (failFor.has(email.to)) {
				res.writeHead(500).end(JSON.stringify({ message: "down", name: "error" }));
				return;
			}
			sent.push(email);
			res.end(JSON.stringify({ id: "test" }));
		});
		await new Promise<void>((resolve) => resend.listen(0, "127.0.0.1", resolve));
		process.env.RESEND_BASE_URL = `http://127.0.0.1:${(resend.address() as AddressInfo).port}`;
		process.env.RESEND_API_KEY = "e2e";
	});

	test.afterAll(async () => {
		resend.close();
		for (const email of users) {
			await deleteUser(email);
		}
	});

	test("sends the new matching listings of others in one email a day", async ({ request }) => {
		const buyer = await createUser(request);
		const seller = await createUser(request);
		const word = uniqueWord();
		await addSearch(buyer.id, "gear", { q: word });
		await addSearch(buyer.id, "all", { q: word, city: "Helsinki" });
		await addSearch(buyer.id, "gear", { price_min: "broken" });

		await addListing(seller.id, `${word} uusi`);
		await addListing(seller.id, `${word} vanha`, { minutesOld: 2 * 24 * 60 });
		await addListing(seller.id, `${word} tauolla`, { status: "paused" });
		await addListing(seller.id, `${word} vanhentunut`, { expired: true });
		await addListing(buyer.id, `${word} oma`);
		await addListing(seller.id, `${uniqueWord()} muu`);

		await Promise.all([runJob(), runJob()]);

		const [first, ...others] = emailsTo(buyer.email);
		expect(others).toEqual([]);
		expect(first.subject).toContain("1 uusi ilmoitus");
		const listed = first.text.split("\n").filter((line) => line.startsWith("- "));
		expect(listed).toEqual([expect.stringContaining(`${word} uusi`)]);

		await addListing(seller.id, `${word} seuraava`, { minutesOld: 0 });
		await runJob();
		expect(emailsTo(buyer.email)).toHaveLength(1);

		await letOneDayPass(buyer.id);
		await runJob();
		const second = emailsTo(buyer.email)[1];
		expect(second.text).toContain(`${word} seuraava`);
		expect(second.text).not.toContain(`${word} uusi`);
	});

	test("shows five listings, escapes them and links to the rest", async ({ request, page }) => {
		const buyer = await createUser(request);
		const seller = await createUser(request);
		const word = uniqueWord();
		await addSearch(buyer.id, "gear", { q: word, gear_type: "helmet" });
		for (let n = 1; n <= 6; n++) {
			await addListing(seller.id, `${word} <b>$& nro ${n}</b>`, { minutesOld: n });
		}

		await runJob();

		const [email] = emailsTo(buyer.email);
		expect(email.subject).toContain("6 uutta ilmoitusta");
		await page.setContent(email.html);
		const titles = page.getByRole("link", { name: /nro \d/ });
		await expect(titles).toHaveText([1, 2, 3, 4, 5].map((n) => `${word} <b>$& nro ${n}</b>`));

		const all = await page.getByRole("link", { name: "Näytä kaikki" }).getAttribute("href");
		const url = new URL(all ?? "");
		expect(url.pathname).toBe("/varusteet");
		expect(Object.fromEntries(url.searchParams)).toEqual({
			q: word,
			gear_type: "helmet",
			sort: "newest",
		});
	});

	test("sends the same listings the next day when a send fails", async ({ request }) => {
		const buyer = await createUser(request);
		const seller = await createUser(request);
		const word = uniqueWord();
		await addSearch(buyer.id, "gear", { q: word });
		await addListing(seller.id, `${word} kypärä`);

		failFor.add(buyer.email);
		await runJob();
		expect(emailsTo(buyer.email)).toEqual([]);

		failFor.delete(buyer.email);
		await letOneDayPass(buyer.id);
		await runJob();
		expect(emailsTo(buyer.email)).toHaveLength(1);
		expect(emailsTo(buyer.email)[0].text).toContain(`${word} kypärä`);
	});

	test("sends nothing to a banned user or without new listings", async ({ request }) => {
		const banned = await createUser(request);
		const buyer = await createUser(request);
		const seller = await createUser(request);
		const word = uniqueWord();
		await addSearch(banned.id, "gear", { q: word });
		await addSearch(buyer.id, "gear", { q: word, city: "Tampere" });
		await addListing(seller.id, `${word} kypärä`);
		const db = await getDb();
		await db.updateTable("user").set({ banned: true }).where("id", "=", banned.id).execute();

		await runJob();

		expect([...emailsTo(banned.email), ...emailsTo(buyer.email)]).toEqual([]);
	});

	test("the switch stops the emails, and turning it on skips old listings", async ({
		page,
		request,
	}) => {
		const buyer = await createUser(page.request);
		const word = uniqueWord();
		await addSearch(buyer.id, "gear", { q: word });
		const searches = new SavedSearchesPage(page);
		await searches.goto();
		await expect(searches.alertsSwitch).toBeChecked();
		await searches.alertsSwitch.click();
		await expect(searches.alertsSwitch).not.toBeChecked();

		const seller = await createUser(request);
		await addListing(seller.id, `${word} pois päältä`);
		await runJob();
		expect(emailsTo(buyer.email)).toEqual([]);

		await searches.alertsSwitch.click();
		await expect(searches.alertsSwitch).toBeChecked();
		await runJob();
		expect(emailsTo(buyer.email)).toEqual([]);

		await addListing(seller.id, `${word} päällä`, { minutesOld: 0 });
		await runJob();
		expect(emailsTo(buyer.email)).toHaveLength(1);
		expect(emailsTo(buyer.email)[0].text).not.toContain("pois päältä");
	});

	test.describe("unsubscribe link", () => {
		const path = (url: string | undefined) => {
			const { pathname, search } = new URL(url ?? "");
			return pathname + search;
		};

		async function receiveEmail(request: Parameters<typeof registerUser>[0]) {
			const buyer = await createUser(request);
			const seller = await createUser(request);
			const word = uniqueWord();
			await addSearch(buyer.id, "gear", { q: word });
			await addSearch(buyer.id, "all", { q: word });
			await addListing(seller.id, `${word} kypärä`);
			await runJob();
			const [email] = emailsTo(buyer.email);
			const alertsOn = async () => (await searchesOf(buyer.id)).map((row) => row.alerts_enabled);
			return {
				alertsOn,
				pagePath: path(email.html.match(/href="([^"]*\/lopeta-sahkopostit[^"]*)"/)?.[1]),
				postPath: path(email.headers["List-Unsubscribe"].match(/^<(.+)>$/)?.[1]),
				headers: email.headers,
			};
		}

		test("opening it turns off all alerts, but only in a browser", async ({ request, browser }) => {
			const { pagePath, alertsOn } = await receiveEmail(request);

			expect((await request.get(pagePath)).status()).toBe(200);
			expect(await alertsOn()).toEqual([true, true]);

			const page = await browser.newPage();
			const unsubscribe = new UnsubscribePage(page);
			await page.goto(pagePath);
			await expect(unsubscribe.done).toBeVisible();
			await expect(unsubscribe.savedSearchesLink).toHaveAttribute("href", "/omat/haut");
			expect(await alertsOn()).toEqual([false, false]);
			await page.close();
		});

		test("the button works without JavaScript", async ({ request, browser }) => {
			const { pagePath, alertsOn } = await receiveEmail(request);
			const page = await browser.newPage({ javaScriptEnabled: false });
			const unsubscribe = new UnsubscribePage(page);
			await page.goto(pagePath);
			await unsubscribe.submitButton.click();
			await expect(unsubscribe.done).toBeVisible();
			expect(await alertsOn()).toEqual([false, false]);
			await page.close();
		});

		test("a mail provider can post to it, and a wrong token changes nothing", async ({
			request,
			browser,
			playwright,
			baseURL,
		}) => {
			const { postPath, headers, alertsOn } = await receiveEmail(request);
			expect(headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
			const provider = await playwright.request.newContext({ baseURL });
			const form = { "List-Unsubscribe": "One-Click" };

			const wrong = `${postPath.slice(0, -2)}${postPath.endsWith("AA") ? "BB" : "AA"}`;
			expect((await provider.post(wrong, { form })).status()).toBe(400);
			const page = await browser.newPage();
			await page.goto(`/lopeta-sahkopostit?${wrong.split("?")[1]}`);
			await expect(new UnsubscribePage(page).invalid).toBeVisible();
			await page.close();
			expect(await alertsOn()).toEqual([true, true]);

			expect((await provider.post(postPath, { form, maxRedirects: 0 })).status()).toBe(200);
			expect(await alertsOn()).toEqual([false, false]);
			await provider.dispose();
		});
	});
});
