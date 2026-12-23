import { Link } from "@tanstack/react-router";
import { errorProps, FieldError } from "~/components/listings/sections/shared-fields";
import { useTranslation } from "~/lib/i18n";

interface TermsCheckboxProps {
	checked: boolean;
	onChange: (checked: boolean) => void;
	error?: string;
}

export function TermsCheckbox({ checked, onChange, error }: TermsCheckboxProps) {
	const { t } = useTranslation("auth");
	return (
		<div>
			<label className="flex items-start gap-2 text-sm text-foreground">
				<input
					type="checkbox"
					data-testid="accept-terms"
					required
					{...errorProps("accept-terms", [error])}
					checked={checked}
					onChange={(e) => onChange(e.target.checked)}
					className="mt-0.5 h-4 w-4 shrink-0"
				/>
				<span>
					{t("register.termsCheckboxPrefix")}{" "}
					<Link to="/kayttoehdot" className="underline" target="_blank">
						{t("register.termsLink")}
					</Link>{" "}
					{t("register.termsCheckboxAnd")}{" "}
					<Link to="/tietosuoja" className="underline" target="_blank">
						{t("register.privacyLink")}
					</Link>
				</span>
			</label>
			<FieldError id="accept-terms" errors={[error]} />
		</div>
	);
}
