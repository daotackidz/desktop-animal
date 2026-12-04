import type { PetColors, Role } from "./types";

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}

/** Mix a color toward `target` by `t` (0..1). */
function mix(c: RGB, target: RGB, t: number): RGB {
  return [c[0] + (target[0] - c[0]) * t, c[1] + (target[1] - c[1]) * t, c[2] + (target[2] - c[2]) * t];
}

const FIXED: Omit<Record<Role, string>, "b" | "s" | "l" | "a" | "o"> = {
  e: "#1a1423",
  w: "#ffffff",
  p: "#f4a3b4",
  y: "#f6b93b",
  g: "#5fb84a",
};

/** Resolve every role to a concrete hex color for the given user colors. */
export function buildPalette(colors: PetColors): Record<Role, string> {
  const body = hexToRgb(colors.body);
  return {
    ...FIXED,
    b: colors.body,
    s: rgbToHex(mix(body, [20, 10, 30], 0.3)),
    l: rgbToHex(mix(body, [255, 255, 255], 0.35)),
    a: colors.accent,
    o: rgbToHex(mix(body, [15, 8, 20], 0.78)),
  };
}
