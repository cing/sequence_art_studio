import type { ReactNode } from 'react';
import type { ArtSettings, Rect, SequenceType } from '../types';
import { contrastingTextColor, isDarkHex, mixHex } from '../lib/color-utils';
import { resolveFontFamily } from '../lib/font-family';
import { getStyleForSequenceSymbol } from '../lib/style-map';
import { clamp, sampleSequence } from '../lib/utils';
import type { PlaybackEntry, RibbonPathGeometry } from '../sonification/playbackMap';

export interface HilbertNode {
  index: number;
  residue: string;
  gx: number;
  gy: number;
  x: number;
  y: number;
  color: string;
  size: number;
}

export interface HilbertWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface HilbertLabyrinthModel {
  order: number;
  gridSize: number;
  cellSize: number;
  originX: number;
  originY: number;
  nodes: HilbertNode[];
  walls: HilbertWall[];
  step: number;
  totalLength: number;
}

/**
 * Standard 2D Hilbert curve index-to-(x, y) mapping for grid side length n = 2^order.
 */
export function hilbertD2XY(n: number, d: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let t = d;
  for (let s = 1; s < n; s *= 2) {
    const rx = 1 & (t >> 1);
    const ry = 1 & (t ^ rx);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      const tmp = x;
      x = y;
      y = tmp;
    }
    x += s * rx;
    y += s * ry;
    t >>= 2;
  }
  return { x, y };
}

export function buildHilbertLabyrinthModel(
  sequence: string,
  rect: Rect,
  settings: ArtSettings,
  sequenceType: SequenceType = 'protein',
): HilbertLabyrinthModel {
  const density = clamp(settings.density, 0.5, 2.0);
  const maxPoints = Math.round(clamp(1024 * density, 256, 4096));
  const { sampled, step } = sampleSequence(sequence, maxPoints);

  // Pick smallest power-of-2 Hilbert grid fitting the sampled sequence (at least 4x4, max 64x64)
  let order = 2;
  while (Math.pow(4, order) < sampled.length && order < 6) {
    order += 1;
  }
  const gridSize = 1 << order;
  const totalSlots = gridSize * gridSize;

  // Pad sequence cleanly across grid or keep exact sequence length if it fills >= 55% of the lattice
  const drawCount = sampled.length;

  const side = Math.min(rect.width, rect.height);
  const pad = side * 0.03;
  const usable = Math.max(10, side - pad * 2);
  const cellSize = usable / gridSize;
  const originX = rect.x + (rect.width - usable) * 0.5;
  const originY = rect.y + (rect.height - usable) * 0.5;

  const nodes: HilbertNode[] = [];
  const posToIndex = new Map<string, number>();

  for (let i = 0; i < Math.min(drawCount, totalSlots); i += 1) {
    const { x: gx, y: gy } = hilbertD2XY(gridSize, i);
    const residue = sampled[i];
    const style = getStyleForSequenceSymbol(residue, sequenceType, settings);
    const x = originX + (gx + 0.5) * cellSize;
    const y = originY + (gy + 0.5) * cellSize;

    nodes.push({
      index: i * step,
      residue,
      gx,
      gy,
      x,
      y,
      color: style.color,
      size: cellSize,
    });
    posToIndex.set(`${gx},${gy}`, i);
  }

  // Build labyrinth partition walls between adjacent occupied cells that are NOT consecutive in the curve
  const walls: HilbertWall[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const { gx, gy } = nodes[i];
    const rightIdx = posToIndex.get(`${gx + 1},${gy}`);
    if (rightIdx !== undefined && Math.abs(rightIdx - i) !== 1) {
      const wx = originX + (gx + 1) * cellSize;
      walls.push({
        x1: wx,
        y1: originY + gy * cellSize,
        x2: wx,
        y2: originY + (gy + 1) * cellSize,
      });
    }
    const bottomIdx = posToIndex.get(`${gx},${gy + 1}`);
    if (bottomIdx !== undefined && Math.abs(bottomIdx - i) !== 1) {
      const wy = originY + (gy + 1) * cellSize;
      walls.push({
        x1: originX + gx * cellSize,
        y1: wy,
        x2: originX + (gx + 1) * cellSize,
        y2: wy,
      });
    }
  }

  return {
    order,
    gridSize,
    cellSize,
    originX,
    originY,
    nodes,
    walls,
    step,
    totalLength: sequence.length,
  };
}

function buildHilbertNodeSegmentPath(
  nodes: HilbertNode[],
  index: number,
  roundedCorners: boolean,
): { d: string; length: number } {
  const n = nodes.length;
  const curr = nodes[index];
  if (n <= 1) {
    return { d: `M ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`, length: 1 };
  }

  const prev = index > 0 ? nodes[index - 1] : null;
  const next = index < n - 1 ? nodes[index + 1] : null;
  const startX = prev ? (prev.x + curr.x) * 0.5 : curr.x;
  const startY = prev ? (prev.y + curr.y) * 0.5 : curr.y;
  const endX = next ? (curr.x + next.x) * 0.5 : curr.x;
  const endY = next ? (curr.y + next.y) * 0.5 : curr.y;

  const length = Math.max(
    4,
    Math.hypot(curr.x - startX, curr.y - startY) + Math.hypot(endX - curr.x, endY - curr.y),
  );

  if (roundedCorners && prev && next) {
    return {
      d: `M ${startX.toFixed(2)} ${startY.toFixed(2)} Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`,
      length,
    };
  }
  return {
    d: `M ${startX.toFixed(2)} ${startY.toFixed(2)} L ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} L ${endX.toFixed(2)} ${endY.toFixed(2)}`,
    length,
  };
}

/**
 * Builds PlaybackEntry records carrying a continuous 3-segment Hilbert snake ribbon path
 * so light glides directly inside the curved labyrinth corridor.
 */
export function buildHilbertPlaybackEntries(
  model: HilbertLabyrinthModel,
  settings: ArtSettings,
): PlaybackEntry[] {
  const { nodes, cellSize } = model;
  if (nodes.length === 0) return [];
  const opts = settings.hilbert ?? { wallOpacity: 0.35, roundedCorners: true, showNodes: true };
  const scale = clamp(settings.scale, 0.5, 1.8);
  const spacing = clamp(settings.spacing, 0.5, 2.0);
  const trackWidth = clamp(cellSize * (0.56 / Math.sqrt(spacing)) * scale, 2, cellSize * 0.84);

  return nodes.map((node, idx) => {
    const startIdx = Math.max(0, idx - 2);
    const segments: string[] = [];
    let totalLen = 0;

    for (let k = startIdx; k <= idx; k += 1) {
      const seg = buildHilbertNodeSegmentPath(nodes, k, opts.roundedCorners);
      totalLen += seg.length;
      if (k === startIdx) {
        segments.push(seg.d);
      } else {
        // Strip leading "M x y " so consecutive mid-to-mid segments form one seamless continuous ribbon
        const rest = seg.d.replace(/^M\s+[-0-9.]+\s+[-0-9.]+\s+/, '');
        segments.push(rest);
      }
    }

    const activeSeg = buildHilbertNodeSegmentPath(nodes, idx, opts.roundedCorners);
    const ribbonPaths: RibbonPathGeometry[] = [
      // Index 0: trailing continuous 3-segment snake body for the sliding comet
      {
        d: segments.join(' '),
        length: Math.max(8, totalLen),
        width: trackWidth,
        color: node.color,
      },
      // Index 1: exact active residue corridor segment for crisp illuminated ribbon highlight
      {
        d: activeSeg.d,
        length: Math.max(6, activeSeg.length),
        width: trackWidth,
        color: node.color,
      },
    ];

    return {
      seqIndex: node.index,
      residue: node.residue,
      cx: node.x,
      cy: node.y,
      size: node.size,
      color: node.color,
      ribbonPaths,
    };
  });
}

export function renderHilbertLabyrinth(model: HilbertLabyrinthModel, settings: ArtSettings): ReactNode[] {
  const elements: ReactNode[] = [];
  const { nodes, walls, cellSize, originX, originY, gridSize } = model;
  if (nodes.length === 0) return elements;

  const opts = settings.hilbert ?? { wallOpacity: 0.35, roundedCorners: true, showNodes: true };
  const scale = clamp(settings.scale, 0.5, 1.8);
  const spacing = clamp(settings.spacing, 0.5, 2.0);
  const darkCanvas = isDarkHex(settings.canvasBg);

  const trackWidth = clamp(cellSize * (0.56 / Math.sqrt(spacing)) * scale, 2, cellSize * 0.84);
  const casingWidth = trackWidth + Math.max(2, cellSize * 0.14);
  const innerLineWidth = Math.max(1, trackWidth * 0.2);

  const wallStroke = darkCanvas
    ? `rgba(235, 232, 224, ${(opts.wallOpacity * 0.45).toFixed(2)})`
    : `rgba(22, 24, 28, ${(opts.wallOpacity * 0.38).toFixed(2)})`;
  const casingColor = darkCanvas ? 'rgba(6, 8, 14, 0.72)' : 'rgba(18, 22, 28, 0.14)';

  // Outer labyrinth frame subtly anchoring the lattice
  const boardSize = gridSize * cellSize;
  elements.push(
    <rect
      key="hilbert-frame"
      x={originX}
      y={originY}
      width={boardSize}
      height={boardSize}
      fill="none"
      stroke={wallStroke}
      strokeWidth={Math.max(1, cellSize * 0.05)}
      rx={opts.roundedCorners ? cellSize * 0.18 : 0}
    />,
  );

  // Labyrinth walls (complement of the Hilbert spanning path)
  if (opts.wallOpacity > 0.01 && walls.length > 0) {
    const wallPath = walls
      .map((w) => `M${w.x1.toFixed(1)},${w.y1.toFixed(1)}L${w.x2.toFixed(1)},${w.y2.toFixed(1)}`)
      .join('');
    elements.push(
      <path
        key="hilbert-walls"
        d={wallPath}
        fill="none"
        stroke={wallStroke}
        strokeWidth={Math.max(1, cellSize * 0.055)}
        strokeLinecap="round"
      />,
    );
  }

  // Continuous under-casing along entire path for crisp architectural depth
  if (nodes.length > 1) {
    const fullPath = buildSmoothHilbertPath(nodes, cellSize, opts.roundedCorners);
    elements.push(
      <path
        key="hilbert-casing"
        d={fullPath}
        fill="none"
        stroke={casingColor}
        strokeWidth={casingWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />,
    );
  }

  // Colored corridor segments per residue (with smooth rounded corners at bends)
  for (let i = 0; i < nodes.length - 1; i += 1) {
    const curr = nodes[i];
    const next = nodes[i + 1];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;

    if (opts.roundedCorners && i > 0) {
      const prev = nodes[i - 1];
      const prevMidX = (prev.x + curr.x) * 0.5;
      const prevMidY = (prev.y + curr.y) * 0.5;
      const d = `M ${prevMidX.toFixed(2)} ${prevMidY.toFixed(2)} Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
      elements.push(
        <path
          key={`hilbert-seg-${i}`}
          className={`k-cell k-p${Math.floor(i / 2) % 8}`}
          d={d}
          fill="none"
          stroke={curr.color}
          strokeWidth={trackWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />,
      );
      elements.push(
        <path
          key={`hilbert-hi-${i}`}
          d={d}
          fill="none"
          stroke={mixHex(curr.color, '#ffffff', darkCanvas ? 0.32 : 0.28)}
          strokeWidth={innerLineWidth}
          strokeLinecap="round"
          opacity={0.55}
        />,
      );
    } else {
      const segStartX = i === 0 ? curr.x : (nodes[i - 1].x + curr.x) * 0.5;
      const segStartY = i === 0 ? curr.y : (nodes[i - 1].y + curr.y) * 0.5;
      const d = `M ${segStartX.toFixed(2)} ${segStartY.toFixed(2)} L ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} L ${midX.toFixed(2)} ${midY.toFixed(2)}`;
      elements.push(
        <path
          key={`hilbert-seg-${i}`}
          className={`k-cell k-p${Math.floor(i / 2) % 8}`}
          d={d}
          fill="none"
          stroke={curr.color}
          strokeWidth={trackWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />,
      );
    }
  }

  // Final tail segment to last residue
  if (nodes.length >= 2) {
    const last = nodes[nodes.length - 1];
    const prev = nodes[nodes.length - 2];
    const prevMidX = (prev.x + last.x) * 0.5;
    const prevMidY = (prev.y + last.y) * 0.5;
    elements.push(
      <line
        key="hilbert-tail"
        x1={prevMidX}
        y1={prevMidY}
        x2={last.x}
        y2={last.y}
        stroke={last.color}
        strokeWidth={trackWidth}
        strokeLinecap="round"
      />,
    );
  }

  // Optional junction nodes + residue labels
  const showLabels = settings.glyphLabels.enabled && cellSize >= 18;
  const labelFontSize = clamp(cellSize * 0.28 * settings.glyphLabels.sizeScale, 7, 26);
  const labelFont = resolveFontFamily(settings.glyphLabels.fontFamily);

  if (opts.showNodes || showLabels) {
    nodes.forEach((node, idx) => {
      if (opts.showNodes && cellSize >= 12) {
        const isTerminal = idx === 0 || idx === nodes.length - 1;
        elements.push(
          <circle
            key={`hilbert-node-${node.index}`}
            cx={node.x}
            cy={node.y}
            r={isTerminal ? trackWidth * 0.42 : trackWidth * 0.22}
            fill={isTerminal ? (darkCanvas ? '#fbf9f4' : '#171614') : mixHex(node.color, '#ffffff', 0.45)}
            stroke={node.color}
            strokeWidth={isTerminal ? Math.max(1.5, trackWidth * 0.14) : 0}
            opacity={isTerminal ? 0.95 : 0.7}
          />,
        );
      }

      if (showLabels) {
        elements.push(
          <text
            key={`hilbert-label-${node.index}`}
            x={node.x}
            y={node.y}
            textAnchor="middle"
            dominantBaseline="central"
            fill={contrastingTextColor(node.color)}
            fontFamily={labelFont}
            fontSize={labelFontSize}
            fontWeight={700}
            style={{ pointerEvents: 'none' }}
          >
            {node.residue}
          </text>,
        );
      }
    });
  }

  return elements;
}

function buildSmoothHilbertPath(nodes: HilbertNode[], _cellSize: number, rounded: boolean): string {
  if (nodes.length === 0) return '';
  if (nodes.length === 1) return `M ${nodes[0].x.toFixed(2)} ${nodes[0].y.toFixed(2)}`;
  if (!rounded) {
    return nodes.map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x.toFixed(2)} ${n.y.toFixed(2)}`).join(' ');
  }
  const parts: string[] = [`M ${nodes[0].x.toFixed(2)} ${nodes[0].y.toFixed(2)}`];
  for (let i = 1; i < nodes.length - 1; i += 1) {
    const curr = nodes[i];
    const next = nodes[i + 1];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    parts.push(`Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`);
  }
  const last = nodes[nodes.length - 1];
  parts.push(`L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`);
  return parts.join(' ');
}
