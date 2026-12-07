import { z } from "zod";
import { createRouter, authedQuery, responderQuery, adminQuery } from "./middleware";
import {
  findAllIssues,
  findIssueById,
  findIssuesByUser,
  createIssue,
  updateIssue,
  deleteIssue,
  getIssueStats,
} from "./queries/issues";

export const issueRouter = createRouter({
  list: authedQuery
    .input(
      z.object({
        status: z.string().optional(),
        priority: z.string().optional(),
        issueType: z.string().optional(),
      }).optional()
    )
    .query(({ ctx, input }) => {
      if (ctx.user.role === "admin" || ctx.user.role === "responder") {
        return findAllIssues(input || {});
      }
      return findIssuesByUser(ctx.user.id);
    }),

  getById: authedQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const issue = await findIssueById(input.id);
      if (!issue) return null;
      if (ctx.user.role === "analyst" && issue.reportedBy !== ctx.user.id) {
        return null;
      }
      return issue;
    }),

  create: authedQuery
    .input(
      z.object({
        title: z.string().min(1, "Title is required"),
        description: z.string().min(1, "Description is required"),
        issueType: z.enum([
          "false_positive",
          "missed_threat",
          "system_bug",
          "feature_request",
          "data_inaccuracy",
          "other",
        ]),
        priority: z.enum(["urgent", "high", "medium", "low"]).default("medium"),
      })
    )
    .mutation(({ ctx, input }) =>
      createIssue({
        ...input,
        reportedBy: ctx.user.id,
      })
    ),

  update: responderQuery
    .input(
      z.object({
        id: z.number(),
        status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
        priority: z.enum(["urgent", "high", "medium", "low"]).optional(),
        assignedTo: z.number().optional(),
        resolution: z.string().optional(),
      })
    )
    .mutation(({ input }) => {
      const { id, ...data } = input;
      const updateData: any = { ...data };
      if (data.status === "resolved") {
        updateData.resolvedAt = new Date();
      }
      return updateIssue(id, updateData);
    }),

  delete: adminQuery
    .input(z.object({ id: z.number() }))
    .mutation(({ input }) => deleteIssue(input.id)),

  stats: authedQuery.query(() => getIssueStats()),
});
