import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { BASE_URL } from "./base-url";

// Load DATABASE_URL etc. so seeding in this setup process can talk to Postgres.
try {
	process.loadEnvFile(".env");
} catch {
	// .env may not exist in CI — rely on real env vars instead.
}

export { BASE_URL } from "./base-url";
export const TEST_EMAIL = "e2e-user@test.example.com";
export const TEST_PASSWORD = "E2eTestPass123!";
export const AUTH_STATE_PATH = "e2e/.auth/user.json";

// Second user that is NOT the seeded listing owner — used for non-owner view tests.
export const VIEWER_EMAIL = "e2e-viewer@test.example.com";
export const VIEWER_AUTH_STATE_PATH = "e2e/.auth/viewer.json";

// Third user — verified, used for listing lifecycle tests (create/edit/delete).
export const LIFECYCLE_EMAIL = "e2e-lifecycle@test.example.com";
export const LIFECYCLE_AUTH_STATE_PATH = "e2e/.auth/lifecycle.json";

// Admin user — role set to 'admin' directly in the DB (role is read fresh per request,
// so the saved session state stays valid).
export const ADMIN_EMAIL = "e2e-admin@test.example.com";
export const ADMIN_AUTH_STATE_PATH = "e2e/.auth/admin.json";

// Ban/unban target — recreated fresh each run (deleted first) so a leftover ban from a
// crashed run can't poison the next one. Never signed in during setup; no auth state.
export const BANNED_EMAIL = "e2e-banned@test.example.com";

// Two dedicated listings for the admin bulk-status tests, found via this unique search term
// so mutations never touch rows other specs depend on.
export const ADMIN_LISTING_SEARCH = "E2E Admin Target";
export const ADMIN_LISTING_ALPHA_UUID = "22222222-2222-4222-8222-222222222222";
export const ADMIN_LISTING_ALPHA_TITLE = "E2E Admin Target Alpha CB300R";
export const ADMIN_LISTING_BETA_UUID = "33333333-3333-4333-8333-333333333333";
export const ADMIN_LISTING_BETA_TITLE = "E2E Admin Target Beta CB650R";

// Deterministic IDs for the e2e seed listing
// UUID must be valid RFC 4122 (version nibble=4, variant nibble=8/9/a/b) so Zod v4 accepts it.
export const SEEDED_LISTING_UUID = "11111111-1111-4111-8111-111111111111"; // stable DB id
export const SEEDED_LISTING_ID = "e2eseed1"; // short_id — used in URLs and data-listing-id
export const SEEDED_LISTING_SLUG = "honda-e2e-helsinki"; // make slug + city
export const SEEDED_LISTING_TITLE = "E2E Seed Honda CB500F 2022";
export const CONTRACT_LISTING_ID = "e2esale1";
export const CONTRACT_LISTING_UUID = "44444444-4444-4444-8444-444444444444";
export const CONTRACT_LISTING_SLUG = "honda-e2e-cb500f-helsinki";
export const CONTRACT_LISTING_TITLE = "E2E Contract Honda CB500F";
export const GEAR_LISTING_ID = "e2egear1";
export const GEAR_LISTING_UUID = "55555555-5555-4555-8555-555555555555";

export default async function globalSetup() {
	if (!process.env.DATABASE_URL) {
		throw new Error(
			"Global setup: DATABASE_URL is not set. Ensure .env is present or the env var is exported.",
		);
	}

	fs.mkdirSync(path.dirname(AUTH_STATE_PATH), { recursive: true });

	await deleteUserByEmail(BANNED_EMAIL);

	const browser = await chromium.launch();

	await registerAndSaveState(browser, "E2E Test User", TEST_EMAIL, AUTH_STATE_PATH);
	await registerAndSaveState(browser, "E2E Viewer", VIEWER_EMAIL, VIEWER_AUTH_STATE_PATH);
	await registerAndSaveState(browser, "E2E Lifecycle", LIFECYCLE_EMAIL, LIFECYCLE_AUTH_STATE_PATH);
	await registerAndSaveState(browser, "E2E Admin", ADMIN_EMAIL, ADMIN_AUTH_STATE_PATH);
	await registerAndSaveState(browser, "E2E Banned", BANNED_EMAIL);

	await browser.close();

	const userId = await resolveTestUserId(TEST_EMAIL);
	const viewerId = await resolveTestUserId(VIEWER_EMAIL);
	const lifecycleId = await resolveTestUserId(LIFECYCLE_EMAIL);
	const adminId = await resolveTestUserId(ADMIN_EMAIL);
	const bannedId = await resolveTestUserId(BANNED_EMAIL);
	await verifyEmail(userId);
	await verifyEmail(viewerId);
	await verifyEmail(lifecycleId);
	await verifyEmail(adminId);
	await verifyEmail(bannedId);
	await seedProfile(userId, "E2E Test User");
	await seedProfile(viewerId, "E2E Viewer");
	await seedProfile(lifecycleId, "E2E Lifecycle");
	await seedProfile(adminId, "E2E Admin");
	await seedProfile(bannedId, "E2E Banned");
	await setAdminRole(adminId);
	const makeId = await seedListings(userId);
	await seedAdminListings(userId, makeId);
	await seedContractListing(userId, makeId);
	await seedGearListing(userId);
}

async function seedGearListing(ownerId: string) {
	const { db } = await import("../src/lib/db/index");
	await db.deleteFrom("listing").where("id", "=", GEAR_LISTING_UUID).execute();
	await db
		.insertInto("listing")
		.values({
			id: GEAR_LISTING_UUID,
			short_id: GEAR_LISTING_ID,
			owner_id: ownerId,
			title: "E2E Seed Shoei NXR2",
			category: "gear",
			city: "Helsinki",
			region: "uusimaa",
			postal_code: null,
			description: "Dedicated gear fixture.",
			expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
		})
		.execute();
	await db
		.insertInto("listing_gear")
		.values({
			listing_id: GEAR_LISTING_UUID,
			gear_type: "helmet",
			condition: "good",
			price: 22000,
		})
		.execute();
}

async function seedContractListing(ownerId: string, makeId: string) {
	const { db } = await import("../src/lib/db/index");
	const model = await db
		.insertInto("motorcycle_model")
		.values({ id: crypto.randomUUID(), make_id: makeId, name: "CB500F" })
		.returning("id")
		.executeTakeFirstOrThrow();
	await db
		.insertInto("listing")
		.values({
			id: CONTRACT_LISTING_UUID,
			short_id: CONTRACT_LISTING_ID,
			owner_id: ownerId,
			title: CONTRACT_LISTING_TITLE,
			category: "sale",
			make_id: makeId,
			model_id: model.id,
			year: 2022,
			engine_cc: 471,
			required_license: "A2",
			motorcycle_type: "naked",
			city: "Helsinki",
			region: "uusimaa",
			postal_code: null,
			description: "Dedicated bill-of-sale fixture.",
			expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
		})
		.execute();
	await db
		.insertInto("listing_sale")
		.values({
			listing_id: CONTRACT_LISTING_UUID,
			price: 450050,
			condition: "good",
			km_driven: 12345,
			color: "Punainen",
			owner_count: 1,
			power_kw: 35,
		})
		.execute();
}

async function registerAndSaveState(
	browser: import("@playwright/test").Browser,
	name: string,
	email: string,
	statePath?: string,
) {
	const headers = { Origin: BASE_URL };
	const ctx = await browser.newContext();
	const signUpRes = await ctx.request.post(`${BASE_URL}/api/auth/sign-up/email`, {
		data: { name, email, password: TEST_PASSWORD },
		headers,
		failOnStatusCode: false,
	});
	if (!signUpRes.ok()) {
		const body = await signUpRes.text();
		const isAlreadyExists =
			signUpRes.status() === 422 ||
			body.includes("USER_ALREADY_EXISTS") ||
			body.includes("already exists");
		if (!isAlreadyExists) {
			throw new Error(
				`Global setup: sign-up ${email} failed (${signUpRes.status()}): ${body.slice(0, 200)}`,
			);
		}
	}
	if (statePath) {
		const signInRes = await ctx.request.post(`${BASE_URL}/api/auth/sign-in/email`, {
			data: { email, password: TEST_PASSWORD },
			headers,
			failOnStatusCode: false,
		});
		if (!signInRes.ok()) {
			const body = await signInRes.text();
			throw new Error(
				`Global setup: sign-in ${email} failed (${signInRes.status()}). Body: ${body.slice(0, 200)}`,
			);
		}
		await ctx.storageState({ path: statePath });
	}
	await ctx.close();
}

async function deleteUserByEmail(email: string) {
	const { db } = await import("../src/lib/db/index");
	await db.deleteFrom("user").where("email", "=", email).execute();
}

async function setAdminRole(userId: string) {
	const { db } = await import("../src/lib/db/index");
	await db
		.updateTable("user")
		.set({ role: "admin", updatedAt: new Date() })
		.where("id", "=", userId)
		.execute();
}

async function resolveTestUserId(email: string): Promise<string> {
	const { db } = await import("../src/lib/db/index");
	const user = await db
		.selectFrom("user")
		.select("id")
		.where("email", "=", email)
		.executeTakeFirst();
	if (!user) {
		throw new Error(`Global setup: user ${email} not found after sign-up`);
	}
	return user.id;
}

async function verifyEmail(userId: string) {
	const { db } = await import("../src/lib/db/index");
	await db
		.updateTable("user")
		.set({ emailVerified: true, updatedAt: new Date() })
		.where("id", "=", userId)
		.execute();
}

async function seedProfile(userId: string, displayName: string) {
	const { db } = await import("../src/lib/db/index");
	await db
		.insertInto("profile")
		.values({
			user_id: userId,
			display_name: displayName,
			language: "fi",
		})
		.onConflict((oc) => oc.column("user_id").doUpdateSet({ display_name: displayName }))
		.execute();
}

// Returns the e2e make id so seedAdminListings can attach its rows to the same make.
async function seedListings(ownerId: string) {
	const { db } = await import("../src/lib/db/index");

	// Idempotent: delete any prior seed rows first so tests always see a known state.
	await db.deleteFrom("listing").where("id", "=", SEEDED_LISTING_UUID).execute();

	// Clean up e2e make from previous run, then re-insert.
	// listing.make_id has no ON DELETE CASCADE, so clean up dependent listings first.
	const priorMake = await db
		.selectFrom("motorcycle_make")
		.select("id")
		.where("slug", "=", "honda-e2e")
		.executeTakeFirst();
	if (priorMake) {
		await db.deleteFrom("listing").where("make_id", "=", priorMake.id).execute();
		await db.deleteFrom("motorcycle_make").where("id", "=", priorMake.id).execute();
	}
	const e2eMake = await db
		.insertInto("motorcycle_make")
		.values({ id: crypto.randomUUID(), name: "Honda", slug: "honda-e2e" })
		.returningAll()
		.executeTakeFirstOrThrow();

	await db
		.insertInto("listing")
		.values({
			id: SEEDED_LISTING_UUID,
			short_id: SEEDED_LISTING_ID,
			owner_id: ownerId,
			title: SEEDED_LISTING_TITLE,
			category: "sale",
			make_id: e2eMake.id,
			model_id: null,
			year: 2022,
			engine_cc: 471,
			required_license: "A2",
			motorcycle_type: "naked",
			city: "Helsinki",
			region: "uusimaa",
			postal_code: null,
			description:
				"E2E seed listing. Do not edit manually — global-setup recreates this row on every run.",
			expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
			created_at: new Date(),
			updated_at: new Date(),
		})
		.execute();

	await db
		.insertInto("listing_sale")
		.values({
			listing_id: SEEDED_LISTING_UUID,
			price: 550000,
			condition: "good",
			km_driven: 12000,
		})
		.execute();

	return e2eMake.id;
}

async function seedAdminListings(ownerId: string, makeId: string) {
	const { db } = await import("../src/lib/db/index");

	const targets = [
		{ id: ADMIN_LISTING_ALPHA_UUID, short_id: "e2eadm1", title: ADMIN_LISTING_ALPHA_TITLE },
		{ id: ADMIN_LISTING_BETA_UUID, short_id: "e2eadm2", title: ADMIN_LISTING_BETA_TITLE },
	];

	for (const target of targets) {
		await db.deleteFrom("listing").where("id", "=", target.id).execute();
		await db
			.insertInto("listing")
			.values({
				id: target.id,
				short_id: target.short_id,
				owner_id: ownerId,
				title: target.title,
				category: "sale",
				make_id: makeId,
				model_id: null,
				year: 2023,
				engine_cc: 286,
				required_license: "A2",
				motorcycle_type: "naked",
				city: "Espoo",
				region: "uusimaa",
				postal_code: null,
				description:
					"E2E admin seed listing. Do not edit manually — global-setup recreates this row on every run.",
				expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
				created_at: new Date(),
				updated_at: new Date(),
			})
			.execute();
		await db
			.insertInto("listing_sale")
			.values({
				listing_id: target.id,
				price: 450000,
				condition: "good",
				km_driven: 8000,
			})
			.execute();
	}
}
