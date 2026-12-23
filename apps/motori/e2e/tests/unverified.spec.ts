import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { BASE_URL, TEST_PASSWORD } from "../global-setup";
import { uniqueEmail, uniqueName, waitForHydration } from "../helpers";

import { HomePage } from "../pages/home.page";
import { ListingFormPage } from "../pages/listing-form.page";

test.describe("Unverified user flow", () => {
	test.describe.configure({ mode: "serial" });

	let page: Page;

	test.beforeAll(async ({ browser }) => {
		// Register via API — user stays unverified (emailVerified=false)
		const email = uniqueEmail();
		const ctx = await browser.newContext();
		const signUp = await ctx.request.post(`${BASE_URL}/api/auth/sign-up/email`, {
			data: { name: uniqueName(), email, password: TEST_PASSWORD },
			headers: { Origin: BASE_URL },
		});
		if (!signUp.ok()) {
			throw new Error(`Unverified setup: sign-up failed: ${await signUp.text()}`);
		}
		const signIn = await ctx.request.post(`${BASE_URL}/api/auth/sign-in/email`, {
			data: { email, password: TEST_PASSWORD },
			headers: { Origin: BASE_URL },
		});
		if (!signIn.ok()) {
			throw new Error(`Unverified setup: sign-in failed: ${await signIn.text()}`);
		}
		page = await ctx.newPage();
	});
	test.afterAll(async () => {
		await page.close();
	});

	test("nav and home links open the listing form for an unverified user", async () => {
		const home = new HomePage(page);
		for (const link of [home.navAddListing, home.addListingCta]) {
			await home.goto();
			await home.navUserMenu.waitFor();
			await link.click();
			await expect(page).toHaveURL(/\/ilmoitukset\/uusi$/);
		}
	});

	test("the listing form confirms the address of the account", async () => {
		const form = new ListingFormPage(page);
		await form.gotoCreate();
		await expect(form.nameInput).toBeVisible();
		await expect(form.emailInput).toBeHidden();
	});

	test("verification banner shows check-spam prompt then resend button", async () => {
		const home = new HomePage(page);
		await home.goto();
		await home.navUserMenu.waitFor();
		const banner = page.locator("text=Vahvista sähköpostiosoitteesi");
		await expect(banner).toBeVisible();
		const resendButton = page.locator("text=Lähetä uudelleen");
		await expect(resendButton).not.toBeVisible();
		const checkSpam = page.locator("text=Tarkista roskaposti");
		await expect(checkSpam).toBeVisible();
		await checkSpam.click();
		await expect(resendButton).toBeVisible();
	});

	test("unverified user can still browse listings", async () => {
		await page.goto("/pyorat/myynti");
		await waitForHydration(page);
		await expect(page).toHaveURL(/\/pyorat\/myynti/);
	});
});
