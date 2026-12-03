import type { ArtSettings, Rect, SequenceType } from '../types';
import { buildCelticKnotModel } from '../renderers/celticKnot';
import { buildChordProjectionModel } from '../renderers/chordProjection';
import { buildGlyphGridModel } from '../renderers/glyphGrid';
import { buildHexWeaveModel } from '../renderers/hexWeave';
import { buildHilbertLabyrinthModel } from '../renderers/hilbertLabyrinth';
import { buildRadialBloomModel } from '../renderers/radialBloom';
import { buildRibbonModel } from '../renderers/ribbonStripes';
import { buildTruchetModel } from '../renderers/truchetTiles';
import { buildVoronoiModel } from '../renderers/voronoiCells';
import { buildWangMazeModel } from '../renderers/wangMaze';

export interface ChordLinkGeometry {
  /** Oriented quadratic Bezier SVG path starting from this residue toward its contacting partner */
  d: string;
  /** Approximate path length in SVG user units for traveling pulse dash animation */
  length: number;
  /** Partner residue center coordinates for sympathetic resonance halo */
  targetX: number;
  targetY: number;
  color: string;
  kind: 'disulfide' | 'salt_bridge' | 'aromatic' | 'hydrophobic' | 'spatial' | 'base_pair';
  weight: number;
}

export interface PlaybackRectBox {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  rotation: number;
}

export interface RibbonPathGeometry {
  /** Exact SVG path matching the artwork's snake, knot strand, or Truchet curve */
  d: string;
  /** Approximate path length for traveling light-pulse dash animation */
  length: number;
  /** Matching stroke width of the rendered ribbon/corridor */
  width: number;
  /** Optional strand-specific color */
  color?: string;
}

export interface BandSpanGeometry {
  /** Full horizontal band bounds for sliding light-sheen sweep (Ribbon Bands) */
  x1: number;
  x2: number;
  y: number;
  height: number;
}

export interface ChordRimContext {
  cx: number;
  cy: number;
  innerRadius: number;
  outerRadius: number;
  angle: number;
  ringStyle: 'arc' | 'helical';
}

export interface PlaybackEntry {
  seqIndex: number;
  residue: string;
  cx: number;
  cy: number;
  size: number;
  /** Residue accent color for geometry-native backlit flashes */
  color?: string;
  /** Exact SVG path for curved wedge segments (Contact Chords arc rim, Radial Bloom petals) */
  wedgePath?: string;
  /** Exact polygon points string "x1,y1 x2,y2 ..." (Voronoi stained glass facets) */
  polygonPoints?: string;
  /** Exact oriented rectangle box (Ribbon Bands segments) */
  rectBox?: PlaybackRectBox;
  /** Full row band bounds for sliding sheen animation (Ribbon Bands) */
  bandSpan?: BandSpanGeometry;
  /** Exact ribbon/snake/arc stroke paths (Hilbert Labyrinth, Celtic Knotwork, Truchet Mosaic) */
  ribbonPaths?: RibbonPathGeometry[];
  /** Oriented 3D/biochemical contact chords originating from (or resonating near) this residue */
  chordLinks?: ChordLinkGeometry[];
  /** Ring geometry for broad rim glow & harmonic rays (Contact Chords) */
  chordContext?: ChordRimContext;
}

export function buildPlaybackMap(
  sequence: string,
  sequenceType: SequenceType,
  rect: Rect,
  settings: ArtSettings,
): PlaybackEntry[] {
  const mode = settings.mode;

  if (mode === 'glyph_grid') {
    const model = buildGlyphGridModel(sequence, rect, settings, sequenceType);
    return model.cells.map((c) => ({
      seqIndex: c.index,
      residue: c.residue,
      cx: c.x,
      cy: c.y,
      size: c.size,
    }));
  }

  if (mode === 'ribbon_stripes') {
    const model = buildRibbonModel(sequence, rect, settings, sequenceType);
    return model.segments.map((s) => ({
      seqIndex: s.index,
      residue: s.residue,
      cx: s.x + s.width * 0.5,
      cy: s.y + s.height * 0.5,
      size: Math.min(s.width, s.height),
    }));
  }

  if (mode === 'radial_bloom') {
    const model = buildRadialBloomModel(sequence, rect, settings, sequenceType);
    return model.wedges.map((w) => ({
      seqIndex: w.index,
      residue: w.residue,
      cx: w.cx,
      cy: w.cy,
      size: w.size,
    }));
  }

  if (mode === 'truchet_tiles') {
    const model = buildTruchetModel(sequence, rect, settings, sequenceType);
    return model.tiles.map((t) => ({
      seqIndex: t.index,
      residue: t.residue,
      cx: t.x + t.size * 0.5,
      cy: t.y + t.size * 0.5,
      size: t.size,
    }));
  }

  if (mode === 'hex_weave') {
    const model = buildHexWeaveModel(sequence, rect, settings, sequenceType);
    return model.cells.map((c) => ({
      seqIndex: c.index,
      residue: c.residue,
      cx: c.cx,
      cy: c.cy,
      size: c.radius * 2,
    }));
  }

  if (mode === 'hilbert_labyrinth') {
    const model = buildHilbertLabyrinthModel(sequence, rect, settings, sequenceType);
    return model.nodes.map((n) => ({
      seqIndex: n.index,
      residue: n.residue,
      cx: n.x,
      cy: n.y,
      size: n.size,
    }));
  }

  if (mode === 'celtic_knot') {
    const model = buildCelticKnotModel(sequence, rect, settings, sequenceType);
    return model.tiles.map((t) => ({
      seqIndex: t.index,
      residue: t.residue,
      cx: t.x + t.size * 0.5,
      cy: t.y + t.size * 0.5,
      size: t.size,
    }));
  }

  if (mode === 'voronoi_cells') {
    const model = buildVoronoiModel(sequence, rect, settings, sequenceType);
    return model.cells.map((c) => ({
      seqIndex: c.index,
      residue: c.residue,
      cx: c.cx,
      cy: c.cy,
      size: c.approxRadius * 1.8,
    }));
  }

  if (mode === 'chord_projection') {
    const model = buildChordProjectionModel(sequence, rect, settings, sequenceType);
    return model.nodes.map((n) => ({
      seqIndex: n.index,
      residue: n.residue,
      cx: n.x,
      cy: n.y,
      size: Math.max(16, n.size),
    }));
  }

  const model = buildWangMazeModel(sequence, rect, settings, sequenceType);
  return model.tiles.map((t) => ({
    seqIndex: t.index,
    residue: t.residue,
    cx: t.x + t.size * 0.5,
    cy: t.y + t.size * 0.5,
    size: t.size,
  }));
}
