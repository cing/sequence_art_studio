import type { ReactNode } from 'react';
import type { ArtSettings, Rect, SequenceType } from '../types';
import { contrastingTextColor, isDarkHex, mixHex } from '../lib/color-utils';
import { resolveFontFamily } from '../lib/font-family';
import { getStyleForSequenceSymbol } from '../lib/style-map';
import { clamp, residueHash, sampleSequence } from '../lib/utils';
import type { PlaybackEntry, RibbonPathGeometry } from '../sonification/playbackMap';

export type CelticTileKind = 'cross_v_over' | 'cross_h_over' | 'arcs_tl_br' | 'arcs_tr_bl';

export interface CelticTile {
  index: number;
  row: number;
  col: number;
  residue: string;
  x: number;
  y: number;
  size: number;
  kind: CelticTileKind;
  colorA: string;
  colorB: string;
}

export interface CelticKnotModel {
  columns: number;
  rows: number;
  tileSize: number;
  tiles: CelticTile[];
  step: number;
  totalLength: number;
}

const TILE_KINDS: CelticTileKind[] = ['cross_v_over', 'cross_h_over', 'arcs_tl_br', 'arcs_tr_bl'];

export function buildCelticKnotModel(
  sequence: string,
  rect: Rect,
  settings: ArtSettings,
  sequenceType: SequenceType = 'protein',
): CelticKnotModel {
  const density = clamp(settings.density, 0.5, 2.0);
  const maxTiles = Math.round(clamp(700 * density, 160, 1400));
  const { sampled, step } = sampleSequence(sequence, maxTiles);
  const count = sampled.length;
  if (count === 0) {
    return { columns: 0, rows: 0, tileSize: 0, tiles: [], step, totalLength: 0 };
  }

  const aspect = rect.width / Math.max(1, rect.height);
  const baseCols = Math.max(3, Math.round(Math.sqrt(count * aspect)));
  const spacing = clamp(settings.spacing, 0.5, 2.0);
  let columns = clamp(Math.round(baseCols * Math.sqrt(density)), 3, Math.max(3, count));
  let rows = Math.ceil(count / columns);

  let tileSize: number;
  let totalSlots = count;

  if (settings.fullBleed) {
    // Cover the entire viewport edge-to-edge with overscan so ribbons flow smoothly past all 4 screen borders
    const coverTile = Math.max(rect.width / columns, rect.height / rows);
    tileSize = Math.max(24, coverTile);
    columns = Math.ceil(rect.width / tileSize) + 2;
    rows = Math.ceil(rect.height / tileSize) + 2;
    totalSlots = columns * rows;
  } else {
    const rawTileSize = Math.min(rect.width / columns, rect.height / rows);
    tileSize = Math.max(8, rawTileSize * clamp(1 - (spacing - 1) * 0.16, 0.72, 1.0));
  }

  const gridWidth = columns * tileSize;
  const gridHeight = rows * tileSize;
  const originX = rect.x + (rect.width - gridWidth) * 0.5;
  const originY = rect.y + (rect.height - gridHeight) * 0.5;

  const tiles: CelticTile[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const row = Math.floor(i / columns);
    const col = i % columns;
    const seqSlot = i % count;
    const residue = sampled[seqSlot];
    const style = getStyleForSequenceSymbol(residue, sequenceType, settings);
    // Secondary strand borrows color from its vertical/adjacent neighbor for rich woven continuity
    const neighborIndex = seqSlot >= columns ? (seqSlot - columns + count) % count : (seqSlot + 1) % count;
    const neighborStyle = getStyleForSequenceSymbol(sampled[neighborIndex], sequenceType, settings);

    const h = residueHash(i, residue, 'celtic-knot');
    // Checkerboard bias favors alternating over/under crossings for classic Celtic plait rhythm
    const crossingBias = (row + col) % 2 === 0 ? 0 : 1;
    const kind = h % 5 < 3 ? TILE_KINDS[crossingBias] : TILE_KINDS[2 + (h % 2)];

    tiles.push({
      index: i * step,
      row,
      col,
      residue,
      x: originX + col * tileSize,
      y: originY + row * tileSize,
      size: tileSize,
      kind,
      colorA: style.color,
      colorB: neighborStyle.color,
    });
  }

  return {
    columns,
    rows,
    tileSize,
    tiles,
    step,
    totalLength: sequence.length,
  };
}

function renderStrand(
  key: string,
  d: string,
  color: string,
  ribbonWidth: number,
  casingWidth: number,
  casingColor: string,
  pinstripeColor: string,
  phaseClass?: string,
): ReactNode {
  return (
    <g key={key} className={phaseClass}>
      <path d={d} fill="none" stroke={casingColor} strokeWidth={casingWidth} strokeLinecap="butt" />
      <path d={d} fill="none" stroke={color} strokeWidth={ribbonWidth} strokeLinecap="butt" />
      <path
        d={d}
        fill="none"
        stroke={pinstripeColor}
        strokeWidth={Math.max(1, ribbonWidth * 0.16)}
        strokeLinecap="butt"
        opacity={0.5}
      />
    </g>
  );
}

export function renderCelticKnot(model: CelticKnotModel, settings: ArtSettings): ReactNode[] {
  const elements: ReactNode[] = [];
  const { tiles, tileSize } = model;
  if (tiles.length === 0) return elements;

  const opts = settings.celtic ?? { ribbonWidth: 0.34, weaveShadow: true, showWeaveGrid: false };
  const scale = clamp(settings.scale, 0.5, 1.8);
  const darkCanvas = isDarkHex(settings.canvasBg);

  const ribbonW = clamp(tileSize * opts.ribbonWidth * scale, 2.5, tileSize * 0.52);
  const casingW = opts.weaveShadow ? ribbonW + Math.max(2.4, tileSize * 0.13) : ribbonW + 1.2;
  const casingColor = darkCanvas ? mixHex(settings.canvasBg, '#000000', 0.45) : mixHex(settings.canvasBg, '#141412', 0.18);
  const gridStroke = darkCanvas ? 'rgba(255,255,255,0.06)' : 'rgba(20,20,18,0.06)';

  const showLabels = settings.glyphLabels.enabled && tileSize >= 24;
  const labelFontSize = clamp(tileSize * 0.24 * settings.glyphLabels.sizeScale, 7, 22);
  const labelFont = resolveFontFamily(settings.glyphLabels.fontFamily);

  tiles.forEach((tile) => {
    const { x, y, size, kind, colorA, colorB } = tile;
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const half = size * 0.5;
    const right = x + size;
    const bottom = y + size;
    // Tiny bleed (0.45 SVG units) eliminates subpixel hairline seams between adjacent tiles
    const bleed = 0.45;

    const topPt = `${cx.toFixed(2)} ${(y - bleed).toFixed(2)}`;
    const bottomPt = `${cx.toFixed(2)} ${(bottom + bleed).toFixed(2)}`;
    const leftPt = `${(x - bleed).toFixed(2)} ${cy.toFixed(2)}`;
    const rightPt = `${(right + bleed).toFixed(2)} ${cy.toFixed(2)}`;

    const topExact = `${cx.toFixed(2)} ${y.toFixed(2)}`;
    const bottomExact = `${cx.toFixed(2)} ${bottom.toFixed(2)}`;
    const leftExact = `${x.toFixed(2)} ${cy.toFixed(2)}`;
    const rightExact = `${right.toFixed(2)} ${cy.toFixed(2)}`;

    const pinA = mixHex(colorA, '#ffffff', 0.38);
    const pinB = mixHex(colorB, '#ffffff', 0.38);

    if (opts.showWeaveGrid) {
      elements.push(
        <rect
          key={`celtic-grid-${tile.index}`}
          x={x}
          y={y}
          width={size}
          height={size}
          fill="none"
          stroke={gridStroke}
          strokeWidth={1}
        />,
      );
    }

    const phaseClass = `k-cell k-p${(tile.row + tile.col) % 8}`;

    if (kind === 'cross_v_over') {
      const hPath = `M ${leftPt} L ${rightPt}`;
      const vPath = `M ${topPt} L ${bottomPt}`;
      elements.push(renderStrand(`celtic-u-${tile.index}`, hPath, colorB, ribbonW, casingW, casingColor, pinB, phaseClass));
      elements.push(renderStrand(`celtic-o-${tile.index}`, vPath, colorA, ribbonW, casingW, casingColor, pinA, phaseClass));
    } else if (kind === 'cross_h_over') {
      const vPath = `M ${topPt} L ${bottomPt}`;
      const hPath = `M ${leftPt} L ${rightPt}`;
      elements.push(renderStrand(`celtic-u-${tile.index}`, vPath, colorB, ribbonW, casingW, casingColor, pinB, phaseClass));
      elements.push(renderStrand(`celtic-o-${tile.index}`, hPath, colorA, ribbonW, casingW, casingColor, pinA, phaseClass));
    } else if (kind === 'arcs_tl_br') {
      const r = half.toFixed(2);
      const arc1 = `M ${topPt} L ${topExact} A ${r} ${r} 0 0 1 ${leftExact} L ${leftPt}`;
      const arc2 = `M ${bottomPt} L ${bottomExact} A ${r} ${r} 0 0 1 ${rightExact} L ${rightPt}`;
      elements.push(renderStrand(`celtic-a1-${tile.index}`, arc1, colorA, ribbonW, casingW, casingColor, pinA, phaseClass));
      elements.push(renderStrand(`celtic-a2-${tile.index}`, arc2, colorB, ribbonW, casingW, casingColor, pinB, phaseClass));
    } else {
      const r = half.toFixed(2);
      const arc1 = `M ${topPt} L ${topExact} A ${r} ${r} 0 0 0 ${rightExact} L ${rightPt}`;
      const arc2 = `M ${bottomPt} L ${bottomExact} A ${r} ${r} 0 0 0 ${leftExact} L ${leftPt}`;
      elements.push(renderStrand(`celtic-b1-${tile.index}`, arc1, colorA, ribbonW, casingW, casingColor, pinA, phaseClass));
      elements.push(renderStrand(`celtic-b2-${tile.index}`, arc2, colorB, ribbonW, casingW, casingColor, pinB, phaseClass));
    }

    if (showLabels) {
      elements.push(
        <text
          key={`celtic-lbl-${tile.index}`}
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          fill={contrastingTextColor(colorA)}
          fontFamily={labelFont}
          fontSize={labelFontSize}
          fontWeight={700}
          style={{ pointerEvents: 'none' }}
        >
          {tile.residue}
        </text>,
      );
    }
  });

  return elements;
}

/**
 * Builds PlaybackEntry records carrying the exact woven under/over ribbon paths of each Celtic tile
 * so Listen Mode slides light smoothly through the true interlaced strands.
 */
export function buildCelticPlaybackEntries(
  model: CelticKnotModel,
  settings: ArtSettings,
): PlaybackEntry[] {
  const { tiles, tileSize } = model;
  if (tiles.length === 0) return [];
  const opts = settings.celtic ?? { ribbonWidth: 0.34, weaveShadow: true, showWeaveGrid: false };
  const scale = clamp(settings.scale, 0.5, 1.8);
  const ribbonW = clamp(tileSize * opts.ribbonWidth * scale, 2.5, tileSize * 0.52);

  return tiles.map((tile) => {
    const { x, y, size, kind, colorA, colorB } = tile;
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const half = size * 0.5;
    const right = x + size;
    const bottom = y + size;

    const topExact = `${cx.toFixed(2)} ${y.toFixed(2)}`;
    const bottomExact = `${cx.toFixed(2)} ${bottom.toFixed(2)}`;
    const leftExact = `${x.toFixed(2)} ${cy.toFixed(2)}`;
    const rightExact = `${right.toFixed(2)} ${cy.toFixed(2)}`;
    const arcLen = Math.PI * 0.5 * half;

    let ribbonPaths: RibbonPathGeometry[];
    if (kind === 'cross_v_over') {
      ribbonPaths = [
        { d: `M ${leftExact} L ${rightExact}`, length: size, width: ribbonW, color: colorB },
        { d: `M ${topExact} L ${bottomExact}`, length: size, width: ribbonW, color: colorA },
      ];
    } else if (kind === 'cross_h_over') {
      ribbonPaths = [
        { d: `M ${topExact} L ${bottomExact}`, length: size, width: ribbonW, color: colorB },
        { d: `M ${leftExact} L ${rightExact}`, length: size, width: ribbonW, color: colorA },
      ];
    } else if (kind === 'arcs_tl_br') {
      const r = half.toFixed(2);
      ribbonPaths = [
        { d: `M ${topExact} A ${r} ${r} 0 0 1 ${leftExact}`, length: arcLen, width: ribbonW, color: colorA },
        { d: `M ${bottomExact} A ${r} ${r} 0 0 1 ${rightExact}`, length: arcLen, width: ribbonW, color: colorB },
      ];
    } else {
      const r = half.toFixed(2);
      ribbonPaths = [
        { d: `M ${topExact} A ${r} ${r} 0 0 0 ${rightExact}`, length: arcLen, width: ribbonW, color: colorA },
        { d: `M ${bottomExact} A ${r} ${r} 0 0 0 ${leftExact}`, length: arcLen, width: ribbonW, color: colorB },
      ];
    }

    return {
      seqIndex: tile.index,
      residue: tile.residue,
      cx,
      cy,
      size,
      color: colorA,
      ribbonPaths,
    };
  });
}
