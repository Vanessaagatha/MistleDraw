import { expect, test } from "@playwright/test";
import { COLORS } from "../../src/config/palette";

const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

test("CSS colour tokens match COLORS in src/config/palette.ts", async ({ page }) => {
  await page.goto("/");
  const css = await page.evaluate((keys) => {
    const st = getComputedStyle(document.documentElement);
    return Object.fromEntries(keys.map((k) => [k, st.getPropertyValue(`--color-${k}`).trim().toLowerCase()]));
  }, Object.keys(COLORS).map(kebab));
  for (const [key, hex] of Object.entries(COLORS)) expect(css[kebab(key)], `--color-${kebab(key)}`).toBe(hex.toLowerCase());
});

test("brand palette values", () => {
  expect(COLORS.ink).toBe("#173B32"); // Pine
  expect(COLORS.paper).toBe("#F7F1E7"); // Warm Cream
  expect(COLORS.berry).toBe("#A6464F"); // Cranberry
  expect(COLORS.gold).toBe("#C6A66B"); // Champagne Gold
  expect(COLORS.frost).toBe("#B8D1D5"); // Frost Blue
});
