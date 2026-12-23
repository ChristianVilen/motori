import { describe, expect, it } from "vitest";
import { businessFormSchema, isValidBusinessId } from "./business";

describe("isValidBusinessId", () => {
	it.each([
		["1234567-1", "remainder 10"],
		["1000002-0", "remainder 0"],
	])("accepts %s (%s)", (id) => {
		expect(isValidBusinessId(id)).toBe(true);
	});

	it.each([
		["1234567-2", "wrong check digit"],
		["1000002-1", "remainder 0 needs the check digit 0"],
		["12345671", "no hyphen"],
		["123456-1", "too few digits"],
		["FI12345671", "VAT number"],
		["", "empty"],
	])("rejects %j (%s)", (id) => {
		expect(isValidBusinessId(id)).toBe(false);
	});

	it("rejects every check digit when the remainder is 1", () => {
		for (let digit = 0; digit <= 9; digit++) {
			expect(isValidBusinessId(`1001000-${digit}`)).toBe(false);
		}
	});
});

describe("businessFormSchema website", () => {
	const parse = (website: string) =>
		businessFormSchema.safeParse({
			name: "Esimerkkikauppa Oy",
			businessId: "1234567-1",
			city: "",
			website,
		});

	it.each([
		"",
		"https://esimerkki.example",
		"http://esimerkki.example/pyorat?sivu=1",
		"HTTPS://esimerkki.example",
	])("accepts %j", (website) => {
		expect(parse(website).success).toBe(true);
	});

	it.each([
		"esimerkki.example",
		"javascript:alert(1)",
		"data:text/html,hei",
		"ftp://esimerkki.example",
		"//esimerkki.example",
		"https:esimerkki.example",
		"https://",
		"https://esimerkki.example/a b",
		`https://esimerkki.example/${"a".repeat(200)}`,
	])("rejects %j", (website) => {
		expect(parse(website).success).toBe(false);
	});
});
