import type { Locator, Page } from "@playwright/test";

export class BusinessStatsPage {
	readonly heading: Locator;
	readonly numbers: Locator;

	constructor(page: Page) {
		this.heading = page.getByRole("heading", { level: 1 });
		this.numbers = page.getByTestId("listing-numbers");
	}

	/** The numbers for 7 days, 30 days and in total. */
	row(name: string): Locator {
		return this.numbers.getByRole("row", { name: new RegExp(`^${name}`) }).getByRole("cell");
	}
}
