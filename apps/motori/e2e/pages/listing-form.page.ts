import type { Locator, Page } from "@playwright/test";
import { attachTestImage, waitForHydration } from "../helpers";

interface SaleDetails {
	make: string;
	model: string;
	year: number;
	kmDriven: number;
	price: number;
	city: string;
}

export class ListingFormPage {
	readonly page: Page;
	readonly form: Locator;
	readonly imageInput: Locator;
	readonly imagePreviews: Locator;
	readonly titleInput: Locator;
	readonly makeTrigger: Locator;
	readonly modelTrigger: Locator;
	readonly yearInput: Locator;
	readonly motorcycleTypeSelect: Locator;
	readonly salePriceInput: Locator;
	readonly saleKmDrivenInput: Locator;
	readonly cityInput: Locator;
	readonly descriptionInput: Locator;
	readonly submitButton: Locator;
	readonly gearTypeSelect: Locator;
	readonly gearSizeSelect: Locator;
	readonly conditionSelect: Locator;
	readonly gearPriceInput: Locator;
	readonly moreDetails: Locator;
	readonly clearDraftButton: Locator;
	readonly nameInput: Locator;
	readonly emailInput: Locator;
	readonly termsCheckbox: Locator;
	readonly codeInput: Locator;
	readonly codeError: Locator;

	constructor(page: Page) {
		this.page = page;
		this.form = page.getByTestId("listing-form");
		this.imageInput = page.getByTestId("listing-image-input");
		this.imagePreviews = page.getByTestId("listing-image-preview");
		this.titleInput = page.locator("#title");
		this.makeTrigger = page.locator("#make-trigger");
		this.modelTrigger = page.locator("#model-trigger");
		this.yearInput = page.locator("#year");
		this.motorcycleTypeSelect = page.locator("#motorcycle_type");
		this.salePriceInput = page.locator("#sale_price");
		this.saleKmDrivenInput = page.locator("#sale_km_driven");
		this.cityInput = page.locator("#city");
		this.descriptionInput = page.locator("#description");
		this.submitButton = page.getByTestId("listing-form-submit");
		this.gearTypeSelect = page.getByText("Valitse tyyppi", { exact: true });
		this.gearSizeSelect = page.getByText("Valitse koko", { exact: true });
		this.conditionSelect = page.getByText("Valitse kunto", { exact: true });
		this.gearPriceInput = page.locator("#gear_price");
		this.moreDetails = page.getByTestId("listing-form-more");
		this.clearDraftButton = page.getByTestId("listing-draft-clear");
		this.nameInput = page.locator("#account-name");
		this.emailInput = page.locator("#account-email");
		this.termsCheckbox = page.getByTestId("accept-terms");
		this.codeInput = page.locator("#email-code");
		this.codeError = page.locator("#email-code-error");
	}

	async gotoCreate() {
		await this.page.goto("/ilmoitukset/uusi");
		await this.waitUntilReady();
	}

	async reload() {
		await this.page.reload();
		await this.waitUntilReady();
	}

	private async waitUntilReady() {
		await waitForHydration(this.page);
		await this.form.waitFor();
	}

	async openMoreDetails() {
		if (!(await this.moreDetails.evaluate((el) => (el as HTMLDetailsElement).open))) {
			await this.moreDetails.locator("summary").click();
		}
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

	async fillRequiredSaleDetails(data: SaleDetails) {
		await this.selectMake(data.make);
		await this.selectModel(data.model);
		await this.yearInput.fill(String(data.year));
		await this.saleKmDrivenInput.fill(String(data.kmDriven));
		await this.salePriceInput.fill(String(data.price));
		await this.cityInput.fill(data.city);
	}

	async fillAccount(data: { name: string; email: string }) {
		await this.nameInput.fill(data.name);
		await this.emailInput.fill(data.email);
		await this.termsCheckbox.check();
	}

	async submitCode(code: string) {
		await this.codeInput.fill(code);
		await this.submitButton.click();
	}

	async fill(
		data: SaleDetails & {
			title: string;
			motorcycleType: string;
			condition: string;
			description: string;
		},
	) {
		await this.page.getByTestId("category-tile-sale").click();
		await attachTestImage(this.page);
		await this.fillRequiredSaleDetails(data);
		await this.openMoreDetails();
		await this.selectMotorcycleType(data.motorcycleType);
		await this.selectCondition(data.condition);
		await this.titleInput.fill(data.title);
		await this.descriptionInput.fill(data.description);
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
		await attachTestImage(this.page);
		await this.titleInput.fill(data.title);
		await this.gearTypeSelect.click();
		await this.page.getByRole("option", { name: data.type, exact: true }).click();
		await this.gearPriceInput.fill(String(data.price));
		await this.cityInput.fill(data.city);
		await this.openMoreDetails();
		await this.gearSizeSelect.click();
		await this.page.getByRole("option", { name: data.size, exact: true }).click();
		await this.selectCondition(data.condition);
		await this.descriptionInput.fill(data.description);
	}

	async submitSale() {
		await this.submitButton.click();
		await this.page.waitForURL((url) => /\/pyorat\/myynti\/[^/]+\/[^/]+$/.test(url.pathname), {
			timeout: 15000,
		});
		await waitForHydration(this.page);
	}

	async submitGear() {
		await this.submitButton.click();
		await this.page.waitForURL(/\/varusteet\/[^/]+\/[^/]+$/, { timeout: 15000 });
		await waitForHydration(this.page);
	}
}
