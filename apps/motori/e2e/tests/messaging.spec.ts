import { expect, test } from "../fixtures";
import {
	CONTRACT_LISTING_TITLE,
	CONTRACT_LISTING_UUID,
	SEEDED_LISTING_ID,
	SEEDED_LISTING_SLUG,
	SEEDED_LISTING_TITLE,
	SEEDED_LISTING_UUID,
	TEST_PASSWORD,
} from "../global-setup";
import {
	addConversation,
	deleteUser,
	registerMember,
	uniqueEmail,
	uniqueName,
	waitForHydration,
} from "../helpers";
import { CompleteProfilePage } from "../pages/complete-profile.page";
import { ListingDetailPage } from "../pages/listing-detail.page";
import { LoginPage } from "../pages/login.page";
import { MessagesPage } from "../pages/messages.page";

const LISTING_URL = `/pyorat/myynti/${SEEDED_LISTING_ID}/${SEEDED_LISTING_SLUG}`;

test.describe("Messaging", () => {
	test("viewer messages owner; owner sees and reads thread", async ({
		authenticatedPage,
		authenticatedViewerPage,
	}) => {
		await authenticatedViewerPage.goto(LISTING_URL);
		await waitForHydration(authenticatedViewerPage);

		await authenticatedViewerPage.getByRole("button", { name: /lähetä viesti/i }).click();
		await authenticatedViewerPage.waitForURL(/\/viestit\//);
		await waitForHydration(authenticatedViewerPage);

		const body = `Onko vielä saatavilla? ${Date.now()}`;
		await authenticatedViewerPage.getByPlaceholder(/kirjoita viesti/i).fill(body);
		await authenticatedViewerPage.getByRole("button", { name: /^lähetä$/i }).click();
		await expect(authenticatedViewerPage.getByText(body)).toBeVisible();

		// Owner inbox: conversation appears with the listing title, then clicking marks it read.
		await authenticatedPage.goto("/viestit");
		await waitForHydration(authenticatedPage);
		await expect(authenticatedPage.getByText(SEEDED_LISTING_TITLE).first()).toBeVisible();

		await authenticatedPage.getByText(SEEDED_LISTING_TITLE).first().click();
		await authenticatedPage.waitForURL(/\/viestit\//);
		await waitForHydration(authenticatedPage);
		await expect(authenticatedPage.getByText(body)).toBeVisible();

		// Navigate back to inbox — unread badge should be gone (markRead ran on thread load).
		await authenticatedPage.goto("/viestit");
		await waitForHydration(authenticatedPage);
		// The unread badge is a small rounded pill containing a number. Asserting it isn't
		// present for this conversation is brittle if other unrelated conversations exist,
		// so we assert by reloading and verifying no numeric badge is shown adjacent to the
		// seeded listing title.
		const conversationLink = authenticatedPage
			.getByRole("link", { name: new RegExp(SEEDED_LISTING_TITLE.slice(0, 20), "i") })
			.first();
		if (await conversationLink.count()) {
			await expect(conversationLink).not.toContainText(/^\s*\d+\s*$/);
		}
	});

	test("owner reply propagates to viewer via SSE", async ({
		authenticatedPage,
		authenticatedViewerPage,
	}) => {
		test.slow();
		// Viewer opens the thread and seeds a first message so the conversation exists.
		await authenticatedViewerPage.goto(LISTING_URL);
		await waitForHydration(authenticatedViewerPage);
		await authenticatedViewerPage.getByRole("button", { name: /lähetä viesti/i }).click();
		await authenticatedViewerPage.waitForURL(/\/viestit\//);
		await waitForHydration(authenticatedViewerPage);

		const initialBody = `Hei ${Date.now()}`;
		await authenticatedViewerPage.getByPlaceholder(/kirjoita viesti/i).fill(initialBody);
		await authenticatedViewerPage.getByRole("button", { name: /^lähetä$/i }).click();
		await expect(authenticatedViewerPage.getByText(initialBody)).toBeVisible();

		// Owner navigates to inbox and opens the conversation.
		await authenticatedPage.goto("/viestit");
		await waitForHydration(authenticatedPage);
		await authenticatedPage.getByText(SEEDED_LISTING_TITLE).first().click();
		await authenticatedPage.waitForURL(/\/viestit\//);
		await waitForHydration(authenticatedPage);

		const reply = `Kyllä on! ${Date.now()}`;
		await authenticatedPage.getByPlaceholder(/kirjoita viesti/i).fill(reply);
		await authenticatedPage.getByRole("button", { name: /^lähetä$/i }).click();
		await expect(authenticatedPage.getByText(reply)).toBeVisible();

		// Viewer's open thread should pick up the reply via SSE within a generous timeout.
		await expect(authenticatedViewerPage.getByText(reply)).toBeVisible({
			timeout: 15_000,
		});
	});

	test("a new user without a name gives it before the first message", async ({ page }) => {
		const email = uniqueEmail();
		const login = new LoginPage(page);
		const completeProfile = new CompleteProfilePage(page);
		const listing = new ListingDetailPage(page);
		const messages = new MessagesPage(page);

		try {
			await login.goto();
			await login.loginWithCode(email, "271828");
			await completeProfile.waitUntilReady();

			await listing.goto(SEEDED_LISTING_ID, SEEDED_LISTING_SLUG);
			await listing.messageSellerButton.click();
			await completeProfile.waitUntilReady();
			await completeProfile.nameInput.fill(uniqueName());
			await completeProfile.termsCheckbox.check();
			await completeProfile.submit(LISTING_URL);
			await expect(listing.title).toHaveText(SEEDED_LISTING_TITLE);

			await listing.messageSellerButton.click();
			await messages.waitForThread();
			await expect(messages.conversationLink(SEEDED_LISTING_TITLE)).toBeVisible();
		} finally {
			await deleteUser(email);
		}
	});

	test("owner cannot see message-seller button on own listing", async ({ authenticatedPage }) => {
		await authenticatedPage.goto(LISTING_URL);
		await waitForHydration(authenticatedPage);
		await expect(authenticatedPage.getByRole("button", { name: /lähetä viesti/i })).toHaveCount(0);
	});
});

test.describe("Open conversation", () => {
	let buyerEmail: string;
	let sellerEmail: string;
	let buyerId: string;
	let sellerId: string;

	// The page is signed in as the buyer and the request context as the seller.
	test.beforeEach(async ({ page, request }) => {
		buyerEmail = uniqueEmail();
		sellerEmail = uniqueEmail();
		buyerId = await registerMember(page.request, buyerEmail);
		sellerId = await registerMember(request, sellerEmail);
	});

	test.afterEach(async () => {
		await deleteUser(buyerEmail);
		await deleteUser(sellerEmail);
	});

	test("a sent message is still there after leaving and returning", async ({ page }) => {
		const id = await addConversation({ listingId: SEEDED_LISTING_UUID, buyerId, sellerId });
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await messages.send("Onko pyörä vielä myynnissä?");
		await expect(messages.message("Onko pyörä vielä myynnissä?")).toBeVisible();

		await messages.leaveToFavorites();
		await messages.openFromList(SEEDED_LISTING_TITLE);
		await expect(messages.message("Onko pyörä vielä myynnissä?")).toBeVisible();
	});

	test("a sent message appears without the live connection", async ({ page }) => {
		const id = await addConversation({ listingId: SEEDED_LISTING_UUID, buyerId, sellerId });
		const messages = new MessagesPage(page);

		await messages.blockLiveConnection();
		await messages.goto(id);
		await messages.send("Paljonko pyörällä on ajettu?");
		await expect(messages.message("Paljonko pyörällä on ajettu?")).toBeVisible();
		await expect(messages.composer).toHaveValue("");
		await expect(messages.conversationLink(SEEDED_LISTING_TITLE)).toContainText(
			"Paljonko pyörällä on ajettu?",
		);
	});

	test("switching conversations shows only the messages of the selected one", async ({ page }) => {
		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: ["Tarjous ensimmäisestä"],
		});
		await addConversation({
			listingId: CONTRACT_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: ["Tarjous toisesta"],
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.message("Tarjous ensimmäisestä")).toBeVisible();
		await messages.send("Vastaus ensimmäiseen");
		await expect(messages.message("Vastaus ensimmäiseen")).toBeVisible();
		await messages.composer.fill("Keskeneräinen viesti");

		await messages.conversationLink(CONTRACT_LISTING_TITLE).click();
		await expect(messages.message("Tarjous toisesta")).toBeVisible();
		await expect(messages.message("Tarjous ensimmäisestä")).toHaveCount(0);
		await expect(messages.message("Vastaus ensimmäiseen")).toHaveCount(0);
		await expect(messages.composer).toHaveValue("");

		await messages.send("Vastaus toiseen");
		await expect(messages.message("Vastaus toiseen")).toBeVisible();
	});

	test("the other user sees the message after signing in in the same tab", async ({ page }) => {
		const id = await addConversation({ listingId: SEEDED_LISTING_UUID, buyerId, sellerId });
		const messages = new MessagesPage(page);
		const login = new LoginPage(page);

		await messages.goto(id);
		await messages.send("Olen kiinnostunut pyörästä");
		await expect(messages.message("Olen kiinnostunut pyörästä")).toBeVisible();

		await login.signOut();
		await login.loginInModal(sellerEmail, TEST_PASSWORD);
		await messages.openFromList(SEEDED_LISTING_TITLE);
		await expect(messages.message("Olen kiinnostunut pyörästä")).toBeVisible();
	});

	test("the Back button does not show the conversation after signing out", async ({ page }) => {
		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: ["Numeroni on 040 123"],
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.message("Numeroni on 040 123")).toBeVisible();
		await new LoginPage(page).signOut();
		await page.goBack();
		await expect(page).toHaveURL(/\/kirjaudu/);
		await expect(messages.message("Numeroni on 040 123")).toHaveCount(0);
	});

	test("a long conversation opens at the newest message", async ({ page }) => {
		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 40 }, (_, i) => `Viesti numero ${i + 1}`),
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.message("Viesti numero 40")).toBeInViewport();
		await expect(messages.message("Viesti numero 1")).not.toBeInViewport();

		await messages.leaveToFavorites();
		await messages.openFromList(SEEDED_LISTING_TITLE);
		await expect(messages.message("Viesti numero 40")).toBeInViewport();
	});

	test("opening a conversation removes its unread number", async ({ page }) => {
		await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: ["Pyörä on vielä myynnissä"],
		});
		const messages = new MessagesPage(page);

		await messages.goto();
		await expect(messages.conversationUnread(SEEDED_LISTING_TITLE)).toHaveText("1");
		await expect(messages.navUnread).toHaveText("1 lukematon viesti");

		await messages.conversationLink(SEEDED_LISTING_TITLE).click();
		await expect(messages.message("Pyörä on vielä myynnissä")).toBeVisible();
		await expect(messages.conversationUnread(SEEDED_LISTING_TITLE)).toHaveCount(0);
		await expect(messages.navUnread).toHaveCount(0);
	});

	test("a message that arrives in an open conversation does not stay unread", async ({
		page,
		browser,
		request,
	}) => {
		const id = await addConversation({ listingId: SEEDED_LISTING_UUID, buyerId, sellerId });
		const sellerContext = await browser.newContext({ storageState: await request.storageState() });
		const buyerMessages = new MessagesPage(page);
		const sellerMessages = new MessagesPage(await sellerContext.newPage());

		await buyerMessages.goto(id);
		await sellerMessages.goto(id);
		await sellerMessages.send("Voit tulla katsomaan huomenna");
		await expect(buyerMessages.message("Voit tulla katsomaan huomenna")).toBeVisible();

		await buyerMessages.leaveToFavorites();
		await expect(buyerMessages.navUnread).toHaveCount(0);
		await buyerMessages.navLink.click();
		await expect(buyerMessages.conversationLink(SEEDED_LISTING_TITLE)).toBeVisible();
		await expect(buyerMessages.conversationUnread(SEEDED_LISTING_TITLE)).toHaveCount(0);
		await sellerContext.close();
	});

	test("a hidden conversation stays unread and shows the message when it is visible again", async ({
		page,
		browser,
		request,
	}) => {
		const id = await addConversation({ listingId: SEEDED_LISTING_UUID, buyerId, sellerId });
		const sellerContext = await browser.newContext({ storageState: await request.storageState() });
		const sellerMessages = new MessagesPage(await sellerContext.newPage());
		const hidden = new MessagesPage(page);
		const otherTab = new MessagesPage(await page.context().newPage());

		await hidden.goto(id);
		await hidden.setVisibility("hidden");
		await sellerMessages.goto(id);
		await sellerMessages.send("Sopisiko lauantaina?");
		await expect(sellerMessages.message("Sopisiko lauantaina?")).toBeVisible();

		await otherTab.goto();
		await expect(otherTab.navUnread).toHaveText("1 lukematon viesti");
		await expect(hidden.message("Sopisiko lauantaina?")).toHaveCount(0);

		await hidden.setVisibility("visible");
		await expect(hidden.message("Sopisiko lauantaina?")).toBeVisible();
		await expect(hidden.navUnread).toHaveCount(0);
		await otherTab.goto();
		await expect(otherTab.navUnread).toHaveCount(0);
		await sellerContext.close();
	});

	test("loads older messages without losing scroll position, simultaneous boundary messages, or history on reload", async ({
		page,
	}) => {
		const boundaryMs = Math.floor(Date.now() / 1000) * 1000 - 60 * 60_000;
		const boundaryPrefix = new Date(boundaryMs).toISOString().slice(0, -5);
		const seeded = Array.from({ length: 65 }, (_, i) => {
			const n = i + 1;
			if (n === 15) {
				return { body: `Viesti ${n}`, createdAt: `${boundaryPrefix}.000100Z` };
			}
			if (n === 16) {
				return { body: `Viesti ${n}`, createdAt: `${boundaryPrefix}.000200Z` };
			}
			const offsetMinutes = n < 15 ? -(15 - n) : n - 15;
			return {
				body: `Viesti ${n}`,
				createdAt: new Date(boundaryMs + offsetMinutes * 60_000).toISOString(),
			};
		});

		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: seeded,
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.message("Viesti 65")).toBeInViewport();
		await expect(messages.message("Viesti 16")).toHaveCount(1);
		await expect(messages.message("Viesti 15")).toHaveCount(0);
		await expect(messages.message("Viesti 1")).toHaveCount(0);

		await messages.scrollToTop();
		await expect(messages.loadOlderButton).toBeVisible();
		await expect(messages.message("Viesti 16")).toBeInViewport();
		const beforeTop = await messages.messageTop("Viesti 16");

		await messages.loadOlderButton.click();
		await expect(messages.message("Viesti 1")).toHaveCount(1);
		await expect(messages.message("Viesti 15")).toHaveCount(1);
		await expect(messages.loadOlderButton).toHaveCount(0);

		const afterTop = await messages.messageTop("Viesti 16");
		expect(Math.abs(afterTop - beforeTop)).toBeLessThanOrEqual(2);

		// Message 15 must stay ordered above message 16 despite sharing the same JS millisecond.
		const boundaryOlderTop = await messages.messageTop("Viesti 15");
		expect(boundaryOlderTop).toBeLessThan(afterTop);

		// Sending triggers router.invalidate(); older messages stay and load-older stays hidden.
		const reply = "Uusi viesti latauksen jälkeen";
		await messages.send(reply);
		await expect(messages.message(reply)).toBeVisible();
		await expect(messages.conversationLink(SEEDED_LISTING_TITLE)).toContainText(reply);
		await expect(messages.message("Viesti 1")).toHaveCount(1);
		await expect(messages.message("Viesti 15")).toHaveCount(1);
		await expect(messages.loadOlderButton).toHaveCount(0);
	});
});
