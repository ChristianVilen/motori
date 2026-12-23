import { createHash } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { BASE_URL, TEST_PASSWORD } from "./global-setup";
import { LoginPage } from "./pages/login.page";

export function uniqueEmail() {
	return `test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

export function uniqueName() {
	return `Test User ${Math.random().toString(36).slice(2)}`;
}

// React hydration marker set by the root component. Without this, clicks/submits
// before hydration fall through to the native browser handler, bypassing router navigation.
export async function waitForHydration(page: Page) {
	await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
}

// 1x1 PNG, verified decodable by sharp — the upload endpoint processes it for real.
// Kept as base64 so no binary fixture lives in the repo.
const TEST_PNG_BASE64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export const TEST_IMAGE = {
	name: "test-image.png",
	mimeType: "image/png",
	buffer: Buffer.from(TEST_PNG_BASE64, "base64"),
};

// Listings require at least one image since #175; create flows attach this.
export async function attachTestImage(page: Page) {
	await page.getByTestId("listing-image-input").setInputFiles(TEST_IMAGE);
	// The preview thumbnail renders via FileReader (async) — wait for it before submitting.
	await page.locator('img[src^="data:"]').first().waitFor();
}

// The app stores only the hash of a sign-in code, so the tests replace it with a known one.
export async function setSignInCode(email: string, code: string) {
	const { db } = await import("../src/lib/db/index");
	const hash = createHash("sha256").update(code).digest("base64url");
	const result = await db
		.updateTable("verification")
		.set({ value: `${hash}:0` })
		.where("identifier", "=", `sign-in-otp-${email}`)
		.executeTakeFirst();
	if (result.numUpdatedRows === 0n) {
		throw new Error(`No sign-in code was requested for ${email}`);
	}
}

/** Creates a confirmed user without a profile row, and signs the request's context in. */
export async function registerUser(request: APIRequestContext, email: string): Promise<string> {
	const response = await request.post("/api/auth/sign-up/email", {
		data: { name: uniqueName(), email, password: TEST_PASSWORD },
		headers: { Origin: BASE_URL },
	});
	if (!response.ok()) {
		throw new Error(`Sign-up failed (${response.status()}): ${await response.text()}`);
	}
	const { db } = await import("../src/lib/db/index");
	const user = await db
		.updateTable("user")
		.set({ emailVerified: true, updatedAt: new Date() })
		.where("email", "=", email)
		.returning("id")
		.executeTakeFirstOrThrow();
	return user.id;
}

export async function getProfileRow(email: string) {
	const { db } = await import("../src/lib/db/index");
	return db
		.selectFrom("profile")
		.innerJoin("user", "user.id", "profile.user_id")
		.selectAll("profile")
		.where("user.email", "=", email)
		.executeTakeFirst();
}

export async function getOwnedListings(userId: string) {
	const { db } = await import("../src/lib/db/index");
	return db
		.selectFrom("listing")
		.leftJoin("admin_added_listing", "admin_added_listing.listing_id", "listing.id")
		.select(["listing.short_id", "admin_added_listing.admin_id"])
		.where("listing.owner_id", "=", userId)
		.execute();
}

export async function deleteUploads(userId: string) {
	const { getImageStorage } = await import("@motori/server/image-storage");
	await getImageStorage().deleteByPrefix(`listings/${userId}/`);
}

export async function deleteUser(email: string) {
	const { db } = await import("../src/lib/db/index");
	await db.deleteFrom("user").where("email", "=", email).execute();
}

export async function loginAs(page: Page, email: string) {
	const login = new LoginPage(page);
	await login.goto();
	await login.login(email, TEST_PASSWORD);
	await page.waitForURL((url) => url.pathname !== "/kirjaudu");
	await waitForHydration(page);
}
