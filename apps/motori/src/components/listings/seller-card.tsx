import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { BusinessDetails } from "~/lib/business";
import { useTranslation } from "~/lib/i18n";
import type { ListingForDisplay } from "~/lib/listings-detail";

export function SellerAvatar({ name, large = false }: { name: string; large?: boolean }) {
	return (
		<span
			aria-hidden="true"
			className={`grid shrink-0 place-items-center rounded-full bg-muted-light font-heading font-bold text-foreground ${large ? "size-16 text-2xl" : "size-11 text-lg"}`}
		>
			{Array.from(name.trim())[0]?.toLocaleUpperCase()}
		</span>
	);
}

export function BusinessBadge() {
	const { t } = useTranslation("listings");
	return (
		<span className="shrink-0 rounded-full bg-muted-light px-2 py-0.5 font-sans text-xs font-semibold text-foreground">
			{t("card.businessBadge")}
		</span>
	);
}

export function BusinessFacts({ business }: { business: BusinessDetails }) {
	const { t } = useTranslation("listings");
	return (
		<>
			<span>{t("detail.businessId", { id: business.businessId })}</span>
			{!!business.website && (
				<a
					href={business.website}
					target="_blank"
					rel="noopener noreferrer nofollow"
					className="inline-flex min-h-6 items-center break-all text-foreground underline"
				>
					{business.website.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
				</a>
			)}
		</>
	);
}

export function SellerCard({ data }: { data: ListingForDisplay }) {
	const { t } = useTranslation("listings");
	const name = data.ownerName || t("detail.sellerLabel");
	const business = data.ownerBusiness;
	const box = "rounded-lg border border-border bg-card hover:border-foreground";
	const profileLink = (
		<Link
			data-testid="seller-profile-link"
			to="/profiili/$userId"
			params={{ userId: data.listing.owner_id }}
			className={`flex items-center gap-3 p-4 ${business ? "" : box}`}
		>
			<SellerAvatar name={name} />
			<div className="min-w-0 flex-1">
				<p className="break-words font-semibold">{name}</p>
				{business ? (
					<p className="mt-1">
						<BusinessBadge />
					</p>
				) : null}
				<p className="mt-1 text-[13px] text-muted">
					{data.ownerCity}
					{data.ownerCity && data.ownerSince ? " · " : ""}
					{!!data.ownerSince && (
						<span data-testid="seller-member-since">
							{t("detail.memberSince", { year: new Date(data.ownerSince).getFullYear() })}
						</span>
					)}
				</p>
			</div>
			<ChevronRight size={18} aria-hidden="true" className="shrink-0 text-muted" />
		</Link>
	);
	if (!business) {
		return profileLink;
	}
	return (
		<div data-testid="seller-card" className={box}>
			{profileLink}
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-4 py-3 text-[13px] text-muted">
				<BusinessFacts business={business} />
			</div>
		</div>
	);
}
