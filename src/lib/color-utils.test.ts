import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  hexToHsl,
  hueDistanceDeg,
  resolveHighlightColors,
} from './color-utils';

describe('palette-harmonized highlight color resolution', () => {
  it('never draws red/clashing strokes on an orange glyph, picking a cool palette complement instead', () => {
    const orangeGlyph = '#e76f51'; // hue ~12 deg (orange-vermilion)
    const risographPalette = ['#e76f51', '#c23b26', '#24527a', '#2a9d8f'];

    const lightTheme = resolveHighlightColors(orangeGlyph, risographPalette, false);
    const darkTheme = resolveHighlightColors(orangeGlyph, risographPalette, true);

    const orangeHue = hexToHsl(orangeGlyph).h;
    const lightStrokeHsl = hexToHsl(lightTheme.stroke);
    const darkStrokeHsl = hexToHsl(darkTheme.stroke);

    // Must be cleanly separated in hue from orange (cool teal/navy, NOT red!)
    expect(hueDistanceDeg(orangeHue, lightStrokeHsl.h)).toBeGreaterThanOrEqual(110);
    expect(hueDistanceDeg(orangeHue, darkStrokeHsl.h)).toBeGreaterThanOrEqual(110);

    // Strong contrast against the respective canvas ground
    expect(contrastRatio(lightTheme.stroke, '#fbf9f4')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.stroke, '#07090f')).toBeGreaterThanOrEqual(7);

    // Drum palette dots also stay hue-separated from the struck orange glyph
    for (const dot of lightTheme.drumPalette) {
      const dotHsl = hexToHsl(dot);
      if (dotHsl.s >= 0.14) {
        expect(hueDistanceDeg(orangeHue, dotHsl.h)).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it('synthesizes a harmonious complement when the active palette is entirely warm/monochromatic', () => {
    const warmOrange = '#e67e22';
    const allWarmPalette = ['#e67e22', '#d35400', '#f39c12', '#c0392b'];

    const theme = resolveHighlightColors(warmOrange, allWarmPalette, false);
    const hueDist = hueDistanceDeg(hexToHsl(warmOrange).h, hexToHsl(theme.stroke).h);

    expect(hueDist).toBeGreaterThanOrEqual(150);
    expect(contrastRatio(theme.stroke, '#fbf9f4')).toBeGreaterThanOrEqual(4.5);
  });

  it('adapts naturally for neutral/achromatic glyphs on both paper and obsidian grounds', () => {
    const neutral = '#888888';
    const lightTheme = resolveHighlightColors(neutral, ['#888888', '#444444'], false);
    const darkTheme = resolveHighlightColors(neutral, ['#888888', '#444444'], true);

    expect(contrastRatio(lightTheme.stroke, '#fbf9f4')).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(darkTheme.stroke, '#07090f')).toBeGreaterThanOrEqual(10);
  });
});
