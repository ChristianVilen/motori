import type { Profile } from "~/lib/db/schema";
import { z } from "~/lib/zod";

export interface BusinessDetails {
	name: string;
	/** Y-tunnus, for example 1234567-1. */
	businessId: string;
	website: string | null;
}

/** Null for a private account: a database check keeps its business columns empty. */
export function toBusinessDetails(
	row: Pick<Profile, "business_name" | "business_id" | "business_website">,
): BusinessDetails | null {
	return row.business_name && row.business_id
		? { name: row.business_name, businessId: row.business_id, website: row.business_website }
		: null;
}

const CHECK_WEIGHTS = [7, 9, 10, 5, 8, 4, 2];

export function isValidBusinessId(value: string): boolean {
	const match = /^(\d{7})-(\d)$/.exec(value);
	if (!match) {
		return false;
	}
	const sum = CHECK_WEIGHTS.reduce((acc, weight, i) => acc + weight * Number(match[1][i]), 0);
	const remainder = sum % 11;
	// Remainder 1 would need the check digit 10, so those numbers are never given out.
	return remainder !== 1 && Number(match[2]) === (remainder === 0 ? 0 : 11 - remainder);
}

function isWebsite(value: string): boolean {
	return /^https?:\/\/\S+$/i.test(value) && URL.canParse(value);
}

/** Only the admin pages use this form, so the messages are in English. */
export const businessFormSchema = z.object({
	name: z.string().trim().min(1, "Enter the business name").max(100, "The name is too long"),
	businessId: z
		.string()
		.trim()
		.refine(isValidBusinessId, "Enter a valid Y-tunnus, for example 1234567-1"),
	city: z.string().trim().max(100),
	website: z
		.string()
		.trim()
		.max(200, "The address is too long")
		.refine((v) => v === "" || isWebsite(v), "Enter a full address that starts with https://"),
});

export type BusinessFormData = z.infer<typeof businessFormSchema>;
