import { describe, expect, it } from 'vitest';
import { AMINO_ACIDS_20, buildProteinStyleMapFromScheme } from './aa-map';
import { createDefaultArtSettings, deriveMetadata } from './defaults';
import { buildLegendEntries, computeLegendLayout } from './legend-layout';
import { validateSequenceForType } from './sequence-type';
import { SHOWCASE_SPECIMENS, specimenToSequenceRecord } from './showcase-sequences';

describe('curated specimens and legend layout', () => {
  it('every curated showcase specimen has a valid sequence for its declared type', () => {
    expect(SHOWCASE_SPECIMENS.length).toBeGreaterThanOrEqual(10);
    for (const specimen of SHOWCASE_SPECIMENS) {
      const validation = validateSequenceForType(specimen.sequence, specimen.sequenceType);
      expect(validation.valid, `Invalid specimen ${specimen.id}`).toBe(true);
      expect(specimen.sequence.length).toBeGreaterThanOrEqual(60);
    }
  });

  it('keeps distinct glyph shapes separate in Glyph Grid legend entries (e.g. G hex vs P ring)', () => {
    const settings = {
      ...createDefaultArtSettings(),
      mode: 'glyph_grid' as const,
      proteinSchemeId: 'protein_physicochemical_7',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_physicochemical_7'),
    };
    const entries = buildLegendEntries([...AMINO_ACIDS_20], 'protein', settings, [], [], new Map());
    const gEntry = entries.find((e) => e.symbols.includes('G'));
    const pEntry = entries.find((e) => e.symbols.includes('P'));
    expect(gEntry).toBeDefined();
    expect(pEntry).toBeDefined();
    expect(gEntry?.shape).toBe('hex');
    expect(pEntry?.shape).toBe('ring');
    expect(gEntry).not.toBe(pEntry);
  });

  it('computes bounded legend layout boxes for enabled legends', () => {
    const settings = createDefaultArtSettings();
    const record = specimenToSequenceRecord(SHOWCASE_SPECIMENS[0]);
    const metadata = deriveMetadata(record);
    const entries = buildLegendEntries([...AMINO_ACIDS_20], 'protein', settings, [], [], new Map());
    const container = { x: 100, y: 2800, width: 2280, height: 500 };

    const layout = computeLegendLayout(container, record, metadata, settings, entries);
    expect(layout).not.toBeNull();
    expect(layout!.boxWidth).toBeLessThanOrEqual(container.width);
    expect(layout!.boxHeight).toBeLessThanOrEqual(container.height);
    expect(layout!.titleLines.length).toBeGreaterThan(0);
  });
});
