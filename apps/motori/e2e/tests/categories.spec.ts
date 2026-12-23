import { expect, test } from "@playwright/test";
import { registerUser, uniqueEmail } from "../helpers";
import { ListingsPage } from "../pages/listings.page";

test("sale browse page loads", async ({ page }) => {
	await page.goto("/pyorat/myynti");
	await expect(page.getByTestId("listings-result-count")).toBeVisible();
});

test("gear browse page loads", async ({ page }) => {
	await page.goto("/varusteet");
	await expect(page.getByTestId("listings-result-count")).toBeVisible();
});

test("parts browse page loads", async ({ page }) => {
	await page.goto("/varaosat");
	await expect(page.getByTestId("listings-result-count")).toBeVisible();
});

test("load more shows the next page of a browse feed", async ({ page, request }) => {
	const ownerId = await registerUser(request, uniqueEmail());
	const { db } = await import("../../src/lib/db/index");
	const token = `loadmore${Date.now().toString(36)}`;
	try {
		for (let i = 0; i < 13; i++) {
			const id = crypto.randomUUID();
			await db
				.insertInto("listing")
				.values({
					id,
					short_id: id.slice(0, 8),
					owner_id: ownerId,
					title: `E2E ${token} kypärä ${i}`,
					category: "gear",
					make_id: null,
					model_id: null,
					year: null,
					engine_cc: null,
					required_license: null,
					motorcycle_type: null,
					city: "Helsinki",
					region: "uusimaa",
					postal_code: null,
					description: "E2E load more fixture.",
					expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
					// Old dates keep these rows off the first page that parallel tests read.
					created_at: new Date(Date.UTC(2020, 0, 1, 0, i)),
					updated_at: new Date(),
				})
				.execute();
			await db
				.insertInto("listing_gear")
				.values({
					listing_id: id,
					gear_type: "helmet",
					size: "M",
					brand: null,
					condition: "good",
					price: 10000 + i,
				})
				.execute();
		}

		const listings = new ListingsPage(page);
		await listings.gotoGear({ q: token });
		await expect(listings.cards).toHaveCount(12);
		await listings.loadMore();

		await expect(listings.cards).toHaveCount(13);
		await expect(listings.loadMoreButton).toBeHidden();
		await expect(page).toHaveURL(/cursor=/);
	} finally {
		await db.deleteFrom("user").where("id", "=", ownerId).execute();
	}
});
