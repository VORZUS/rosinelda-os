import { describe, expect, it } from "vitest";
import { guayaquilDate, isSeasonId, seasonNames, selectScheduledSeason } from "../src/lib/seasons";
import { seasonDesigns, seasonHeadlines } from "../src/lib/season-designs";

describe("season scheduling foundations", () => {
  it("defines thirty stable identifiers and rejects prototype properties", () => {
    expect(Object.keys(seasonNames)).toHaveLength(30);
    expect(isSeasonId("christmas")).toBe(true);
    expect(isSeasonId("toString")).toBe(false);
  });
  it("uses Guayaquil's commercial date", () => {
    expect(guayaquilDate(new Date("2026-12-14T02:00:00Z"))).toBe("2026-12-13");
  });
  it("provides a palette, decorative motif and two-part headline for every theme", () => {
    expect(Object.keys(seasonDesigns)).toEqual(Object.keys(seasonNames));
    expect(Object.keys(seasonHeadlines)).toEqual(Object.keys(seasonNames));
    expect(new Set(Object.values(seasonDesigns).map(theme => theme.background)).size).toBe(30);
    for (const theme of Object.values(seasonDesigns)) {
      expect(theme.background).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.highlight).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.glow).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.motif).not.toBe("");
      // Measure both endpoints of the hero gradient and its ribbon.
      for (const background of [theme.background, theme.glow]) {
        const luminance = (hex: string) => [1, 3, 5].map(index => {
          const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
          return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
        }).reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
        expect((luminance(theme.highlight) + .05) / (luminance(background) + .05)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("resolves overlapping schedules by priority, start and stable id", () => {
    const schedules = [
      { id: "a", season: "christmas" as const, start: "2026-12-01", end: "2026-12-31", priority: 1 },
      { id: "b", season: "newYear" as const, start: "2026-12-10", end: "2026-12-31", priority: 2 },
    ];
    expect(selectScheduledSeason(schedules, "2026-12-13")).toBe("newYear");
    expect(selectScheduledSeason(schedules, "2027-01-01")).toBeNull();
  });
});
