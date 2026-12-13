import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const stylesheet = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");

const officialColors = {
  "--ros-brown": "#61340E",
  "--ros-brown-light": "#875C38",
  "--ros-beige": "#D9C090",
  "--ros-red": "#BB1F34",
  "--ros-yellow": "#FBD356",
  "--ros-sky": "#7DCBE3",
  "--ros-white": "#FFFFFF",
} as const;

function tokenValue(token: string) {
  const match = stylesheet.match(new RegExp(`${token}:\\s*(#[0-9A-Fa-f]{6})\\s*;`));
  if (!match) throw new Error(`Missing color token ${token}`);
  return match[1];
}

function luminance(hex: string) {
  const channels = hex.slice(1).match(/.{2}/g)!.map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(first: string, second: string) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function blendOverWhite(hex: string, opacity: number) {
  const channels = hex.slice(1).match(/.{2}/g)!;
  return "#" + channels.map((channel) =>
    Math.round(255 * (1 - opacity) + parseInt(channel, 16) * opacity).toString(16).padStart(2, "0"),
  ).join("");
}

describe("official Rosinelda brand tokens", () => {
  it("keeps every organizer-confirmed HEX exact", () => {
    for (const [token, expected] of Object.entries(officialColors)) {
      expect(tokenValue(token)).toBe(expected);
    }
  });

  it("keeps semantic text combinations above WCAG AA contrast", () => {
    const primary = tokenValue("--ros-brown");
    const secondary = tokenValue("--ros-brown-light");
    const alert = tokenValue("--ros-red");
    const white = tokenValue("--ros-white");
    const backgrounds = [
      tokenValue("--ros-yellow"),
      tokenValue("--ros-beige"),
      tokenValue("--ros-sky"),
    ];

    expect(contrast(primary, white)).toBeGreaterThanOrEqual(7);
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(alert, white)).toBeGreaterThanOrEqual(4.5);
    for (const background of backgrounds) {
      expect(contrast(primary, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps tinted QA status labels and key focus indicators distinguishable", () => {
    const white = tokenValue("--ros-white");
    const primary = tokenValue("--ros-brown");
    const danger = tokenValue("--ros-red");
    expect(contrast(white, primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(white, danger)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(danger, blendOverWhite(danger, 0.10))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(primary, blendOverWhite(primary, 0.10))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(danger, tokenValue("--ros-beige"))).toBeGreaterThanOrEqual(3);
  });
});
