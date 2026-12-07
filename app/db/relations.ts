import { relations } from "drizzle-orm";
import { users, threats, alerts, reportedIssues } from "./schema";

export const usersRelations = relations(users, ({ many }) => ({
  threats: many(threats),
  alerts: many(alerts),
  reportedIssues: many(reportedIssues),
}));

export const threatsRelations = relations(threats, ({ one, many }) => ({
  reporter: one(users, {
    fields: [threats.reportedBy],
    references: [users.id],
  }),
  alerts: many(alerts),
}));

export const alertsRelations = relations(alerts, ({ one }) => ({
  threat: one(threats, {
    fields: [alerts.threatId],
    references: [threats.id],
  }),
  user: one(users, {
    fields: [alerts.userId],
    references: [users.id],
  }),
}));

export const reportedIssuesRelations = relations(reportedIssues, ({ one }) => ({
  reporter: one(users, {
    fields: [reportedIssues.reportedBy],
    references: [users.id],
  }),
  assignee: one(users, {
    fields: [reportedIssues.assignedTo],
    references: [users.id],
  }),
}));
