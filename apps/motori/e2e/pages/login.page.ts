import type { Locator, Page } from "@playwright/test";
import { setSignInCode, waitForHydration } from "../helpers";

export class LoginPage {
	readonly page: Page;
	readonly form: Locator;
	readonly emailInput: Locator;
	readonly passwordInput: Locator;
	readonly submitButton: Locator;
	readonly errorMessage: Locator;
	readonly registerLink: Locator;

	constructor(page: Page, root?: Locator) {
		this.page = page;
		const scope = root ?? page;
		this.form = scope.getByTestId("login-form");
		this.emailInput = this.form.getByTestId("login-email");
		this.passwordInput = this.form.getByTestId("login-password");
		this.submitButton = this.form.getByTestId("login-submit");
		this.errorMessage = this.form.getByTestId("login-error");
		this.registerLink = scope.getByTestId("login-register-link");
	}

	async goto() {
		await this.page.goto("/kirjaudu");
		await this.form.waitFor();
		await waitForHydration(this.page);
	}

	async login(email: string, password: string) {
		await this.emailInput.fill(email);
		await this.passwordInput.fill(password);
		await this.submitButton.click();
	}

	/** Signs the current user out from the desktop header and waits for the signed-out home page. */
	async signOut() {
		await this.page.getByTestId("nav-user-menu").click();
		// A new document is what removes the user's data from the tab.
		const loaded = this.page.waitForEvent("load", { timeout: 10_000 });
		await this.page.getByTestId("nav-signout").click();
		await loaded;
		await this.page.getByTestId("nav-login").waitFor();
		await waitForHydration(this.page);
	}

	/** Signs in from the desktop header, so the browser keeps the current page. */
	async loginInModal(email: string, password: string) {
		await this.page.getByTestId("nav-login").click();
		const modal = this.page.getByTestId("login-modal");
		await new LoginPage(this.page, modal).login(email, password);
		await modal.waitFor({ state: "hidden" });
		await this.page.getByTestId("nav-user-menu").waitFor();
	}

	async loginWithCode(email: string, code: string) {
		const form = this.page.getByTestId("login-code-form");
		await this.page.getByTestId("login-mode").click();
		await form.getByTestId("login-email").fill(email);
		await form.getByTestId("login-code-submit").click();
		await form.locator("#email-code").waitFor();
		await setSignInCode(email, code);
		await form.locator("#email-code").fill(code);
		await form.getByTestId("login-code-submit").click();
	}
}
