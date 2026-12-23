import { Input } from "@motori/ui/input";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { errorProps, FieldError } from "~/components/listings/sections/shared-fields";
import { CODE_LENGTH } from "~/lib/email-code";
import { useTranslation } from "~/lib/i18n";

interface CodeFieldProps {
	email: string;
	value: string;
	error: string | null;
	onChange: (code: string) => void;
	/** Resolves to true when a new code was sent. */
	onResend: () => Promise<boolean>;
}

export function CodeField({ email, value, error, onChange, onResend }: CodeFieldProps) {
	const { t } = useTranslation("auth");
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	async function resend() {
		if (await onResend()) {
			toast.success(t("code.resent"));
			inputRef.current?.focus();
		}
	}

	return (
		<div>
			<p role="status" className="mb-3 break-words text-sm text-foreground">
				{t("code.sentTo", { email })}
			</p>
			<label htmlFor="email-code" className="mb-1 block text-sm font-medium text-foreground">
				{t("code.label")}
			</label>
			<Input
				ref={inputRef}
				id="email-code"
				{...errorProps("email-code", [error])}
				inputMode="numeric"
				autoComplete="one-time-code"
				value={value}
				onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))}
				className="max-w-44 tracking-[0.3em] tabular-nums"
			/>
			<FieldError id="email-code" errors={[error]} />
			<button
				type="button"
				onClick={resend}
				className="mt-1 min-h-11 text-sm text-foreground underline"
			>
				{t("code.resend")}
			</button>
		</div>
	);
}
