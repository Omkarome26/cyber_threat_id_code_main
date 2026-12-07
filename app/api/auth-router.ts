import * as cookie from "cookie";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { Session } from "@contracts/constants";
import { getSessionCookieOptions } from "./lib/cookies";
import { env } from "./lib/env";
import { signSessionToken } from "./oauth/session";
import { findUserByUnionId, upsertUser, updateUserRole } from "./queries/users";
import { createRouter, authedQuery, publicQuery } from "./middleware";

async function issueSessionForDemoUser(
  role: "admin" | "user",
  displayName: string,
  reqHeaders: Headers,
  resHeaders: Headers,
) {
  const userId = role === "admin" ? "mock-admin-id" : "mock-analyst-id";
  const email = role === "admin" ? "admin@soc.local" : "analyst@soc.local";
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
  }

  const token = await signSessionToken({
    unionId: userId,
    clientId: env.appId || "mock-app-id",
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
    }),
  );
}

export const authRouter = createRouter({
  me: authedQuery.query((opts) => opts.ctx.user),
  capabilities: publicQuery.query(() => ({
    oauthEnabled: Boolean(env.authUrl && env.appId && !env.authUrl.includes("localhost:3000")),
    demoLoginEnabled: env.enableDemoLogin,
    isProduction: env.isProduction,
  })),
  demoLogin: publicQuery
    .input(
      z.object({
        role: z.enum(["admin", "user"]).default("admin"),
      }).optional(),
    )
    .mutation(async ({ input, ctx }) => {
      if (!env.enableDemoLogin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Demo login is disabled. Set ENABLE_DEMO_LOGIN=true in non-production environments.",
        });
      }
      const role = input?.role ?? "admin";
      const displayName = role === "admin" ? "SOC Administrator" : "SOC Analyst";
      await issueSessionForDemoUser(role, displayName, ctx.req.headers, ctx.resHeaders);
      return { success: true, role };
    }),
  login: publicQuery
    .input(
      z.object({
        username: z.string().min(1, "Username is required"),
        password: z.string().min(1, "Password is required"),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      if (!env.enableDemoLogin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Local credential login is disabled in this environment. Use Kimi OAuth.",
        });
      }

      const expectedAdminUser = process.env.ADMIN_USERNAME || "admin";
      const expectedAdminPass = process.env.ADMIN_PASSWORD || "admin123";
      const expectedAnalystUser = process.env.ANALYST_USERNAME || "analyst";
      const expectedAnalystPass = process.env.ANALYST_PASSWORD || "analyst123";

      let role: "admin" | "user" | null = null;
      if (input.username === expectedAdminUser && input.password === expectedAdminPass) {
        role = "admin";
      } else if (input.username === expectedAnalystUser && input.password === expectedAnalystPass) {
        role = "user";
      }

      if (!role) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Invalid username or password",
        });
      }

      await issueSessionForDemoUser(role, input.username, ctx.req.headers, ctx.resHeaders);
      return { success: true, role };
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
      }),
    );
    return { success: true };
  }),
});
