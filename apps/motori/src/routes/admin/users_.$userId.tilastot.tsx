// Trailing underscore on users_ opts out of users.tsx as parent layout.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ListingNumbersTable } from "~/components/listings/listing-numbers-table";
import { getBusinessNumbersFn } from "~/lib/admin-business";

export const Route = createFileRoute("/admin/users_/$userId/tilastot")({
	loader: async ({ params }) => {
		const result = await getBusinessNumbersFn({ data: params.userId });
		if (!result) {
			throw notFound();
		}
		return result;
	},
	component: BusinessStatisticsPage,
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

function BusinessStatisticsPage() {
	const { business, numbers } = Route.useLoaderData();

	return (
		<div className="mx-auto max-w-2xl">
			<BackToUsers />
			<h1 className="break-words text-xl font-bold text-foreground">
				Statistics for {business.name}
			</h1>
			<p className="mt-1 mb-6 text-sm text-muted">
				Y-tunnus {business.businessId}. All listings of the business together, also sold, expired
				and removed ones.
			</p>
			<div className="rounded-lg border border-border bg-white p-6">
				<ListingNumbersTable
					numbers={numbers}
					caption={`Statistics for ${business.name}`}
					periods={["7 days", "30 days", "Total"]}
					labels={{
						views: "Views",
						phoneViews: "Phone number views",
						conversations: "Conversations",
					}}
					locale="en"
					className="text-sm"
				/>
			</div>
		</div>
	);
}
