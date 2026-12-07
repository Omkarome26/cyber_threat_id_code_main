import { z } from "zod";
import { createRouter, adminQuery } from "./middleware";
import {
  findAllUsers,
  updateUserRole,
  getUserStats,
} from "./queries/users";
import { getThreatStats } from "./queries/threats";
import { getAlertStats } from "./queries/alerts";
import { getIssueStats } from "./queries/issues";

export const adminRouter = createRouter({
  users: adminQuery.query(() => findAllUsers()),

  updateUserRole: adminQuery
    .input(
      z.object({
        id: z.number(),
        role: z.enum(["user", "admin"]),
      })
    )
    .mutation(({ input }) => updateUserRole(input.id, input.role)),

  dashboardStats: adminQuery.query(async () => {
    const [userStats, threatStats, alertStats, issueStats] = await Promise.all([
      getUserStats(),
      getThreatStats(),
      getAlertStats(),
      getIssueStats(),
    ]);

    return {
      users: userStats,
      threats: threatStats,
      alerts: alertStats,
      issues: issueStats,
    };
  }),

  userStats: adminQuery.query(() => getUserStats()),
});
