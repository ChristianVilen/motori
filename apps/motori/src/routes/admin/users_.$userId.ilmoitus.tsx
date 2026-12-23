// Trailing underscore on users_ opts out of users.tsx as parent layout.
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { ListingForm } from "~/components/listings/listing-form";
import { createBusinessListingFn, getBusinessFn } from "~/lib/admin-business";
import { categoryDetailPath } from "~/lib/category-routes";
import { useTranslation } from "~/lib/i18n";
import { computeListingSlug } from "~/lib/slug";
import type { ListingFormData } from "~/lib/validators";

export const Route = createFileRoute("/admin/users_/$userId/ilmoitus")({
	loader: async ({ params }) => {
		const business = await getBusinessFn({ data: params.userId });
		if (!business) {
			throw notFound();
		}
		return business;
	},
	component: NewBusinessListingPage,
	notFoundComponent: () => (
		<div>
			<BackToUsers />
			<h1 className="text-xl font-bold text-foreground">Business account not found</h1>
			<p className="mt-1 text-sm text-muted">
				The user does not exist, is not a business, or is banned.
			</p>
		</div>
	),
});

function BackToUsers() {
	return (
		<Link
			to="/admin/users"
			search={{ search: undefined, page: 1 }}
			className="mb-4 flex min-h-6 items-center gap-1 text-sm text-muted hover:text-foreground"
		>
			<ArrowLeft className="h-4 w-4" />
			Users
		</Link>
	);
}

function NewBusinessListingPage() {
	const { t } = useTranslation("listings");
	const business = Route.useLoaderData();
	const { userId } = Route.useParams();
	const navigate = useNavigate();

	async function handleSubmit(form: ListingFormData) {
		const result = await createBusinessListingFn({ data: { userId, form } });
		const slug = computeListingSlug(result.makeSlug, result.modelName, result.city);
		navigate({ href: categoryDetailPath(form.category, result.shortId, slug), replace: true });
		toast.success(t("create.published"));
	}

	return (
		<div className="mx-auto max-w-2xl">
			<BackToUsers />
			<div className="mb-6">
				<h1 className="break-words text-xl font-bold text-foreground">
					New listing for {business.name}
				</h1>
				<p className="mt-1 text-sm text-muted">
					Y-tunnus {business.businessId}. The listing is saved to this business, and buyers see it
					as the seller.
				</p>
			</div>
			<ListingForm
				imageOwnerId={userId}
				onSubmit={handleSubmit}
				submitLabel={t("create.submitLabel")}
			/>
		</div>
	);
}
