import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { listCachedKevs, refreshKevCache } from "./lib/kev";

export const kevRouter = createRouter({
  list: authedQuery
    .input(
      z
        .object({
          search: z.string().trim().optional(),
          ransomwareOnly: z.boolean().optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const meta = await refreshKevCache(false);
      let items = await listCachedKevs(100);

      if (input?.ransomwareOnly) {
        items = items.filter(
          (i) => i.knownRansomwareCampaignUse.toLowerCase() === "known"
        );
      }
      if (input?.search) {
        const q = input.search.toLowerCase();
        items = items.filter(
          (i) =>
            i.cveId.toLowerCase().includes(q) ||
            i.vendorProject.toLowerCase().includes(q) ||
            i.product.toLowerCase().includes(q) ||
            i.vulnerabilityName.toLowerCase().includes(q)
        );
      }

      return {
        source: meta.source,
        items: items.slice(0, 40),
      };
    }),

  refresh: authedQuery.mutation(async () => {
    const meta = await refreshKevCache(true);
    const items = await listCachedKevs(40);
    return {
      source: meta.source,
      items,
    };
  }),
});
