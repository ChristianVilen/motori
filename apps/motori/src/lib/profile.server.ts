/**
 * Profile module — server only.
 * Owns all reads and writes of the `profile` table (ADR-0001 style: POJOs out,
 * intent-based reads, explicit side effects). Routes stay thin wrappers.
 */
import { sql } from "kysely";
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
	const profile = await db
		.selectFrom("profile")
		.innerJoin("user", "user.id", "profile.user_id")
		.select([
			"profile.user_id",
			"profile.display_name",
			"profile.city",
			"user.createdAt as member_since",
		])
		.where("profile.user_id", "=", userId)
		.executeTakeFirst();

	if (!profile) {
		return null;
	}

	const { listings, images } = await getOwnerActiveListings(userId);

	return { profile, listings, images };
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
