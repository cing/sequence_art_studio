import type { ReactNode } from 'react';
import type { ArtSettings, Rect, SequenceType } from '../types';
import { contrastingTextColor, isDarkHex, mixHex } from '../lib/color-utils';
import { resolveFontFamily } from '../lib/font-family';
import { getStyleForSequenceSymbol } from '../lib/style-map';
import { clamp, residueHash, sampleSequence } from '../lib/utils';

export interface Vec2 {
  x: number;
  y: number;
}

export interface VoronoiCell {
  index: number;
  residue: string;
  seedX: number;
  seedY: number;
  cx: number;
  cy: number;
  approxRadius: number;
  color: string;
  polygon: Vec2[];
}

export interface VoronoiModel {
  cells: VoronoiCell[];
  step: number;
  totalLength: number;
  distribution: 'phyllotaxis' | 'jitter_grid';
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function clipPolygonHalfPlane(poly: Vec2[], mx: number, my: number, nx: number, ny: number): Vec2[] {
  if (poly.length === 0) return poly;
  const out: Vec2[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = (a.x - mx) * nx + (a.y - my) * ny;
    const db = (b.x - mx) * nx + (b.y - my) * ny;
    const aIn = da >= -1e-6;
    const bIn = db >= -1e-6;

    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    } else if (!aIn && bIn) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      out.push(b);
    }
  }
  return out;
}

function polygonCentroidAndRadius(poly: Vec2[], fallbackX: number, fallbackY: number): { cx: number; cy: number; r: number } {
  if (poly.length < 3) return { cx: fallbackX, cy: fallbackY, r: 10 };
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const p0 = poly[i];
    const p1 = poly[(i + 1) % poly.length];
    const cross = p0.x * p1.y - p1.x * p0.y;
    area2 += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }
  if (Math.abs(area2) < 1e-4) {
    return { cx: fallbackX, cy: fallbackY, r: 10 };
  }
  const factor = 1 / (3 * area2);
  const fx = cx * factor;
  const fy = cy * factor;
  const area = Math.abs(area2) * 0.5;
  return { cx: fx, cy: fy, r: Math.sqrt(area / Math.PI) };
}

function buildInitialBound(rect: Rect, distribution: 'phyllotaxis' | 'jitter_grid'): Vec2[] {
  if (distribution === 'phyllotaxis') {
    const cx = rect.x + rect.width * 0.5;
    const cy = rect.y + rect.height * 0.5;
    const radius = Math.min(rect.width, rect.height) * 0.47;
    const sides = 48;
    const poly: Vec2[] = [];
    for (let i = 0; i < sides; i += 1) {
      const a = (Math.PI * 2 * i) / sides;
      poly.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
    }
    return poly;
  }

  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
}

export function buildVoronoiModel(
  sequence: string,
  rect: Rect,
  settings: ArtSettings,
  sequenceType: SequenceType = 'protein',
): VoronoiModel {
  const opts = settings.voronoi ?? { distribution: 'phyllotaxis', groutWidth: 2.5, innerFacet: true };
  const density = clamp(settings.density, 0.5, 2.0);
  const maxCells = Math.round(clamp(280 * density, 80, 420));
  const { sampled, step } = sampleSequence(sequence, maxCells);
  const count = sampled.length;
  if (count === 0) {
    return { cells: [], step, totalLength: 0, distribution: opts.distribution };
  }

  const jitter = clamp(settings.jitter, 0, 1.5);
  const seeds: Array<{ x: number; y: number; residue: string; index: number; color: string }> = [];

  if (opts.distribution === 'phyllotaxis') {
    const cx = rect.x + rect.width * 0.5;
    const cy = rect.y + rect.height * 0.5;
    const maxR = Math.min(rect.width, rect.height) * 0.455;

    for (let i = 0; i < count; i += 1) {
      const residue = sampled[i];
      const style = getStyleForSequenceSymbol(residue, sequenceType, settings);
      const rNorm = Math.sqrt((i + 0.5) / count);
      const angle = i * GOLDEN_ANGLE;
      const h = residueHash(i, residue, 'voronoi-phyllo');
      const jitterR = (((h & 255) / 255) - 0.5) * (maxR / Math.sqrt(count)) * 0.35 * (0.25 + jitter);
      const jitterA = ((((h >> 8) & 255) / 255) - 0.5) * 0.14 * (0.25 + jitter);
      const radius = clamp(rNorm * maxR + jitterR, 0, maxR * 0.99);

      seeds.push({
        x: cx + Math.cos(angle + jitterA) * radius,
        y: cy + Math.sin(angle + jitterA) * radius,
        residue,
        index: i * step,
        color: style.color,
      });
    }
  } else {
    const aspect = rect.width / Math.max(1, rect.height);
    const cols = Math.max(2, Math.round(Math.sqrt(count * aspect)));
    const rows = Math.ceil(count / cols);
    const cellW = rect.width / cols;
    const cellH = rect.height / rows;

    for (let i = 0; i < count; i += 1) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const residue = sampled[i];
      const style = getStyleForSequenceSymbol(residue, sequenceType, settings);
      const h = residueHash(i, residue, 'voronoi-grid');
      const jx = (((h & 255) / 255) - 0.5) * cellW * (0.58 + 0.25 * jitter);
      const jy = ((((h >> 8) & 255) / 255) - 0.5) * cellH * (0.58 + 0.25 * jitter);

      seeds.push({
        x: clamp(rect.x + (col + 0.5) * cellW + jx, rect.x + 2, rect.x + rect.width - 2),
        y: clamp(rect.y + (row + 0.5) * cellH + jy, rect.y + 2, rect.y + rect.height - 2),
        residue,
        index: i * step,
        color: style.color,
      });
    }
  }

  const baseBound = buildInitialBound(rect, opts.distribution);
  const cells: VoronoiCell[] = [];

  // Exact deterministic Voronoi cell via half-plane clipping against sorted neighbors
  for (let i = 0; i < seeds.length; i += 1) {
    const s = seeds[i];
    const neighbors = seeds
      .map((other, j) => {
        const dx = other.x - s.x;
        const dy = other.y - s.y;
        return { j, distSq: dx * dx + dy * dy };
      })
      .filter((item) => item.j !== i && item.distSq > 1e-4)
      .sort((a, b) => a.distSq - b.distSq);

    let poly = baseBound;
    for (let k = 0; k < neighbors.length; k += 1) {
      const other = seeds[neighbors[k].j];
      // Early out: if neighbor distance > 2 * max distance from seed to current polygon vertices, no clip possible
      let maxVertDistSq = 0;
      for (let v = 0; v < poly.length; v += 1) {
        const vx = poly[v].x - s.x;
        const vy = poly[v].y - s.y;
        const dSq = vx * vx + vy * vy;
        if (dSq > maxVertDistSq) maxVertDistSq = dSq;
      }
      if (neighbors[k].distSq > 4 * maxVertDistSq + 1) {
        break;
      }

      const mx = (s.x + other.x) * 0.5;
      const my = (s.y + other.y) * 0.5;
      const nx = s.x - other.x;
      const ny = s.y - other.y;
      poly = clipPolygonHalfPlane(poly, mx, my, nx, ny);
      if (poly.length < 3) break;
    }

    if (poly.length >= 3) {
      const { cx, cy, r } = polygonCentroidAndRadius(poly, s.x, s.y);
      cells.push({
        index: s.index,
        residue: s.residue,
        seedX: s.x,
        seedY: s.y,
        cx,
        cy,
        approxRadius: r,
        color: s.color,
        polygon: poly,
      });
    }
  }

  return {
    cells,
    step,
    totalLength: sequence.length,
    distribution: opts.distribution,
  };
}

function pointsToString(poly: Vec2[]): string {
  return poly.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function insetPolygon(poly: Vec2[], cx: number, cy: number, factor: number): Vec2[] {
  return poly.map((p) => ({
    x: cx + (p.x - cx) * factor,
    y: cy + (p.y - cy) * factor,
  }));
}

export function renderVoronoiCells(model: VoronoiModel, settings: ArtSettings): ReactNode[] {
  const elements: ReactNode[] = [];
  const { cells } = model;
  if (cells.length === 0) return elements;

  const opts = settings.voronoi ?? { distribution: 'phyllotaxis', groutWidth: 2.5, innerFacet: true };
  const spacing = clamp(settings.spacing, 0.5, 2.0);
  const darkCanvas = isDarkHex(settings.canvasBg);
  const groutStroke = darkCanvas
    ? mixHex(settings.canvasBg, '#000000', 0.35)
    : mixHex(settings.canvasBg, '#1a1816', 0.14);
  const groutW = clamp(opts.groutWidth * spacing * 1.4, 0.8, 12);

  const showLabels = settings.glyphLabels.enabled;
  const labelFont = resolveFontFamily(settings.glyphLabels.fontFamily);

  cells.forEach((cell, idx) => {
    const polyStr = pointsToString(cell.polygon);
    const facetColor = mixHex(cell.color, darkCanvas ? '#ffffff' : '#fffdf8', darkCanvas ? 0.22 : 0.28);
    const phase = idx % 8;

    elements.push(
      <g key={`vor-group-${cell.index}`} className={`k-cell k-p${phase}`}>
        <polygon
          key={`vor-cell-${cell.index}`}
          points={polyStr}
          fill={cell.color}
          stroke={groutStroke}
          strokeWidth={groutW}
          strokeLinejoin="round"
        />
        {opts.innerFacet && cell.approxRadius > 10 ? (
          <polygon
            key={`vor-facet-${cell.index}`}
            points={pointsToString(insetPolygon(cell.polygon, cell.cx, cell.cy, clamp(0.78 * settings.scale, 0.55, 0.88)))}
            fill={facetColor}
            opacity={darkCanvas ? 0.22 : 0.26}
            style={{ pointerEvents: 'none' }}
          />
        ) : null}
        {showLabels && cell.approxRadius >= 13 ? (
          <text
            key={`vor-lbl-${cell.index}`}
            x={cell.cx}
            y={cell.cy}
            textAnchor="middle"
            dominantBaseline="central"
            fill={contrastingTextColor(cell.color)}
            fontFamily={labelFont}
            fontSize={clamp(cell.approxRadius * 0.58 * settings.glyphLabels.sizeScale, 8, 28)}
            fontWeight={600}
            style={{ pointerEvents: 'none' }}
          >
            {cell.residue}
          </text>
        ) : null}
      </g>,
    );
  });

  return elements;
}
