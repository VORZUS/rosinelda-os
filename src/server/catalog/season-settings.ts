import "server-only";
import { cache } from "react";
import { z } from "zod";
import { isSeasonId } from "@/lib/seasons";
import { createServerDatabaseClient } from "@/server/db/client";

const season = z.custom<import("@/lib/seasons").SeasonId>(v => typeof v === "string" && isSeasonId(v));
const date = z.iso.date();
export const seasonSettingsSchema = z.object({
  enabled: z.boolean(),
  manual: season,
  automatic: z.boolean(),
  visitors: z.boolean(),
  decorations: z.boolean(),
  animations: z.boolean(),
  schedules: z.array(z.object({
    id: z.string().uuid(), season, start: date, end: date,
    priority: z.number().int().min(0).max(100),
  }).refine(entry => entry.start <= entry.end)).max(60),
}).refine(value => new Set(value.schedules.map(entry => entry.id)).size === value.schedules.length);

export type SeasonSettings = z.infer<typeof seasonSettingsSchema>;
export const defaultSeasonSettings: SeasonSettings = {
  enabled: false, manual: "classic", automatic: false, visitors: false,
  decorations: true, animations: true, schedules: [],
};

export async function readSeasonSettings() {
  const client = await createServerDatabaseClient();
  const { rows } = await client.execute("SELECT configuration FROM season_configuration WHERE id = 1");
  return rows.length ? seasonSettingsSchema.parse(JSON.parse(String(rows[0].configuration))) : defaultSeasonSettings;
}

export const readPublicSeasonSettings = cache(async () => {
  try {
    return await readSeasonSettings();
  } catch {
    return defaultSeasonSettings;
  }
});
