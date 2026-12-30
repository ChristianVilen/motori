import { expect, type Locator, type Page } from "@playwright/test";
import { waitForHydration } from "../helpers";

export class MessagesPage {
	readonly page: Page;
	readonly inboxTitle: Locator;
	readonly scrollContainer: Locator;
	readonly thread: Locator;
	readonly messageItems: Locator;
	readonly backLink: Locator;
	readonly loadOlderButton: Locator;
	readonly loadOlderError: Locator;
	readonly composer: Locator;
	readonly sendButton: Locator;
	readonly navLink: Locator;
	readonly navFavoritesLink: Locator;
	readonly navUnread: Locator;

	constructor(page: Page) {
		this.page = page;
		this.inboxTitle = page.getByRole("heading", { name: "Viestit", exact: true });
		this.scrollContainer = page.getByTestId("thread-scroll");
		this.thread = page.getByRole("log", { name: "Keskustelu" });
		this.messageItems = this.thread.locator("[data-message-id]");
		this.backLink = page.getByRole("link", { name: "Takaisin", exact: true });
		this.loadOlderButton = page.getByRole("button", {
			name: "Näytä vanhempia viestejä",
			exact: true,
		});
		this.loadOlderError = this.scrollContainer.getByRole("alert");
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
		await this.scrollContainer.evaluate((el) => {
			el.scrollTop = 0;
		});
	}

	async scrollTop(): Promise<number> {
		return this.scrollContainer.evaluate((el) => el.scrollTop);
	}

	async isNearBottom(): Promise<boolean> {
		return this.scrollContainer.evaluate(
			(el) => el.scrollHeight - el.scrollTop - el.clientHeight < 80,
		);
	}

	async messageTop(body: string): Promise<number> {
		const [msgBox, scrollBox] = await Promise.all([
			this.message(body).boundingBox(),
			this.scrollContainer.boundingBox(),
		]);
		if (!msgBox || !scrollBox) {
			throw new Error(`Message not laid out: ${body}`);
		}
		return msgBox.y - scrollBox.y;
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
		await expect(this.scrollContainer).toBeHidden();
	}

	// The router changes the URL before the thread renders. Until then the previous page,
	// which can have its own "Takaisin" link, is still on screen.
	async waitForThread() {
		await this.page.waitForURL(/\/viestit\/.+/);
		await expect(this.scrollContainer).toBeVisible();
	}
}
