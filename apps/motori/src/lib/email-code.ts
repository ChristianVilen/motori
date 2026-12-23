import { authClient } from "~/lib/auth-client";

export const CODE_LENGTH = 6;

export type CodeError = "invalid" | "locked" | "tooMany" | "failed";

interface AuthResult {
	error: { code?: string; status?: number } | null;
}

async function toCodeError(request: Promise<AuthResult>): Promise<CodeError | null> {
	try {
		const { error } = await request;
		if (!error) {
			return null;
		}
		if (error.code === "INVALID_OTP" || error.code === "OTP_EXPIRED") {
			return "invalid";
		}
		if (error.code === "TOO_MANY_ATTEMPTS") {
			return "locked";
		}
		return error.status === 429 ? "tooMany" : "failed";
	} catch {
		return "failed";
	}
}

export function sendSignInCode(email: string): Promise<CodeError | null> {
	return toCodeError(authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }));
}

/** `name` is used only when the address has no account yet. */
export async function signInWithCode(input: {
	email: string;
	otp: string;
	name?: string;
}): Promise<CodeError | null> {
	if (input.otp.length !== CODE_LENGTH) {
		return "invalid";
	}
	return toCodeError(authClient.signIn.emailOtp(input));
}
