import { defineConfig, devices } from "@playwright/test";

import { BASE_URL, port } from "./e2e/base-url";

export default defineConfig({
	testDir: "./e2e/tests",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	maxFailures: 1,
	reporter: [["html", { open: "never" }]],
	outputDir: "e2e/.test-results",
	globalSetup: "./e2e/global-setup.ts",
	globalTeardown: "./e2e/global-teardown.ts",
	use: {
		baseURL: BASE_URL,
		trace: "on-first-retry",
		locale: "fi-FI",
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
			testIgnore: ["**/mobile-*.spec.ts"],
		},
		{
			name: "mobile",
			use: { ...devices["iPhone 15"] },
			testMatch: [
				"**/a11y.spec.ts",
				"**/listings.spec.ts",
				"**/mobile-*.spec.ts",
				"**/signed-out-listing.spec.ts",
			],
		},
	],
	webServer: {
		env: { PORT: port, BETTER_AUTH_URL: BASE_URL },
		command: process.env.CI
			? "DISABLE_EMAIL_VERIFICATION=true DISABLE_AUTH_RATE_LIMIT=true pnpm start"
			: "DISABLE_EMAIL_VERIFICATION=true DISABLE_AUTH_RATE_LIMIT=true pnpm build && DISABLE_EMAIL_VERIFICATION=true DISABLE_AUTH_RATE_LIMIT=true pnpm start",
		url: BASE_URL,
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
	},
});
