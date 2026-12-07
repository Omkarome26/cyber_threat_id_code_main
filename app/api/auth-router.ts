import * as cookie from "cookie";
import * as jose from "jose";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { Session } from "@contracts/constants";
import { getSessionCookieOptions } from "./lib/cookies";
import { env } from "./lib/env";
import { signSessionToken } from "./auth/session";
import {
  buildOtpAuthUri,
  generateQrSvg,
  generateTotpSecret,
  verifyTotpCode,
} from "./lib/totp";
import {
  findUserByUnionId,
  upsertUser,
  updateUserRole,
  updateUserTotp,
} from "./queries/users";
import { recordAuditLog } from "./queries/audit";
import { createRouter, authedQuery, publicQuery } from "./middleware";

type SocRole = "analyst" | "responder" | "admin";

async function ensureDemoUserRecord(role: SocRole, displayName: string) {
  const userId =
    role === "admin"
      ? "mock-admin-id"
      : role === "responder"
      ? "mock-responder-id"
      : "mock-analyst-id";
  const email = `${role}@soc.local`;

  await upsertUser({
    unionId: userId,
    name: displayName,
    email,
    avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${role}`,
    lastSignInAt: new Date(),
  });

  const dbUser = await findUserByUnionId(userId);
  if (dbUser && dbUser.role !== role) {
    await updateUserRole(dbUser.id, role);
    return findUserByUnionId(userId);
  }
  return dbUser;
}

async function appendSessionCookie(
  unionId: string,
  reqHeaders: Headers,
  resHeaders: Headers
) {
  const token = await signSessionToken({
    unionId,
    clientId: env.appId,
  });

  const opts = getSessionCookieOptions(reqHeaders);
  resHeaders.append(
    "set-cookie",
    cookie.serialize(Session.cookieName, token, {
      httpOnly: opts.httpOnly,
      path: opts.path,
      sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
      secure: opts.secure,
      maxAge: Session.maxAgeMs / 1000,
    })
  );
}

async function signTotpChallengeToken(unionId: string): Promise<string> {
  const secret = new TextEncoder().encode(env.appSecret || "local-dev-secret-key");
  return new jose.SignJWT({ unionId, purpose: "totp_challenge" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secret);
}

async function verifyTotpChallengeToken(token: string): Promise<string | null> {
  try {
    const secret = new TextEncoder().encode(env.appSecret || "local-dev-secret-key");
    const { payload } = await jose.jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (payload.purpose !== "totp_challenge" || typeof payload.unionId !== "string") {
      return null;
    }
    return payload.unionId;
  } catch {
    return null;
  }
}

export const authRouter = createRouter({
  me: authedQuery.query((opts) => {
    const { totpSecret: _secret, ...safeUser } = opts.ctx.user;
    return safeUser;
  }),

  capabilities: publicQuery.query(() => ({
    demoLoginEnabled: env.enableDemoLogin,
    isProduction: env.isProduction,
  })),

  demoLogin: publicQuery
    .input(
      z
        .object({
          role: z.enum(["analyst", "responder", "admin"]).default("admin"),
        })
        .optional()
    )
    .mutation(async ({ input, ctx }) => {
      if (!env.enableDemoLogin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "Demo login is disabled. Set ENABLE_DEMO_LOGIN=true in non-production environments.",
        });
      }
      const role = input?.role ?? "admin";
      const displayName =
        role === "admin"
          ? "SOC Administrator"
          : role === "responder"
          ? "SOC Responder"
          : "SOC Analyst";

      const dbUser = await ensureDemoUserRecord(role, displayName);
      if (dbUser) {
        await appendSessionCookie(dbUser.unionId, ctx.req.headers, ctx.resHeaders);
      }
      return { success: true, role };
    }),

  login: publicQuery
    .input(
      z.object({
        username: z.string().min(1, "Username is required"),
        password: z.string().min(1, "Password is required"),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const expectedAdminUser = process.env.ADMIN_USERNAME || "admin";
      const expectedAdminPass = process.env.ADMIN_PASSWORD || "admin123";
      const expectedResponderUser = process.env.RESPONDER_USERNAME || "responder";
      const expectedResponderPass = process.env.RESPONDER_PASSWORD || "responder123";
      const expectedAnalystUser = process.env.ANALYST_USERNAME || "analyst";
      const expectedAnalystPass = process.env.ANALYST_PASSWORD || "analyst123";

      let role: SocRole | null = null;
      if (input.username === expectedAdminUser && input.password === expectedAdminPass) {
        role = "admin";
      } else if (
        input.username === expectedResponderUser &&
        input.password === expectedResponderPass
      ) {
        role = "responder";
      } else if (
        input.username === expectedAnalystUser &&
        input.password === expectedAnalystPass
      ) {
        role = "analyst";
      }

      if (!role) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Invalid username or password",
        });
      }

      const dbUser = await ensureDemoUserRecord(role, input.username);
      if (!dbUser) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "User lookup failed" });
      }

      if (dbUser.totpEnabled && dbUser.totpSecret) {
        const challengeToken = await signTotpChallengeToken(dbUser.unionId);
        return {
          success: false,
          requiresTotp: true,
          challengeToken,
          role,
        };
      }

      await appendSessionCookie(dbUser.unionId, ctx.req.headers, ctx.resHeaders);
      return { success: true, requiresTotp: false, role };
    }),

  verifyTotpLogin: publicQuery
    .input(
      z.object({
        challengeToken: z.string().min(1),
        code: z.string().trim().length(6, "Enter the 6-digit code"),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const unionId = await verifyTotpChallengeToken(input.challengeToken);
      if (!unionId) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "2FA challenge expired. Please sign in again.",
        });
      }

      const dbUser = await findUserByUnionId(unionId);
      if (!dbUser || !dbUser.totpEnabled || !dbUser.totpSecret) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "TOTP not enabled for user" });
      }

      if (!verifyTotpCode(dbUser.totpSecret, input.code)) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Invalid 6-digit authenticator code",
        });
      }

      await appendSessionCookie(dbUser.unionId, ctx.req.headers, ctx.resHeaders);
      return { success: true, role: dbUser.role };
    }),

  setupTotp: authedQuery.mutation(async ({ ctx }) => {
    const secret = generateTotpSecret();
    const accountName = ctx.user.email || ctx.user.name || ctx.user.unionId;
    const otpAuthUri = buildOtpAuthUri(secret, accountName);
    const qrSvg = generateQrSvg(otpAuthUri);

    await updateUserTotp(ctx.user.id, {
      totpSecret: secret,
      totpEnabled: false,
    });

    return { secret, otpAuthUri, qrSvg };
  }),

  confirmTotp: authedQuery
    .input(z.object({ code: z.string().trim().length(6, "Enter 6-digit code") }))
    .mutation(async ({ ctx, input }) => {
      const freshUser = await findUserByUnionId(ctx.user.unionId);
      if (!freshUser?.totpSecret) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Initialize 2FA setup first before verifying.",
        });
      }

      if (!verifyTotpCode(freshUser.totpSecret, input.code)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid 6-digit TOTP code. Check your authenticator app clock.",
        });
      }

      await updateUserTotp(ctx.user.id, { totpEnabled: true });
      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "auth.totp_enabled",
        targetType: "user",
        targetId: ctx.user.id,
        details: "Enabled TOTP two-factor authentication",
      });

      return { enabled: true };
    }),

  disableTotp: authedQuery
    .input(z.object({ code: z.string().trim().length(6, "Enter 6-digit code") }))
    .mutation(async ({ ctx, input }) => {
      const freshUser = await findUserByUnionId(ctx.user.unionId);
      if (!freshUser?.totpEnabled || !freshUser.totpSecret) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "TOTP 2FA is not active." });
      }

      if (!verifyTotpCode(freshUser.totpSecret, input.code)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid 6-digit TOTP code.",
        });
      }

      await updateUserTotp(ctx.user.id, {
        totpSecret: null,
        totpEnabled: false,
      });

      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "auth.totp_disabled",
        targetType: "user",
        targetId: ctx.user.id,
        details: "Disabled TOTP two-factor authentication",
      });

      return { enabled: false };
    }),

  logout: authedQuery.mutation(async ({ ctx }) => {
    const opts = getSessionCookieOptions(ctx.req.headers);
    ctx.resHeaders.append(
      "set-cookie",
      cookie.serialize(Session.cookieName, "", {
        httpOnly: opts.httpOnly,
        path: opts.path,
        sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
        secure: opts.secure,
        maxAge: 0,
      })
    );
    return { success: true };
  }),
});
