import type { Locator, Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class ListingDetailPage {
	readonly page: Page;
	readonly root: Locator;
	readonly title: Locator;
	readonly back: Locator;
	readonly facts: Locator;
	readonly edit: Locator;
	readonly priceInfo: Locator;
	readonly locationInfo: Locator;
	readonly notFound: Locator;
	readonly saleContractLink: Locator;
	readonly messageSellerButton: Locator;
	readonly sellerCard: Locator;
	readonly sellerLink: Locator;

	constructor(page: Page) {
		this.page = page;
		this.root = page.getByTestId("listing-detail");
		this.title = page.getByTestId("listing-detail-title");
		this.facts = page.getByTestId("listing-facts");
		this.back = page.getByTestId("listing-detail-back");
		this.edit = page.getByTestId("listing-edit-link");
		this.priceInfo = page.getByTestId("price-info");
		this.locationInfo = page.getByTestId("location-info");
		this.notFound = page.getByTestId("listing-not-found");
		this.saleContractLink = page.getByRole("link", { name: "Tee kauppakirja", exact: true });
		this.messageSellerButton = page.getByRole("button", { name: /lähetä viesti/i });
		this.sellerCard = page.getByTestId("seller-card");
		this.sellerLink = page.getByTestId("seller-profile-link");
	}

	async waitUntilReady() {
		await this.root.waitFor();
		await waitForHydration(this.page);
	}

	async revealPhone(number: string) {
		await this.page.getByRole("button", { name: "Näytä puhelinnumero" }).click();
		await this.page.locator(`a[href="tel:${number}"]`).waitFor();
	}

	sellerWebsiteLink(website: string): Locator {
		return this.sellerCard.locator(`a[href="${website}"]`);
	}

	async goto(shortId: string, slug: string) {
		await this.page.goto(`/pyorat/myynti/${shortId}/${slug}`);
		await waitForHydration(this.page);
	}
}
