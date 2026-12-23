import type { Locator, Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class AdminUsersPage {
	readonly page: Page;
	readonly heading: Locator;
	readonly searchInput: Locator;
	readonly searchButton: Locator;
	readonly rows: Locator;
	readonly emptyState: Locator;
	readonly businessForm: Locator;
	readonly businessName: Locator;
	readonly businessId: Locator;
	readonly businessCity: Locator;
	readonly businessWebsite: Locator;
	readonly saveBusinessButton: Locator;
	readonly confirmButton: Locator;

	constructor(page: Page) {
		this.page = page;
		this.heading = page.getByRole("heading", { name: "Users", exact: true });
		this.searchInput = page.getByPlaceholder("Search by email…");
		this.searchButton = page.getByRole("button", { name: "Search", exact: true });
		this.rows = page.locator("tbody tr");
		this.emptyState = page.getByText("No users found.");
		this.businessForm = page.getByTestId("business-form");
		this.businessName = this.businessForm.getByLabel("Business name");
		this.businessId = this.businessForm.getByLabel("Y-tunnus");
		this.businessCity = this.businessForm.getByLabel("City");
		this.businessWebsite = this.businessForm.getByLabel("Website");
		this.saveBusinessButton = this.businessForm.getByRole("button", { name: "Save" });
		this.confirmButton = page.getByTestId("confirm-dialog-confirm");
	}

	async goto() {
		await this.page.goto("/admin/users");
		await waitForHydration(this.page);
	}

	async search(term: string) {
		await this.searchInput.fill(term);
		await this.searchButton.click();
		await this.page.waitForURL((url) => url.searchParams.get("search") === term);
	}

	row(email: string): Locator {
		return this.rows.filter({ hasText: email });
	}

	rowStatus(email: string): Locator {
		return this.row(email).locator("td").nth(3);
	}

	banButton(email: string): Locator {
		return this.row(email).getByRole("button", { name: "Ban", exact: true });
	}

	unbanButton(email: string): Locator {
		return this.row(email).getByRole("button", { name: "Unban", exact: true });
	}

	async ban(email: string) {
		await this.banButton(email).click();
		await this.confirmButton.click();
	}

	async unban(email: string) {
		await this.unbanButton(email).click();
		await this.confirmButton.click();
	}

	async openBusinessForm(email: string) {
		await this.row(email)
			.getByRole("button", { name: /^(Make|Edit) business$/ })
			.click();
		await this.businessForm.waitFor();
	}

	async fillBusiness(data: { name: string; businessId: string; city: string; website: string }) {
		await this.businessName.fill(data.name);
		await this.businessId.fill(data.businessId);
		await this.businessCity.fill(data.city);
		await this.businessWebsite.fill(data.website);
	}

	async turnOffBusiness(email: string) {
		await this.row(email).getByRole("button", { name: "Turn off business" }).click();
		await this.confirmButton.click();
	}

	statisticsLink(email: string): Locator {
		return this.row(email).getByRole("link", { name: "Statistics" });
	}

	addListingLink(email: string): Locator {
		return this.row(email).getByRole("link", { name: "Add listing for business" });
	}
}
