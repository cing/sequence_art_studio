import type { ArtMode } from '../types';
import { mixHex, resolveHighlightColors, type HighlightTheme } from '../lib/color-utils';
import type { PlaybackEntry } from './playbackMap';
import type { DrumVoice } from './drumPatterns';

const DRUM_VOICE_INDEX: Record<DrumVoice, 0 | 1 | 2 | 3> = {
  kick: 0,
  snare: 1,
  closedHH: 2,
  openHH: 3,
};

const DRUM_OFFSETS: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

interface Props {
  entry: PlaybackEntry | null;
  mode?: ArtMode;
  paletteColors?: readonly string[];
  codonEntries?: PlaybackEntry[] | null;
  recentTrail?: PlaybackEntry[];
  strikeId?: number;
  strikeDuration?: number;
  drumHits?: DrumVoice[];
  darkCanvas?: boolean;
}

function hexPolygonPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    pts.push(`${(cx + Math.cos(a) * radius).toFixed(1)},${(cy + Math.sin(a) * radius).toFixed(1)}`);
  }
  return pts.join(' ');
}

function circularArcPath(cx: number, cy: number, radius: number, a0: number, a1: number): string {
  const x0 = cx + Math.cos(a0) * radius;
  const y0 = cy + Math.sin(a0) * radius;
  const x1 = cx + Math.cos(a1) * radius;
  const y1 = cy + Math.sin(a1) * radius;
  const largeArc = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${largeArc} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

interface EffectProps {
  e: PlaybackEntry;
  theme: HighlightTheme;
  isPrimary: boolean;
  darkCanvas: boolean;
  strikeId: number;
  durationSec: number;
}

/**
 * Contact Chords: dramatically plucks incident (or nearest neighborhood) 3D/biochemical chords
 * with wide luminous halos + traveling Bezier light beams + vivid partner blooms, plus a broad
 * curved rim crescent so even dense 300+ aa proteins read unmistakably across the room.
 */
function ChordPluckEffect({ e, theme, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const ctx = e.chordContext;
  const outerR = ctx?.outerRadius ?? Math.max(120, e.size * 10);
  const r = Math.max(7, e.size * 0.48);
  const dur = `${Math.max(0.36, durationSec).toFixed(2)}s`;
  const pulseDur = `${Math.max(0.45, Math.min(1.05, durationSec * 1.45)).toFixed(2)}s`;
  const links = e.chordLinks ?? [];

  return (
    <g key={`chord-strike-${strikeId}-${e.seqIndex}`}>
      {/* Bold plucked 3D/biochemical contact chords racing luminous beams across the circle */}
      {links.map((link, idx) => {
        const isDisulfide = link.kind === 'disulfide';
        const baseChordColor = isDisulfide ? '#f4c542' : link.color || theme.stroke;
        const auraColor = darkCanvas
          ? mixHex(baseChordColor, '#ffffff', isDisulfide ? 0.35 : 0.25)
          : mixHex(baseChordColor, '#171614', isDisulfide ? 0.08 : 0.16);
        const coreColor = darkCanvas
          ? mixHex(baseChordColor, '#ffffff', 0.85)
          : mixHex(baseChordColor, '#171614', 0.48);
        const auraW = Math.max(4.5, outerR * 0.015 * Math.min(1.45, isDisulfide ? 1.45 : link.weight));
        const coreW = Math.max(2.4, auraW * 0.48);
        const pulseLen = Math.max(32, Math.min(130, link.length * 0.38));
        const dashGap = link.length + pulseLen + 12;
        const partnerR = Math.max(8, outerR * (isDisulfide ? 0.032 : 0.024));

        return (
          <g key={`chord-link-${strikeId}-${e.seqIndex}-${idx}`}>
            {/* Wide atmospheric chord aura lighting up the full Bezier arc */}
            <path
              d={link.d}
              fill="none"
              stroke={auraColor}
              strokeWidth={auraW * 1.75}
              strokeLinecap="round"
              strokeOpacity={isPrimary ? 0.52 : 0.3}
            >
              <animate
                attributeName="stroke-opacity"
                values={`${isPrimary ? 0.58 : 0.32};${isPrimary ? 0.22 : 0.1};0`}
                dur={pulseDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-width"
                from={`${(auraW * 2.1).toFixed(1)}`}
                to={`${(auraW * 0.55).toFixed(1)}`}
                dur={pulseDur}
                fill="freeze"
              />
            </path>

            {/* Crisp luminous inner chord flash */}
            <path
              d={link.d}
              fill="none"
              stroke={auraColor}
              strokeWidth={auraW * 0.85}
              strokeLinecap="round"
              strokeOpacity={isPrimary ? 0.92 : 0.55}
            >
              <animate
                attributeName="stroke-opacity"
                values={`${isPrimary ? 0.95 : 0.55};0.25;0`}
                dur={pulseDur}
                fill="freeze"
              />
            </path>

            {/* High-velocity luminous beam gliding along the curved chord from struck residue to 3D partner */}
            <path
              d={link.d}
              fill="none"
              stroke={coreColor}
              strokeWidth={coreW}
              strokeLinecap="round"
              strokeDasharray={`${pulseLen.toFixed(1)} ${dashGap.toFixed(1)}`}
              strokeDashoffset={pulseLen.toFixed(1)}
              strokeOpacity={isPrimary ? 1 : 0.7}
            >
              <animate
                attributeName="stroke-dashoffset"
                from={`${pulseLen.toFixed(1)}`}
                to={`${(-link.length).toFixed(1)}`}
                dur={pulseDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="1;0.96;0"
                keyTimes="0;0.74;1"
                dur={pulseDur}
                fill="freeze"
              />
            </path>

            {/* Vivid sympathetic resonance bloom on the 3D partner residue across the fold */}
            <circle
              cx={link.targetX}
              cy={link.targetY}
              r={partnerR * 0.6}
              fill={auraColor}
              fillOpacity="0"
              stroke={coreColor}
              strokeWidth={isDisulfide ? 2.8 : 2}
              strokeOpacity="0"
            >
              <animate
                attributeName="r"
                from={`${(partnerR * 0.5).toFixed(1)}`}
                to={`${(partnerR * 1.9).toFixed(1)}`}
                dur={pulseDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="0;0.95;0"
                keyTimes="0;0.35;1"
                dur={pulseDur}
                fill="freeze"
              />
              <animate
                attributeName="fill-opacity"
                values="0;0.34;0"
                keyTimes="0;0.3;1"
                dur={pulseDur}
                fill="freeze"
              />
            </circle>
          </g>
        );
      })}

      {/* Fallback radial harmonic ray when contacts are disabled or absent so every strike sings */}
      {links.length === 0 && ctx ? (
        <line
          x1={e.cx}
          y1={e.cy}
          x2={ctx.cx}
          y2={ctx.cy}
          stroke={theme.stroke}
          strokeWidth={Math.max(2.4, outerR * 0.009)}
          strokeLinecap="round"
        >
          <animate attributeName="stroke-opacity" values="0.82;0.24;0" dur={pulseDur} fill="freeze" />
          <animate
            attributeName="stroke-width"
            from={`${Math.max(4, outerR * 0.015).toFixed(1)}`}
            to="1"
            dur={pulseDur}
            fill="freeze"
          />
        </line>
      ) : null}

      {/* Broad sweeping curved crescent along the outer ring so dense 200-500 aa rings stay clearly legible */}
      {ctx && ctx.ringStyle === 'arc' ? (
        <g>
          <path
            d={circularArcPath(ctx.cx, ctx.cy, ctx.outerRadius + 5, ctx.angle - 0.065, ctx.angle + 0.065)}
            fill="none"
            stroke={theme.stroke}
            strokeWidth={Math.max(4, (ctx.outerRadius - ctx.innerRadius) * 0.24)}
            strokeLinecap="round"
          >
            <animate attributeName="stroke-opacity" values="0.95;0.4;0" dur={pulseDur} fill="freeze" />
          </path>
          <path
            d={circularArcPath(ctx.cx, ctx.cy, ctx.innerRadius - 3, ctx.angle - 0.04, ctx.angle + 0.04)}
            fill="none"
            stroke={theme.fill}
            strokeWidth={Math.max(2.6, (ctx.outerRadius - ctx.innerRadius) * 0.14)}
            strokeLinecap="round"
          >
            <animate attributeName="stroke-opacity" values="0.9;0.25;0" dur={dur} fill="freeze" />
          </path>
        </g>
      ) : null}

      {/* Illuminated ring segment wedge (arc mode) or jewel beacon (helical mode) */}
      {e.wedgePath ? (
        <path
          d={e.wedgePath}
          fill={theme.fill}
          fillOpacity={isPrimary ? 0.85 : 0.45}
          stroke={theme.stroke}
          strokeWidth={2}
        >
          <animate
            attributeName="fill-opacity"
            from={isPrimary ? '0.9' : '0.48'}
            to="0.2"
            dur={dur}
            fill="freeze"
          />
        </path>
      ) : (
        <circle
          cx={e.cx}
          cy={e.cy}
          r={r * 1.15}
          fill={theme.fill}
          fillOpacity={isPrimary ? 0.55 : 0.28}
          stroke={theme.stroke}
          strokeWidth={Math.max(1.8, r * 0.18)}
        >
          <animate attributeName="r" from={`${(r * 1.45).toFixed(1)}`} to={`${(r * 0.95).toFixed(1)}`} dur={dur} fill="freeze" />
          <animate attributeName="fill-opacity" from="0.68" to="0.2" dur={dur} fill="freeze" />
        </circle>
      )}
    </g>
  );
}

/**
 * Hilbert Labyrinth: liquid light sliding directly inside the curved Hilbert snake corridor
 * (no generic box or diamond stamp — the labyrinth ribbon itself glows and flows!).
 */
function HilbertSnakeEffect({ e, theme, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const dur = `${Math.max(0.32, durationSec).toFixed(2)}s`;
  const slideDur = `${Math.max(0.36, Math.min(0.85, durationSec * 1.25)).toFixed(2)}s`;
  const snakePath = e.ribbonPaths?.[0];
  const activeSeg = e.ribbonPaths?.[1] ?? snakePath;

  if (!snakePath || !activeSeg) {
    return <DefaultRippleEffect e={e} theme={theme} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  const w = activeSeg.width;
  const cometLen = Math.max(w * 1.4, snakePath.length * 0.48);
  const dashGap = snakePath.length + cometLen + 10;
  const innerCoreColor = darkCanvas ? '#fffdf8' : theme.fill;

  return (
    <g key={`hilbert-snake-${strikeId}-${e.seqIndex}`}>
      {/* Soft glowing aura hugging the 3-segment curved snake tail */}
      <path
        d={snakePath.d}
        fill="none"
        stroke={theme.stroke}
        strokeWidth={w * 1.28}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <animate
          attributeName="stroke-opacity"
          values={`${isPrimary ? 0.5 : 0.28};0.16;0`}
          dur={slideDur}
          fill="freeze"
        />
      </path>

      {/* Active residue corridor segment illuminated cleanly along its exact bend */}
      <path
        d={activeSeg.d}
        fill="none"
        stroke={theme.fill}
        strokeWidth={w * 0.96}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <animate
          attributeName="stroke-opacity"
          from={isPrimary ? '0.82' : '0.45'}
          to="0.16"
          dur={dur}
          fill="freeze"
        />
      </path>

      {/* Liquid luminous comet sliding smoothly around the rounded Hilbert turns */}
      <path
        d={snakePath.d}
        fill="none"
        stroke={theme.stroke}
        strokeWidth={Math.max(2.4, w * 0.62)}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={`${cometLen.toFixed(1)} ${dashGap.toFixed(1)}`}
        strokeDashoffset={cometLen.toFixed(1)}
      >
        <animate
          attributeName="stroke-dashoffset"
          from={`${cometLen.toFixed(1)}`}
          to={`${(-snakePath.length * 0.72).toFixed(1)}`}
          dur={slideDur}
          fill="freeze"
        />
        <animate
          attributeName="stroke-opacity"
          values="0.96;0.88;0"
          keyTimes="0;0.68;1"
          dur={slideDur}
          fill="freeze"
        />
      </path>

      {/* Gleaming fiber-optic inner spine sliding through the snake center */}
      <path
        d={snakePath.d}
        fill="none"
        stroke={innerCoreColor}
        strokeWidth={Math.max(1.4, w * 0.26)}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={`${(cometLen * 0.72).toFixed(1)} ${dashGap.toFixed(1)}`}
        strokeDashoffset={(cometLen * 0.72).toFixed(1)}
      >
        <animate
          attributeName="stroke-dashoffset"
          from={`${(cometLen * 0.72).toFixed(1)}`}
          to={`${(-snakePath.length * 0.78).toFixed(1)}`}
          dur={slideDur}
          fill="freeze"
        />
        <animate
          attributeName="stroke-opacity"
          values="0.95;0.9;0"
          keyTimes="0;0.72;1"
          dur={slideDur}
          fill="freeze"
        />
      </path>
    </g>
  );
}

/**
 * Celtic Knotwork: luminous light pulses flowing directly through the exact interlaced
 * over-under woven strands of the active tile (honoring true weave depth!).
 */
function CelticRibbonEffect({ e, theme, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const strands = e.ribbonPaths;
  if (!strands || strands.length === 0) {
    return <DefaultRippleEffect e={e} theme={theme} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  const dur = `${Math.max(0.32, durationSec).toFixed(2)}s`;
  const slideDur = `${Math.max(0.36, Math.min(0.82, durationSec * 1.2)).toFixed(2)}s`;
  const separatorColor = darkCanvas ? 'rgba(6, 8, 14, 0.7)' : 'rgba(251, 249, 244, 0.75)';

  return (
    <g key={`celtic-ribbon-${strikeId}-${e.seqIndex}`}>
      {strands.map((strand, idx) => {
        const isOver = idx === strands.length - 1;
        const strandColor = isOver ? theme.stroke : theme.accent;
        const sheenColor = darkCanvas ? '#fffdf8' : theme.fill;
        const pulseLen = Math.max(strand.width * 0.9, strand.length * 0.55);
        const dashGap = strand.length + pulseLen + 8;

        return (
          <g key={`celtic-strand-${idx}`}>
            {/* Preserve crisp over-under weave depth between under-strand and over-strand */}
            {isOver && strands.length > 1 ? (
              <path
                d={strand.d}
                fill="none"
                stroke={separatorColor}
                strokeWidth={strand.width * 1.18}
                strokeLinecap="butt"
              >
                <animate attributeName="stroke-opacity" from="0.85" to="0" dur={slideDur} fill="freeze" />
              </path>
            ) : null}

            {/* Illuminated ribbon body glow */}
            <path
              d={strand.d}
              fill="none"
              stroke={theme.fill}
              strokeWidth={strand.width * 0.96}
              strokeLinecap="butt"
            >
              <animate
                attributeName="stroke-opacity"
                from={isPrimary ? (isOver ? '0.78' : '0.52') : '0.35'}
                to="0.1"
                dur={dur}
                fill="freeze"
              />
            </path>

            {/* Sliding ribbon highlight pulse following the exact Celtic curve/crossing */}
            <path
              d={strand.d}
              fill="none"
              stroke={strandColor}
              strokeWidth={Math.max(2, strand.width * 0.58)}
              strokeLinecap="round"
              strokeDasharray={`${pulseLen.toFixed(1)} ${dashGap.toFixed(1)}`}
              strokeDashoffset={pulseLen.toFixed(1)}
            >
              <animate
                attributeName="stroke-dashoffset"
                from={`${pulseLen.toFixed(1)}`}
                to={`${(-strand.length).toFixed(1)}`}
                dur={slideDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="0.96;0.85;0"
                keyTimes="0;0.7;1"
                dur={slideDur}
                fill="freeze"
              />
            </path>

            {/* Specular inner pinstripe sheen sliding through the ribbon core */}
            <path
              d={strand.d}
              fill="none"
              stroke={sheenColor}
              strokeWidth={Math.max(1.2, strand.width * 0.22)}
              strokeLinecap="round"
              strokeDasharray={`${(pulseLen * 0.65).toFixed(1)} ${dashGap.toFixed(1)}`}
              strokeDashoffset={(pulseLen * 0.65).toFixed(1)}
            >
              <animate
                attributeName="stroke-dashoffset"
                from={`${(pulseLen * 0.65).toFixed(1)}`}
                to={`${(-strand.length).toFixed(1)}`}
                dur={slideDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="0.95;0.88;0"
                keyTimes="0;0.7;1"
                dur={slideDur}
                fill="freeze"
              />
            </path>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Ribbon Bands: slides a gleaming flash of light across the entire horizontal ribbon band
 * like silk catching spotlight, while illuminating the struck tilted segment capsule.
 */
function RibbonWaveEffect({ e, theme, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const dur = `${Math.max(0.32, durationSec).toFixed(2)}s`;
  const sweepDur = `${Math.max(0.42, Math.min(0.95, durationSec * 1.35)).toFixed(2)}s`;

  if (!e.rectBox) {
    return <DefaultRippleEffect e={e} theme={theme} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  const { x, y, width, height, radius, rotation } = e.rectBox;
  const rotTransform = `rotate(${rotation.toFixed(1)} ${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`;
  const span = e.bandSpan;
  const gradId = `ribbon-sheen-${strikeId}-${e.seqIndex}`;
  const clipId = `ribbon-band-clip-${strikeId}-${e.seqIndex}`;

  const bandWidth = span ? Math.max(40, span.x2 - span.x1) : width * 8;
  const flashWidth = Math.max(width * 3.2, bandWidth * 0.28);

  return (
    <g key={`ribbon-strike-${strikeId}-${e.seqIndex}`}>
      {/* Full-band sliding sheen of light sweeping across the entire horizontal ribbon row */}
      {span ? (
        <g>
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={theme.stroke} stopOpacity="0" />
              <stop offset="28%" stopColor={theme.stroke} stopOpacity={darkCanvas ? '0.45' : '0.32'} />
              <stop offset="50%" stopColor={theme.fill} stopOpacity={darkCanvas ? '0.95' : '0.88'} />
              <stop offset="72%" stopColor={theme.stroke} stopOpacity={darkCanvas ? '0.45' : '0.32'} />
              <stop offset="100%" stopColor={theme.stroke} stopOpacity="0" />
            </linearGradient>
            <clipPath id={clipId}>
              <rect
                x={span.x1}
                y={span.y - span.height * 0.12}
                width={bandWidth}
                height={span.height * 1.24}
                rx={span.height * 0.4}
              />
            </clipPath>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            {/* Subtle full-row ambient shimmer */}
            <rect
              x={span.x1}
              y={span.y}
              width={bandWidth}
              height={span.height}
              fill={theme.fill}
              fillOpacity={isPrimary ? 0.18 : 0.08}
            >
              <animate attributeName="fill-opacity" values="0.24;0.08;0" dur={sweepDur} fill="freeze" />
            </rect>

            {/* Primary flash of light sliding smoothly left -> right across the ribbon band */}
            <rect
              x={span.x1 - flashWidth}
              y={span.y - span.height * 0.1}
              width={flashWidth}
              height={span.height * 1.2}
              fill={`url(#${gradId})`}
            >
              <animate
                attributeName="x"
                from={`${(e.cx - flashWidth * 0.5).toFixed(1)}`}
                to={`${(span.x2 + flashWidth * 0.15).toFixed(1)}`}
                dur={sweepDur}
                fill="freeze"
              />
              <animate attributeName="opacity" values="0.98;0.85;0" keyTimes="0;0.75;1" dur={sweepDur} fill="freeze" />
            </rect>

            {/* Secondary softer light trail sliding back toward the left edge of the band */}
            <rect
              x={e.cx - flashWidth * 0.4}
              y={span.y}
              width={flashWidth * 0.72}
              height={span.height}
              fill={`url(#${gradId})`}
            >
              <animate
                attributeName="x"
                from={`${(e.cx - flashWidth * 0.36).toFixed(1)}`}
                to={`${(span.x1 - flashWidth * 0.75).toFixed(1)}`}
                dur={sweepDur}
                fill="freeze"
              />
              <animate attributeName="opacity" values="0.7;0.45;0" keyTimes="0;0.7;1" dur={sweepDur} fill="freeze" />
            </rect>
          </g>
        </g>
      ) : null}

      {/* Struck tilted ribbon capsule catching the spotlight */}
      <g transform={rotTransform}>
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={radius}
          fill={theme.fill}
          fillOpacity={isPrimary ? 0.62 : 0.32}
          stroke={theme.stroke}
          strokeWidth={2}
        >
          <animate attributeName="fill-opacity" from={isPrimary ? '0.78' : '0.4'} to="0.16" dur={dur} fill="freeze" />
        </rect>
      </g>
    </g>
  );
}

/**
 * Truchet Mosaic: luminous pulses flowing directly along the exact Truchet quarter-arcs
 * or diagonal channels of the active tile.
 */
function TruchetArcEffect({ e, theme, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const curves = e.ribbonPaths;
  if (!curves || curves.length === 0) {
    return <DefaultRippleEffect e={e} theme={theme} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  const dur = `${Math.max(0.32, durationSec).toFixed(2)}s`;
  const slideDur = `${Math.max(0.36, Math.min(0.82, durationSec * 1.25)).toFixed(2)}s`;

  return (
    <g key={`truchet-flow-${strikeId}-${e.seqIndex}`}>
      {curves.map((curve, idx) => {
        const strokeCol = idx % 2 === 0 ? theme.stroke : theme.accent;
        const coreCol = darkCanvas ? '#fffdf8' : theme.fill;
        const pulseLen = Math.max(curve.width * 1.1, curve.length * 0.58);
        const dashGap = curve.length + pulseLen + 8;

        return (
          <g key={`truchet-curve-${idx}`}>
            {/* Soft luminous aura hugging the Truchet curve */}
            <path
              d={curve.d}
              fill="none"
              stroke={strokeCol}
              strokeWidth={curve.width * 1.55}
              strokeLinecap="round"
            >
              <animate
                attributeName="stroke-opacity"
                values={`${isPrimary ? 0.55 : 0.3};0.18;0`}
                dur={dur}
                fill="freeze"
              />
            </path>

            {/* Sliding light pulse tracing the exact quarter-arc or diagonal */}
            <path
              d={curve.d}
              fill="none"
              stroke={strokeCol}
              strokeWidth={curve.width * 0.92}
              strokeLinecap="round"
              strokeDasharray={`${pulseLen.toFixed(1)} ${dashGap.toFixed(1)}`}
              strokeDashoffset={pulseLen.toFixed(1)}
            >
              <animate
                attributeName="stroke-dashoffset"
                from={`${pulseLen.toFixed(1)}`}
                to={`${(-curve.length).toFixed(1)}`}
                dur={slideDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="0.96;0.88;0"
                keyTimes="0;0.72;1"
                dur={slideDur}
                fill="freeze"
              />
            </path>

            {/* Inner bright sheen */}
            <path
              d={curve.d}
              fill="none"
              stroke={coreCol}
              strokeWidth={Math.max(1.4, curve.width * 0.34)}
              strokeLinecap="round"
              strokeDasharray={`${(pulseLen * 0.65).toFixed(1)} ${dashGap.toFixed(1)}`}
              strokeDashoffset={(pulseLen * 0.65).toFixed(1)}
            >
              <animate
                attributeName="stroke-dashoffset"
                from={`${(pulseLen * 0.65).toFixed(1)}`}
                to={`${(-curve.length).toFixed(1)}`}
                dur={slideDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="0.96;0.9;0"
                keyTimes="0;0.72;1"
                dur={slideDur}
                fill="freeze"
              />
            </path>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Voronoi Glass: backlights the exact convex stained-glass shard from within and sends
 * an expanding crystalline polygon echo outward.
 */
function VoronoiFacetEffect({ e, theme, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;

  if (!e.polygonPoints) {
    return <DefaultRippleEffect e={e} theme={theme} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  return (
    <g key={`voronoi-strike-${strikeId}-${e.seqIndex}`}>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <g>
          <animateTransform attributeName="transform" type="scale" from="1" to="1.42" dur={dur} fill="freeze" />
          <polygon
            points={e.polygonPoints}
            transform={`translate(${(-e.cx).toFixed(1)} ${(-e.cy).toFixed(1)})`}
            fill="none"
            stroke={theme.stroke}
            strokeWidth={2.2}
            strokeLinejoin="round"
          >
            <animate attributeName="stroke-opacity" from={isPrimary ? '0.9' : '0.55'} to="0" dur={dur} fill="freeze" />
          </polygon>
        </g>
      </g>

      <polygon
        points={e.polygonPoints}
        fill={theme.fill}
        fillOpacity={isPrimary ? 0.52 : 0.25}
        stroke={theme.stroke}
        strokeWidth={2.4}
        strokeLinejoin="round"
      >
        <animate attributeName="fill-opacity" from={isPrimary ? '0.62' : '0.3'} to="0.14" dur={dur} fill="freeze" />
      </polygon>
    </g>
  );
}

/**
 * Hex Weave: illuminates the exact honeycomb hexagon and radiates an expanding hexagonal wave.
 */
function HexWaveEffect({ e, theme, isPrimary, strikeId, durationSec }: EffectProps) {
  const r = Math.max(8, e.size * 0.5);
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;
  const innerHex = hexPolygonPoints(e.cx, e.cy, r);
  const outerHex = hexPolygonPoints(0, 0, r);

  return (
    <g key={`hex-strike-${strikeId}-${e.seqIndex}`}>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <polygon
          points={outerHex}
          fill="none"
          stroke={theme.stroke}
          strokeWidth={Math.max(1.8, r * 0.14)}
          strokeLinejoin="round"
        >
          <animateTransform attributeName="transform" type="scale" from="0.96" to="2.05" dur={dur} fill="freeze" />
          <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.58'} to="0" dur={dur} fill="freeze" />
        </polygon>
      </g>
      <polygon
        points={innerHex}
        fill={theme.fill}
        fillOpacity={isPrimary ? 0.45 : 0.22}
        stroke={theme.stroke}
        strokeWidth={Math.max(1.8, r * 0.12)}
        strokeLinejoin="round"
      >
        <animate attributeName="fill-opacity" from={isPrimary ? '0.56' : '0.28'} to="0.14" dur={dur} fill="freeze" />
      </polygon>
    </g>
  );
}

/**
 * Radial Bloom: flashes the exact curved petal wedge itself and emits a soft radial flare.
 */
function RadialPetalEffect({ e, theme, isPrimary, strikeId, durationSec }: EffectProps) {
  const r = Math.max(7, e.size * 0.48);
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;

  return (
    <g key={`petal-strike-${strikeId}-${e.seqIndex}`}>
      {e.wedgePath ? (
        <path
          d={e.wedgePath}
          fill={theme.fill}
          fillOpacity={isPrimary ? 0.56 : 0.28}
          stroke={theme.stroke}
          strokeWidth={2.4}
          strokeLinejoin="round"
        >
          <animate attributeName="fill-opacity" from={isPrimary ? '0.68' : '0.34'} to="0.16" dur={dur} fill="freeze" />
        </path>
      ) : null}
      <circle cx={e.cx} cy={e.cy} r={r * 0.6} fill="none" stroke={theme.stroke} strokeWidth={2}>
        <animate attributeName="r" from={`${(r * 0.5).toFixed(1)}`} to={`${(r * 2.1).toFixed(1)}`} dur={dur} fill="freeze" />
        <animate attributeName="stroke-opacity" from={isPrimary ? '0.9' : '0.55'} to="0" dur={dur} fill="freeze" />
      </circle>
    </g>
  );
}

/**
 * Wang Tiles: crisp architectural tile frame with 4 corner-matched registration beacons pulsing outward.
 */
function WangTileEffect({ e, theme, isPrimary, strikeId, durationSec }: EffectProps) {
  const half = Math.max(8, e.size * 0.48);
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;
  const dotR = Math.max(2.6, half * 0.16);
  const corners: [number, number][] = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ];

  return (
    <g key={`wang-strike-${strikeId}-${e.seqIndex}`}>
      <rect
        x={e.cx - half}
        y={e.cy - half}
        width={half * 2}
        height={half * 2}
        fill={theme.fill}
        fillOpacity={isPrimary ? 0.34 : 0.18}
        stroke={theme.stroke}
        strokeWidth={Math.max(1.8, half * 0.12)}
      >
        <animate attributeName="fill-opacity" from={isPrimary ? '0.48' : '0.24'} to="0.12" dur={dur} fill="freeze" />
      </rect>
      {corners.map(([dx, dy], idx) => (
        <circle
          key={`wang-corner-${idx}`}
          cx={e.cx + dx}
          cy={e.cy + dy}
          r={dotR}
          fill={idx % 2 === 0 ? theme.stroke : theme.accent}
        >
          <animate attributeName="r" from={`${(dotR * 1.9).toFixed(1)}`} to={`${(dotR * 0.65).toFixed(1)}`} dur={dur} fill="freeze" />
          <animate attributeName="opacity" from="0.96" to="0.25" dur={dur} fill="freeze" />
        </circle>
      ))}
    </g>
  );
}

/**
 * Glyph Matrix: archival printmaker's corner crop brackets snapping tightly around the struck symbol.
 */
function GlyphBracketEffect({ e, theme, isPrimary, strikeId, durationSec }: EffectProps) {
  const half = Math.max(8, e.size * 0.52);
  const arm = Math.max(4, half * 0.46);
  const dur = `${Math.max(0.28, durationSec).toFixed(2)}s`;
  const sw = Math.max(2, half * 0.14);

  const bracketPath = [
    `M ${-half} ${-half + arm} L ${-half} ${-half} L ${-half + arm} ${-half}`,
    `M ${half - arm} ${-half} L ${half} ${-half} L ${half} ${-half + arm}`,
    `M ${half} ${half - arm} L ${half} ${half} L ${half - arm} ${half}`,
    `M ${-half + arm} ${half} L ${-half} ${half} L ${-half} ${half - arm}`,
  ].join(' ');

  return (
    <g key={`glyph-strike-${strikeId}-${e.seqIndex}`}>
      <circle cx={e.cx} cy={e.cy} r={half * 0.85} fill={theme.fill} fillOpacity={isPrimary ? 0.36 : 0.18}>
        <animate attributeName="fill-opacity" from={isPrimary ? '0.46' : '0.24'} to="0.12" dur={dur} fill="freeze" />
      </circle>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <path d={bracketPath} fill="none" stroke={theme.stroke} strokeWidth={sw} strokeLinecap="square">
          <animateTransform attributeName="transform" type="scale" from="1.45" to="1" dur={dur} fill="freeze" />
        </path>
      </g>
    </g>
  );
}

function DefaultRippleEffect({ e, theme, isPrimary, strikeId, durationSec }: EffectProps) {
  const r = Math.max(8, e.size * 0.56);
  const dur = `${Math.max(0.28, durationSec).toFixed(2)}s`;

  return (
    <g key={`strike-${strikeId}-${e.seqIndex}`}>
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r * 0.8}
        fill="none"
        stroke={theme.stroke}
        strokeWidth={Math.max(2, r * 0.16)}
        strokeOpacity={isPrimary ? 0.92 : 0.6}
      >
        <animate attributeName="r" from={`${r * 0.7}`} to={`${r * 2.35}`} dur={dur} fill="freeze" />
        <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.6'} to="0" dur={dur} fill="freeze" />
        <animate attributeName="stroke-width" from={`${Math.max(2.2, r * 0.18)}`} to="0.6" dur={dur} fill="freeze" />
      </circle>
      <circle cx={e.cx} cy={e.cy} r={r * 1.05} fill={theme.fill} fillOpacity={isPrimary ? 0.38 : 0.2}>
        <animate attributeName="fill-opacity" from={isPrimary ? '0.48' : '0.24'} to="0.14" dur={dur} fill="freeze" />
      </circle>
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r}
        fill="none"
        stroke={theme.stroke}
        strokeWidth={Math.max(1.8, r * 0.13)}
        strokeOpacity={isPrimary ? 0.95 : 0.65}
      />
    </g>
  );
}

function ModeStrikeEffect(props: EffectProps & { mode?: ArtMode }) {
  switch (props.mode) {
    case 'chord_projection':
      return <ChordPluckEffect {...props} />;
    case 'voronoi_cells':
      return <VoronoiFacetEffect {...props} />;
    case 'hex_weave':
      return <HexWaveEffect {...props} />;
    case 'hilbert_labyrinth':
      return <HilbertSnakeEffect {...props} />;
    case 'celtic_knot':
      return <CelticRibbonEffect {...props} />;
    case 'radial_bloom':
      return <RadialPetalEffect {...props} />;
    case 'ribbon_stripes':
      return <RibbonWaveEffect {...props} />;
    case 'truchet_tiles':
      return <TruchetArcEffect {...props} />;
    case 'wang_maze':
      return <WangTileEffect {...props} />;
    case 'glyph_grid':
      return <GlyphBracketEffect {...props} />;
    default:
      return <DefaultRippleEffect {...props} />;
  }
}

export function SonificationHighlight({
  entry,
  mode,
  paletteColors = [],
  codonEntries,
  recentTrail = [],
  strikeId = 0,
  strikeDuration = 0.45,
  drumHits,
  darkCanvas = true,
}: Props) {
  if (!entry) return null;

  const entries = codonEntries ?? [entry];
  const primaryEntry = entries[0];
  const primaryTheme = resolveHighlightColors(primaryEntry.color, paletteColors, darkCanvas);
  const r = Math.max(8, primaryEntry.size * 0.56);
  const dotRadius = Math.max(2.4, r * 0.15);
  const dotDist = r * 0.48;
  const isChordMode = mode === 'chord_projection';
  // Modes whose own ribbons/snakes/bands carry the motion cleanly without needing straight stick trails
  const hideGenericTrail =
    mode === 'hilbert_labyrinth' ||
    mode === 'celtic_knot' ||
    mode === 'ribbon_stripes' ||
    mode === 'truchet_tiles';

  return (
    <g pointerEvents="none" className="sonify-highlight" data-export-ignore="true">
      {/* Subtle breadcrumbs for non-ribbon modes */}
      {!hideGenericTrail && recentTrail.length > 1
        ? recentTrail.slice(0, -1).map((prev, idx) => {
            const next = recentTrail[idx + 1];
            const progress = (idx + 1) / recentTrail.length;
            const prevR = Math.max(3.5, prev.size * (isChordMode ? 0.18 : 0.24) * progress);

            if (isChordMode) {
              return (
                <circle
                  key={`trail-dot-${prev.seqIndex}-${idx}`}
                  cx={prev.cx}
                  cy={prev.cy}
                  r={prevR}
                  fill={primaryTheme.trail}
                  fillOpacity={Number((progress * 0.42).toFixed(2))}
                />
              );
            }

            const lineOpacity = Number((progress * 0.34).toFixed(2));
            const lineWidth = Math.max(1.4, r * 0.09 * progress);
            return (
              <g key={`trail-${prev.seqIndex}-${idx}`}>
                <line
                  x1={prev.cx}
                  y1={prev.cy}
                  x2={next.cx}
                  y2={next.cy}
                  stroke={primaryTheme.trail}
                  strokeOpacity={lineOpacity}
                  strokeWidth={lineWidth}
                  strokeLinecap="round"
                />
                <circle
                  cx={prev.cx}
                  cy={prev.cy}
                  r={prevR}
                  fill={primaryTheme.trail}
                  fillOpacity={Number((progress * 0.32).toFixed(2))}
                />
              </g>
            );
          })
        : null}

      {/* Geometry-native strike animation with per-glyph complementary palette colors */}
      {entries.map((e, i) => {
        const entryTheme = i === 0 ? primaryTheme : resolveHighlightColors(e.color, paletteColors, darkCanvas);
        return (
          <ModeStrikeEffect
            key={`mode-strike-${mode ?? 'default'}-${strikeId}-${e.seqIndex}-${i}`}
            mode={mode}
            e={e}
            theme={entryTheme}
            isPrimary={i === 0}
            darkCanvas={darkCanvas}
            strikeId={strikeId}
            durationSec={strikeDuration}
          />
        );
      })}

      {/* Palette-harmonized drum hit accents on percussion strikes */}
      {drumHits &&
        drumHits.map((voice, i) => {
          const offset = DRUM_OFFSETS[i % DRUM_OFFSETS.length];
          const drumColor = primaryTheme.drumPalette[DRUM_VOICE_INDEX[voice]];
          return (
            <circle
              key={`drum-${strikeId}-${voice}-${i}`}
              cx={primaryEntry.cx + offset[0] * dotDist}
              cy={primaryEntry.cy + offset[1] * dotDist}
              r={dotRadius}
              fill={drumColor}
              opacity={0.9}
            >
              <animate
                attributeName="r"
                values={`${dotRadius * 1.4};${dotRadius * 0.4}`}
                dur="0.28s"
                fill="freeze"
              />
              <animate attributeName="opacity" values="0.92;0" dur="0.28s" fill="freeze" />
            </circle>
          );
        })}
    </g>
  );
}
