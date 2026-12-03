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
