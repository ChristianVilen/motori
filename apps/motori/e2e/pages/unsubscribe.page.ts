import type { Locator, Page } from "@playwright/test";

export class UnsubscribePage {
	readonly page: Page;
	readonly done: Locator;
	readonly invalid: Locator;
	readonly submitButton: Locator;
	readonly savedSearchesLink: Locator;

	constructor(page: Page) {
		this.page = page;
		this.done = page.getByRole("heading", { name: "Sähköpostit on lopetettu" });
		this.invalid = page.getByRole("heading", { name: "Linkki ei toimi" });
		this.submitButton = page.getByRole("button", { name: "Lopeta sähköpostit" });
		this.savedSearchesLink = page.getByRole("main").getByRole("link", { name: "Tallennetut haut" });
	}
}
