import type { Locator, Page } from "@playwright/test";

export class SellerPage {
	readonly page: Page;
	readonly header: Locator;
	readonly name: Locator;

	constructor(page: Page) {
		this.page = page;
		this.header = page.getByTestId("seller-header");
		this.name = this.header.getByRole("heading", { level: 1 });
	}

	websiteLink(website: string): Locator {
		return this.header.locator(`a[href="${website}"]`);
	}
}
