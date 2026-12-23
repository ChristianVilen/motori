import { createServerFn } from "@tanstack/react-start";
import { AppError } from "~/lib/errors";
import { protectedMutation } from "~/lib/middleware";
import {
	ensureProfile,
	getProfileForEdit,
	mustAcceptTerms,
	sharePhone,
} from "~/lib/profile.server";
import { getSession, requireUserId } from "~/lib/session";
import { validateFinnishPhone } from "~/lib/validators";

/** What the listing form still has to ask from the person who fills it in. */
export interface Seller {
	/** Null when nobody is signed in. */
	email: string | null;
	name: string;
	verified: boolean;
	/** False also when an admin made the profile and the user has not accepted the terms yet. */
	hasProfile: boolean;
}

export const getSeller = createServerFn({ method: "GET" }).handler(async (): Promise<Seller> => {
	const session = await getSession();
	if (!session) {
		return { email: null, name: "", verified: false, hasProfile: false };
	}
	const { id, email, name, emailVerified } = session.user;
	const [profile, askTerms] = await Promise.all([getProfileForEdit(id), mustAcceptTerms(id)]);
	return { email, name, verified: emailVerified, hasProfile: profile !== null && !askTerms };
});

export const ensureSellerProfile = createServerFn({ method: "POST" })
	.middleware(protectedMutation("seller-profile", 10, 60))
	.validator((data: { displayName: string; termsAccepted: boolean }) => {
		const displayName = data.displayName.trim();
		if (!displayName) {
			throw new AppError("profile.display_name_required", { field: "displayName" });
		}
		if (data.termsAccepted !== true) {
			throw new AppError("profile.terms_required", { field: "termsAccepted" });
		}
		return { displayName };
	})
	.handler(async ({ data }) => {
		await ensureProfile(await requireUserId(), data.displayName);
	});

export const sharePhoneFn = createServerFn({ method: "POST" })
	.middleware(protectedMutation("share-phone", 5, 60))
	.validator((raw: string) => {
		const phone = validateFinnishPhone(raw);
		if (!phone) {
			throw new Error("Phone number is required");
		}
		return phone;
	})
	.handler(async ({ data }) => {
		await sharePhone(await requireUserId(), data);
	});
