// src/routes/profiili/$userId.tsx
// Public user profile: name, location, business details and active listings.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { ArrowLeft, MapPin } from "lucide-react";
import { ListingCard } from "~/components/listings/listing-card";
import { BusinessBadge, BusinessFacts, SellerAvatar } from "~/components/listings/seller-card";
import { ReportButton } from "~/components/report-button";
import { SITE_NAME } from "~/lib/constants";
import type { ListingImage } from "~/lib/db/schema";
import { formatDate, useTranslation } from "~/lib/i18n";
import { getPublicProfile } from "~/lib/profile.server";
import { getSession } from "~/lib/session";

const getPublicProfileFn = createServerFn({ method: "GET" })
	.validator((userId: string) => userId)
	.handler(async ({ data: userId }) => getPublicProfile(userId));

function NotFoundProfile() {
	const { t } = useTranslation("profile");
	return (
		<div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
			<h1 className="font-heading text-2xl font-bold text-foreground">
				{t("publicProfile.notFound")}
			</h1>
			<Link to="/" className="text-sm text-foreground underline">
				{t("publicProfile.notFoundBack")}
			</Link>
		</div>
	);
}

export const Route = createFileRoute("/profiili/$userId")({
	loader: async ({ params }) => {
		const [result, session] = await Promise.all([
			getPublicProfileFn({ data: params.userId }),
			getSession(),
		]);
		if (!result) {
			throw notFound();
		}
		return { ...result, session };
	},
	head: ({ loaderData }) => {
		const name = loaderData?.profile?.display_name;
		return {
			meta: [{ title: name ? `${name} — ${SITE_NAME}` : `Profiili — ${SITE_NAME}` }],
		};
	},
	component: PublicProfilePage,
	notFoundComponent: NotFoundProfile,
});

function PublicProfilePage() {
	const { t, i18n } = useTranslation(["profile", "listings"]);
	const { profile, business, listings, images, session } = Route.useLoaderData();
	const isOwnProfile = session?.user.id === profile.user_id;
	const imagesByListing = new Map<string, ListingImage[]>();
	for (const img of images) {
		const arr = imagesByListing.get(img.listing_id) ?? [];
		arr.push(img);
		imagesByListing.set(img.listing_id, arr);
	}

	const memberSince = formatDate(new Date(profile.member_since), i18n.language, {
		year: "numeric",
	});

	return (
		<div className="min-h-screen bg-background">
			<div className="mx-auto max-w-[1304px] px-4 py-8 lg:px-8">
				<Link
					to="/"
					className="mb-6 flex items-center gap-1 text-sm text-muted hover:text-foreground"
				>
					<ArrowLeft className="h-4 w-4" />
					{t("publicProfile.back")}
				</Link>

				{/* Header */}
				<div
					data-testid="seller-header"
					className="mb-8 flex items-start gap-4 border-b border-border pb-6"
				>
					<SellerAvatar name={profile.display_name} large />
					<div className="min-w-0">
						<h1 className="break-words text-2xl font-bold text-foreground">
							{profile.display_name}
						</h1>
						{business ? (
							<p className="mt-1">
								<BusinessBadge />
							</p>
						) : null}
						<div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
							{!!profile.city && (
								<span className="flex items-center gap-1">
									<MapPin className="h-3 w-3" />
									{profile.city}
								</span>
							)}
							<span>{t("listings:detail.memberSince", { year: memberSince })}</span>
							{business ? <BusinessFacts business={business} /> : null}
						</div>
						{!!session && !isOwnProfile && (
							<div className="mt-3">
								<ReportButton targetType="user" targetId={profile.user_id} />
							</div>
						)}
					</div>
				</div>
				{/* Listings */}
				<h2 className="mb-4 text-sm font-semibold text-foreground">
					{t("publicProfile.listingsHeading", { count: listings.length })}
				</h2>
				{listings.length === 0 ? (
					<p className="text-sm text-muted">{t("publicProfile.noListings")}</p>
				) : (
					<div className="listing-grid">
						{listings.map((listing) => (
							<ListingCard
								key={listing.id}
								listing={listing}
								images={imagesByListing.get(listing.id) ?? []}
								makeSlug={listing.makeSlug}
								modelName={listing.modelName}
							/>
						))}
					</div>
				)}
			</div>
		</div>
	);
}
