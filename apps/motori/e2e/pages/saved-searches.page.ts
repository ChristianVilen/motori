import type { Locator, Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class SavedSearchesPage {
	readonly page: Page;
	readonly alertsSwitch: Locator;

	constructor(page: Page) {
		this.page = page;
		this.alertsSwitch = page.getByRole("switch");
	}

	async goto() {
		await this.page.goto("/omat/haut");
		await waitForHydration(this.page);
	}
}
