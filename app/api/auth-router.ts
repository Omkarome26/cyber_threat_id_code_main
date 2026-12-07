import * as cookie from "cookie";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { Session } from "@contracts/constants";
import { getSessionCookieOptions } from "./lib/cookies";
import { env } from "./lib/env";
import { signSessionToken } from "./oauth/session";
import { findUserByUnionId, upsertUser, updateUserRole } from "./queries/users";
import { createRouter, authedQuery, publicQuery } from "./middleware";

export const authRouter = createRouter({
  me: authedQuery.query((opts) => opts.ctx.user),
  login: publicQuery
    .input(
      z.object({
        username: z.string().min(1, "Username is required"),
        password: z.string().min(1, "Password is required"),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const expectedUser = process.env.ADMIN_USERNAME || "admin";
      const expectedPass = process.env.ADMIN_PASSWORD || "admin123";

      if (input.username !== expectedUser || input.password !== expectedPass) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Invalid username or password",
        });
      }

      const userId = "mock-admin-id";
      await upsertUser({
        unionId: userId,
        name: input.username,
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=dev",
        lastSignInAt: new Date(),
      });

      const dbUser = await findUserByUnionId(userId);
      if (dbUser && dbUser.role !== "admin") {
        await updateUserRole(dbUser.id, "admin");
      }

      const token = await signSessionToken({
        unionId: userId,
        clientId: env.appId || "mock-app-id",
      });

      const opts = getSessionCookieOptions(ctx.req.headers);
      ctx.resHeaders.append(
        "set-cookie",
        cookie.serialize(Session.cookieName, token, {
          httpOnly: opts.httpOnly,
          path: opts.path,
          sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
          secure: opts.secure,
          maxAge: Session.maxAgeMs / 1000,
        }),
      );

      return { success: true };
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
