// The last part of the new-listing form: who the seller is. It shows only what is missing,
// and it never writes to the draft: the name, the email and the code stay in memory.

import { Input } from "@motori/ui/input";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { CodeField } from "~/components/auth/code-field";
import { TermsCheckbox } from "~/components/auth/terms-checkbox";
import { sendSignInCode, signInWithCode } from "~/lib/email-code";
import { useTranslation } from "~/lib/i18n";
import { ensureSellerProfile, type Seller } from "~/lib/seller";
import { z } from "~/lib/zod";
import { errorProps, FieldError } from "./sections/shared-fields";

interface AccountErrors {
	name?: string;
	email?: string;
	terms?: string;
	code?: string;
	send?: string;
}

/** `seller` is undefined on the edit page, where the owner is always signed in. */
export function useSellerAccount(seller: Seller | undefined) {
	const { t } = useTranslation("listings");
	const { t: tAuth } = useTranslation("auth");
	const router = useRouter();
	const [name, setName] = useState(seller?.name ?? "");
	const [email, setEmail] = useState("");
	const [termsAccepted, setTermsAccepted] = useState(false);
	const [code, setCode] = useState("");
	const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
	const [confirmed, setConfirmed] = useState(false);
	const [profileSaved, setProfileSaved] = useState(false);
	const [errors, setErrors] = useState<AccountErrors>({});

	const needsCode = !!seller && !seller.verified && !confirmed;
	const needsProfile = !!seller && !seller.hasProfile && !profileSaved;
	const needsEmail = needsCode && !seller.email;
	const address = seller?.email ?? email.trim();
	const codeSent = needsCode && codeSentTo === address;

	function validate(): boolean {
		const next: AccountErrors = {};
		if (needsProfile && !name.trim()) {
			next.name = t("form.account.nameRequired");
		}
		if (needsProfile && !termsAccepted) {
			next.terms = t("form.account.termsRequired");
		}
		if (needsEmail && !z.email().safeParse(address).success) {
			next.email = t("form.account.emailInvalid");
		}
		setErrors(next);
		return Object.keys(next).length === 0;
	}

	async function requestCode(): Promise<boolean> {
		const error = await sendSignInCode(address);
		setErrors(error ? { send: tAuth(`code.errors.${error}`) } : {});
		if (error) {
			return false;
		}
		setCode("");
		setCodeSentTo(address);
		return true;
	}

	/**
	 * Takes the next step towards a signed-in seller with a profile. A finished step is
	 * remembered, so a retry after a failed publish never asks for a new code.
	 */
	async function advance(): Promise<"ready" | "waiting" | "invalid"> {
		if (needsCode) {
			if (!codeSent) {
				return (await requestCode()) ? "waiting" : "invalid";
			}
			const error = await signInWithCode({ email: address, otp: code, name: name.trim() });
			if (error) {
				setErrors({ code: tAuth(`code.errors.${error}`) });
				return "invalid";
			}
			// After an expired session the cached pages can belong to another user.
			router.clearCache();
			setErrors({});
			setConfirmed(true);
		}
		if (needsProfile) {
			await ensureSellerProfile({ data: { displayName: name, termsAccepted } });
			setProfileSaved(true);
		}
		return "ready";
	}

	return {
		visible: needsCode || needsProfile || confirmed,
		needsCode,
		needsProfile,
		needsEmail,
		confirmed,
		codeSent,
		address,
		name,
		email,
		termsAccepted,
		code,
		errors,
		setName,
		setEmail,
		setTermsAccepted,
		setCode,
		validate,
		requestCode,
		advance,
	};
}

export function SellerAccountSection({
	account,
}: {
	account: ReturnType<typeof useSellerAccount>;
}) {
	const { t } = useTranslation("listings");
	const { errors } = account;
	const label = "mb-1 block text-sm font-medium text-foreground";

	return (
		<section className="rounded-lg border border-border bg-card p-4 sm:p-6">
			<h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
				{t("form.sections.account")}
			</h2>
			{account.confirmed ? (
				<p role="status" className="text-sm text-foreground">
					{t("form.account.confirmed")}
				</p>
			) : null}
			{account.needsCode && !account.codeSent ? (
				<p className="mb-4 break-words text-sm text-muted">
					{account.needsEmail
						? t("form.account.intro")
						: t("form.account.unverified", { email: account.address })}
				</p>
			) : null}
			<div className="space-y-4">
				{account.needsProfile ? (
					<div>
						<label htmlFor="account-name" className={label}>
							{t("form.account.name")} <span className="text-destructive">*</span>
						</label>
						<Input
							id="account-name"
							{...errorProps("account-name", [errors.name])}
							autoComplete="nickname"
							maxLength={100}
							value={account.name}
							onChange={(e) => account.setName(e.target.value)}
						/>
						<p className="mt-1 text-xs text-muted">{t("form.account.nameHint")}</p>
						<FieldError id="account-name" errors={[errors.name]} />
					</div>
				) : null}
				{account.needsEmail ? (
					<div>
						<label htmlFor="account-email" className={label}>
							{t("form.account.email")} <span className="text-destructive">*</span>
						</label>
						<Input
							id="account-email"
							{...errorProps("account-email", [errors.email])}
							type="email"
							autoComplete="email"
							value={account.email}
							onChange={(e) => account.setEmail(e.target.value)}
						/>
						<p className="mt-1 text-xs text-muted">{t("form.account.emailHint")}</p>
						<FieldError id="account-email" errors={[errors.email]} />
					</div>
				) : null}
				{account.needsProfile ? (
					<TermsCheckbox
						checked={account.termsAccepted}
						onChange={account.setTermsAccepted}
						error={errors.terms}
					/>
				) : null}
				{account.codeSent ? (
					<CodeField
						email={account.address}
						value={account.code}
						error={errors.code ?? null}
						onChange={account.setCode}
						onResend={account.requestCode}
					/>
				) : null}
				{errors.send ? (
					<p role="alert" className="text-sm text-destructive">
						{errors.send}
					</p>
				) : null}
			</div>
		</section>
	);
}
