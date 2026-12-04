import type { ReactNode } from 'react';
import type { ArtSettings, Rect, SequenceType } from '../types';
import { computeSpatialContacts, type ProteinStructure3D } from '../lib/alphafold';
import { contrastingTextColor, isDarkHex, mixHex } from '../lib/color-utils';
import { resolveFontFamily } from '../lib/font-family';
import { getStyleForSequenceSymbol } from '../lib/style-map';
import { clamp, sampleSequence } from '../lib/utils';
import type { ChordLinkGeometry, PlaybackEntry } from '../sonification/playbackMap';

export interface ChordNode {
  index: number;
  residue: string;
  x: number;
  y: number;
  angle: number;
  innerX: number;
  innerY: number;
  outerX: number;
  outerY: number;
  radius: number;
  color: string;
  size: number;
}

export interface BiochemicalChord {
  from: number;
  to: number;
  kind: 'disulfide' | 'salt_bridge' | 'aromatic' | 'hydrophobic' | 'spatial' | 'base_pair';
  color: string;
  weight: number;
  distanceAngstrom?: number;
}

export interface ChordProjectionModel {
  cx: number;
  cy: number;
  outerRadius: number;
  innerRadius: number;
  ringStyle: 'arc' | 'helical';
  nodes: ChordNode[];
  chords: BiochemicalChord[];
  step: number;
  totalLength: number;
  contactSourceUsed: 'spatial_3d' | 'heuristic';
  structureModelId?: string;
  rawSpatialContactCount?: number;
}

const POSITIVE = new Set(['K', 'R', 'H']);
const NEGATIVE = new Set(['D', 'E']);
const AROMATIC = new Set(['F', 'W', 'Y']);
const HYDROPHOBIC = new Set(['I', 'L', 'V', 'M']);

function findBiochemicalChords(
  sampled: string,
  sequenceType: SequenceType,
  nodes: ChordNode[],
  maxChords: number,
): BiochemicalChord[] {
  const chords: BiochemicalChord[] = [];
  const n = sampled.length;
  if (n < 6) return chords;

  if (sequenceType === 'dna') {
    const complement: Record<string, string> = { A: 'T', T: 'A', U: 'A', G: 'C', C: 'G' };
    // Look for Watson-Crick complementary stem pairings across non-trivial sequence spans
    const stride = Math.max(1, Math.floor(n / 90));
    for (let i = 0; i < n && chords.length < maxChords; i += stride) {
      const base = sampled[i].toUpperCase();
      const target = complement[base];
      if (!target) continue;
      // Check palindromic mirror + structured offsets
      const mirror = n - 1 - i;
      if (mirror > i + 4 && sampled[mirror].toUpperCase() === target) {
        chords.push({
          from: i,
          to: mirror,
          kind: 'base_pair',
          color: base === 'G' || base === 'C' ? nodes[i].color : mixHex(nodes[i].color, nodes[mirror].color, 0.5),
          weight: base === 'G' || base === 'C' ? 1.0 : 0.65,
        });
      }
      // Local stem-loop complement (10-24 nt apart)
      for (const offset of [11, 17, 23]) {
        const j = i + offset;
        if (j < n && sampled[j].toUpperCase() === target && chords.length < maxChords) {
          chords.push({
            from: i,
            to: j,
            kind: 'base_pair',
            color: nodes[i].color,
            weight: 0.5,
          });
          break;
        }
      }
    }
    return chords;
  }

  // Protein biochemical contacts:
  // 1. Disulfide bridges (C-C)
  const cysIndices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (sampled[i].toUpperCase() === 'C') cysIndices.push(i);
  }
  for (let a = 0; a < cysIndices.length - 1 && chords.length < maxChords; a += 1) {
    for (let b = a + 1; b < Math.min(cysIndices.length, a + 3) && chords.length < maxChords; b += 1) {
      const i = cysIndices[a];
      const j = cysIndices[b];
      if (j - i >= 3) {
        chords.push({ from: i, to: j, kind: 'disulfide', color: '#f4c542', weight: 1.35 });
      }
    }
  }

  // 2. Electrostatic salt bridges (K/R/H <-> D/E) and Aromatic pi-stacking (F/W/Y)
  const stride = Math.max(1, Math.floor(n / 110));
  for (let i = 0; i < n && chords.length < maxChords; i += stride) {
    const r1 = sampled[i].toUpperCase();
    if (POSITIVE.has(r1)) {
      // Find nearest downstream negative residue at structural span (>= 4)
      for (let j = i + 4; j < Math.min(n, i + Math.max(24, Math.floor(n * 0.45))); j += 1) {
        if (NEGATIVE.has(sampled[j].toUpperCase())) {
          chords.push({
            from: i,
            to: j,
            kind: 'salt_bridge',
            color: mixHex(nodes[i].color, nodes[j].color, 0.5),
            weight: 0.9,
          });
          break;
        }
      }
    } else if (AROMATIC.has(r1)) {
      for (let j = i + 5; j < Math.min(n, i + Math.max(36, Math.floor(n * 0.6))); j += 1) {
        if (AROMATIC.has(sampled[j].toUpperCase())) {
          chords.push({
            from: i,
            to: j,
            kind: 'aromatic',
            color: nodes[i].color,
            weight: 0.85,
          });
          break;
        }
      }
    } else if (HYDROPHOBIC.has(r1)) {
      // Amphipathic alpha-helix contact (i -> i+4 or i+7)
      const j = i + 4;
      if (j < n && HYDROPHOBIC.has(sampled[j].toUpperCase())) {
        chords.push({
          from: i,
          to: j,
          kind: 'hydrophobic',
          color: nodes[i].color,
          weight: 0.45,
        });
      }
    }
  }

  return chords.slice(0, maxChords);
}

function buildSpatialChords(
  structure: ProteinStructure3D,
  fullSequence: string,
  nodes: ChordNode[],
  step: number,
  maxChords: number,
  distanceCutoff: number,
  minSeqSep: number,
): { chords: BiochemicalChord[]; rawCount: number } {
  const rawContacts = computeSpatialContacts(structure, fullSequence, {
    distanceCutoff,
    minSeqSep,
  });
  if (rawContacts.length === 0 || nodes.length < 2) {
    return { chords: [], rawCount: 0 };
  }

  // Collapse raw residue contacts onto plotted ring nodes, keeping the tightest contact per node pair
  interface Candidate {
    fromNode: number;
    toNode: number;
    kind: BiochemicalChord['kind'];
    distance: number;
    seqSep: number;
    confidence: number;
  }

  const byNodePair = new Map<string, Candidate>();
  const lastNodeIdx = nodes.length - 1;
  for (let idx = 0; idx < rawContacts.length; idx += 1) {
    const c = rawContacts[idx];
    const a = clamp(Math.round(c.from / step), 0, lastNodeIdx);
    const b = clamp(Math.round(c.to / step), 0, lastNodeIdx);
    if (a === b) continue;
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    if (hi - lo < 2) continue;

    const key = `${lo}:${hi}`;
    const prev = byNodePair.get(key);
    const isBetter =
      !prev ||
      (c.kind === 'disulfide' && prev.kind !== 'disulfide') ||
      (c.kind === prev.kind && c.distanceAngstrom < prev.distance) ||
      (prev.kind !== 'disulfide' && c.distanceAngstrom < prev.distance);

    if (isBetter) {
      byNodePair.set(key, {
        fromNode: lo,
        toNode: hi,
        kind: c.kind,
        distance: c.distanceAngstrom,
        seqSep: Math.abs(c.to - c.from),
        confidence: c.confidence,
      });
    }
  }

  const candidates = Array.from(byNodePair.values());
  const spanDenom = Math.max(1.5, distanceCutoff - 3.8);

  const scoreCandidate = (cand: Candidate): number => {
    if (cand.kind === 'disulfide') return 1000 - cand.distance;
    const closeness = clamp(1 - (cand.distance - 3.8) / spanDenom, 0.12, 1);
    const spanBonus = 0.65 + 0.55 * Math.min(1, Math.log2(1 + cand.seqSep / 6) / 4.5);
    const kindBonus =
      cand.kind === 'salt_bridge'
        ? 1.18
        : cand.kind === 'aromatic'
          ? 1.12
          : cand.kind === 'hydrophobic'
            ? 1.0
            : 0.92;
    const confFactor = 0.65 + 0.35 * clamp(cand.confidence / 90, 0, 1);
    return closeness * spanBonus * kindBonus * confFactor;
  };

  candidates.sort((x, y) => scoreCandidate(y) - scoreCandidate(x));
  const selected = candidates.slice(0, maxChords);

  // Draw heavier / shorter-range tertiary bonds on top by sorting ascending weight
  const chords: BiochemicalChord[] = selected.map((cand) => {
    const closeness = clamp(1 - (cand.distance - 3.8) / spanDenom, 0.1, 1);
    const nodeA = nodes[cand.fromNode];
    const nodeB = nodes[cand.toNode];
    const color =
      cand.kind === 'disulfide'
        ? '#f4c542'
        : cand.kind === 'aromatic'
          ? mixHex(nodeA.color, nodeB.color, 0.35)
          : mixHex(nodeA.color, nodeB.color, 0.5);
    const weight =
      cand.kind === 'disulfide'
        ? 1.45
        : Number((0.52 + closeness * 0.68).toFixed(3));

    return {
      from: cand.fromNode,
      to: cand.toNode,
      kind: cand.kind,
      color,
      weight,
      distanceAngstrom: Number(cand.distance.toFixed(2)),
    };
  });

  chords.sort((a, b) => a.weight - b.weight);
  return { chords, rawCount: rawContacts.length };
}

export function buildChordProjectionModel(
  sequence: string,
  rect: Rect,
  settings: ArtSettings,
  sequenceType: SequenceType = 'protein',
  structure3d?: ProteinStructure3D | null,
): ChordProjectionModel {
  const opts = settings.chord ?? {
    showContacts: true,
    ringStyle: 'arc',
    arcOpacity: 0.48,
    contactSource: 'spatial_3d',
    distanceCutoff: 8.0,
    minSeqSep: 6,
  };
  const density = clamp(settings.density, 0.5, 2.0);
  const maxPoints = Math.round(clamp(320 * density, 90, 540));
  const { sampled, step } = sampleSequence(sequence, maxPoints);
  const count = sampled.length;

  const cx = rect.x + rect.width * 0.5;
  const cy = rect.y + rect.height * 0.5;
  const minDim = Math.min(rect.width, rect.height);
  const scale = clamp(settings.scale, 0.65, 1.2);
  const outerRadius = minDim * 0.44 * scale;
  const ringThickness = clamp(minDim * 0.055 * (1 / Math.sqrt(clamp(settings.spacing, 0.6, 1.8))), 14, minDim * 0.11);
  const innerRadius = Math.max(24, outerRadius - ringThickness);

  const nodes: ChordNode[] = [];
  if (count === 0) {
    return {
      cx,
      cy,
      outerRadius,
      innerRadius,
      ringStyle: opts.ringStyle,
      nodes,
      chords: [],
      step,
      totalLength: 0,
      contactSourceUsed: 'heuristic',
    };
  }

  if (opts.ringStyle === 'helical') {
    // Authentic helical wheel projection: 100 deg/residue (3.6 aa/turn alpha helix) or 34.3 deg/bp (10.5 bp/turn B-DNA)
    const angleStep = sequenceType === 'dna' ? (Math.PI * 2) / 10.5 : (100 * Math.PI) / 180;
    const startR = outerRadius * 0.14;
    const endR = outerRadius * 0.94;
    const nodeSize = clamp((minDim * 0.52) / Math.sqrt(count), 6, 36);

    for (let i = 0; i < count; i += 1) {
      const t = count > 1 ? i / (count - 1) : 0;
      const angle = -Math.PI * 0.5 + i * angleStep;
      const r = startR + t * (endR - startR);
      const residue = sampled[i];
      const style = getStyleForSequenceSymbol(residue, sequenceType, settings);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      nodes.push({
        index: i * step,
        residue,
        x,
        y,
        angle,
        innerX: x,
        innerY: y,
        outerX: x,
        outerY: y,
        radius: r,
        color: style.color,
        size: nodeSize,
      });
    }
  } else {
    // Circular genome / protein ring with small top gap for N->C / 5'->3' orientation
    const gapAngle = 0.14;
    const span = Math.PI * 2 - gapAngle;
    const startAngle = -Math.PI * 0.5 + gapAngle * 0.5;
    const segAngle = span / count;
    const midRadius = (innerRadius + outerRadius) * 0.5;
    const arcLen = midRadius * segAngle;

    for (let i = 0; i < count; i += 1) {
      const angle = startAngle + (i + 0.5) * segAngle;
      const residue = sampled[i];
      const style = getStyleForSequenceSymbol(residue, sequenceType, settings);
      nodes.push({
        index: i * step,
        residue,
        x: cx + Math.cos(angle) * midRadius,
        y: cy + Math.sin(angle) * midRadius,
        angle,
        innerX: cx + Math.cos(angle) * (innerRadius - 3),
        innerY: cy + Math.sin(angle) * (innerRadius - 3),
        outerX: cx + Math.cos(angle) * (outerRadius + 10),
        outerY: cy + Math.sin(angle) * (outerRadius + 10),
        radius: midRadius,
        color: style.color,
        size: clamp(Math.min(ringThickness, arcLen * 1.4), 6, 36),
      });
    }
  }

  let chords: BiochemicalChord[] = [];
  let contactSourceUsed: 'spatial_3d' | 'heuristic' = 'heuristic';
  let structureModelId: string | undefined;
  let rawSpatialContactCount: number | undefined;

  if (opts.showContacts) {
    const preferSpatial = sequenceType === 'protein' && opts.contactSource !== 'heuristic' && Boolean(structure3d);
    if (preferSpatial && structure3d) {
      const maxSpatialChords = Math.round(clamp(220 * density, 80, 360));
      const distanceCutoff = clamp(opts.distanceCutoff ?? 8.0, 4.5, 14.0);
      const minSeqSep = Math.round(clamp(opts.minSeqSep ?? 6, 3, 30));
      const spatial = buildSpatialChords(
        structure3d,
        sequence,
        nodes,
        step,
        maxSpatialChords,
        distanceCutoff,
        minSeqSep,
      );
      if (spatial.chords.length > 0) {
        chords = spatial.chords;
        contactSourceUsed = 'spatial_3d';
        structureModelId = structure3d.modelId;
        rawSpatialContactCount = spatial.rawCount;
      } else {
        const maxChords = Math.round(clamp(160 * density, 60, 260));
        chords = findBiochemicalChords(sampled, sequenceType, nodes, maxChords);
      }
    } else {
      const maxChords = Math.round(clamp(160 * density, 60, 260));
      chords = findBiochemicalChords(sampled, sequenceType, nodes, maxChords);
    }
  }

  return {
    cx,
    cy,
    outerRadius,
    innerRadius,
    ringStyle: opts.ringStyle,
    nodes,
    chords,
    step,
    totalLength: sequence.length,
    contactSourceUsed,
    structureModelId,
    rawSpatialContactCount,
  };
}

function annularWedgePath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  a0: number,
  a1: number,
): string {
  const x0o = cx + Math.cos(a0) * rOuter;
  const y0o = cy + Math.sin(a0) * rOuter;
  const x1o = cx + Math.cos(a1) * rOuter;
  const y1o = cy + Math.sin(a1) * rOuter;
  const x1i = cx + Math.cos(a1) * rInner;
  const y1i = cy + Math.sin(a1) * rInner;
  const x0i = cx + Math.cos(a0) * rInner;
  const y0i = cy + Math.sin(a0) * rInner;
  const largeArc = a1 - a0 > Math.PI ? 1 : 0;

  return [
    `M ${x0o.toFixed(2)} ${y0o.toFixed(2)}`,
    `A ${rOuter.toFixed(2)} ${rOuter.toFixed(2)} 0 ${largeArc} 1 ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
    `L ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
    `A ${rInner.toFixed(2)} ${rInner.toFixed(2)} 0 ${largeArc} 0 ${x0i.toFixed(2)} ${y0i.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function approxQuadLength(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
): number {
  const chord = Math.hypot(x1 - x0, y1 - y0);
  const poly = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
  return (chord + poly) * 0.5;
}

/**
 * Builds PlaybackEntry records carrying exact oriented Bezier contact arcs & rim wedge paths
 * so Listen Mode can pluck & send luminous energy pulses along a residue's 3D contacts.
 */
export function buildChordPlaybackEntries(model: ChordProjectionModel): PlaybackEntry[] {
  const { cx, cy, outerRadius, innerRadius, ringStyle, nodes, chords } = model;
  if (nodes.length === 0) return [];

  const linksByNode: ChordLinkGeometry[][] = Array.from({ length: nodes.length }, () => []);

  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const a = nodes[chord.from];
    const b = nodes[chord.to];
    if (!a || !b) continue;

    let ax: number;
    let ay: number;
    let bx: number;
    let by: number;
    let ctrlX: number;
    let ctrlY: number;

    if (ringStyle === 'helical') {
      ax = a.x;
      ay = a.y;
      bx = b.x;
      by = b.y;
      ctrlX = ((a.x + b.x) * 0.5) * 0.72 + cx * 0.28;
      ctrlY = ((a.y + b.y) * 0.5) * 0.72 + cy * 0.28;
    } else {
      ax = a.innerX;
      ay = a.innerY;
      bx = b.innerX;
      by = b.innerY;
      const pull = chord.kind === 'disulfide' ? 0.12 : 0.06;
      ctrlX = cx + ((a.innerX + b.innerX) * 0.5 - cx) * pull;
      ctrlY = cy + ((a.innerY + b.innerY) * 0.5 - cy) * pull;
    }

    const len = approxQuadLength(ax, ay, ctrlX, ctrlY, bx, by);
    linksByNode[chord.from].push({
      d: `M ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`,
      length: Math.max(12, len),
      targetX: b.x,
      targetY: b.y,
      color: chord.color,
      kind: chord.kind,
      weight: chord.weight,
    });
    linksByNode[chord.to].push({
      d: `M ${bx.toFixed(1)} ${by.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)}`,
      length: Math.max(12, len),
      targetX: a.x,
      targetY: a.y,
      color: chord.color,
      kind: chord.kind,
      weight: chord.weight,
    });
  }

  const gapAngle = 0.14;
  const span = Math.PI * 2 - gapAngle;
  const startAngle = -Math.PI * 0.5 + gapAngle * 0.5;
  const segAngle = span / nodes.length;
  const padAngle = Math.min(segAngle * 0.14, 0.008);

  return nodes.map((n, idx) => {
    const directLinks = linksByNode[idx];
    if (directLinks.length > 1) {
      directLinks.sort((x, y) => {
        if (x.kind === 'disulfide' && y.kind !== 'disulfide') return -1;
        if (y.kind === 'disulfide' && x.kind !== 'disulfide') return 1;
        return y.weight - x.weight;
      });
    }

    // If a residue on a dense protein has no direct chord in the plotted subset,
    // resonate the nearest 1-2 chords within +/- 4 positions along the ring so every note plucks the interior harp!
    let effectiveLinks = directLinks.slice(0, 7);
    if (effectiveLinks.length === 0 && chords.length > 0) {
      for (let dist = 1; dist <= 4 && effectiveLinks.length < 2; dist += 1) {
        const candidates = [idx - dist, idx + dist];
        for (const nb of candidates) {
          if (nb < 0 || nb >= nodes.length) continue;
          const nbLinks = linksByNode[nb];
          if (nbLinks && nbLinks.length > 0) {
            effectiveLinks.push(nbLinks[0]);
            if (effectiveLinks.length >= 2) break;
          }
        }
      }
    }

    const wedgePath =
      ringStyle === 'arc'
        ? annularWedgePath(
            cx,
            cy,
            innerRadius,
            outerRadius,
            startAngle + idx * segAngle + padAngle,
            Math.max(startAngle + idx * segAngle + padAngle + 0.002, startAngle + (idx + 1) * segAngle - padAngle),
          )
        : undefined;

    return {
      seqIndex: n.index,
      residue: n.residue,
      cx: n.x,
      cy: n.y,
      size: Math.max(16, n.size),
      color: n.color,
      wedgePath,
      chordLinks: effectiveLinks.length > 0 ? effectiveLinks : undefined,
      chordContext: {
        cx,
        cy,
        innerRadius,
        outerRadius,
        angle: n.angle,
        ringStyle,
      },
    };
  });
}

export function renderChordProjection(model: ChordProjectionModel, settings: ArtSettings): ReactNode[] {
  const elements: ReactNode[] = [];
  const { cx, cy, outerRadius, innerRadius, ringStyle, nodes, chords } = model;
  if (nodes.length === 0) return elements;

  const opts = settings.chord ?? { showContacts: true, ringStyle: 'arc', arcOpacity: 0.48 };
  const darkCanvas = isDarkHex(settings.canvasBg);
  const guideStroke = darkCanvas ? 'rgba(235, 232, 224, 0.14)' : 'rgba(22, 24, 28, 0.12)';
  const labelFont = resolveFontFamily(settings.glyphLabels.fontFamily);

  // Subtle concentric astronomical / drafting circles
  [0.33, 0.66, 1.04].forEach((mult, idx) => {
    elements.push(
      <circle
        key={`chord-guide-${idx}`}
        cx={cx}
        cy={cy}
        r={outerRadius * mult}
        fill="none"
        stroke={guideStroke}
        strokeWidth={1}
        strokeDasharray={idx === 2 ? '4 6' : undefined}
      />,
    );
  });

  if (ringStyle === 'helical') {
    // Continuous backbone ribbon spiraling outward
    const pathD = nodes.map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x.toFixed(2)} ${n.y.toFixed(2)}`).join(' ');
    elements.push(
      <path
        key="helix-backbone"
        d={pathD}
        fill="none"
        stroke={darkCanvas ? 'rgba(240, 238, 230, 0.22)' : 'rgba(24, 26, 30, 0.18)'}
        strokeWidth={Math.max(1.4, outerRadius * 0.005)}
        strokeLinejoin="round"
      />,
    );

    // Biochemical contact arcs between helix nodes
    chords.forEach((chord, idx) => {
      const a = nodes[chord.from];
      const b = nodes[chord.to];
      if (!a || !b) return;
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      // Pull control point slightly toward center for graceful organic curves
      const ctrlX = midX * 0.72 + cx * 0.28;
      const ctrlY = midY * 0.72 + cy * 0.28;
      elements.push(
        <path
          key={`helix-chord-${idx}`}
          className={`k-cell k-p${idx % 8}`}
          d={`M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`}
          fill="none"
          stroke={chord.color}
          strokeWidth={Math.max(1.2, outerRadius * 0.004 * chord.weight)}
          strokeOpacity={clamp(opts.arcOpacity * chord.weight, 0.14, 0.88)}
          strokeLinecap="round"
        />,
      );
    });

    // Jewel residue nodes along the helical projection
    const showLabels = settings.glyphLabels.enabled && nodes[0].size >= 14;
    nodes.forEach((node) => {
      const r = node.size * 0.44;
      elements.push(
        <circle
          key={`helix-node-${node.index}`}
          cx={node.x}
          cy={node.y}
          r={r}
          fill={node.color}
          stroke={darkCanvas ? 'rgba(10,12,18,0.6)' : 'rgba(255,255,255,0.7)'}
          strokeWidth={Math.max(1, r * 0.14)}
        />,
      );
      if (showLabels) {
        elements.push(
          <text
            key={`helix-lbl-${node.index}`}
            x={node.x}
            y={node.y}
            textAnchor="middle"
            dominantBaseline="central"
            fill={contrastingTextColor(node.color)}
            fontFamily={labelFont}
            fontSize={clamp(r * 1.1 * settings.glyphLabels.sizeScale, 7, 20)}
            fontWeight={700}
            style={{ pointerEvents: 'none' }}
          >
            {node.residue}
          </text>,
        );
      }
    });

    return elements;
  }

  // 'arc' mode: luminous interior interaction chords first, then segmented outer ring
  chords.forEach((chord, idx) => {
    const a = nodes[chord.from];
    const b = nodes[chord.to];
    if (!a || !b) return;
    // Control point near center scaled slightly by angular separation for cathedral-like layering
    const pull = chord.kind === 'disulfide' ? 0.12 : 0.06;
    const ctrlX = cx + ((a.innerX + b.innerX) * 0.5 - cx) * pull;
    const ctrlY = cy + ((a.innerY + b.innerY) * 0.5 - cy) * pull;
    elements.push(
      <path
        key={`chord-arc-${idx}`}
        className={`k-cell k-p${idx % 8}`}
        d={`M ${a.innerX.toFixed(1)} ${a.innerY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${b.innerX.toFixed(1)} ${b.innerY.toFixed(1)}`}
        fill="none"
        stroke={chord.color}
        strokeWidth={Math.max(1.2, outerRadius * 0.0042 * chord.weight)}
        strokeOpacity={clamp(opts.arcOpacity * chord.weight, 0.16, 0.9)}
        strokeLinecap="round"
      />,
    );
  });

  // Outer segmented sequence ring
  const gapAngle = 0.14;
  const span = Math.PI * 2 - gapAngle;
  const startAngle = -Math.PI * 0.5 + gapAngle * 0.5;
  const segAngle = span / nodes.length;
  const padAngle = Math.min(segAngle * 0.14, 0.008);
  const showLabels = settings.glyphLabels.enabled && nodes.length <= 160;
  const tickColor = darkCanvas ? 'rgba(238, 234, 224, 0.45)' : 'rgba(22, 24, 28, 0.42)';

  nodes.forEach((node, idx) => {
    const a0 = startAngle + idx * segAngle + padAngle;
    const a1 = startAngle + (idx + 1) * segAngle - padAngle;
    const path = annularWedgePath(cx, cy, innerRadius, outerRadius, a0, Math.max(a0 + 0.002, a1));
    elements.push(
      <path
        key={`chord-seg-${node.index}`}
        d={path}
        fill={node.color}
        stroke={darkCanvas ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.45)'}
        strokeWidth={0.8}
      />,
    );

    // Scientific graduation ticks every 10 residues
    if (idx % 10 === 0) {
      const tx1 = cx + Math.cos(node.angle) * (outerRadius + 4);
      const ty1 = cy + Math.sin(node.angle) * (outerRadius + 4);
      const tx2 = cx + Math.cos(node.angle) * (outerRadius + 16);
      const ty2 = cy + Math.sin(node.angle) * (outerRadius + 16);
      elements.push(
        <line
          key={`chord-tick-${node.index}`}
          x1={tx1}
          y1={ty1}
          x2={tx2}
          y2={ty2}
          stroke={tickColor}
          strokeWidth={1.4}
        />,
      );
    }

    if (showLabels) {
      elements.push(
        <text
          key={`chord-lbl-${node.index}`}
          x={node.x}
          y={node.y}
          textAnchor="middle"
          dominantBaseline="central"
          fill={contrastingTextColor(node.color)}
          fontFamily={labelFont}
          fontSize={clamp(node.size * 0.44 * settings.glyphLabels.sizeScale, 7, 18)}
          fontWeight={700}
          style={{ pointerEvents: 'none' }}
        >
          {node.residue}
        </text>,
      );
    }
  });

  // Center jewel medallion accent
  elements.push(
    <circle
      key="chord-center-dot"
      cx={cx}
      cy={cy}
      r={Math.max(4, outerRadius * 0.018)}
      fill={darkCanvas ? 'rgba(244, 240, 232, 0.25)' : 'rgba(23, 22, 20, 0.16)'}
    />,
  );

  return elements;
}
