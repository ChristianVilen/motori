import { expect, test } from "../fixtures";
import { attachTestImage, deleteUser, setSignInCode, uniqueEmail } from "../helpers";
import { ListingDetailPage } from "../pages/listing-detail.page";
import { ListingFormPage } from "../pages/listing-form.page";

const CODE = "271828";
const WRONG_CODE = "314159";

test("a signed-out seller fills the form, reloads, and publishes with an email code", async ({
	page,
}) => {
	const email = uniqueEmail();
	const form = new ListingFormPage(page);

	try {
		await form.gotoCreate();
		await attachTestImage(page);
		await form.fillRequiredSaleDetails({
			make: "Honda",
			model: "CB500F",
			year: 2021,
			kmDriven: 12000,
			price: 5900,
			city: "Helsinki",
		});
		await expect(form.clearDraftButton).toBeVisible();

		await form.reload();
		await expect(form.imagePreviews).toHaveCount(1);
		await expect(form.makeTrigger).toHaveText("Honda");
		await expect(form.modelTrigger).toHaveText("CB500F");
		await expect(form.yearInput).toHaveValue("2021");
		await expect(form.saleKmDrivenInput).toHaveValue("12000");
		await expect(form.salePriceInput).toHaveValue("5900");
		await expect(form.cityInput).toHaveValue("Helsinki");

		await form.fillAccount({ name: "Koodi Myyjä", email });
		await form.submitButton.click();
		await expect(form.codeInput).toBeFocused();
		await setSignInCode(email, CODE);

		await form.submitCode(WRONG_CODE);
		await expect(form.codeError).toContainText("Koodi on väärä");
		await expect(form.yearInput).toHaveValue("2021");

		await form.codeInput.fill(CODE);
		await form.submitSale();
		const detail = new ListingDetailPage(page);
		await expect(detail.title).toHaveText("Honda CB500F 2021");
		await expect(detail.edit).toBeVisible();

		// The draft is gone once the listing is live.
		await form.gotoCreate();
		await expect(form.imagePreviews).toHaveCount(0);
		await expect(form.yearInput).toHaveValue("");
	} finally {
		await deleteUser(email);
	}
});
