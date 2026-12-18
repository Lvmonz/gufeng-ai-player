import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { sendPasswordResetEmail } from "@/lib/mailer";

const USERNAME_PATTERN = /^[\u4e00-\u9fa5a-zA-Z0-9_-]+$/;

function createAuth() {
  const baseURL = process.env.BETTER_AUTH_URL || undefined;
  const trustedOrigins = [
    "http://localhost:3000",
    "https://music.zhuochongai.cn",
    "https://gufeng-ai-player.vercel.app",
    "https://*.vercel.app",
    ...(baseURL ? [baseURL] : []),
  ];

  return betterAuth({
    ...(baseURL ? { baseURL } : {}),
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        await sendPasswordResetEmail({
          to: user.email,
          username:
            ((user as { displayUsername?: string | null }).displayUsername ||
              (user as { username?: string | null }).username ||
              user.name) ??
            "用户",
          resetUrl: url,
        });
      },
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60,
      },
    },
    plugins: [
      username({
        minUsernameLength: 2,
        maxUsernameLength: 24,
        usernameValidator: (value) => USERNAME_PATTERN.test(value),
      }),
      nextCookies(),
    ],
  });
}

let _auth: ReturnType<typeof createAuth> | null = null;

/** Lazily create Better Auth server instance so Next build avoids requiring runtime secrets. */
export function getAuth() {
  if (!_auth) {
    _auth = createAuth();
  }
  return _auth;
}
