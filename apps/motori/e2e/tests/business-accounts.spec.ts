import type { BrowserContext, Page, Request } from "@playwright/test";
import { expect, test } from "../fixtures";
import { ADMIN_AUTH_STATE_PATH, BASE_URL } from "../global-setup";
import {
	deleteUploads,
	deleteUser,
	getOwnedListings,
	getProfileRow,
	registerUser,
	TEST_IMAGE,
	uniqueEmail,
} from "../helpers";
import { AdminUsersPage } from "../pages/admin-users.page";
import { CompleteProfilePage } from "../pages/complete-profile.page";
import { DashboardPage } from "../pages/dashboard.page";
import { ListingDetailPage } from "../pages/listing-detail.page";
import { ListingFormPage } from "../pages/listing-form.page";
import { ListingsPage } from "../pages/listings.page";
import { LoginPage } from "../pages/login.page";
import { SellerPage } from "../pages/seller.page";

const BUSINESS = {
	name: "Esimerkkikauppa Oy",
	businessId: "1234567-1",
	city: "Tampere",
	website: "https://esimerkkikauppa.example/pyorat",
};

function serverFnRequest(page: Page): Promise<Request> {
	return page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/_serverFn/"));
}

// Sends a request that the admin made once more, with the cookies of the given context.
async function replay(context: BrowserContext, request: Request) {
	const { "content-length": _, host: __, cookie: ___, ...headers } = await request.allHeaders();
	await context.request.post(request.url(), {
		data: request.postDataBuffer() ?? undefined,
		headers: Object.fromEntries(Object.entries(headers).filter(([key]) => !key.startsWith(":"))),
		maxRedirects: 0,
		failOnStatusCode: false,
	});
}

function upload(context: BrowserContext, ownerId: string) {
	return context.request.post("/api/images/upload", {
		multipart: { file: TEST_IMAGE, ownerId },
		headers: { Origin: BASE_URL },
	});
}

test.describe("Business accounts", () => {
	test.describe.configure({ mode: "serial" });

	const email = uniqueEmail();
	const title = `E2E yrityskypärä ${Date.now()}`;
	let admin: BrowserContext;
	let seller: BrowserContext;
	let visitor: BrowserContext;
	let adminPage: Page;
	let users: AdminUsersPage;
	let sellerId: string;
	let shortId: string;
	let adminId: string;
	let saveRequest: Request;
	let createRequest: Request;

	test.beforeAll(async ({ browser }) => {
		admin = await browser.newContext({ storageState: ADMIN_AUTH_STATE_PATH });
		seller = await browser.newContext();
		visitor = await browser.newContext();
		sellerId = await registerUser(seller.request, email);
		adminPage = await admin.newPage();
		users = new AdminUsersPage(adminPage);
	});

	test.afterAll(async () => {
		await deleteUploads(sellerId);
		await deleteUser(email);
		await Promise.all([admin.close(), seller.close(), visitor.close()]);
	});

	test("an admin turns a user into a business account", async () => {
		await users.goto();
		await users.search(email);
		await users.openBusinessForm(email);
		await users.fillBusiness({ ...BUSINESS, businessId: "1234567-2" });
		await users.saveBusinessButton.click();
		await expect(users.businessId).toHaveAttribute("aria-invalid", "true");

		await users.fillBusiness(BUSINESS);
		const saved = serverFnRequest(adminPage);
		await users.saveBusinessButton.click();
		saveRequest = await saved;
		await expect(users.row(email)).toContainText(BUSINESS.name);

		expect(await getProfileRow(email)).toMatchObject({
			display_name: BUSINESS.name,
			account_type: "business",
			business_name: BUSINESS.name,
			business_id: BUSINESS.businessId,
			business_website: BUSINESS.website,
			city: BUSINESS.city,
			terms_accepted_at: null,
		});
	});

	test("the admin adds a listing with a photo for the business", async () => {
		await users.addListingLink(email).click();
		const form = new ListingFormPage(adminPage);
		await form.waitUntilReady();
		await expect(adminPage.getByRole("heading", { level: 1 })).toContainText(BUSINESS.name);
		await expect(form.nameInput).toHaveCount(0);

		await form.fillGear({
			title,
			type: "Kypärä",
			size: "M",
			condition: "Hyvä",
			price: 250,
			city: "Tampere",
			description: "E2E: ylläpitäjän lisäämä ilmoitus.",
		});
		const created = serverFnRequest(adminPage);
		await form.submitGear();
		createRequest = await created;

		const [listing] = await getOwnedListings(sellerId);
		shortId = listing.short_id;
		adminId = listing.admin_id ?? "";
		expect(adminId).not.toBe("");
		expect(adminPage.url()).toContain(shortId);
	});

	test("a signed-out buyer sees that the seller is a business", async () => {
		const page = await visitor.newPage();
		const listings = new ListingsPage(page);
		await listings.gotoGear({ q: title });
		const card = listings.cardById(shortId);
		await expect(card.getByText("Yritys", { exact: true })).toBeVisible();
		await expect(card.getByRole("img")).toHaveAttribute(
			"src",
			new RegExp(`/listings/${sellerId}/[^/]+$`),
		);

		await card.click();
		const detail = new ListingDetailPage(page);
		await expect(detail.title).toHaveText(title);
		for (const text of ["Yritys", BUSINESS.name, BUSINESS.businessId, BUSINESS.city]) {
			await expect(detail.sellerCard).toContainText(text);
		}
		await expect(detail.sellerWebsiteLink(BUSINESS.website)).toHaveAttribute(
			"rel",
			"noopener noreferrer nofollow",
		);

		await detail.sellerLink.click();
		const sellerPage = new SellerPage(page);
		await expect(sellerPage.name).toHaveText(BUSINESS.name);
		for (const text of ["Yritys", BUSINESS.businessId, BUSINESS.city]) {
			await expect(sellerPage.header).toContainText(text);
		}
		await expect(sellerPage.websiteLink(BUSINESS.website)).toBeVisible();

		for (const [path, content] of [
			// The search field repeats the title, so only the id proves that the listing is there.
			[`/varusteet?q=${encodeURIComponent(title)}`, shortId],
			[`/varusteet/${shortId}/x`, title],
			[`/profiili/${sellerId}`, title],
		]) {
			const html = await (await visitor.request.get(path)).text();
			expect(html).toContain(content);
			expect(html).not.toContain(adminId);
		}
	});

	test("the business edits the listing the admin added", async () => {
		const page = await seller.newPage();
		const dashboard = new DashboardPage(page);
		await dashboard.goto();
		await dashboard.openEdit(shortId);
		const form = new ListingFormPage(page);
		await form.titleInput.fill(`${title} muokattu`);
		await form.submitGear();
		await expect(new ListingDetailPage(page).title).toHaveText(`${title} muokattu`);
	});

	test("only an admin can upload a photo for a business", async () => {
		expect((await upload(visitor, sellerId)).status()).toBe(401);
		expect((await upload(seller, sellerId)).status()).toBe(403);
		expect((await upload(admin, adminId)).status()).toBe(403);
		const allowed = await upload(admin, sellerId);
		expect(allowed.status()).toBe(200);
		expect((await allowed.json()).url).toContain(`/listings/${sellerId}/`);
	});

	test("only an admin can add a listing for a business", async () => {
		await replay(visitor, createRequest);
		await replay(seller, createRequest);
		expect(await getOwnedListings(sellerId)).toHaveLength(1);
		// The same request works for the admin, so the two above were refused for who sent them.
		await replay(admin, createRequest);
		expect(await getOwnedListings(sellerId)).toHaveLength(2);
	});

	test("only an admin can turn a business account on or off", async () => {
		await users.goto();
		await users.search(email);
		const turnedOff = serverFnRequest(adminPage);
		await users.turnOffBusiness(email);
		const turnOffRequest = await turnedOff;
		await expect(users.addListingLink(email)).toHaveCount(0);
		const off = {
			account_type: "private",
			business_name: null,
			business_id: null,
			business_website: null,
		};
		expect(await getProfileRow(email)).toMatchObject(off);

		await replay(visitor, saveRequest);
		await replay(seller, saveRequest);
		expect(await getProfileRow(email)).toMatchObject(off);
		await replay(admin, createRequest);
		expect(await getOwnedListings(sellerId)).toHaveLength(2);
		expect((await upload(admin, sellerId)).status()).toBe(403);

		await replay(admin, saveRequest);
		await replay(visitor, turnOffRequest);
		await replay(seller, turnOffRequest);
		expect(await getProfileRow(email)).toMatchObject({ account_type: "business" });
		await replay(admin, turnOffRequest);
		expect(await getProfileRow(email)).toMatchObject(off);
	});
});

test("a user who signs in with a code accepts the terms after an admin made the business", async ({
	page,
	adminPage,
}) => {
	const email = uniqueEmail();
	const login = new LoginPage(page);
	const completeProfile = new CompleteProfilePage(page);

	try {
		await login.goto();
		await login.loginWithCode(email, "271828");
		await completeProfile.waitUntilReady();
		await page.context().clearCookies();

		const users = new AdminUsersPage(adminPage);
		await users.goto();
		await users.search(email);
		await users.openBusinessForm(email);
		await users.fillBusiness(BUSINESS);
		await users.saveBusinessButton.click();
		await expect(users.row(email)).toContainText(BUSINESS.name);

		await login.goto();
		await login.loginWithCode(email, "314159");
		await completeProfile.waitUntilReady();
		await expect(completeProfile.cityInput).toHaveValue(BUSINESS.city);
		await completeProfile.termsCheckbox.check();
		await completeProfile.submit();

		const profile = await getProfileRow(email);
		expect(profile).toMatchObject({ city: BUSINESS.city, account_type: "business" });
		expect(profile?.terms_accepted_at).not.toBeNull();
	} finally {
		await deleteUser(email);
	}
});
