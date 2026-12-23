import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { sql } from "kysely";
import { requireAdmin } from "~/lib/admin";
import { formatNumber } from "~/lib/i18n";
import { getSiteStatistics } from "~/lib/statistics.server";
import { z } from "~/lib/zod";

const PERIODS = {
	"24h": { label: "24 hours", ms: 24 * 60 * 60 * 1000 },
	"7d": { label: "7 days", ms: 7 * 24 * 60 * 60 * 1000 },
	"30d": { label: "30 days", ms: 30 * 24 * 60 * 60 * 1000 },
} as const;

type Period = keyof typeof PERIODS;

const getStats = createServerFn({ method: "GET" })
	.validator((input: { period?: Period }) => input)
	.handler(async ({ data }) => {
		await requireAdmin();
		const period = data.period ?? "7d";
		const since = new Date(Date.now() - PERIODS[period].ms);

		const { db } = await import("~/lib/db/index");
		const [users, listings, signups, byStatus] = await Promise.all([
			db
				.selectFrom("user")
				.select(sql<number>`count(*)::int`.as("count"))
				.executeTakeFirstOrThrow(),
			db
				.selectFrom("listing")
				.select(sql<number>`count(*)::int`.as("count"))
				.executeTakeFirstOrThrow(),
			db
				.selectFrom("user")
				.select(sql<number>`count(*)::int`.as("count"))
				.where("createdAt", ">=", since)
				.executeTakeFirstOrThrow(),
			db
				.selectFrom("listing")
				.select(["status", sql<number>`count(*)::int`.as("count")])
				.groupBy("status")
				.execute(),
		]);

		return {
			totalUsers: users.count,
			totalListings: listings.count,
			signups: signups.count,
			period,
			listingsByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.count])) as Record<
				string,
				number
			>,
		};
	});

const VISITOR_PERIODS = {
	"7d": { label: "7 days", days: 7 },
	"30d": { label: "30 days", days: 30 },
	"12m": { label: "12 months", days: 365 },
} as const;

type VisitorPeriod = keyof typeof VISITOR_PERIODS;

const visitorPeriodSchema = z.enum(["7d", "30d", "12m"]);

const getVisitorStats = createServerFn({ method: "GET" })
	.validator(visitorPeriodSchema)
	.handler(async ({ data: period }) => {
		await requireAdmin();
		return getSiteStatistics(VISITOR_PERIODS[period].days);
	});

export const Route = createFileRoute("/admin/")({
	validateSearch: (
		search: Record<string, unknown>,
	): { period?: Period; visitors?: VisitorPeriod } => ({
		period: (search.period as Period) || undefined,
		visitors: visitorPeriodSchema.optional().catch(undefined).parse(search.visitors),
	}),
	loaderDeps: ({ search }) => search,
	loader: async ({ deps }) => {
		const [stats, visitors] = await Promise.all([
			getStats({ data: { period: deps.period } }),
			getVisitorStats({ data: deps.visitors ?? "7d" }),
		]);
		return { stats, visitors };
	},
	component: StatsPage,
});

function StatCard({
	label,
	value,
	note,
}: {
	label: string;
	value: number | string;
	note?: string;
}) {
	return (
		<div
			data-testid="admin-stat-card"
			data-label={label}
			className="rounded-lg border border-border bg-white p-6"
		>
			<p className="text-sm text-muted">{label}</p>
			<p data-testid="admin-stat-value" className="mt-1 text-3xl font-bold text-foreground">
				{value}
			</p>
			{note ? <p className="mt-1 text-xs text-muted">{note}</p> : null}
		</div>
	);
}

function TopList({ title, rows }: { title: string; rows: { value: string; visits: number }[] }) {
	return (
		<div className="rounded-lg border border-border bg-white p-6">
			<table className="w-full text-left text-sm">
				<caption className="mb-2 text-left text-sm text-muted">{title}</caption>
				<thead className="sr-only">
					<tr>
						<th>Name</th>
						<th>Visits</th>
					</tr>
				</thead>
				<tbody>
					{rows.map(({ value, visits }) => (
						<tr key={value} className="border-t border-border">
							<td className="py-1.5 break-all text-foreground">{value}</td>
							<td className="py-1.5 pl-4 text-right align-top font-medium tabular-nums">
								{formatNumber(visits, "en")}
							</td>
						</tr>
					))}
				</tbody>
			</table>
			{rows.length === 0 && <p className="text-sm text-muted">Nothing in this period.</p>}
		</div>
	);
}

function VisitorsSection() {
	const { visitors } = Route.useLoaderData();
	const { visitors: period } = Route.useSearch();
	const navigate = useNavigate({ from: "/admin/" });

	return (
		<section>
			<div className="mt-8 mb-4 flex items-center gap-3">
				<h2 className="text-lg font-semibold text-foreground">Visitors</h2>
				<select
					value={period ?? "7d"}
					onChange={(e) =>
						navigate({
							search: (prev) => ({ ...prev, visitors: e.target.value as VisitorPeriod }),
							resetScroll: false,
						})
					}
					className="rounded border border-border bg-white px-1.5 py-0.5 text-base text-muted md:text-xs"
					aria-label="Visitors time period"
				>
					{Object.entries(VISITOR_PERIODS).map(([key, { label }]) => (
						<option key={key} value={key}>
							{label}
						</option>
					))}
				</select>
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				<StatCard label="Visits" value={formatNumber(visitors.visits, "en")} />
				<StatCard
					label="Estimated visitors"
					value={formatNumber(visitors.visitors, "en")}
					note="Sum of daily visitors. A person who comes on two days counts twice."
				/>
			</div>
			<div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
				<TopList title="Sources" rows={visitors.topSources} />
				<TopList title="First pages" rows={visitors.topPages} />
				<TopList title="Campaigns" rows={visitors.topCampaigns} />
			</div>
		</section>
	);
}

function StatsPage() {
	const { stats } = Route.useLoaderData();
	const { period } = Route.useSearch();
	const navigate = useNavigate({ from: "/admin/" });

	return (
		<div>
			<h1 className="mb-6 text-xl font-bold text-foreground">Overview</h1>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<StatCard label="Total users" value={stats.totalUsers} />
				<StatCard label="Total listings" value={stats.totalListings} />
				<div
					data-testid="admin-stat-card"
					data-label="New signups"
					className="rounded-lg border border-border bg-white p-6"
				>
					<div className="flex items-center justify-between">
						<p className="text-sm text-muted">New signups</p>
						<select
							value={period ?? "7d"}
							onChange={(e) =>
								navigate({ search: (prev) => ({ ...prev, period: e.target.value as Period }) })
							}
							className="rounded border border-border bg-white px-1.5 py-0.5 text-base text-muted md:text-xs"
							aria-label="Signups time period"
						>
							{Object.entries(PERIODS).map(([key, { label }]) => (
								<option key={key} value={key}>
									{label}
								</option>
							))}
						</select>
					</div>
					<p data-testid="admin-stat-value" className="mt-1 text-3xl font-bold text-foreground">
						{stats.signups}
					</p>
				</div>
				<StatCard label="Active listings" value={stats.listingsByStatus.active ?? 0} />
			</div>
			<h2 className="mt-8 mb-4 text-lg font-semibold text-foreground">Listings by status</h2>
			<div className="grid gap-4 sm:grid-cols-3">
				{["active", "paused", "removed"].map((status) => (
					<StatCard
						key={status}
						label={status.charAt(0).toUpperCase() + status.slice(1)}
						value={stats.listingsByStatus[status] ?? 0}
					/>
				))}
			</div>
			<VisitorsSection />
		</div>
	);
}
