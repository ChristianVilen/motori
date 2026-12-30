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
import { addConversation, deleteUser, registerMember, uniqueEmail, uniqueName } from "../helpers";
import { CompleteProfilePage } from "../pages/complete-profile.page";
import { ListingDetailPage } from "../pages/listing-detail.page";
import { LoginPage } from "../pages/login.page";
import { MessagesPage } from "../pages/messages.page";

const LISTING_URL = `/pyorat/myynti/${SEEDED_LISTING_ID}/${SEEDED_LISTING_SLUG}`;

async function addSaleListing(ownerId: string) {
	const [{ db }, { generateShortId }] = await Promise.all([
		import("../../src/lib/db/index"),
		import("../../src/lib/slug"),
	]);
	const shortId = generateShortId();
	const id = crypto.randomUUID();
	const title = `Viestipyörä ${shortId}`;
	await db
		.insertInto("listing")
		.values({
			id,
			short_id: shortId,
			owner_id: ownerId,
			title,
			category: "sale",
			city: "Helsinki",
			region: "uusimaa",
			description: "",
			expires_at: new Date(Date.now() + 90 * 86_400_000),
		})
		.execute();
	await db
		.insertInto("listing_sale")
		.values({
			listing_id: id,
			price: 550000,
			condition: "good",
			km_driven: 12000,
		})
		.execute();
	return { id, shortId, title };
}

test.describe("Messaging", () => {
	test("viewer messages owner; owner sees and reads thread", async ({ page, browser, request }) => {
		const buyerEmail = uniqueEmail();
		const sellerEmail = uniqueEmail();
		await registerMember(page.request, buyerEmail);
		const sellerId = await registerMember(request, sellerEmail);
		const sellerContext = await browser.newContext({ storageState: await request.storageState() });

		try {
			const seeded = await addSaleListing(sellerId);
			const listing = new ListingDetailPage(page);
			const buyerMessages = new MessagesPage(page);
			const sellerMessages = new MessagesPage(await sellerContext.newPage());

			await listing.goto(seeded.shortId, "helsinki");
			await listing.messageSellerButton.click();
			await buyerMessages.waitForThread();

			const body = "Onko pyörä vielä saatavilla?";
			await buyerMessages.send(body);
			await expect(buyerMessages.message(body)).toBeVisible();

			await sellerMessages.goto();
			await expect(sellerMessages.conversationLink(seeded.title)).toBeVisible();
			await expect(sellerMessages.conversationUnread(seeded.title)).toHaveText("1");

			await sellerMessages.conversationLink(seeded.title).click();
			await sellerMessages.waitForThread();
			await expect(sellerMessages.message(body)).toBeVisible();
			await expect(sellerMessages.conversationUnread(seeded.title)).toHaveCount(0);
			await expect(sellerMessages.navUnread).toHaveCount(0);
		} finally {
			await sellerContext.close();
			await deleteUser(buyerEmail);
			await deleteUser(sellerEmail);
		}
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
		const listing = new ListingDetailPage(authenticatedPage);
		await listing.goto(SEEDED_LISTING_ID, SEEDED_LISTING_SLUG);
		await expect(listing.messageSellerButton).toHaveCount(0);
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
		try {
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
		} finally {
			await sellerContext.close();
		}
	});

	test("a hidden conversation stays unread and shows the message when it is visible again", async ({
		page,
		browser,
		request,
	}) => {
		const id = await addConversation({ listingId: SEEDED_LISTING_UUID, buyerId, sellerId });
		const sellerContext = await browser.newContext({ storageState: await request.storageState() });
		try {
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
		} finally {
			await sellerContext.close();
		}
	});

	test("loads older messages without losing scroll position, simultaneous boundary messages, or history across route invalidation", async ({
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
		await expect(messages.navUnread).toHaveCount(0);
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

		// Sending triggers router.invalidate(), which reloads the loader window.
		const reply = "Uusi viesti latauksen jälkeen";
		await messages.send(reply);
		await expect(messages.message(reply)).toBeVisible();
		await expect(messages.conversationLink(SEEDED_LISTING_TITLE)).toContainText(reply);
		await expect(messages.message("Viesti 1")).toHaveCount(1);
		await expect(messages.message("Viesti 15")).toHaveCount(1);
		await expect(messages.loadOlderButton).toHaveCount(0);
	});

	test("breaks identical created_at ties by id across the page boundary without skipping or duplicating messages", async ({
		page,
	}) => {
		const baseMs = Math.floor(Date.now() / 1000) * 1000 - 120 * 60_000;
		const tiePrefix = new Date(baseMs).toISOString().slice(0, -5);
		const subMsPrefix = new Date(baseMs - 60_000).toISOString().slice(0, -5);
		const tieTimestamp = `${tiePrefix}.123456Z`;
		const seeded = Array.from({ length: 56 }, (_, i) => {
			const n = i + 1;
			if (n === 3) {
				return { body: `Viesti ${n}`, createdAt: `${subMsPrefix}.000100Z` };
			}
			if (n === 4) {
				return { body: `Viesti ${n}`, createdAt: `${subMsPrefix}.000200Z` };
			}
			if (n >= 5 && n <= 8) {
				return { body: `Viesti ${n}`, createdAt: tieTimestamp };
			}
			const offsetMinutes = n < 3 ? -(4 - n) : n - 8;
			return {
				body: `Viesti ${n}`,
				createdAt: new Date(baseMs + offsetMinutes * 60_000).toISOString(),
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
		await expect(messages.navUnread).toHaveCount(0);
		await expect(messages.messageItems).toHaveCount(50);

		let initialTieCount = 0;
		for (const n of [5, 6, 7, 8]) {
			initialTieCount += await messages.message(`Viesti ${n}`).count();
		}
		expect(initialTieCount).toBe(2);

		await messages.scrollToTop();
		await messages.loadOlderButton.click();
		await expect(messages.loadOlderButton).toHaveCount(0);
		await expect(messages.messageItems).toHaveCount(56);

		const renderedBodies = await messages.messageItems.allTextContents();
		expect(new Set(renderedBodies).size).toBe(56);
		for (let n = 1; n <= 56; n++) {
			expect(renderedBodies).toContain(`Viesti ${n}`);
		}
		expect(renderedBodies.indexOf("Viesti 3")).toBeLessThan(renderedBodies.indexOf("Viesti 4"));
	});

	test("loads multiple older pages while keeping scroll position", async ({ page }) => {
		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 105 }, (_, i) => `Viesti ${i + 1}`),
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.navUnread).toHaveCount(0);
		await expect(messages.message("Viesti 105")).toBeInViewport();
		await expect(messages.message("Viesti 56")).toHaveCount(1);
		await expect(messages.message("Viesti 55")).toHaveCount(0);

		await messages.scrollToTop();
		await expect(messages.loadOlderButton).toBeVisible();
		const firstBeforeTop = await messages.messageTop("Viesti 56");

		await messages.loadOlderButton.click();
		await expect(messages.message("Viesti 6")).toHaveCount(1);
		await expect(messages.message("Viesti 5")).toHaveCount(0);
		await expect(messages.loadOlderButton).toBeVisible();

		const firstAfterTop = await messages.messageTop("Viesti 56");
		expect(Math.abs(firstAfterTop - firstBeforeTop)).toBeLessThanOrEqual(2);

		await messages.scrollToTop();
		const secondBeforeTop = await messages.messageTop("Viesti 6");

		await messages.loadOlderButton.click();
		await expect(messages.message("Viesti 1")).toHaveCount(1);
		await expect(messages.loadOlderButton).toHaveCount(0);

		const secondAfterTop = await messages.messageTop("Viesti 6");
		expect(Math.abs(secondAfterTop - secondBeforeTop)).toBeLessThanOrEqual(2);
	});

	test("does not show load-older button when a conversation has 50 messages", async ({ page }) => {
		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 50 }, (_, i) => `Viesti ${i + 1}`),
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.navUnread).toHaveCount(0);
		await expect(messages.message("Viesti 50")).toBeInViewport();
		await expect(messages.message("Viesti 1")).toHaveCount(1);
		await expect(messages.loadOlderButton).toHaveCount(0);
	});

	test("shows an error and allows retrying when loading older messages fails", async ({ page }) => {
		const id = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 60 }, (_, i) => `Viesti ${i + 1}`),
		});
		const messages = new MessagesPage(page);

		await messages.goto(id);
		await expect(messages.navUnread).toHaveCount(0);
		await messages.scrollToTop();
		await expect(messages.loadOlderButton).toBeVisible();

		await page.route(
			(url) => url.pathname.startsWith("/_serverFn/") && url.search.includes("beforeCursor"),
			(route) => route.fulfill({ status: 500, body: "server error" }),
			{ times: 1 },
		);

		await messages.loadOlderButton.click();
		await expect(messages.loadOlderError).toBeVisible();
		await expect(messages.message("Viesti 11")).toHaveCount(1);
		await expect(messages.message("Viesti 1")).toHaveCount(0);
		await expect(messages.loadOlderButton).toBeVisible();

		await messages.loadOlderButton.click();
		await expect(messages.loadOlderError).toHaveCount(0);
		await expect(messages.message("Viesti 1")).toHaveCount(1);
		await expect(messages.loadOlderButton).toHaveCount(0);
	});

	test("returns empty for a foreign conversation cursor and rejects a non-UUID cursor", async ({
		page,
	}) => {
		const convA = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 55 }, (_, i) => `A-${i + 1}`),
		});
		const convB = await addConversation({
			listingId: CONTRACT_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: ["B-1"],
		});

		const [{ db }, { listMessagesServer }] = await Promise.all([
			import("../../src/lib/db/index"),
			import("../../src/lib/messages.server"),
		]);
		const foreignMessage = await db
			.selectFrom("message")
			.select("id")
			.where("conversation_id", "=", convB)
			.executeTakeFirstOrThrow();

		const foreignResult = await listMessagesServer({
			conversationId: convA,
			userId: buyerId,
			beforeCursor: foreignMessage.id,
		});
		expect(foreignResult).toEqual({ messages: [], hasMore: false });

		const messages = new MessagesPage(page);
		await messages.goto(convA);
		await expect(messages.conversationUnread(SEEDED_LISTING_TITLE)).toHaveCount(0);
		await messages.scrollToTop();

		const reqPromise = page.waitForRequest(
			(req) => req.url().includes("/_serverFn/") && req.url().includes("beforeCursor"),
		);
		await messages.loadOlderButton.click();
		const req = await reqPromise;

		const tamperedUrl = new URL(req.url());
		const payload = tamperedUrl.searchParams.get("payload");
		expect(payload).not.toBeNull();
		tamperedUrl.searchParams.set(
			"payload",
			(payload ?? "").replace(/"beforeCursor":"[^"]+"/, '"beforeCursor":"not-a-uuid"'),
		);

		const badRes = await page.request.get(tamperedUrl.toString());
		expect(badRes.ok()).toBe(false);
	});

	test("keeps scroll position on incoming SSE after loading older history and resets on conversation switch", async ({
		page,
		browser,
		request,
	}) => {
		const convA = await addConversation({
			listingId: SEEDED_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 55 }, (_, i) => `A-${i + 1}`),
		});
		await addConversation({
			listingId: CONTRACT_LISTING_UUID,
			buyerId,
			sellerId,
			messagesFromSeller: Array.from({ length: 55 }, (_, i) => `B-${i + 1}`),
		});

		const sellerContext = await browser.newContext({ storageState: await request.storageState() });
		try {
			const buyerMessages = new MessagesPage(page);
			const sellerMessages = new MessagesPage(await sellerContext.newPage());

			await buyerMessages.goto(convA);
			await expect(buyerMessages.conversationUnread(SEEDED_LISTING_TITLE)).toHaveCount(0);
			await sellerMessages.goto(convA);

			await buyerMessages.scrollToTop();
			await buyerMessages.loadOlderButton.click();
			await expect(buyerMessages.message("A-1")).toHaveCount(1);
			await expect(buyerMessages.loadOlderButton).toHaveCount(0);

			const beforeScrollTop = await buyerMessages.scrollTop();
			expect(await buyerMessages.isNearBottom()).toBe(false);

			const liveBody = "Tuore viesti myyjältä";
			await sellerMessages.send(liveBody);
			await expect(buyerMessages.message(liveBody)).toHaveCount(1);
			await expect(buyerMessages.conversationLink(SEEDED_LISTING_TITLE)).toContainText(liveBody);

			await expect(buyerMessages.message("A-1")).toHaveCount(1);
			await expect(buyerMessages.loadOlderButton).toHaveCount(0);
			expect(await buyerMessages.isNearBottom()).toBe(false);
			expect(Math.abs((await buyerMessages.scrollTop()) - beforeScrollTop)).toBeLessThanOrEqual(2);

			await buyerMessages.conversationLink(CONTRACT_LISTING_TITLE).click();
			await expect(buyerMessages.message("B-55")).toBeInViewport();
			await expect(buyerMessages.message("A-1")).toHaveCount(0);
			await expect(buyerMessages.message("A-55")).toHaveCount(0);
			await buyerMessages.scrollToTop();
			await expect(buyerMessages.loadOlderButton).toBeVisible();
		} finally {
			await sellerContext.close();
		}
	});
});
