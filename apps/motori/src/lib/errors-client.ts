import type { ParseKeys, TFunction } from "i18next";
import { toast } from "sonner";

interface ParsedAppError {
	code: string;
	field?: string;
	context?: Record<string, string | number>;
}

/** Extract structured error payload from a caught error. */
export function parseAppError(error: unknown): ParsedAppError | null {
	const message = error instanceof Error ? error.message : typeof error === "string" ? error : null;
	if (!message) {
		return null;
	}

	try {
		const parsed = JSON.parse(message);
		if (typeof parsed === "object" && parsed !== null && typeof parsed.code === "string") {
			return parsed as ParsedAppError;
		}
	} catch {
		// Not a JSON-encoded AppError
	}
	return null;
}

/**
 * Handle a caught error: parse it, localise it, and either return a field error
 * for inline display or show a toast for global errors.
 */
export function handleAppError(
	error: unknown,
	t: TFunction<"errors">,
): { message: string; field: string } | null {
	const parsed = parseAppError(error);
	if (!parsed) {
		toast.error(t("generic"));
		return null;
	}

	// The code comes from the server, so the compiler cannot check it.
	const key = parsed.code as ParseKeys<"errors">;
	const message = t(key, parsed.context ?? {});

	if (parsed.field) {
		return { message, field: parsed.field };
	}

	toast.error(message);
	return null;
}
