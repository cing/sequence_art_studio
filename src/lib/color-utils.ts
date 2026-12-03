import type { ArtSettings, SequenceType } from '../types';
import { getStyleForSequenceSymbol } from './style-map';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) {
    return { r: 120, g: 130, b: 145 };
  }
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function hexToNormalizedRgb(hex: string): [number, number, number] {
  const { r, g, b } = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toPart = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toPart(r)}${toPart(g)}${toPart(b)}`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t,
  );
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function isDarkHex(hex: string): boolean {
  return relativeLuminance(hex) < 0.36;
}

export function contrastingTextColor(bgHex: string, light = '#f8f6f1', dark = '#161513'): string {
  return relativeLuminance(bgHex) > 0.44 ? dark : light;
}

export interface HslColor {
  /** Hue in degrees [0, 360) */
  h: number;
  /** Saturation [0, 1] */
  s: number;
  /** Lightness [0, 1] */
  l: number;
}

export function hexToHsl(hex: string): HslColor {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;

  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h: (h + 360) % 360, s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c * 0.5;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Circular angular distance between two hues in degrees [0, 180]. */
export function hueDistanceDeg(h1: number, h2: number): number {
  const diff = Math.abs((((h1 - h2) % 360) + 360) % 360);
  return diff > 180 ? 360 - diff : diff;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export interface HighlightTheme {
  /** Primary crisp outline / shockwave stroke — complementary to the active glyph & harmonized with palette */
  stroke: string;
  /** Secondary harmonious accent for crossed ribbons, partner rings, and layered flourishes */
  accent: string;
  /** Luminous cell flash fill that enhances the struck glyph without clashing */
  fill: string;
  /** Harmonized subtle trail ink derived from the active palette */
  trail: string;
  /** Four palette-derived drum accent dots (kick, snare, closedHH, openHH) */
  drumPalette: [string, string, string, string];
}

function calibrateForGround(hex: string, darkCanvas: boolean, targetLightness?: number): string {
  const { h, s, l } = hexToHsl(hex);
  if (darkCanvas) {
    const nextL = targetLightness ?? Math.max(0.7, Math.min(0.86, l < 0.65 ? 0.76 : l));
    const nextS = s < 0.08 ? s : Math.max(0.32, Math.min(0.82, s));
    return hslToHex(h, nextS, nextL);
  }
  const nextL = targetLightness ?? Math.max(0.22, Math.min(0.36, l > 0.4 ? 0.3 : l));
  const nextS = s < 0.08 ? s : Math.max(0.35, Math.min(0.78, s));
  return hslToHex(h, nextS, nextL);
}

/**
 * Computes palette-consistent, complementary highlight colors for a struck residue/tile so
 * effects never clash with the underlying glyph (e.g., never drawing red rings on orange).
 */
export function resolveHighlightColors(
  glyphColor: string | undefined,
  paletteColors: readonly string[] = [],
  darkCanvas = true,
): HighlightTheme {
  const cleanPalette = paletteColors.filter((c) => typeof c === 'string' && c.trim().length > 0);
  const baseGlyph = glyphColor && glyphColor.trim().length > 0 ? glyphColor : cleanPalette[0] ?? '#2a9d8f';
  const glyphHsl = hexToHsl(baseGlyph);
  const glyphIsAchromatic = glyphHsl.s < 0.14;

  // Pick the palette color with the strongest complementary hue separation from the struck glyph
  let bestPaletteCandidate: string | null = null;
  let bestScore = -1;
  for (const candidate of cleanPalette) {
    const cHsl = hexToHsl(candidate);
    if (cHsl.s < 0.12) continue;
    const hueDist = glyphIsAchromatic ? 140 : hueDistanceDeg(glyphHsl.h, cHsl.h);
    // Reject colors in the same or clashing neighboring hue family (< 85 deg, e.g. red vs orange!)
    if (!glyphIsAchromatic && hueDist < 85) continue;
    // Reward split-complementary / complementary separation (120..180 deg) + rich saturation
    const score = (180 - Math.abs(165 - hueDist)) + cHsl.s * 30;
    if (score > bestScore) {
      bestScore = score;
      bestPaletteCandidate = candidate;
    }
  }

  // Fallback: synthesize a tasteful true complement (+175 deg) from the glyph's own hue
  const rawStroke = bestPaletteCandidate
    ? bestPaletteCandidate
    : glyphIsAchromatic
      ? darkCanvas
        ? '#f6f2e8'
        : '#1e293b'
      : hslToHex((glyphHsl.h + 175) % 360, Math.max(0.42, Math.min(0.68, glyphHsl.s)), darkCanvas ? 0.76 : 0.3);

  const stroke = calibrateForGround(rawStroke, darkCanvas);

  // Secondary accent: pick another distinct palette hue (or soft triadic shift from stroke)
  const strokeHsl = hexToHsl(stroke);
  let rawAccent: string | null = null;
  for (const candidate of cleanPalette) {
    const cHsl = hexToHsl(candidate);
    if (cHsl.s < 0.12) continue;
    const distFromGlyph = glyphIsAchromatic ? 120 : hueDistanceDeg(glyphHsl.h, cHsl.h);
    const distFromStroke = hueDistanceDeg(strokeHsl.h, cHsl.h);
    if (distFromGlyph >= 70 && distFromStroke >= 35) {
      rawAccent = candidate;
      break;
    }
  }
  const accent = rawAccent
    ? calibrateForGround(rawAccent, darkCanvas, darkCanvas ? 0.72 : 0.36)
    : calibrateForGround(
        hslToHex((strokeHsl.h + 32) % 360, Math.max(0.35, strokeHsl.s), strokeHsl.l),
        darkCanvas,
        darkCanvas ? 0.74 : 0.35,
      );

  // Cell fill: illuminate the glyph itself naturally (luminous lift on dark or saturated glyphs;
  // gentle complementary tint if a glyph is already pale cream/yellow on light paper)
  const glyphLum = relativeLuminance(baseGlyph);
  const fill = darkCanvas
    ? mixHex(baseGlyph, '#ffffff', 0.68)
    : glyphLum > 0.68
      ? mixHex(stroke, '#ffffff', 0.55)
      : mixHex(baseGlyph, '#ffffff', 0.76);

  // Trail: cohesive ink drawn from the palette (subtle moonlight tint on dark, deep ink on paper)
  const trailSeed = bestPaletteCandidate ?? cleanPalette[0] ?? stroke;
  const trail = darkCanvas
    ? mixHex(trailSeed, '#fffdf8', 0.68)
    : mixHex(calibrateForGround(trailSeed, false, 0.28), '#171614', 0.32);

  // Drum hit dots: 4 harmonized accents derived from the active palette (skipping near-clashes with glyph)
  const drumBase: string[] = [];
  for (const c of cleanPalette) {
    const cHsl = hexToHsl(c);
    if (!glyphIsAchromatic && cHsl.s >= 0.14 && hueDistanceDeg(glyphHsl.h, cHsl.h) < 42) continue;
    drumBase.push(calibrateForGround(c, darkCanvas, darkCanvas ? 0.72 : 0.38));
  }
  const fallbackDrums = [
    stroke,
    accent,
    calibrateForGround(hslToHex((strokeHsl.h + 60) % 360, 0.52, 0.5), darkCanvas, darkCanvas ? 0.74 : 0.38),
    calibrateForGround(hslToHex((strokeHsl.h + 300) % 360, 0.52, 0.5), darkCanvas, darkCanvas ? 0.74 : 0.38),
  ];
  const drumPalette: [string, string, string, string] = [
    drumBase[0] ?? fallbackDrums[0],
    drumBase[1] ?? fallbackDrums[1],
    drumBase[2] ?? fallbackDrums[2],
    drumBase[3] ?? fallbackDrums[3],
  ];

  return { stroke, accent, fill, trail, drumPalette };
}

/**
 * Extract up to 4 most-represented distinct palette colors from a sequence for WebGL shader uniforms.
 */
export function extractDominantPalette(
  sequence: string,
  sequenceType: SequenceType,
  settings: ArtSettings,
): [string, string, string, string] {
  const counts = new Map<string, number>();
  const step = Math.max(1, Math.floor(sequence.length / 240));
  for (let i = 0; i < sequence.length; i += step) {
    const color = getStyleForSequenceSymbol(sequence[i], sequenceType, settings).color.toLowerCase();
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const fallbacks = ['#2a9d8f', '#e76f51', '#3a86ff', '#e9c46a'];
  const result: string[] = [];
  for (let i = 0; i < 4; i++) {
    result.push(sorted[i] ?? sorted[i % Math.max(1, sorted.length)] ?? fallbacks[i]);
  }
  return [result[0], result[1], result[2], result[3]];
}
