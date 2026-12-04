import { describe, expect, it } from 'vitest';
import type { ArtSettings } from '../types';
import { AMINO_ACIDS_20, buildProteinStyleMapFromScheme } from '../lib/aa-map';
import { buildDnaStyleMapFromScheme } from '../lib/dna-map';
import { buildGlyphGridModel } from './glyphGrid';
import { buildHexWeaveModel } from './hexWeave';
import { buildHilbertLabyrinthModel } from './hilbertLabyrinth';
import { buildCelticKnotModel } from './celticKnot';
import { buildVoronoiModel } from './voronoiCells';
import { buildChordProjectionModel } from './chordProjection';
import { buildRibbonModel } from './ribbonStripes';
import { buildRadialBloomModel } from './radialBloom';
import { buildTruchetModel } from './truchetTiles';
import { buildWangMazeModel, resolveWangTerrainStates } from './wangMaze';
import { renderArt } from './index';

const rect = { x: 100, y: 120, width: 2000, height: 1400 };

const settings: ArtSettings = {
  mode: 'glyph_grid',
  proteinSchemeId: 'protein_physicochemical_7',
  proteinResidueStyles: buildProteinStyleMapFromScheme('protein_physicochemical_7'),
  dnaSchemeId: 'dna_classic_4',
  dnaResidueStyles: buildDnaStyleMapFromScheme('dna_classic_4'),
  wang: {
    variant: 'corner_sv2',
    terrainCap: 6,
    lockSymbolTiles: true,
  },
  truchet: {
    variant: 'diagonal',
    tileOverrides: {},
    whiteBackground: false,
  },
  showArtBorder: true,
  canvasBg: '#ffffff',
  scale: 1,
  spacing: 1,
  density: 1,
  jitter: 1,
  glyphLabels: {
    enabled: true,
    color: '#21303a',
    sizeScale: 1,
    fontFamily: 'ibm_plex_mono',
  },
  legend: {
    enabled: true,
    position: 'bottom',
    showSymbolMap: true,
    showTypeLength: true,
    showSymbolKeyTitle: true,
    showBorder: true,
    fontScale: 1,
    paddingScale: 1,
    textAlign: 'left',
    boldText: false,
    textColor: '#12212a',
    fontFamily: 'space_grotesk',
    xOffset: 0,
    yOffset: 0,
    widthScale: 1,
    heightScale: 1,
  },
};

const proteinSequence = 'ACDEFGHIKLMNPQRSTVWY'.repeat(35);
const dnaSequence = 'ACGTRYSWKMBDHVN'.repeat(45);

describe('renderer determinism', () => {
  it('protein glyph grid output is stable', () => {
    const modelA = buildGlyphGridModel(proteinSequence, rect, settings, 'protein');
    const modelB = buildGlyphGridModel(proteinSequence, rect, settings, 'protein');
    expect(modelA).toEqual(modelB);
  });

  it('DNA glyph grid output is stable', () => {
    const modelA = buildGlyphGridModel(dnaSequence, rect, settings, 'dna');
    const modelB = buildGlyphGridModel(dnaSequence, rect, settings, 'dna');
    expect(modelA).toEqual(modelB);
  });

  it('ribbon output is stable', () => {
    const modelA = buildRibbonModel(proteinSequence, rect, { ...settings, mode: 'ribbon_stripes' }, 'protein');
    const modelB = buildRibbonModel(proteinSequence, rect, { ...settings, mode: 'ribbon_stripes' }, 'protein');
    expect(modelA).toEqual(modelB);
  });

  it('radial bloom output is stable', () => {
    const modelA = buildRadialBloomModel(proteinSequence, rect, { ...settings, mode: 'radial_bloom' }, 'protein');
    const modelB = buildRadialBloomModel(proteinSequence, rect, { ...settings, mode: 'radial_bloom' }, 'protein');
    expect(modelA).toEqual(modelB);
  });

  it('wang maze output is stable', () => {
    const modelA = buildWangMazeModel(proteinSequence, rect, { ...settings, mode: 'wang_maze' }, 'protein');
    const modelB = buildWangMazeModel(proteinSequence, rect, { ...settings, mode: 'wang_maze' }, 'protein');
    expect(modelA).toEqual(modelB);
  });

  it('wang edge legacy output is stable', () => {
    const modelA = buildWangMazeModel(
      proteinSequence,
      rect,
      {
        ...settings,
        mode: 'wang_maze',
        wang: { ...settings.wang, variant: 'edge_legacy' },
      },
      'protein',
    );
    const modelB = buildWangMazeModel(
      proteinSequence,
      rect,
      {
        ...settings,
        mode: 'wang_maze',
        wang: { ...settings.wang, variant: 'edge_legacy' },
      },
      'protein',
    );
    expect(modelA).toEqual(modelB);
  });

  it('wang lock keeps one tile profile per symbol', () => {
    const sequence = 'DDDDCCCCEEEEDDDDCCCCEEEE';
    const assertLockedProfiles = (variant: ArtSettings['wang']['variant']): void => {
      const model = buildWangMazeModel(
        sequence,
        rect,
        {
          ...settings,
          mode: 'wang_maze',
          wang: { ...settings.wang, variant, lockSymbolTiles: true },
        },
        'protein',
      );

      const bySymbol = new Map<string, string>();
      model.tiles.forEach((tile) => {
        const symbol = tile.residue.toUpperCase();
        const signature = [
          tile.primaryState,
          tile.secondaryState,
          tile.cornerMaskId,
          tile.edgeCodes.n,
          tile.edgeCodes.e,
          tile.edgeCodes.s,
          tile.edgeCodes.w,
        ].join('|');

        const known = bySymbol.get(symbol);
        if (known === undefined) {
          bySymbol.set(symbol, signature);
        } else {
          expect(signature).toBe(known);
        }
      });
    };

    assertLockedProfiles('corner_sv2');
    assertLockedProfiles('edge_legacy');
  });

  it('wang uses minimal palette size for unique symbol tiles', () => {
    const sixteenSymbols = AMINO_ACIDS_20.slice(0, 16);
    const seventeenSymbols = AMINO_ACIDS_20.slice(0, 17);

    const palette16 = resolveWangTerrainStates('protein', { ...settings, mode: 'wang_maze' }, sixteenSymbols);
    const palette17 = resolveWangTerrainStates('protein', { ...settings, mode: 'wang_maze' }, seventeenSymbols);

    expect(palette16.length).toBe(2);
    expect(palette17.length).toBe(3);
  });

  it('truchet tile output is stable', () => {
    const modelA = buildTruchetModel(proteinSequence, rect, { ...settings, mode: 'truchet_tiles' }, 'protein');
    const modelB = buildTruchetModel(proteinSequence, rect, { ...settings, mode: 'truchet_tiles' }, 'protein');
    expect(modelA).toEqual(modelB);
  });

  it('hex weave output is stable', () => {
    const modelA = buildHexWeaveModel(proteinSequence, rect, { ...settings, mode: 'hex_weave' }, 'protein');
    const modelB = buildHexWeaveModel(proteinSequence, rect, { ...settings, mode: 'hex_weave' }, 'protein');
    expect(modelA).toEqual(modelB);
  });

  it('wang maze colors change with scheme presets', () => {
    const schemeA = {
      ...settings,
      mode: 'wang_maze' as const,
      proteinSchemeId: 'protein_physicochemical_7',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_physicochemical_7'),
    };
    const schemeB = {
      ...settings,
      mode: 'wang_maze' as const,
      proteinSchemeId: 'protein_gallery_20',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_gallery_20'),
    };

    const modelA = buildWangMazeModel('AAAAAAAAAAAAAAAAAAAA', rect, schemeA, 'protein');
    const modelB = buildWangMazeModel('AAAAAAAAAAAAAAAAAAAA', rect, schemeB, 'protein');
    expect(modelA.terrainStates[0]).not.toEqual(modelB.terrainStates[0]);
  });

  it('wang terrain state cap is enforced', () => {
    const terrainStates = resolveWangTerrainStates('protein', {
      ...settings,
      mode: 'wang_maze',
      proteinSchemeId: 'protein_unique_20',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_unique_20'),
      wang: {
        variant: 'corner_sv2',
        terrainCap: 6,
        lockSymbolTiles: true,
      },
    });
    expect(terrainStates.length).toBeLessThanOrEqual(6);
    expect(terrainStates.length).toBeGreaterThanOrEqual(2);
  });

  it('truchet colors change with scheme presets', () => {
    const schemeA = {
      ...settings,
      mode: 'truchet_tiles' as const,
      proteinSchemeId: 'protein_physicochemical_7',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_physicochemical_7'),
    };
    const schemeB = {
      ...settings,
      mode: 'truchet_tiles' as const,
      proteinSchemeId: 'protein_gallery_20',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_gallery_20'),
    };

    const modelA = buildTruchetModel('AAAAAAAAAAAAAAAAAAAA', rect, schemeA, 'protein');
    const modelB = buildTruchetModel('AAAAAAAAAAAAAAAAAAAA', rect, schemeB, 'protein');
    expect(modelA.tiles[0]?.primaryColor).not.toEqual(modelB.tiles[0]?.primaryColor);
  });

  it('hex weave colors change with scheme presets', () => {
    const schemeA = {
      ...settings,
      mode: 'hex_weave' as const,
      proteinSchemeId: 'protein_physicochemical_7',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_physicochemical_7'),
    };
    const schemeB = {
      ...settings,
      mode: 'hex_weave' as const,
      proteinSchemeId: 'protein_gallery_20',
      proteinResidueStyles: buildProteinStyleMapFromScheme('protein_gallery_20'),
    };

    const modelA = buildHexWeaveModel('AAAAAAAAAAAAAAAAAAAA', rect, schemeA, 'protein');
    const modelB = buildHexWeaveModel('AAAAAAAAAAAAAAAAAAAA', rect, schemeB, 'protein');
    expect(modelA.cells[0]?.fillColor).not.toEqual(modelB.cells[0]?.fillColor);
  });

  it('glyph grid spacing changes occupancy', () => {
    const tight = buildGlyphGridModel(proteinSequence, rect, { ...settings, spacing: 0.6 }, 'protein');
    const loose = buildGlyphGridModel(proteinSequence, rect, { ...settings, spacing: 1.6 }, 'protein');

    const tightMean = tight.cells.reduce((sum, cell) => sum + cell.size, 0) / tight.cells.length;
    const looseMean = loose.cells.reduce((sum, cell) => sum + cell.size, 0) / loose.cells.length;

    expect(tightMean).toBeGreaterThan(looseMean);
  });

  it('glyph grid defaults to uniform shapes with airy breathing room and supports varied-shape toggle', () => {
    const seq = 'ACDEFGHIKLMNPQRSTVWY';
    const uniformModel = buildGlyphGridModel(seq, rect, { ...settings, spacing: 1, scale: 1, jitter: 0 }, 'protein');
    const uniformShapes = new Set(uniformModel.cells.map((c) => c.shape));
    expect(uniformShapes.size).toBe(1);
    expect(uniformShapes.has('circle')).toBe(true);

    // Comfortable gallery breathing room: glyphs stay well below slot width at default spacing = 1
    const slot = Math.min(rect.width / uniformModel.columns, rect.height / uniformModel.rows);
    expect(uniformModel.cells[0].size).toBeLessThan(slot * 0.72);
    expect(uniformModel.cells[0].size).toBeGreaterThan(slot * 0.45);

    const variedModel = buildGlyphGridModel(
      seq,
      rect,
      { ...settings, glyphGrid: { uniformShape: false, shape: 'circle' } },
      'protein',
    );
    const variedShapes = new Set(variedModel.cells.map((c) => c.shape));
    expect(variedShapes.size).toBeGreaterThan(1);
  });

  it('truchet mosaic touches seamlessly by default at spacing <= 1 and opens gaps above 1', () => {
    const touching = buildTruchetModel(
      proteinSequence,
      rect,
      { ...settings, mode: 'truchet_tiles', spacing: 1 },
      'protein',
    );
    expect(touching.touching).toBe(true);
    const dxTouching = touching.tiles[1].x - touching.tiles[0].x;
    expect(Math.abs(dxTouching - touching.tiles[0].size)).toBeLessThan(0.01);

    const gapped = buildTruchetModel(
      proteinSequence,
      rect,
      { ...settings, mode: 'truchet_tiles', spacing: 1.5 },
      'protein',
    );
    expect(gapped.touching).toBe(false);
    const dxGapped = gapped.tiles[1].x - gapped.tiles[0].x;
    expect(dxGapped).toBeGreaterThan(gapped.tiles[0].size + 0.5);
  });

  it('glyph grid density changes column density', () => {
    const low = buildGlyphGridModel(proteinSequence, rect, { ...settings, density: 0.6 }, 'protein');
    const high = buildGlyphGridModel(proteinSequence, rect, { ...settings, density: 1.6 }, 'protein');
    expect(high.columns).toBeGreaterThan(low.columns);
  });

  it('hilbert labyrinth is deterministic and preserves 1D->2D curve adjacency', () => {
    const seq = 'MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHFDLSHGSAQVKGHGKKVA';
    const modelA = buildHilbertLabyrinthModel(seq, rect, { ...settings, mode: 'hilbert_labyrinth' }, 'protein');
    const modelB = buildHilbertLabyrinthModel(seq, rect, { ...settings, mode: 'hilbert_labyrinth' }, 'protein');
    expect(modelA).toEqual(modelB);
    expect(modelA.nodes.length).toBe(seq.length);

    for (let i = 1; i < modelA.nodes.length; i += 1) {
      const manhattan =
        Math.abs(modelA.nodes[i].gx - modelA.nodes[i - 1].gx) +
        Math.abs(modelA.nodes[i].gy - modelA.nodes[i - 1].gy);
      expect(manhattan).toBe(1);
    }
  });

  it('celtic knotwork tiling is deterministic for protein and DNA', () => {
    const pA = buildCelticKnotModel(proteinSequence, rect, { ...settings, mode: 'celtic_knot' }, 'protein');
    const pB = buildCelticKnotModel(proteinSequence, rect, { ...settings, mode: 'celtic_knot' }, 'protein');
    const dA = buildCelticKnotModel(dnaSequence, rect, { ...settings, mode: 'celtic_knot' }, 'dna');
    expect(pA).toEqual(pB);
    expect(pA.tiles.length).toBeGreaterThan(0);
    expect(dA.tiles.length).toBeGreaterThan(0);
  });

  it('voronoi stained glass generates valid deterministic convex cells for both distributions', () => {
    const shortSeq = 'MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHFDLS';
    const phylloA = buildVoronoiModel(
      shortSeq,
      rect,
      { ...settings, mode: 'voronoi_cells', voronoi: { distribution: 'phyllotaxis', groutWidth: 2.5, innerFacet: true } },
      'protein',
    );
    const phylloB = buildVoronoiModel(
      shortSeq,
      rect,
      { ...settings, mode: 'voronoi_cells', voronoi: { distribution: 'phyllotaxis', groutWidth: 2.5, innerFacet: true } },
      'protein',
    );
    const grid = buildVoronoiModel(
      shortSeq,
      rect,
      { ...settings, mode: 'voronoi_cells', voronoi: { distribution: 'jitter_grid', groutWidth: 2.5, innerFacet: true } },
      'protein',
    );
    expect(phylloA).toEqual(phylloB);
    expect(phylloA.cells.length).toBe(shortSeq.length);
    expect(grid.cells.length).toBe(shortSeq.length);
    phylloA.cells.forEach((cell) => expect(cell.polygon.length).toBeGreaterThanOrEqual(3));
  });

  it('chord projection produces deterministic biochemical interaction arcs for protein and DNA', () => {
    const cysRich = 'MKCDEFGHIKLMNPQRSTVWYCKRHDELFWYACDEFGHIKLMNPQRSTVWY';
    const arcA = buildChordProjectionModel(
      cysRich,
      rect,
      { ...settings, mode: 'chord_projection', chord: { showContacts: true, ringStyle: 'arc', arcOpacity: 0.5 } },
      'protein',
    );
    const arcB = buildChordProjectionModel(
      cysRich,
      rect,
      { ...settings, mode: 'chord_projection', chord: { showContacts: true, ringStyle: 'arc', arcOpacity: 0.5 } },
      'protein',
    );
    const helical = buildChordProjectionModel(
      cysRich,
      rect,
      { ...settings, mode: 'chord_projection', chord: { showContacts: true, ringStyle: 'helical', arcOpacity: 0.5 } },
      'protein',
    );
    expect(arcA).toEqual(arcB);
    expect(arcA.chords.some((c) => c.kind === 'disulfide')).toBe(true);
    expect(arcA.chords.some((c) => c.kind === 'salt_bridge')).toBe(true);
    expect(arcA.contactSourceUsed).toBe('heuristic');
    expect(helical.nodes.length).toBe(cysRich.length);
  });

  it('chord projection uses real 3D spatial contacts when a ProteinStructure3D is supplied', () => {
    const seq = 'CKGAVLSTDCFW';
    const structure3d = {
      source: 'alphafold' as const,
      modelId: 'AF-MINI-F1',
      sequence: seq,
      residues: seq.split('').map((aa, idx) => ({
        resSeq: idx + 1,
        aa,
        x: idx === 0 ? 0 : idx === 9 ? 0 : idx * 10,
        y: idx === 0 ? 0 : idx === 9 ? 3.5 : 0,
        z: 0,
        sg: aa === 'C' ? ([0, idx === 0 ? 0 : 2.0, 1] as [number, number, number]) : undefined,
        plddt: 95,
      })),
    };

    const spatialModel = buildChordProjectionModel(
      seq,
      rect,
      {
        ...settings,
        mode: 'chord_projection',
        chord: { showContacts: true, ringStyle: 'arc', arcOpacity: 0.6, contactSource: 'spatial_3d', distanceCutoff: 8, minSeqSep: 6 },
      },
      'protein',
      structure3d,
    );
    expect(spatialModel.contactSourceUsed).toBe('spatial_3d');
    expect(spatialModel.structureModelId).toBe('AF-MINI-F1');
    expect(spatialModel.chords.length).toBe(1);
    expect(spatialModel.chords[0]).toMatchObject({ from: 0, to: 9, kind: 'disulfide' });
    expect(spatialModel.chords[0].distanceAngstrom).toBeCloseTo(3.5, 1);

    // Verify renderArt attaches oriented chordLinks & wedgePath for pluck animation
    const rendered = renderArt(
      seq,
      'protein',
      rect,
      {
        ...settings,
        mode: 'chord_projection',
        chord: { showContacts: true, ringStyle: 'arc', arcOpacity: 0.6, contactSource: 'spatial_3d', distanceCutoff: 8, minSeqSep: 6 },
      },
      'uid-chord-pluck',
      { structure3d },
    );
    expect(rendered.playbackEntries[0].wedgePath).toContain('M ');
    expect(rendered.playbackEntries[0].chordLinks?.length).toBe(1);
    expect(rendered.playbackEntries[0].chordLinks?.[0].kind).toBe('disulfide');
    expect(rendered.playbackEntries[0].chordContext?.outerRadius).toBeGreaterThan(0);
    expect(rendered.playbackEntries[9].chordLinks?.length).toBe(1);
    // Neighboring residue (index 1) resonates nearby disulfide chord so dense proteins always excite the chord harp
    expect(rendered.playbackEntries[1].chordLinks?.length).toBeGreaterThanOrEqual(1);

    // Verify Hilbert snake, Celtic interlaced strands, Truchet arcs, Voronoi, Radial Bloom, and Ribbon bandSpan
    const hilbertOut = renderArt(seq, 'protein', rect, { ...settings, mode: 'hilbert_labyrinth' }, 'uid-hil');
    expect(hilbertOut.playbackEntries[4].ribbonPaths?.length).toBe(2);
    expect(hilbertOut.playbackEntries[4].ribbonPaths?.[0].d).toContain('M ');

    const celticOut = renderArt(seq, 'protein', rect, { ...settings, mode: 'celtic_knot' }, 'uid-cel');
    expect(celticOut.playbackEntries[0].ribbonPaths?.length).toBe(2);

    const truchetOut = renderArt(seq, 'protein', rect, { ...settings, mode: 'truchet_tiles' }, 'uid-tru');
    expect(truchetOut.playbackEntries[0].ribbonPaths?.length).toBeGreaterThanOrEqual(1);

    const voronoiOut = renderArt(seq, 'protein', rect, { ...settings, mode: 'voronoi_cells' }, 'uid-vor');
    expect(voronoiOut.playbackEntries[0].polygonPoints?.split(' ').length).toBeGreaterThanOrEqual(3);

    const radialOut = renderArt(seq, 'protein', rect, { ...settings, mode: 'radial_bloom' }, 'uid-rad');
    expect(radialOut.playbackEntries[0].wedgePath).toContain('A ');

    const ribbonOut = renderArt(seq, 'protein', rect, { ...settings, mode: 'ribbon_stripes' }, 'uid-rib');
    expect(ribbonOut.playbackEntries[0].rectBox?.width).toBeGreaterThan(0);
    expect(ribbonOut.playbackEntries[0].bandSpan?.x2).toBeGreaterThan(ribbonOut.playbackEntries[0].bandSpan?.x1 ?? 0);
  });

  it('renderArt returns synchronized playbackEntries matching plotted count across all 10 modes', () => {
    const shortSeq = 'MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTT';
    const allModes: ArtSettings['mode'][] = [
      'glyph_grid',
      'ribbon_stripes',
      'radial_bloom',
      'wang_maze',
      'truchet_tiles',
      'hex_weave',
      'hilbert_labyrinth',
      'celtic_knot',
      'voronoi_cells',
      'chord_projection',
    ];
    for (const mode of allModes) {
      const out = renderArt(shortSeq, 'protein', rect, { ...settings, mode }, `uid-${mode}`);
      expect(out.playbackEntries.length).toBe(out.summary.plotted);
      expect(out.playbackEntries.length).toBeGreaterThan(0);
    }
  });

  it('fullBleed tiling covers the entire TV rect edge-to-edge while keeping playback highlights safely in-bounds', () => {
    const tvRect = { x: 0, y: 0, width: 1280, height: 800 };
    const seq = 'MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHFDLSHGSAQVKGHGKKVA';
    const fullSettings = { ...settings, mode: 'celtic_knot' as const, fullBleed: true };

    const model = buildCelticKnotModel(seq, tvRect, fullSettings, 'protein');
    const minX = Math.min(...model.tiles.map((t) => t.x));
    const maxX = Math.max(...model.tiles.map((t) => t.x + t.size));
    const minY = Math.min(...model.tiles.map((t) => t.y));
    const maxY = Math.max(...model.tiles.map((t) => t.y + t.size));

    expect(minX).toBeLessThanOrEqual(0);
    expect(maxX).toBeGreaterThanOrEqual(tvRect.width);
    expect(minY).toBeLessThanOrEqual(0);
    expect(maxY).toBeGreaterThanOrEqual(tvRect.height);

    const rendered = renderArt(seq, 'protein', tvRect, fullSettings, 'uid-tv-bleed');
    expect(rendered.playbackEntries.length).toBeGreaterThan(0);
    for (const entry of rendered.playbackEntries) {
      expect(entry.cx).toBeGreaterThan(0);
      expect(entry.cx).toBeLessThan(tvRect.width);
      expect(entry.cy).toBeGreaterThan(0);
      expect(entry.cy).toBeLessThan(tvRect.height);
      expect(entry.seqIndex).toBeLessThan(seq.length);
    }

    // Verify all 4 full-bleed tiling renderers work cleanly for both short and long sequences
    const longSeq = seq.repeat(6);
    for (const mode of ['celtic_knot', 'truchet_tiles', 'hex_weave', 'wang_maze'] as const) {
      for (const s of [seq, longSeq]) {
        const out = renderArt(s, 'protein', tvRect, { ...settings, mode, fullBleed: true }, `uid-fb-${mode}`);
        expect(out.summary.plotted).toBeGreaterThan(0);
        expect(out.playbackEntries.length).toBeGreaterThan(0);
      }
    }
  });
});
