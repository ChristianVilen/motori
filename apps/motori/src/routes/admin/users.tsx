import { ConfirmDialog } from "@motori/ui/confirm-dialog";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { BarChart3, Building2, Plus, ShieldBan, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { BusinessForm } from "~/components/admin/business-form";
import { requireAdmin } from "~/lib/admin";
import { removeBusinessFn } from "~/lib/admin-business";
import { auth } from "~/lib/auth";
import { toBusinessDetails } from "~/lib/business";
import { csrfOnly } from "~/lib/middleware";
import { getBusinessesForAdmin } from "~/lib/profile.server";

const PAGE_SIZE = 25;

const businessAction =
	"flex items-center gap-1 whitespace-nowrap rounded border border-border bg-card px-2 py-1 text-xs text-foreground hover:bg-muted-light";

const getAdminUsers = createServerFn({ method: "GET" })
	.validator((input: { search?: string; page?: number }) => input)
	.handler(async ({ data }) => {
		const request = getRequest();
		await requireAdmin();

		const page = data.page ?? 1;
		const offset = (page - 1) * PAGE_SIZE;

		const result = await auth.api.listUsers({
			query: {
				limit: PAGE_SIZE,
				offset,
				...(data.search
					? {
							searchValue: data.search,
							searchField: "email" as const,
							searchOperator: "contains" as const,
						}
					: {}),
				sortBy: "createdAt",
				sortDirection: "desc",
			},
			headers: request.headers,
		});
		const profiles = await getBusinessesForAdmin(result.users.map((user) => user.id));

		return {
			users: result.users.map((user) => {
				const profile = profiles.find((p) => p.user_id === user.id);
				return {
					...user,
					city: profile?.city ?? null,
					business: profile ? toBusinessDetails(profile) : null,
				};
			}),
			total: result.total,
			page,
			totalPages: Math.ceil(result.total / PAGE_SIZE),
		};
	});

const banUser = createServerFn({ method: "POST" })
	.middleware(csrfOnly())
	.validator((input: { userId: string; reason?: string }) => input)
	.handler(async ({ data }) => {
		const request = getRequest();
		await requireAdmin();
		await auth.api.banUser({
			body: { userId: data.userId, banReason: data.reason },
			headers: request.headers,
		});
	});

const unbanUser = createServerFn({ method: "POST" })
	.middleware(csrfOnly())
	.validator((input: { userId: string }) => input)
	.handler(async ({ data }) => {
		const request = getRequest();
		await requireAdmin();
		await auth.api.unbanUser({
			body: { userId: data.userId },
			headers: request.headers,
		});
	});

export const Route = createFileRoute("/admin/users")({
	validateSearch: (search: Record<string, unknown>) => ({
		search: (search.search as string) || undefined,
		page: Number(search.page) || 1,
	}),
	loaderDeps: ({ search }) => search,
	loader: ({ deps }) => getAdminUsers({ data: deps }),
	component: UsersPage,
});

interface PendingAction {
	title: string;
	confirmLabel: string;
	destructive: boolean;
	run: () => Promise<unknown>;
}

function UsersPage() {
	const data = Route.useLoaderData();
	const { search, page } = Route.useSearch();
	const navigate = useNavigate({ from: "/admin/users" });
	const [searchInput, setSearchInput] = useState(search ?? "");
	const [editing, setEditing] = useState<(typeof data.users)[number] | null>(null);
	const [pending, setPending] = useState<PendingAction | null>(null);

	function updateSearch(params: Record<string, unknown>) {
		navigate({ search: (prev) => ({ ...prev, ...params, page: 1 }) });
	}

	function handleBan(userId: string) {
		setPending({
			title: "Are you sure you want to ban this user? All their sessions will be revoked.",
			confirmLabel: "Ban",
			destructive: true,
			run: () => banUser({ data: { userId } }),
		});
	}

	function handleUnban(userId: string) {
		setPending({
			title: "Are you sure you want to unban this user?",
			confirmLabel: "Unban",
			destructive: false,
			run: () => unbanUser({ data: { userId } }),
		});
	}

	function handleRemoveBusiness(userId: string) {
		setPending({
			title:
				"Turn this into a private account? The business name, Y-tunnus and website are deleted.",
			confirmLabel: "Turn off business",
			destructive: true,
			run: async () => {
				await removeBusinessFn({ data: { userId } });
				setEditing((current) => (current?.id === userId ? null : current));
			},
		});
	}

	async function confirmPending() {
		if (!pending) {
			return;
		}
		setPending(null);
		await pending.run();
		navigate({ search: (prev) => ({ ...prev }) });
	}

	return (
		<div>
			<h1 className="mb-6 text-xl font-bold text-foreground">Users</h1>

			{/* Search */}
			<form
				onSubmit={(e) => {
					e.preventDefault();
					updateSearch({ search: searchInput || undefined });
				}}
				className="mb-4 flex gap-2"
			>
				<input
					type="text"
					value={searchInput}
					onChange={(e) => setSearchInput(e.target.value)}
					placeholder="Search by email…"
					className="rounded-md border border-border bg-white px-3 py-2 text-base md:text-sm"
				/>
				<button
					type="submit"
					className="rounded-md bg-primary px-3 py-2 text-sm text-white hover:bg-primary/90"
				>
					Search
				</button>
			</form>

			{editing ? (
				<BusinessForm
					key={editing.id}
					userId={editing.id}
					email={editing.email}
					initialValues={{
						name: editing.business?.name ?? "",
						businessId: editing.business?.businessId ?? "",
						city: editing.city ?? "",
						website: editing.business?.website ?? "",
					}}
					onSaved={() => {
						setEditing(null);
						navigate({ search: (prev) => ({ ...prev }) });
					}}
					onCancel={() => setEditing(null)}
				/>
			) : null}

			{/* Table */}
			<div className="overflow-x-auto rounded-lg border border-border">
				<table className="w-full text-left text-sm">
					<thead className="border-b border-border bg-muted-light/30">
						<tr>
							<th className="px-4 py-3">Name</th>
							<th className="px-4 py-3">Email</th>
							<th className="px-4 py-3">Role</th>
							<th className="px-4 py-3">Status</th>
							<th className="px-4 py-3">Created</th>
							<th className="px-4 py-3">Actions</th>
						</tr>
					</thead>
					<tbody>
						{data.users.map((user) => (
							<tr key={user.id} className="border-b border-border last:border-0">
								<td className="px-4 py-3 font-medium">
									{user.name}
									{user.business ? (
										<p className="mt-1 text-xs font-normal text-muted">
											<span className="rounded-full bg-muted-light px-2 py-0.5 font-medium text-foreground">
												Business
											</span>{" "}
											{user.business.name}
										</p>
									) : null}
								</td>
								<td className="px-4 py-3 text-muted">{user.email}</td>
								<td className="px-4 py-3">
									<span
										className={`rounded-full px-2 py-0.5 text-xs font-medium ${
											user.role === "admin"
												? "bg-muted-light text-foreground"
												: "bg-muted-light text-foreground"
										}`}
									>
										{user.role}
									</span>
								</td>
								<td className="px-4 py-3">
									{user.banned ? (
										<span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
											Banned
										</span>
									) : (
										<span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
											Active
										</span>
									)}
								</td>
								<td className="px-4 py-3 text-muted">
									{new Date(user.createdAt).toLocaleDateString("fi")}
								</td>
								<td className="px-4 py-3">
									<div className="flex flex-col items-start gap-2">
										{user.role !== "admin" &&
											(user.banned ? (
												<button
													type="button"
													onClick={() => handleUnban(user.id)}
													className="flex items-center gap-1 rounded bg-success px-2 py-1 text-xs text-white hover:bg-success/90"
												>
													<ShieldCheck size={12} /> Unban
												</button>
											) : (
												<button
													type="button"
													onClick={() => handleBan(user.id)}
													className="flex items-center gap-1 rounded bg-destructive px-2 py-1 text-xs text-white hover:bg-destructive/90"
												>
													<ShieldBan size={12} /> Ban
												</button>
											))}
										{!!user.business && !user.banned && (
											<>
												<Link
													to="/admin/users/$userId/ilmoitus"
													params={{ userId: user.id }}
													className={businessAction}
												>
													<Plus size={12} aria-hidden="true" /> Add listing for business
												</Link>
												<Link
													to="/admin/users/$userId/tilastot"
													params={{ userId: user.id }}
													className={businessAction}
												>
													<BarChart3 size={12} aria-hidden="true" /> Statistics
												</Link>
											</>
										)}
										<button
											type="button"
											onClick={() => setEditing(user)}
											className={businessAction}
										>
											<Building2 size={12} aria-hidden="true" />
											{user.business ? "Edit business" : "Make business"}
										</button>
										{!!user.business && (
											<button
												type="button"
												onClick={() => handleRemoveBusiness(user.id)}
												className={businessAction}
											>
												Turn off business
											</button>
										)}
									</div>
								</td>
							</tr>
						))}
						{data.users.length === 0 && (
							<tr>
								<td colSpan={6} className="px-4 py-8 text-center text-muted">
									No users found.
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>

			<ConfirmDialog
				open={pending !== null}
				title={pending?.title ?? ""}
				confirmLabel={pending?.confirmLabel ?? ""}
				cancelLabel="Cancel"
				destructive={pending?.destructive}
				onConfirm={confirmPending}
				onCancel={() => setPending(null)}
			/>

			{/* Pagination */}
			{data.totalPages > 1 && (
				<div className="mt-4 flex items-center justify-between text-sm">
					<span className="text-muted">
						Page {data.page} of {data.totalPages} ({data.total} total)
					</span>
					<div className="flex gap-2">
						<button
							type="button"
							disabled={page <= 1}
							onClick={() => navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}
							className="rounded border border-border px-3 py-1 disabled:opacity-50"
						>
							Previous
						</button>
						<button
							type="button"
							disabled={page >= data.totalPages}
							onClick={() => navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}
							className="rounded border border-border px-3 py-1 disabled:opacity-50"
						>
							Next
						</button>
					</div>
				</div>
			)}
		</div>
	);
}
