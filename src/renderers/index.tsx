import type { ReactNode } from 'react';
import type { ArtSettings, Rect, SequenceType } from '../types';
import type { ProteinStructure3D } from '../lib/alphafold';
import type { PlaybackEntry } from '../sonification/playbackMap';
import { buildCelticKnotModel, renderCelticKnot } from './celticKnot';
import { buildChordPlaybackEntries, buildChordProjectionModel, renderChordProjection } from './chordProjection';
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
  contactBadge?: string;
}

export interface RenderArtOptions {
  structure3d?: ProteinStructure3D | null;
}

export interface RenderOutput {
  nodes: ReactNode;
  summary: RenderSummary;
  playbackEntries: PlaybackEntry[];
}

function warningForStep(step: number): string | undefined {
  return step > 1 ? `Showing every ${step}th symbol for readability.` : undefined;
}

/**
 * In full-bleed TV tiling modes, keep playback highlights strictly inside the visible screen
 * (avoiding overscan edge tiles where ripples would be clipped) and wrap seqIndex safely.
 */
function finalizePlaybackEntries(
  entries: PlaybackEntry[],
  rect: Rect,
  sequenceLength: number,
  fullBleed?: boolean,
): PlaybackEntry[] {
  if (!fullBleed || entries.length === 0) return entries;
  const padX = Math.min(rect.width * 0.06, 64);
  const padY = Math.min(rect.height * 0.08, 64);
  const minX = rect.x + padX;
  const maxX = rect.x + rect.width - padX;
  const minY = rect.y + padY;
  const maxY = rect.y + rect.height - padY;

  const visible = entries
    .filter((e) => e.cx >= minX && e.cx <= maxX && e.cy >= minY && e.cy <= maxY)
    .map((e) => ({
      ...e,
      seqIndex: sequenceLength > 0 ? e.seqIndex % sequenceLength : 0,
    }));

  return visible.length > 0 ? visible : entries;
}

export function renderArt(
  sequence: string,
  sequenceType: SequenceType,
  rect: Rect,
  settings: ArtSettings,
  uid: string,
  options?: RenderArtOptions,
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
        color: c.color,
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
        color: s.color,
        rectBox: {
          x: s.x,
          y: s.y,
          width: s.width,
          height: s.height,
          radius: s.radius,
          rotation: s.rotation,
        },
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
        color: w.color,
        wedgePath: w.path,
      })),
    };
  }

  if (settings.mode === 'truchet_tiles') {
    const model = buildTruchetModel(sequence, rect, settings, sequenceType);
    const rawEntries = model.tiles.map((t) => ({
      seqIndex: t.index,
      residue: t.residue,
      cx: t.x + t.size * 0.5,
      cy: t.y + t.size * 0.5,
      size: t.size,
      color: t.primaryColor,
    }));
    return {
      nodes: <>{renderTruchetModel(model, settings)}</>,
      summary: {
        plotted: model.tiles.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: finalizePlaybackEntries(rawEntries, rect, sequence.length, settings.fullBleed),
    };
  }

  if (settings.mode === 'hex_weave') {
    const model = buildHexWeaveModel(sequence, rect, settings, sequenceType);
    const rawEntries = model.cells.map((c) => ({
      seqIndex: c.index,
      residue: c.residue,
      cx: c.cx,
      cy: c.cy,
      size: c.radius * 2,
      color: c.fillColor,
    }));
    return {
      nodes: <>{renderHexWeaveModel(model, settings)}</>,
      summary: {
        plotted: model.cells.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: finalizePlaybackEntries(rawEntries, rect, sequence.length, settings.fullBleed),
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
        color: n.color,
      })),
    };
  }

  if (settings.mode === 'celtic_knot') {
    const model = buildCelticKnotModel(sequence, rect, settings, sequenceType);
    const rawEntries = model.tiles.map((t) => ({
      seqIndex: t.index,
      residue: t.residue,
      cx: t.x + t.size * 0.5,
      cy: t.y + t.size * 0.5,
      size: t.size,
      color: t.colorA,
    }));
    return {
      nodes: <>{renderCelticKnot(model, settings)}</>,
      summary: {
        plotted: model.tiles.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: finalizePlaybackEntries(rawEntries, rect, sequence.length, settings.fullBleed),
    };
  }

  if (settings.mode === 'voronoi_cells') {
    const model = buildVoronoiModel(sequence, rect, settings, sequenceType);
    const rawEntries = model.cells.map((c) => ({
      seqIndex: c.index,
      residue: c.residue,
      cx: c.cx,
      cy: c.cy,
      size: c.approxRadius * 1.8,
      color: c.color,
      polygonPoints: c.polygon.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    }));
    return {
      nodes: <>{renderVoronoiCells(model, settings)}</>,
      summary: {
        plotted: model.cells.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
      },
      playbackEntries: finalizePlaybackEntries(
        rawEntries,
        rect,
        sequence.length,
        settings.fullBleed && model.distribution === 'jitter_grid',
      ),
    };
  }

  if (settings.mode === 'chord_projection') {
    const model = buildChordProjectionModel(sequence, rect, settings, sequenceType, options?.structure3d);
    const cutoff = settings.chord?.distanceCutoff ?? 8.0;
    const contactBadge =
      settings.chord?.showContacts === false
        ? undefined
        : model.contactSourceUsed === 'spatial_3d'
          ? `3D ${options?.structure3d?.source === 'uploaded_pdb' ? 'PDB' : 'AlphaFold'} · ${model.chords.length} (≤${cutoff.toFixed(1)}Å)`
          : sequenceType === 'dna'
            ? `Base pairs · ${model.chords.length}`
            : `Heuristic · ${model.chords.length}`;
    return {
      nodes: <>{renderChordProjection(model, settings)}</>,
      summary: {
        plotted: model.nodes.length,
        total: model.totalLength,
        warning: warningForStep(model.step),
        contactBadge,
      },
      playbackEntries: buildChordPlaybackEntries(model),
    };
  }

  const model = buildWangMazeModel(sequence, rect, settings, sequenceType);
  const rawWangEntries = model.tiles.map((t) => ({
    seqIndex: t.index,
    residue: t.residue,
    cx: t.x + t.size * 0.5,
    cy: t.y + t.size * 0.5,
    size: t.size,
    color: model.terrainStates[t.primaryState],
  }));
  return {
    nodes: <>{renderWangMaze(model, settings)}</>,
    summary: {
      plotted: model.tiles.length,
      total: model.totalLength,
      warning: warningForStep(model.step),
    },
    playbackEntries: finalizePlaybackEntries(rawWangEntries, rect, sequence.length, settings.fullBleed),
  };
}
