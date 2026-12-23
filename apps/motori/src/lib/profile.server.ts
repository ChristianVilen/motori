/**
 * Profile module — server only.
 * Owns all reads and writes of the `profile` table (ADR-0001 style: POJOs out,
 * intent-based reads, explicit side effects). Routes stay thin wrappers.
 */
import { sql } from "kysely";
import { type BusinessDetails, type BusinessFormData, toBusinessDetails } from "~/lib/business";
import { db } from "~/lib/db/index";
import type { Profile } from "~/lib/db/schema";
import { getOwnerActiveListings } from "~/lib/listings-owner";

export type ProfileEditView = Pick<Profile, "display_name" | "city" | "phone" | "show_phone">;

export async function getProfileForEdit(userId: string): Promise<ProfileEditView | null> {
	const profile = await db
		.selectFrom("profile")
		.select(["display_name", "city", "phone", "show_phone"])
		.where("user_id", "=", userId)
		.executeTakeFirst();
	return profile ?? null;
}

/**
 * Public view: safe columns only — never leaks phone or terms_accepted_at.
 * member_since is the auth user's sign-up date; profile.created_at lags it (lazy row).
 */
export async function getPublicProfile(userId: string) {
	const row = await db
		.selectFrom("profile")
		.innerJoin("user", "user.id", "profile.user_id")
		.select([
			"profile.user_id",
			"profile.display_name",
			"profile.city",
			"profile.business_name",
			"profile.business_id",
			"profile.business_website",
			"user.createdAt as member_since",
		])
		.where("profile.user_id", "=", userId)
		.executeTakeFirst();

	if (!row) {
		return null;
	}

	const business = toBusinessDetails(row);
	const profile = {
		user_id: row.user_id,
		display_name: business?.name ?? row.display_name,
		city: row.city,
		member_since: row.member_since,
	};
	const { listings, images } = await getOwnerActiveListings(userId);

	return { profile, business, listings, images };
}

/** Admin only. A new row gets no terms_accepted_at: an admin cannot accept the terms for the user. */
export async function saveBusiness(userId: string, input: BusinessFormData): Promise<void> {
	const business = {
		account_type: "business",
		business_name: input.name,
		business_id: input.businessId,
		business_website: input.website || null,
		city: input.city || null,
	} as const;
	await db
		.insertInto("profile")
		.values({ user_id: userId, display_name: input.name, language: "fi", ...business })
		.onConflict((oc) => oc.column("user_id").doUpdateSet({ ...business, updated_at: new Date() }))
		.execute();
}

/** Admin only. The city stays: it is also a private profile's field. */
export async function removeBusiness(userId: string): Promise<void> {
	await db
		.updateTable("profile")
		.set({
			account_type: "private",
			business_name: null,
			business_id: null,
			business_website: null,
			updated_at: new Date(),
		})
		.where("user_id", "=", userId)
		.execute();
}

/** Null unless the user exists, is a business and is not banned. */
export async function getActiveBusiness(userId: string): Promise<BusinessDetails | null> {
	const row = await db
		.selectFrom("profile")
		.innerJoin("user", "user.id", "profile.user_id")
		.select(["profile.business_name", "profile.business_id", "profile.business_website"])
		.where("profile.user_id", "=", userId)
		.where("user.banned", "=", false)
		.executeTakeFirst();
	return row ? toBusinessDetails(row) : null;
}

export async function getBusinessesForAdmin(userIds: string[]) {
	if (userIds.length === 0) {
		return [];
	}
	return db
		.selectFrom("profile")
		.select(["user_id", "city", "business_name", "business_id", "business_website"])
		.where("user_id", "in", userIds)
		.execute();
}

/**
 * First-login completion flow. Stamps terms_accepted_at — also on an existing
 * row where it is still null (the row may have been created via settings,
 * which never touches terms) — but never overwrites the original timestamp.
 */
export async function completeProfile(
	userId: string,
	input: { displayName: string; city: string; phone: string },
): Promise<void> {
	await db
		.insertInto("profile")
		.values({
			user_id: userId,
			display_name: input.displayName,
			city: input.city || null,
			phone: input.phone || null,
			language: "fi",
			terms_accepted_at: new Date(),
		})
		.onConflict((oc) =>
			oc.column("user_id").doUpdateSet({
				display_name: input.displayName,
				city: input.city || null,
				phone: input.phone || null,
				terms_accepted_at: sql<Date>`coalesce(profile.terms_accepted_at, now())`,
				updated_at: new Date(),
			}),
		)
		.execute();
}

/**
 * The seller step of the listing form. An existing profile keeps its name, city and phone:
 * the seller may not know that the address already has an account.
 */
export async function ensureProfile(userId: string, displayName: string): Promise<void> {
	await db
		.insertInto("profile")
		.values({
			user_id: userId,
			display_name: displayName,
			language: "fi",
			terms_accepted_at: new Date(),
		})
		.onConflict((oc) =>
			oc.column("user_id").doUpdateSet({
				terms_accepted_at: sql<Date>`coalesce(profile.terms_accepted_at, now())`,
				updated_at: new Date(),
			}),
		)
		.execute();
}

/**
 * Password accounts accepted the terms on the registration page. An account made with an
 * email code has not seen them before its profile exists.
 */
export async function mustAcceptTerms(userId: string): Promise<boolean> {
	const [profile, passwordAccount] = await Promise.all([
		db
			.selectFrom("profile")
			.select("terms_accepted_at")
			.where("user_id", "=", userId)
			.executeTakeFirst(),
		db
			.selectFrom("account")
			.select("id")
			.where("userId", "=", userId)
			.where("providerId", "=", "credential")
			.executeTakeFirst(),
	]);
	return !profile?.terms_accepted_at && !passwordAccount;
}

/** Saves the number and shows it to buyers: the seller is asked for exactly that. */
export async function sharePhone(userId: string, phone: string): Promise<void> {
	await db
		.updateTable("profile")
		.set({ phone, show_phone: true, updated_at: new Date() })
		.where("user_id", "=", userId)
		.execute();
}

/** Settings save. Never touches terms_accepted_at. */
export async function updateSettings(
	userId: string,
	input: { displayName: string; city: string; phone: string; showPhone: boolean },
): Promise<void> {
	await db
		.insertInto("profile")
		.values({
			user_id: userId,
			display_name: input.displayName,
			city: input.city || null,
			phone: input.phone || null,
			show_phone: input.showPhone,
			language: "fi",
		})
		.onConflict((oc) =>
			oc.column("user_id").doUpdateSet({
				display_name: input.displayName,
				city: input.city || null,
				phone: input.phone || null,
				show_phone: input.showPhone,
				updated_at: new Date(),
			}),
		)
		.execute();
}
