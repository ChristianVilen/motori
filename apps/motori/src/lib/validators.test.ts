import { describe, expect, it } from "vitest";
import {
	browseSearchSchema,
	countActiveFilters,
	listingFormSchema,
	savedSearchParamsSchema,
	validateFinnishPhone,
} from "./validators";

describe("listingFormSchema", () => {
	const validImages = [{ url: "https://storage.example.com/a.webp", thumbnail_url: null }];

	const validSale = {
		category: "sale",
		images: validImages,
		title: "Honda CBR650R hyväkuntoinen",
		make_id: "some-uuid",
		model_id: "model-uuid",
		year: 2020,
		motorcycle_type: "sport",
		condition: "good",
		km_driven: 12000,
		price: 7500,
		city: "Helsinki",
		region: "uusimaa",
		description: "Tämä on kuvaus joka on tarpeeksi pitkä validointia varten",
	};

	it("accepts a valid sale listing", () => {
		expect(listingFormSchema().safeParse(validSale).success).toBe(true);
	});

	it("requires make_id", () => {
		const result = listingFormSchema().safeParse({ ...validSale, make_id: "" });
		expect(result.success).toBe(false);
		if (!result.success) {
			expect(result.error.issues.some((i) => i.path.includes("make_id"))).toBe(true);
		}
	});

	it("requires km_driven for sale", () => {
		for (const km_driven of [undefined, null]) {
			const result = listingFormSchema().safeParse({ ...validSale, km_driven });
			expect(result.success).toBe(false);
			if (!result.success) {
				expect(result.error.issues.some((i) => i.path.includes("km_driven"))).toBe(true);
			}
		}
	});

	it("requires model_id for sale", () => {
		for (const model_id of [undefined, null, ""]) {
			const result = listingFormSchema().safeParse({ ...validSale, model_id });
			expect(result.success).toBe(false);
			if (!result.success) {
				expect(result.error.issues.some((i) => i.path.includes("model_id"))).toBe(true);
			}
		}
	});

	it("accepts sale detail fields", () => {
		const result = listingFormSchema().safeParse({
			...validSale,
			color: "punainen/musta",
			owner_count: 2,
			power_kw: 70,
			trade_possible: true,
		});
		expect(result.success).toBe(true);
	});

	it("defaults trade_possible to false", () => {
		const result = listingFormSchema().safeParse(validSale);
		expect(result.success).toBe(true);
		if (result.success && result.data.category === "sale") {
			expect(result.data.trade_possible).toBe(false);
		}
	});

	it("rejects out-of-bounds sale detail fields", () => {
		expect(listingFormSchema().safeParse({ ...validSale, owner_count: 0 }).success).toBe(false);
		expect(listingFormSchema().safeParse({ ...validSale, owner_count: 100 }).success).toBe(false);
		expect(listingFormSchema().safeParse({ ...validSale, power_kw: 0 }).success).toBe(false);
		expect(listingFormSchema().safeParse({ ...validSale, power_kw: 501 }).success).toBe(false);
		expect(listingFormSchema().safeParse({ ...validSale, color: "x".repeat(31) }).success).toBe(
			false,
		);
	});

	const validGear = {
		category: "gear",
		images: validImages,
		title: "Shoei NXR2 kypärä myynnissä",
		gear_type: "helmet",
		condition: "good",
		price: 300,
		city: "Helsinki",
		region: "uusimaa",
		description: "Tämä on kuvaus joka on tarpeeksi pitkä validointia varten",
	};

	it("accepts gear size from the enum and null", () => {
		expect(listingFormSchema().safeParse({ ...validGear, size: "M" }).success).toBe(true);
		expect(listingFormSchema().safeParse({ ...validGear, size: "muu" }).success).toBe(true);
		expect(listingFormSchema().safeParse({ ...validGear, size: null }).success).toBe(true);
		expect(listingFormSchema().safeParse(validGear).success).toBe(true);
	});

	it("rejects gear size outside the enum", () => {
		expect(listingFormSchema().safeParse({ ...validGear, size: "medium" }).success).toBe(false);
		expect(listingFormSchema().safeParse({ ...validGear, size: "57-58cm" }).success).toBe(false);
	});

	it("accepts optional gear brand within bounds", () => {
		expect(listingFormSchema().safeParse({ ...validGear, brand: "Shoei" }).success).toBe(true);
		expect(listingFormSchema().safeParse({ ...validGear, brand: "x".repeat(51) }).success).toBe(
			false,
		);
	});

	const validPart = {
		category: "part",
		images: validImages,
		title: "CBR650R jarrulevyt eteen",
		part_category: "brakes",
		condition: "good",
		price: 120,
		city: "Helsinki",
		region: "uusimaa",
		description: "Tämä on kuvaus joka on tarpeeksi pitkä validointia varten",
	};

	it("accepts optional part oem_number within bounds", () => {
		expect(
			listingFormSchema().safeParse({ ...validPart, oem_number: "45251-MKN-D51" }).success,
		).toBe(true);
		expect(
			listingFormSchema().safeParse({ ...validPart, oem_number: "x".repeat(51) }).success,
		).toBe(false);
	});

	it("accepts compatible_model_id for parts", () => {
		expect(
			listingFormSchema().safeParse({
				...validPart,
				compatible_make_id: "make-uuid",
				compatible_model_id: "model-uuid",
			}).success,
		).toBe(true);
		expect(listingFormSchema().safeParse({ ...validPart, compatible_model_id: null }).success).toBe(
			true,
		);
	});

	function firstMessageFor(input: unknown, field: string): string | undefined {
		const result = listingFormSchema().safeParse(input);
		if (result.success) {
			return undefined;
		}
		return result.error.issues.find((i) => i.path[0] === field)?.message;
	}

	it("requires images even when the field is omitted (no default bypass)", () => {
		const { images: _images, ...withoutImages } = validSale;
		const result = listingFormSchema().safeParse(withoutImages);
		expect(result.success).toBe(false);
	});

	it("requires at least one image in Finnish", () => {
		expect(firstMessageFor({ ...validSale, images: [] }, "images")).toBe(
			"Lisää vähintään yksi kuva",
		);
	});

	it("accepts a listing with one image", () => {
		expect(
			listingFormSchema().safeParse({
				...validSale,
				images: [{ url: "https://storage.example.com/a.webp", thumbnail_url: null }],
			}).success,
		).toBe(true);
	});

	it("reports missing sale price in Finnish", () => {
		expect(firstMessageFor({ ...validSale, price: 0 }, "price")).toBe("Hinta on pakollinen");
		expect(firstMessageFor({ ...validSale, price: "" }, "price")).toBe("Hinta on pakollinen");
		expect(firstMessageFor({ ...validSale, price: undefined }, "price")).toBe(
			"Hinta on pakollinen",
		);
	});

	it("reports invalid sale price in Finnish", () => {
		expect(firstMessageFor({ ...validSale, price: 7.5 }, "price")).toBe("Virheellinen hinta");
		expect(firstMessageFor({ ...validSale, price: 2_000_000 }, "price")).toBe("Virheellinen hinta");
	});

	it("reports missing gear and part price in Finnish", () => {
		expect(firstMessageFor({ ...validGear, price: 0 }, "price")).toBe("Hinta on pakollinen");
		expect(firstMessageFor({ ...validPart, price: 0 }, "price")).toBe("Hinta on pakollinen");
	});

	const requiredDetails = {
		sale: {
			category: "sale",
			images: validImages,
			title: "Honda CBR650R 2020",
			make_id: "some-uuid",
			model_id: "model-uuid",
			year: 2020,
			km_driven: 12000,
			price: 7500,
			city: "Helsinki",
			region: "uusimaa",
		},
		gear: {
			category: "gear",
			images: validImages,
			title: "Shoei NXR2",
			gear_type: "helmet",
			price: 300,
			city: "Helsinki",
			region: "uusimaa",
		},
		part: {
			category: "part",
			images: validImages,
			title: "CBR650R jarrulevyt",
			part_category: "brakes",
			price: 120,
			city: "Helsinki",
			region: "uusimaa",
		},
	};

	describe.each(Object.entries(requiredDetails))("required details for %s", (category, input) => {
		it("are enough on their own", () => {
			const result = listingFormSchema().safeParse(input);
			expect(result.error?.issues).toBeUndefined();
			expect(result.data).toMatchObject({ description: "", condition: null });
			if (category === "sale") {
				expect(result.data).toMatchObject({ motorcycle_type: null });
			}
		});

		it.each(Object.keys(input).filter((key) => key !== "category"))("include %s", (field) => {
			const result = listingFormSchema().safeParse({ ...input, [field]: undefined });
			expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field);
		});

		it("still reject a too long description and an unknown condition", () => {
			expect(firstMessageFor({ ...input, description: "x".repeat(5001) }, "description")).toBe(
				"Virheellinen arvo",
			);
			expect(firstMessageFor({ ...input, condition: "mint" }, "condition")).toBe(
				"Virheellinen arvo",
			);
			expect(listingFormSchema().safeParse({ ...input, description: "Siisti" }).success).toBe(true);
		});
	});

	it("reports missing gear_type in Finnish", () => {
		expect(firstMessageFor({ ...validGear, gear_type: "" }, "gear_type")).toBe("Valitse tyyppi");
	});

	it("reports missing part_category in Finnish", () => {
		expect(firstMessageFor({ ...validPart, part_category: "" }, "part_category")).toBe(
			"Valitse osakategoria",
		);
	});

	it("reports missing year in Finnish", () => {
		expect(firstMessageFor({ ...validSale, year: "" }, "year")).toBe("Vuosimalli on pakollinen");
		expect(firstMessageFor({ ...validSale, year: undefined }, "year")).toBe(
			"Vuosimalli on pakollinen",
		);
	});

	it("reports out-of-range numeric details in Finnish", () => {
		expect(firstMessageFor({ ...validSale, km_driven: 12000.5 }, "km_driven")).toBe(
			"Virheellinen arvo",
		);
		expect(firstMessageFor({ ...validSale, km_driven: 1_000_000 }, "km_driven")).toBe(
			"Virheellinen arvo",
		);
		expect(firstMessageFor({ ...validSale, engine_cc: 30 }, "engine_cc")).toBe("Virheellinen arvo");
		expect(firstMessageFor({ ...validSale, owner_count: 100 }, "owner_count")).toBe(
			"Virheellinen arvo",
		);
		expect(firstMessageFor({ ...validSale, power_kw: 501 }, "power_kw")).toBe("Virheellinen arvo");
	});
});

describe("validateFinnishPhone", () => {
	it("accepts valid +358 numbers", () => {
		expect(validateFinnishPhone("+358401234567")).toBe("+358401234567");
	});

	it("accepts valid 0-prefixed numbers", () => {
		expect(validateFinnishPhone("0401234567")).toBe("0401234567");
	});

	it("accepts numbers with spaces and dashes", () => {
		expect(validateFinnishPhone("040-123 4567")).toBe("040-123 4567");
	});

	it("trims whitespace", () => {
		expect(validateFinnishPhone("  0401234567  ")).toBe("0401234567");
	});

	it("allows empty string (optional field)", () => {
		expect(validateFinnishPhone("")).toBe("");
	});

	it("throws on invalid format", () => {
		expect(() => validateFinnishPhone("12345")).toThrow();
	});

	it("throws with custom error message", () => {
		expect(() => validateFinnishPhone("abc", "Custom error")).toThrow("Custom error");
	});
});

describe("browseSearchSchema", () => {
	it("accepts empty object", () => {
		expect(browseSearchSchema.safeParse({}).success).toBe(true);
	});

	it("accepts valid part_category", () => {
		expect(browseSearchSchema.safeParse({ part_category: "brakes" }).success).toBe(true);
	});

	it("rejects unknown part_category", () => {
		expect(browseSearchSchema.safeParse({ part_category: "wheels" }).success).toBe(false);
	});

	it("accepts valid size", () => {
		expect(browseSearchSchema.safeParse({ size: "M" }).success).toBe(true);
	});

	it("rejects unknown size", () => {
		expect(browseSearchSchema.safeParse({ size: "XXXL" }).success).toBe(false);
	});

	it("accepts valid km_max", () => {
		expect(browseSearchSchema.safeParse({ km_max: 50000 }).success).toBe(true);
	});

	it("rejects negative km_max", () => {
		expect(browseSearchSchema.safeParse({ km_max: -1 }).success).toBe(false);
	});
});

describe("savedSearchParamsSchema", () => {
	it("strips cursor, view, and city", () => {
		const result = savedSearchParamsSchema.safeParse({
			q: "cb500",
			cursor: "abc123",
			view: "map",
			city: "Helsinki",
		});
		expect(result.success).toBe(true);
		if (result.success) {
			expect(result.data).not.toHaveProperty("cursor");
			expect(result.data).not.toHaveProperty("view");
			expect(result.data).not.toHaveProperty("city");
			expect(result.data.q).toBe("cb500");
		}
	});

	it("accepts a full representative filter set", () => {
		const result = savedSearchParamsSchema.safeParse({
			q: "cb500",
			region: "uusimaa",
			make: "Honda",
			price_min: 20,
			price_max: 200,
			type: ["naked", "sport"],
			sort: "price_asc",
		});
		expect(result.success).toBe(true);
	});
});

describe("countActiveFilters", () => {
	it("returns 0 for empty search", () => {
		expect(countActiveFilters({})).toBe(0);
	});

	it("counts each motorcycle filter", () => {
		expect(
			countActiveFilters({
				region: "uusimaa",
				type: ["naked", "sport"],
				license: ["A"],
				price_min: 10,
				price_max: 100,
				cc_min: 125,
				cc_max: 600,
				year_min: 2015,
				year_max: 2023,
				make: "honda",
			}),
		).toBe(11);
	});

	it("counts new category-specific filters", () => {
		expect(
			countActiveFilters({
				gear_type: "helmet",
				condition: "good",
				part_category: "brakes",
				size: "L",
				km_max: 30000,
			}),
		).toBe(5);
	});

	it("does not count undefined optional fields", () => {
		expect(countActiveFilters({ region: undefined, type: undefined })).toBe(0);
	});
});
