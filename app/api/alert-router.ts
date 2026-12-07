import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery, adminQuery } from "./middleware";
import {
  findAllAlerts,
  findAlertById,
  findUnreadAlerts,
  markAlertAsRead,
  markAllAlertsAsRead,
  createAlert,
  deleteAlert,
  getAlertStats,
} from "./queries/alerts";

export const alertRouter = createRouter({
  list: authedQuery
    .input(
      z.object({
        severity: z.string().optional(),
        isRead: z.boolean().optional(),
      }).optional()
    )
    .query(({ ctx, input }) =>
      findAllAlerts({
        ...input,
        userId: ctx.user.role === "analyst" ? ctx.user.id : undefined,
      })
    ),

  unread: authedQuery.query(({ ctx }) =>
    findUnreadAlerts(ctx.user.role === "analyst" ? ctx.user.id : undefined)
  ),

  markRead: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const alert = await findAlertById(input.id);
      if (!alert) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Alert not found" });
      }
      if (
        ctx.user.role !== "admin" &&
        alert.userId !== null &&
        alert.userId !== ctx.user.id
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You do not have permission to modify this alert",
        });
      }
      return markAlertAsRead(input.id);
    }),

  markAllRead: authedQuery
    .mutation(({ ctx }) =>
      markAllAlertsAsRead(ctx.user.role === "analyst" ? ctx.user.id : undefined)
    ),

  create: adminQuery
    .input(
      z.object({
        threatId: z.number().optional(),
        title: z.string().min(1, "Title is required"),
        message: z.string().min(1, "Message is required"),
        severity: z.enum(["critical", "high", "medium", "low"]).default("medium"),
        alertType: z.enum(["new_threat", "status_change", "ml_detection", "system"]).default("system"),
        userId: z.number().optional(),
      })
    )
    .mutation(({ input }) => createAlert(input)),

  delete: adminQuery
    .input(z.object({ id: z.number() }))
    .mutation(({ input }) => deleteAlert(input.id)),

  stats: authedQuery.query(({ ctx }) =>
    getAlertStats(ctx.user.role === "analyst" ? ctx.user.id : undefined)
  ),
});
