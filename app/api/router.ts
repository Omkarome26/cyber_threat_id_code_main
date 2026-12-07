import { authRouter } from "./auth-router";
import { threatRouter } from "./threat-router";
import { alertRouter } from "./alert-router";
import { issueRouter } from "./issue-router";
import { analyticsRouter } from "./analytics-router";
import { adminRouter } from "./admin-router";
import { urlScannerRouter } from "./url-scanner-router";
import { hashRouter } from "./hash-router";
import { emailAnalyzerRouter } from "./email-analyzer-router";
import { kevRouter } from "./kev-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  threat: threatRouter,
  alert: alertRouter,
  issue: issueRouter,
  analytics: analyticsRouter,
  admin: adminRouter,
  urlScanner: urlScannerRouter,
  hash: hashRouter,
  emailAnalyzer: emailAnalyzerRouter,
  kev: kevRouter,
});

export type AppRouter = typeof appRouter;
