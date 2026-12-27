// src/components/auth/login-form.tsx
// Shared login form (password or email code) — used by /kirjaudu page and the nav login modal.

import { Button } from "@motori/ui/button";
import { Input } from "@motori/ui/input";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { CodeField } from "~/components/auth/code-field";
import { signIn } from "~/lib/auth-client";
import { sendSignInCode, signInWithCode } from "~/lib/email-code";
import { useTranslation } from "~/lib/i18n";
import { getSeller } from "~/lib/seller";

interface LoginFormProps {
	onSuccess?: () => void;
	redirect?: string;
}

export function LoginForm({ onSuccess, redirect }: LoginFormProps) {
	const { t } = useTranslation("auth");
	const navigate = useNavigate();
	const router = useRouter();
	const [mode, setMode] = useState<"password" | "code">("password");
	const [email, setEmail] = useState("");

	function handleSignedIn(needsProfile = false) {
		// After an expired session the cached pages can belong to another user.
		router.clearCache();
		onSuccess?.();
		// A signed-out visit to the name page already has that page as its redirect.
		if (needsProfile && !redirect?.startsWith("/taydenna-profiili")) {
			const returnTo = onSuccess ? router.state.location.href : redirect;
			navigate({ to: "/taydenna-profiili", search: { redirect: returnTo } });
		} else if (!onSuccess) {
			navigate({ to: redirect ?? "/" });
		}
	}

	const Form = mode === "password" ? PasswordForm : CodeForm;
	return (
		<div className="space-y-2">
			<Form email={email} onEmailChange={setEmail} onSignedIn={handleSignedIn} />
			<Button
				type="button"
				variant="outline"
				className="w-full"
				data-testid="login-mode"
				onClick={() => setMode(mode === "password" ? "code" : "password")}
			>
				{t(mode === "password" ? "login.withCode" : "login.withPassword")}
			</Button>
		</div>
	);
}

interface ModeFormProps {
	email: string;
	onEmailChange: (email: string) => void;
	onSignedIn: (needsProfile?: boolean) => void;
}

function EmailField({ email, onEmailChange }: Omit<ModeFormProps, "onSignedIn">) {
	const { t } = useTranslation("auth");
	return (
		<div className="space-y-2">
			<label htmlFor="login-email" className="text-sm font-medium text-foreground">
				{t("login.emailLabel")}
			</label>
			<Input
				id="login-email"
				data-testid="login-email"
				type="email"
				autoComplete="email"
				required
				value={email}
				onChange={(e) => onEmailChange(e.target.value)}
			/>
		</div>
	);
}

function FormError({ message }: { message: string | null }) {
	return message ? (
		<p data-testid="login-error" role="alert" className="text-sm text-destructive">
			{message}
		</p>
	) : null;
}

function PasswordForm({ email, onEmailChange, onSignedIn }: ModeFormProps) {
	const navigate = useNavigate();
	const { t } = useTranslation("auth");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		const result = await signIn.email({ email, password });

		setLoading(false);

		if (result.error) {
			if (result.error.code === "EMAIL_NOT_VERIFIED") {
				navigate({ to: "/vahvista-sahkoposti" });
				return;
			}
			setError(t("login.errorInvalidCredentials"));
			return;
		}
		onSignedIn();
	}

	return (
		<form onSubmit={handleSubmit} data-testid="login-form" className="space-y-4">
			<EmailField email={email} onEmailChange={onEmailChange} />

			<div className="space-y-2">
				<label htmlFor="login-password" className="text-sm font-medium text-foreground">
					{t("login.passwordLabel")}
				</label>
				<Input
					id="login-password"
					data-testid="login-password"
					type="password"
					autoComplete="current-password"
					required
					value={password}
					onChange={(e) => setPassword(e.target.value)}
				/>
				<div className="text-right">
					<Link to="/unohdin-salasanan" className="text-xs text-foreground underline">
						{t("login.forgotPassword")}
					</Link>
				</div>
			</div>

			<FormError message={error} />

			<Button
				data-testid="login-submit"
				type="submit"
				data-page-primary
				variant="reflector"
				className="w-full"
				disabled={loading}
			>
				{loading ? t("login.submitLoading") : t("login.submitIdle")}
			</Button>
		</form>
	);
}

function CodeForm({ email, onEmailChange, onSignedIn }: ModeFormProps) {
	const { t } = useTranslation("auth");
	const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
	const [code, setCode] = useState("");
	const [codeError, setCodeError] = useState<string | null>(null);
	const [sendError, setSendError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const address = email.trim();
	const codeSent = codeSentTo === address;

	async function requestCode(): Promise<boolean> {
		const error = await sendSignInCode(address);
		setCodeError(null);
		setSendError(error && t(`code.errors.${error}`));
		if (error) {
			return false;
		}
		setCode("");
		setCodeSentTo(address);
		return true;
	}

	async function submitCode() {
		const error = await signInWithCode({ email: address, otp: code });
		setCodeError(error && t(`code.errors.${error}`));
		if (error) {
			return;
		}
		// The address may be new, so its account has no name and has not accepted the terms.
		const seller = await getSeller().catch(() => null);
		onSignedIn(seller?.hasProfile === false);
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setLoading(true);
		await (codeSent ? submitCode() : requestCode());
		setLoading(false);
	}

	return (
		<form onSubmit={handleSubmit} data-testid="login-code-form" className="space-y-4">
			<EmailField email={email} onEmailChange={onEmailChange} />
			{codeSent ? (
				<CodeField
					email={address}
					value={code}
					error={codeError}
					onChange={setCode}
					onResend={requestCode}
				/>
			) : null}
			<FormError message={sendError} />
			<Button
				data-testid="login-code-submit"
				type="submit"
				data-page-primary
				variant="reflector"
				className="w-full"
				disabled={loading}
			>
				{codeSent ? t("login.submitIdle") : t("login.sendCode")}
			</Button>
		</form>
	);
}
