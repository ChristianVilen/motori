import type { Locator, Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class CompleteProfilePage {
	readonly page: Page;
	readonly cityInput: Locator;
	readonly termsCheckbox: Locator;
	readonly submitButton: Locator;

	constructor(page: Page) {
		this.page = page;
		this.cityInput = page.locator("#city");
		this.termsCheckbox = page.getByTestId("accept-terms");
		this.submitButton = page.getByRole("button", { name: "Valmis" });
	}

	async waitUntilReady() {
		await this.page.waitForURL("/taydenna-profiili");
		await waitForHydration(this.page);
	}

	async submit() {
		await this.submitButton.click();
		await this.page.waitForURL("/");
	}
}
