import { TITLE_MAX_LENGTH } from "~/lib/constants";

export interface SaleTitleParts {
	make: string;
	model: string;
	year: number | "";
}

export function buildSaleTitle({ make, model, year }: SaleTitleParts): string {
	const suffix = year ? ` ${year}` : "";
	const name = [make, model].filter(Boolean).join(" ");
	return `${name.slice(0, TITLE_MAX_LENGTH - suffix.length).trimEnd()}${suffix}`.trim();
}

/** Follows the details for as long as the title still is the generated one. */
export function nextSaleTitle(current: string, prev: SaleTitleParts, next: SaleTitleParts): string {
	const isGenerated = current.trim() === "" || current === buildSaleTitle(prev);
	return isGenerated ? buildSaleTitle(next) : current;
}
