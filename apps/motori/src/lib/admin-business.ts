import { createServerFn } from "@tanstack/react-start";
import { requireAdmin } from "~/lib/admin";
import { businessFormSchema } from "~/lib/business";
import { AppError } from "~/lib/errors";
import { getValidationT } from "~/lib/i18n/validation";
import { getOwnerNumbers, sumNumbers } from "~/lib/listing-numbers.server";
import { createListing } from "~/lib/listings-commands";
import { log } from "~/lib/log";
import { EVENTS } from "~/lib/log/events";
import { csrfOnly } from "~/lib/middleware";
import { getActiveBusiness, removeBusiness, saveBusiness } from "~/lib/profile.server";
import type { ListingFormData } from "~/lib/validators";
import { listingFormSchema } from "~/lib/validators";
import { z } from "~/lib/zod";

const userIdSchema = z.string().min(1).max(100);

export const saveBusinessFn = createServerFn({ method: "POST" })
	.middleware(csrfOnly())
	.validator(z.object({ userId: userIdSchema, business: businessFormSchema }))
	.handler(async ({ data }) => {
		const session = await requireAdmin();
		await saveBusiness(data.userId, data.business);
		log.event(EVENTS.account.business_saved, { userId: data.userId, adminId: session.user.id });
	});

export const removeBusinessFn = createServerFn({ method: "POST" })
	.middleware(csrfOnly())
	.validator(z.object({ userId: userIdSchema }))
	.handler(async ({ data }) => {
		const session = await requireAdmin();
		await removeBusiness(data.userId);
		log.event(EVENTS.account.business_removed, { userId: data.userId, adminId: session.user.id });
	});

export const getBusinessFn = createServerFn({ method: "GET" })
	.validator(userIdSchema)
	.handler(async ({ data: userId }) => {
		await requireAdmin();
		return getActiveBusiness(userId);
	});

/** The numbers of all listings of the business together, also sold, expired and removed ones. */
export const getBusinessNumbersFn = createServerFn({ method: "GET" })
	.validator(userIdSchema)
	.handler(async ({ data: userId }) => {
		await requireAdmin();
		const business = await getActiveBusiness(userId);
		return business
			? { business, numbers: sumNumbers(Object.values(await getOwnerNumbers(userId))) }
			: null;
	});

export const createBusinessListingFn = createServerFn({ method: "POST" })
	.middleware(csrfOnly())
	.validator((data: { userId: string; form: ListingFormData }) => ({
		userId: userIdSchema.parse(data.userId),
		form: listingFormSchema(getValidationT()).parse(data.form),
	}))
	.handler(async ({ data }) => {
		const session = await requireAdmin();
		if (!(await getActiveBusiness(data.userId))) {
			throw new AppError("business.not_found");
		}

		const result = await createListing(data.userId, data.form, session.user.id);

		log.event(EVENTS.listing.created_by_admin, {
			listingId: result.id,
			ownerId: data.userId,
			adminId: session.user.id,
		});

		return result;
	});
