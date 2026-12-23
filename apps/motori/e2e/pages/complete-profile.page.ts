import type { Locator, Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class CompleteProfilePage {
	readonly page: Page;
	readonly nameInput: Locator;
	readonly cityInput: Locator;
	readonly termsCheckbox: Locator;
	readonly submitButton: Locator;

	constructor(page: Page) {
		this.page = page;
		this.nameInput = page.locator("#displayName");
		this.cityInput = page.locator("#city");
		this.termsCheckbox = page.getByTestId("accept-terms");
		this.submitButton = page.getByRole("button", { name: "Valmis" });
	}

	async waitUntilReady() {
		await this.page.waitForURL((url) => url.pathname === "/taydenna-profiili");
		await waitForHydration(this.page);
	}

	async submit(nextUrl = "/") {
		await this.submitButton.click();
		await this.page.waitForURL(nextUrl);
	}
}
