import { describe, expect, it } from "vitest";
import { buildSaleTitle, nextSaleTitle } from "./sale-title";
import { listingFormSchema } from "./validators";

const honda = { make: "Honda", model: "CB500F", year: 2021 } as const;
const blank = { make: "", model: "", year: "" } as const;

function titleIsValid(title: string) {
	const result = listingFormSchema().safeParse({ category: "sale", title });
	return !result.error?.issues.some((issue) => issue.path[0] === "title");
}

describe("buildSaleTitle", () => {
	it("joins make, model and year", () => {
		expect(buildSaleTitle(honda)).toBe("Honda CB500F 2021");
	});

	it("skips the parts that are still missing", () => {
		expect(buildSaleTitle({ ...honda, model: "", year: "" })).toBe("Honda");
		expect(buildSaleTitle({ ...honda, year: "" })).toBe("Honda CB500F");
		expect(buildSaleTitle(blank)).toBe("");
	});

	it("shortens a long name but keeps the year, within the title limits", () => {
		const title = buildSaleTitle({ make: "A".repeat(60), model: "B".repeat(60), year: 2021 });
		expect(title).toHaveLength(100);
		expect(title.endsWith("B 2021")).toBe(true);
		expect(titleIsValid(title)).toBe(true);
	});

	it("is long enough for the shortest possible names", () => {
		expect(titleIsValid(buildSaleTitle({ make: "X", model: "Y", year: 1970 }))).toBe(true);
	});
});

describe("nextSaleTitle", () => {
	it("follows the details until the seller edits it", () => {
		expect(nextSaleTitle("", blank, { ...blank, make: "Honda" })).toBe("Honda");
		expect(nextSaleTitle("Honda CB500F 2021", honda, { ...honda, year: 2022 })).toBe(
			"Honda CB500F 2022",
		);
	});

	it("leaves a title the seller has edited alone", () => {
		expect(nextSaleTitle("Siisti Honda CB500F", honda, { ...honda, year: 2022 })).toBe(
			"Siisti Honda CB500F",
		);
	});

	it("generates again when the seller has emptied the title", () => {
		expect(nextSaleTitle("  ", honda, { ...honda, year: 2022 })).toBe("Honda CB500F 2022");
	});
});
