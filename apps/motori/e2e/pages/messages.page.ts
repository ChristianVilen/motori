import { expect, type Locator, type Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class MessagesPage {
	readonly page: Page;
	readonly inboxTitle: Locator;
	readonly thread: Locator;
	readonly backLink: Locator;
	readonly loadOlderButton: Locator;
	readonly composer: Locator;
	readonly sendButton: Locator;
	readonly navLink: Locator;
	readonly navFavoritesLink: Locator;
	readonly navUnread: Locator;

	constructor(page: Page) {
		this.page = page;
		this.inboxTitle = page.getByRole("heading", { name: "Viestit", exact: true });
		this.thread = page.getByRole("log", { name: "Keskustelu" });
		this.backLink = page.getByRole("link", { name: "Takaisin", exact: true });
		this.loadOlderButton = page.getByRole("button", {
			name: "Näytä vanhempia viestejä",
			exact: true,
		});
		this.composer = page.getByPlaceholder("Kirjoita viesti");
		this.sendButton = page.getByRole("button", { name: "Lähetä", exact: true });
		this.navLink = page.getByTestId("nav-messages");
		this.navFavoritesLink = page.getByTestId("nav-favorites");
		this.navUnread = this.navLink.getByText(/lukemat/);
	}

	conversationLink(listingTitle: string): Locator {
		return this.page.getByRole("link", { name: listingTitle });
	}

	conversationUnread(listingTitle: string): Locator {
		return this.conversationLink(listingTitle).getByText(/^\d+$/);
	}

	message(body: string): Locator {
		return this.thread.getByText(body, { exact: true });
	}

	async scrollToTop() {
		await this.thread.evaluate((el) => {
			el.scrollTop = 0;
		});
	}

	async messageTop(body: string): Promise<number> {
		const box = await this.message(body).boundingBox();
		if (!box) {
			throw new Error(`Message not laid out: ${body}`);
		}
		return box.y;
	}

	async goto(conversationId?: string) {
		await this.page.goto(conversationId ? `/viestit/${conversationId}` : "/viestit");
		await waitForHydration(this.page);
	}

	async send(body: string) {
		await this.composer.fill(body);
		await this.sendButton.click();
	}

	async blockLiveConnection() {
		await this.page.route("**/api/messages/stream/*", (route) => route.abort());
	}

	/** Playwright cannot hide a page, so this reports the state that a tab change would report. */
	async setVisibility(state: "visible" | "hidden") {
		await this.page.evaluate((value) => {
			Object.defineProperty(document, "visibilityState", { value, configurable: true });
			document.dispatchEvent(new Event("visibilitychange"));
		}, state);
	}

	async openFromList(listingTitle: string) {
		await this.navLink.click();
		// A listing card on the previous page can have a link with the same title.
		await expect(this.inboxTitle).toBeVisible();
		await this.conversationLink(listingTitle).click();
		await this.waitForThread();
	}

	async leaveToFavorites() {
		await this.navFavoritesLink.click();
		await this.page.waitForURL("**/omat/suosikit");
		await expect(this.thread).toBeHidden();
	}

	// The router changes the URL before the thread renders. Until then the previous page,
	// which can have its own "Takaisin" link, is still on screen.
	async waitForThread() {
		await this.page.waitForURL(/\/viestit\/.+/);
		await expect(this.thread).toBeVisible();
	}
}
