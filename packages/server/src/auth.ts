import { kyselyAdapter } from "@better-auth/kysely-adapter";
import { betterAuth } from "better-auth";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { admin, emailOTP } from "better-auth/plugins";
import type { Kysely } from "kysely";
import { passwordStrength } from "./password-strength";

type SendEmail = (args: { user: { id: string; email: string }; url: string }) => Promise<void>;

export function createAuth<DB>(opts: {
	db: Kysely<DB>;
	sendResetPassword: SendEmail;
	sendVerificationEmail: SendEmail;
	sendSignInCode: (args: { email: string; code: string }) => Promise<void>;
}) {
	const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
	return betterAuth({
		database: kyselyAdapter(opts.db, {
			type: "postgres",
		}),
		baseURL,
		trustedOrigins: [baseURL],
		secret: process.env.BETTER_AUTH_SECRET,
		session: {
			expiresIn: 60 * 60 * 24 * 30, // 30 days
			updateAge: 60 * 60 * 24, // refresh expiry every 24 h of activity
		},
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: false,
			password: {
				async hash(password: string) {
					if (passwordStrength(password).score <= 1) {
						throw new Error("PASSWORD_TOO_WEAK");
					}
					return hashPassword(password);
				},
				verify: verifyPassword,
			},
			sendResetPassword: async ({ user, url }) => opts.sendResetPassword({ user, url }),
			customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
				...coreFields,
				role: "user",
				banned: false,
				banReason: null,
				banExpires: null,
				...additionalFields,
				id,
			}),
		},
		plugins: [
			admin(),
			emailOTP({
				otpLength: 6,
				expiresIn: 600,
				allowedAttempts: 3,
				storeOTP: "hashed",
				sendVerificationOTP: async ({ email, otp, type }) => {
					if (type === "sign-in") {
						await opts.sendSignInCode({ email, code: otp });
					}
				},
			}),
		],
		// Only sending a code and signing in with it are in use.
		disabledPaths: [
			"/email-otp/check-verification-otp",
			"/email-otp/verify-email",
			"/email-otp/request-password-reset",
			"/email-otp/reset-password",
			"/email-otp/request-email-change",
			"/email-otp/change-email",
			"/forget-password/email-otp",
		],
		rateLimit: {
			// DISABLE_AUTH_RATE_LIMIT: e2e runs the production build but signs up users
			// far faster than the 5/min rule allows (same pattern as DISABLE_EMAIL_VERIFICATION).
			enabled:
				process.env.NODE_ENV === "production" && process.env.DISABLE_AUTH_RATE_LIMIT !== "true",
			window: 60,
			max: 100,
			customRules: {
				"/sign-in/email": { window: 60, max: 5 },
				"/sign-up/email": { window: 60, max: 5 },
				"/email-otp/send-verification-otp": { window: 60, max: 5 },
				"/sign-in/email-otp": { window: 60, max: 5 },
			},
		},
		advanced: {
			ipAddress: {
				ipAddressHeaders: ["x-forwarded-for"],
			},
		},
		emailVerification: {
			sendOnSignUp: true,
			expiresIn: 86400, // 24 hours
			sendVerificationEmail: async ({ user, url }) => opts.sendVerificationEmail({ user, url }),
		},
	});
}

export type Auth = ReturnType<typeof createAuth>;
