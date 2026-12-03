import type { ReactNode } from 'react';
import type { ArtSettings, Rect, SequenceType } from '../types';
import type { PlaybackEntry } from '../sonification/playbackMap';
import { buildCelticKnotModel, renderCelticKnot } from './celticKnot';
import { buildChordProjectionModel, renderChordProjection } from './chordProjection';
import { buildGlyphGridModel, renderGlyphGrid } from './glyphGrid';
import { buildHexWeaveModel, renderHexWeaveModel } from './hexWeave';
import { buildHilbertLabyrinthModel, renderHilbertLabyrinth } from './hilbertLabyrinth';
import { buildRadialBloomModel, renderRadialBloom } from './radialBloom';
import { buildRibbonModel, renderRibbonModel } from './ribbonStripes';
import { buildTruchetModel, renderTruchetModel } from './truchetTiles';
import { buildVoronoiModel, renderVoronoiCells } from './voronoiCells';
import { buildWangMazeModel, renderWangMaze } from './wangMaze';

export interface RenderSummary {
  plotted: number;
  total: number;
  warning?: string;
}

export interface RenderOutput {
  nodes: ReactNode;
  summary: RenderSummary;
  playbackEntries: PlaybackEntry[];
}

function warningForStep(step: number): string | undefined {
  return step > 1 ? `Showing every ${step}th symbol for readability.` : undefined;
}

export function renderArt(
  sequence: string,
  sequenceType: SequenceType,
  rect: Rect,
  settings: ArtSettings,
  uid: string,
): RenderOutput {
  if (settings.mode === 'glyph_grid') {
    const model = buildGlyphGridModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderGlyphGrid(model, settings, uid)}</>,
      summary: {
        plotted: model.cells.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.cells.map((c) => ({
        seqIndex: c.index,
        residue: c.residue,
        cx: c.x,
        cy: c.y,
        size: c.size,
      })),
    };
  }

  if (settings.mode === 'ribbon_stripes') {
    const model = buildRibbonModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderRibbonModel(model, rect, `${uid}-ribbon-clip`, settings)}</>,
      summary: {
        plotted: model.segments.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.segments.map((s) => ({
        seqIndex: s.index,
        residue: s.residue,
        cx: s.x + s.width * 0.5,
        cy: s.y + s.height * 0.5,
        size: Math.min(s.width, s.height),
      })),
    };
  }

  if (settings.mode === 'radial_bloom') {
    const model = buildRadialBloomModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderRadialBloom(model)}</>,
      summary: {
        plotted: model.wedges.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.wedges.map((w) => ({
        seqIndex: w.index,
        residue: w.residue,
        cx: w.cx,
        cy: w.cy,
        size: w.size,
      })),
    };
  }

  if (settings.mode === 'truchet_tiles') {
    const model = buildTruchetModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderTruchetModel(model, settings)}</>,
      summary: {
        plotted: model.tiles.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.tiles.map((t) => ({
        seqIndex: t.index,
        residue: t.residue,
        cx: t.x + t.size * 0.5,
        cy: t.y + t.size * 0.5,
        size: t.size,
      })),
    };
  }

  if (settings.mode === 'hex_weave') {
    const model = buildHexWeaveModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderHexWeaveModel(model, settings)}</>,
      summary: {
        plotted: model.cells.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.cells.map((c) => ({
        seqIndex: c.index,
        residue: c.residue,
        cx: c.cx,
        cy: c.cy,
        size: c.radius * 2,
      })),
    };
  }

  if (settings.mode === 'hilbert_labyrinth') {
    const model = buildHilbertLabyrinthModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderHilbertLabyrinth(model, settings)}</>,
      summary: {
        plotted: model.nodes.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.nodes.map((n) => ({
        seqIndex: n.index,
        residue: n.residue,
        cx: n.x,
        cy: n.y,
        size: n.size,
      })),
    };
  }

  if (settings.mode === 'celtic_knot') {
    const model = buildCelticKnotModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderCelticKnot(model, settings)}</>,
      summary: {
        plotted: model.tiles.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.tiles.map((t) => ({
        seqIndex: t.index,
        residue: t.residue,
        cx: t.x + t.size * 0.5,
        cy: t.y + t.size * 0.5,
        size: t.size,
      })),
    };
  }

  if (settings.mode === 'voronoi_cells') {
    const model = buildVoronoiModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderVoronoiCells(model, settings)}</>,
      summary: {
        plotted: model.cells.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.cells.map((c) => ({
        seqIndex: c.index,
        residue: c.residue,
        cx: c.cx,
        cy: c.cy,
        size: c.approxRadius * 1.8,
      })),
    };
  }

  if (settings.mode === 'chord_projection') {
    const model = buildChordProjectionModel(sequence, rect, settings, sequenceType);
    return {
      nodes: <>{renderChordProjection(model, settings)}</>,
      summary: {
        plotted: model.nodes.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: model.nodes.map((n) => ({
        seqIndex: n.index,
        residue: n.residue,
        cx: n.x,
        cy: n.y,
        size: Math.max(16, n.size),
      })),
    };
  }

  const model = buildWangMazeModel(sequence, rect, settings, sequenceType);
  return {
    nodes: <>{renderWangMaze(model, settings)}</>,
    summary: {
      plotted: model.tiles.length,
      total: model.totalLength,
      warning: warningForStep(model.step),
    },
    playbackEntries: model.tiles.map((t) => ({
      seqIndex: t.index,
      residue: t.residue,
      cx: t.x + t.size * 0.5,
      cy: t.y + t.size * 0.5,
      size: t.size,
    })),
  };
}
