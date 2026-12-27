import { Logo } from "@motori/ui/logo";
import { createFileRoute, Link, Outlet, useMatchRoute } from "@tanstack/react-router";
import { BarChart3, FileText, LogOut, Shield, Users, Wrench } from "lucide-react";
import { requireAdmin } from "~/lib/admin";
import { signOut } from "~/lib/auth-client";
import { getModerationCounts } from "~/lib/reports";

export const Route = createFileRoute("/admin")({
	beforeLoad: () => requireAdmin(),
	loader: () => getModerationCounts(),
	component: AdminLayout,
});

function NavTab({
	href,
	label,
	icon: Icon,
	active,
	badge,
}: {
	href: string;
	label: string;
	icon: typeof BarChart3;
	active: boolean;
	badge?: number;
}) {
	return (
		<a
			href={href}
			className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
				active
					? "border-foreground text-foreground"
					: "border-transparent text-muted hover:text-foreground"
			}`}
		>
			<Icon size={16} />
			{label}
			{!!badge && badge > 0 && (
				<span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
					{badge}
				</span>
			)}
		</a>
	);
}

function AdminLayout() {
	const matchRoute = useMatchRoute();
	const counts = Route.useLoaderData();

	async function handleSignOut() {
		await signOut();
		// A full page load, so that the next user of this tab sees no data of this user.
		window.location.href = "/";
	}

	return (
		<div className="min-h-screen bg-background">
			<header className="border-b border-border bg-background px-4 py-3">
				<div className="mx-auto flex max-w-6xl items-center justify-between">
					<div className="flex items-center gap-3">
						<a href="/admin" className="flex items-center">
							<Logo variant="light" className="h-7" />
						</a>
						<span className="rounded bg-muted-light px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-foreground">
							Admin
						</span>
					</div>
					<div className="flex items-center gap-4">
						<Link to="/" className="text-sm text-muted hover:text-foreground">
							← Site
						</Link>
						<button
							type="button"
							onClick={handleSignOut}
							className="flex items-center gap-1.5 text-sm text-muted hover:text-foreground"
						>
							<LogOut size={14} />
							Sign out
						</button>
					</div>
				</div>
			</header>
			<div className="mx-auto max-w-6xl px-4 py-6">
				<nav className="mb-8 flex gap-1 overflow-x-auto border-b border-border">
					<NavTab
						href="/admin"
						label="Stats"
						icon={BarChart3}
						active={matchRoute({ to: "/admin" }) !== false}
					/>
					<NavTab
						href="/admin/listings"
						label="Listings"
						icon={FileText}
						active={matchRoute({ to: "/admin/listings", fuzzy: true }) !== false}
					/>
					<NavTab
						href="/admin/users"
						label="Users"
						icon={Users}
						active={matchRoute({ to: "/admin/users", fuzzy: true }) !== false}
					/>
					<NavTab
						href="/admin/moderation"
						label="Moderation"
						icon={Shield}
						active={matchRoute({ to: "/admin/moderation", fuzzy: true }) !== false}
						badge={counts.pendingReports + counts.unreviewedListings}
					/>
					<NavTab
						href="/admin/makes"
						label="Makes & Models"
						icon={Wrench}
						active={matchRoute({ to: "/admin/makes", fuzzy: true }) !== false}
					/>
				</nav>
				<Outlet />
			</div>
		</div>
	);
}
