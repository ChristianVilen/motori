import type { Locator, Page } from "@playwright/test";
import { attachTestImage, waitForHydration } from "../helpers";

export class ListingFormPage {
	readonly page: Page;
	readonly titleInput: Locator;
	readonly makeTrigger: Locator;
	readonly modelTrigger: Locator;
	readonly yearInput: Locator;
	readonly motorcycleTypeSelect: Locator;
	readonly salePriceInput: Locator;
	readonly saleKmDrivenInput: Locator;
	readonly cityInput: Locator;
	readonly regionSelect: Locator;
	readonly descriptionInput: Locator;
	readonly submitButton: Locator;
	readonly gearTypeSelect: Locator;
	readonly gearSizeSelect: Locator;
	readonly conditionSelect: Locator;
	readonly gearPriceInput: Locator;

	constructor(page: Page) {
		this.page = page;
		this.titleInput = page.locator("#title");
		this.makeTrigger = page.locator("#make-trigger");
		this.modelTrigger = page.locator("#model-trigger");
		this.yearInput = page.locator("#year");
		this.motorcycleTypeSelect = page.locator("#motorcycle_type");
		this.salePriceInput = page.locator("#sale_price");
		this.saleKmDrivenInput = page.locator("#sale_km_driven");
		this.cityInput = page.locator("#city");
		this.regionSelect = page.locator("#region");
		this.descriptionInput = page.locator("#description");
		this.submitButton = page.getByTestId("listing-form-submit");
		this.gearTypeSelect = page.getByText("Valitse tyyppi", { exact: true });
		this.gearSizeSelect = page.getByText("Valitse koko", { exact: true });
		this.conditionSelect = page.getByText("Valitse kunto", { exact: true });
		this.gearPriceInput = page.locator("#gear_price");
	}

	async gotoCreate() {
		await this.page.goto("/ilmoitukset/uusi");
		await this.titleInput.waitFor();
		await waitForHydration(this.page);
	}

	async selectMake(name: string) {
		await this.makeTrigger.click();
		await this.page.getByPlaceholder("Hae...").fill(name);
		await this.page.getByRole("button", { name, exact: true }).first().click();
	}

	async selectModel(name: string) {
		await this.modelTrigger.click();
		await this.page.getByRole("button", { name, exact: true }).first().click();
	}

	async selectCondition(label: string) {
		await this.conditionSelect.click();
		await this.page.getByRole("option", { name: label, exact: true }).click();
	}

	async selectMotorcycleType(label: string) {
		await this.motorcycleTypeSelect.click();
		await this.page.getByRole("option", { name: label }).click();
	}

	async selectRegion(label: string) {
		await this.regionSelect.click();
		await this.page.getByRole("option", { name: label }).click();
	}

	async fill(data: {
		title: string;
		make: string;
		model: string;
		year: number;
		motorcycleType: string;
		condition: string;
		kmDriven: number;
		price: number;
		city: string;
		description: string;
	}) {
		await this.page.getByTestId("category-tile-sale").click();
		await this.titleInput.fill(data.title);
		await this.selectMake(data.make);
		await this.selectModel(data.model);
		await this.yearInput.fill(String(data.year));
		await this.selectMotorcycleType(data.motorcycleType);
		await this.selectCondition(data.condition);
		await this.saleKmDrivenInput.fill(String(data.kmDriven));
		await this.salePriceInput.fill(String(data.price));
		await this.fillLocationAndDescription(data);
		await attachTestImage(this.page);
	}

	async fillGear(data: {
		title: string;
		type: string;
		size: string;
		condition: string;
		price: number;
		city: string;
		description: string;
	}) {
		await this.page.getByTestId("category-tile-gear").click();
		await this.titleInput.fill(data.title);
		await this.gearTypeSelect.click();
		await this.page.getByRole("option", { name: data.type, exact: true }).click();
		await this.gearSizeSelect.click();
		await this.page.getByRole("option", { name: data.size, exact: true }).click();
		await this.selectCondition(data.condition);
		await this.gearPriceInput.fill(String(data.price));
		await this.fillLocationAndDescription(data);
		await attachTestImage(this.page);
	}

	private async fillLocationAndDescription(data: { city: string; description: string }) {
		await this.cityInput.fill(data.city);
		await this.descriptionInput.fill(data.description);
	}

	async submitGear() {
		await this.submitButton.click();
		await this.page.waitForURL(/\/varusteet\/[^/]+\/[^/]+$/, { timeout: 15000 });
		await waitForHydration(this.page);
	}
}
