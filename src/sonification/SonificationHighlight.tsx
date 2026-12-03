import type { ArtMode } from '../types';
import type { PlaybackEntry } from './playbackMap';
import type { DrumVoice } from './drumPatterns';

const DRUM_COLORS: Record<DrumVoice, string> = {
  kick: '#ff5d6c',
  snare: '#4cc9f0',
  closedHH: '#ffd166',
  openHH: '#c77dff',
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

function diamondPoints(cx: number, cy: number, radius: number): string {
  return [
    `${cx.toFixed(1)},${(cy - radius).toFixed(1)}`,
    `${(cx + radius).toFixed(1)},${cy.toFixed(1)}`,
    `${cx.toFixed(1)},${(cy + radius).toFixed(1)}`,
    `${(cx - radius).toFixed(1)},${cy.toFixed(1)}`,
  ].join(' ');
}

interface EffectProps {
  e: PlaybackEntry;
  isPrimary: boolean;
  darkCanvas: boolean;
  strikeId: number;
  durationSec: number;
}

/**
 * Contact Chords: illuminates the exact rim wedge/bead, plucks every incident 3D contact chord
 * with a glowing halo + traveling Bezier comet pulse, and resonates each 3D partner residue.
 */
function ChordPluckEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const r = Math.max(7, e.size * 0.48);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const accentFill = darkCanvas ? '#fff8ec' : '#c23b26';
  const dur = `${Math.max(0.32, durationSec).toFixed(2)}s`;
  const pulseDur = `${Math.max(0.38, Math.min(0.95, durationSec * 1.35)).toFixed(2)}s`;
  const links = e.chordLinks ?? [];

  return (
    <g key={`chord-strike-${strikeId}-${e.seqIndex}`}>
      {/* Plucked 3D/biochemical contact chords shooting luminous signals to partner residues */}
      {links.map((link, idx) => {
        const isDisulfide = link.kind === 'disulfide';
        const glowColor = isDisulfide ? '#ffd166' : link.color || strokeColor;
        const coreColor = isDisulfide ? '#fff3b0' : darkCanvas ? '#fffdf8' : link.color || '#c23b26';
        const baseW = Math.max(1.8, (isDisulfide ? 3.4 : 2.3) * Math.min(1.4, link.weight));
        const pulseLen = Math.max(18, Math.min(88, link.length * 0.34));
        const dashGap = link.length + pulseLen + 10;
        const partnerR = Math.max(5.5, r * (isDisulfide ? 0.92 : 0.72));

        return (
          <g key={`chord-link-${strikeId}-${e.seqIndex}-${idx}`}>
            {/* Full-arc resonant glow halo */}
            <path
              d={link.d}
              fill="none"
              stroke={glowColor}
              strokeWidth={baseW * 2.1}
              strokeLinecap="round"
              strokeOpacity={isPrimary ? 0.78 : 0.45}
            >
              <animate
                attributeName="stroke-opacity"
                values={`${isPrimary ? 0.85 : 0.48};${isPrimary ? 0.22 : 0.1};0`}
                dur={pulseDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-width"
                from={`${(baseW * 2.4).toFixed(1)}`}
                to={`${(baseW * 0.7).toFixed(1)}`}
                dur={pulseDur}
                fill="freeze"
              />
            </path>

            {/* Traveling luminous comet pulse racing along the Bezier contact arc */}
            <path
              d={link.d}
              fill="none"
              stroke={coreColor}
              strokeWidth={Math.max(1.6, baseW * 1.05)}
              strokeLinecap="round"
              strokeDasharray={`${pulseLen.toFixed(1)} ${dashGap.toFixed(1)}`}
              strokeDashoffset={pulseLen.toFixed(1)}
              strokeOpacity={isPrimary ? 0.98 : 0.65}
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
                values="0.98;0.95;0"
                keyTimes="0;0.72;1"
                dur={pulseDur}
                fill="freeze"
              />
            </path>

            {/* Sympathetic resonance halo blooming on the 3D contacting partner residue */}
            <circle
              cx={link.targetX}
              cy={link.targetY}
              r={partnerR * 0.7}
              fill="none"
              stroke={glowColor}
              strokeWidth={isDisulfide ? 2.4 : 1.7}
              strokeOpacity="0"
            >
              <animate
                attributeName="r"
                from={`${(partnerR * 0.65).toFixed(1)}`}
                to={`${(partnerR * 2.05).toFixed(1)}`}
                dur={pulseDur}
                fill="freeze"
              />
              <animate
                attributeName="stroke-opacity"
                values="0;0.92;0"
                keyTimes="0;0.38;1"
                dur={pulseDur}
                fill="freeze"
              />
            </circle>
          </g>
        );
      })}

      {/* Illuminated ring segment wedge (arc mode) or jewel beacon (helical mode) */}
      {e.wedgePath ? (
        <path
          d={e.wedgePath}
          fill={accentFill}
          fillOpacity={isPrimary ? 0.75 : 0.45}
          stroke={strokeColor}
          strokeWidth={1.8}
        >
          <animate
            attributeName="fill-opacity"
            from={isPrimary ? '0.82' : '0.45'}
            to="0.18"
            dur={dur}
            fill="freeze"
          />
        </path>
      ) : (
        <circle
          cx={e.cx}
          cy={e.cy}
          r={r * 1.1}
          fill={accentFill}
          fillOpacity={isPrimary ? 0.45 : 0.24}
          stroke={strokeColor}
          strokeWidth={Math.max(1.6, r * 0.16)}
        >
          <animate attributeName="r" from={`${(r * 1.4).toFixed(1)}`} to={`${(r * 0.95).toFixed(1)}`} dur={dur} fill="freeze" />
          <animate attributeName="fill-opacity" from="0.6" to="0.18" dur={dur} fill="freeze" />
        </circle>
      )}

      {/* Subtle rim focus spark */}
      <circle
        cx={e.cx}
        cy={e.cy}
        r={Math.max(4, r * 0.6)}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.8}
        strokeOpacity={isPrimary ? 0.95 : 0.6}
      >
        <animate attributeName="r" from={`${(r * 0.6).toFixed(1)}`} to={`${(r * 1.85).toFixed(1)}`} dur={dur} fill="freeze" />
        <animate attributeName="stroke-opacity" from="0.92" to="0" dur={dur} fill="freeze" />
      </circle>
    </g>
  );
}

/**
 * Voronoi Glass: backlights the exact convex stained-glass shard from within and sends
 * an expanding crystalline polygon echo outward.
 */
function VoronoiFacetEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillColor = darkCanvas ? '#fffaf2' : '#ffffff';
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;

  if (!e.polygonPoints) {
    return <DefaultRippleEffect e={e} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  return (
    <g key={`voronoi-strike-${strikeId}-${e.seqIndex}`}>
      {/* Expanding stained-glass facet echo */}
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <g>
          <animateTransform
            attributeName="transform"
            type="scale"
            from="1"
            to="1.42"
            dur={dur}
            fill="freeze"
          />
          <polygon
            points={e.polygonPoints}
            transform={`translate(${(-e.cx).toFixed(1)} ${(-e.cy).toFixed(1)})`}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2.2}
            strokeLinejoin="round"
          >
            <animate attributeName="stroke-opacity" from={isPrimary ? '0.9' : '0.55'} to="0" dur={dur} fill="freeze" />
          </polygon>
        </g>
      </g>

      {/* Backlit glass shard flash */}
      <polygon
        points={e.polygonPoints}
        fill={fillColor}
        fillOpacity={isPrimary ? 0.48 : 0.25}
        stroke={strokeColor}
        strokeWidth={2.4}
        strokeLinejoin="round"
      >
        <animate
          attributeName="fill-opacity"
          from={isPrimary ? '0.56' : '0.3'}
          to="0.14"
          dur={dur}
          fill="freeze"
        />
      </polygon>
    </g>
  );
}

/**
 * Hex Weave: illuminates the exact honeycomb hexagon and radiates an expanding hexagonal wave.
 */
function HexWaveEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const r = Math.max(8, e.size * 0.5);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillRgb = darkCanvas ? '255, 250, 242' : '194, 59, 38';
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;
  const innerHex = hexPolygonPoints(e.cx, e.cy, r);
  const outerHex = hexPolygonPoints(0, 0, r);

  return (
    <g key={`hex-strike-${strikeId}-${e.seqIndex}`}>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <polygon
          points={outerHex}
          fill="none"
          stroke={strokeColor}
          strokeWidth={Math.max(1.8, r * 0.14)}
          strokeLinejoin="round"
        >
          <animateTransform attributeName="transform" type="scale" from="0.96" to="2.05" dur={dur} fill="freeze" />
          <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.58'} to="0" dur={dur} fill="freeze" />
        </polygon>
      </g>
      <polygon
        points={innerHex}
        fill={`rgba(${fillRgb}, ${isPrimary ? 0.36 : 0.2})`}
        stroke={strokeColor}
        strokeWidth={Math.max(1.8, r * 0.12)}
        strokeLinejoin="round"
      >
        <animate attributeName="fill-opacity" from="1" to="0.22" dur={dur} fill="freeze" />
      </polygon>
    </g>
  );
}

/**
 * Hilbert Labyrinth: rounded corridor beacon + glowing junction diamond aligned with the orthogonal maze.
 */
function HilbertConduitEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const half = Math.max(7, e.size * 0.5);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillRgb = darkCanvas ? '255, 250, 242' : '194, 59, 38';
  const dur = `${Math.max(0.28, durationSec).toFixed(2)}s`;

  return (
    <g key={`hilbert-strike-${strikeId}-${e.seqIndex}`}>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <rect
          x={-half}
          y={-half}
          width={half * 2}
          height={half * 2}
          rx={half * 0.34}
          fill="none"
          stroke={strokeColor}
          strokeWidth={Math.max(2, half * 0.16)}
        >
          <animateTransform attributeName="transform" type="scale" from="0.9" to="1.95" dur={dur} fill="freeze" />
          <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.55'} to="0" dur={dur} fill="freeze" />
        </rect>
      </g>
      <rect
        x={e.cx - half}
        y={e.cy - half}
        width={half * 2}
        height={half * 2}
        rx={half * 0.34}
        fill={`rgba(${fillRgb}, ${isPrimary ? 0.34 : 0.18})`}
        stroke={strokeColor}
        strokeWidth={Math.max(1.6, half * 0.14)}
      >
        <animate attributeName="fill-opacity" from="1" to="0.2" dur={dur} fill="freeze" />
      </rect>
      <polygon
        points={diamondPoints(e.cx, e.cy, half * 0.42)}
        fill={strokeColor}
        opacity={isPrimary ? 0.95 : 0.65}
      />
    </g>
  );
}

/**
 * Celtic Knotwork: interlaced 45° diagonal ribbon shimmer + rotated double-diamond filigree bloom.
 */
function CelticKnotEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const r = Math.max(9, e.size * 0.56);
  const strokeColor = darkCanvas ? '#fff7e6' : '#c23b26';
  const goldAccent = darkCanvas ? '#ffd166' : '#a83220';
  const dur = `${Math.max(0.32, durationSec).toFixed(2)}s`;
  const cross = r * 0.72;

  return (
    <g key={`celtic-strike-${strikeId}-${e.seqIndex}`}>
      {/* Expanding rotated knot diamond halo */}
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <polygon
          points={diamondPoints(0, 0, r)}
          fill="none"
          stroke={goldAccent}
          strokeWidth={Math.max(2, r * 0.14)}
          strokeLinejoin="round"
        >
          <animateTransform attributeName="transform" type="scale" from="0.85" to="1.85" dur={dur} fill="freeze" />
          <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.55'} to="0" dur={dur} fill="freeze" />
        </polygon>
      </g>

      {/* Crossed over-under ribbon glint */}
      <line
        x1={e.cx - cross}
        y1={e.cy - cross}
        x2={e.cx + cross}
        y2={e.cy + cross}
        stroke={strokeColor}
        strokeWidth={Math.max(2.4, r * 0.2)}
        strokeLinecap="round"
      >
        <animate attributeName="stroke-opacity" from="0.92" to="0" dur={dur} fill="freeze" />
      </line>
      <line
        x1={e.cx + cross}
        y1={e.cy - cross}
        x2={e.cx - cross}
        y2={e.cy + cross}
        stroke={goldAccent}
        strokeWidth={Math.max(2.4, r * 0.2)}
        strokeLinecap="round"
      >
        <animate attributeName="stroke-opacity" from="0.88" to="0" dur={dur} fill="freeze" />
      </line>

      {/* Resting filigree diamond */}
      <polygon
        points={diamondPoints(e.cx, e.cy, r * 0.78)}
        fill="none"
        stroke={strokeColor}
        strokeWidth={Math.max(1.6, r * 0.12)}
        strokeOpacity={isPrimary ? 0.92 : 0.6}
      />
    </g>
  );
}

/**
 * Radial Bloom: flashes the exact curved petal wedge itself and emits a soft radial flare.
 */
function RadialPetalEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillColor = darkCanvas ? '#fffaf2' : '#ffffff';
  const r = Math.max(7, e.size * 0.48);
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;

  return (
    <g key={`petal-strike-${strikeId}-${e.seqIndex}`}>
      {e.wedgePath ? (
        <path
          d={e.wedgePath}
          fill={fillColor}
          fillOpacity={isPrimary ? 0.52 : 0.28}
          stroke={strokeColor}
          strokeWidth={2.2}
          strokeLinejoin="round"
        >
          <animate
            attributeName="fill-opacity"
            from={isPrimary ? '0.62' : '0.34'}
            to="0.16"
            dur={dur}
            fill="freeze"
          />
        </path>
      ) : null}
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r * 0.6}
        fill="none"
        stroke={strokeColor}
        strokeWidth={2}
      >
        <animate attributeName="r" from={`${(r * 0.5).toFixed(1)}`} to={`${(r * 2.1).toFixed(1)}`} dur={dur} fill="freeze" />
        <animate attributeName="stroke-opacity" from={isPrimary ? '0.9' : '0.55'} to="0" dur={dur} fill="freeze" />
      </circle>
    </g>
  );
}

/**
 * Ribbon Bands: illuminates the exact tilted capsule segment and sends a horizontal crest shimmer.
 */
function RibbonWaveEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillColor = darkCanvas ? '#fffaf2' : '#ffffff';
  const dur = `${Math.max(0.28, durationSec).toFixed(2)}s`;

  if (!e.rectBox) {
    return <DefaultRippleEffect e={e} isPrimary={isPrimary} darkCanvas={darkCanvas} strikeId={strikeId} durationSec={durationSec} />;
  }

  const { x, y, width, height, radius, rotation } = e.rectBox;
  const rotTransform = `rotate(${rotation.toFixed(1)} ${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`;

  return (
    <g key={`ribbon-strike-${strikeId}-${e.seqIndex}`} transform={rotTransform}>
      {/* Horizontal sweeping crest along the ribbon band */}
      <rect
        x={x - width * 0.2}
        y={y - height * 0.12}
        width={width * 1.4}
        height={height * 1.24}
        rx={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth={2}
      >
        <animate attributeName="x" from={`${x.toFixed(1)}`} to={`${(x - width * 0.75).toFixed(1)}`} dur={dur} fill="freeze" />
        <animate attributeName="width" from={`${width.toFixed(1)}`} to={`${(width * 2.5).toFixed(1)}`} dur={dur} fill="freeze" />
        <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.55'} to="0" dur={dur} fill="freeze" />
      </rect>

      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={radius}
        fill={fillColor}
        fillOpacity={isPrimary ? 0.5 : 0.26}
        stroke={strokeColor}
        strokeWidth={1.8}
      >
        <animate attributeName="fill-opacity" from={isPrimary ? '0.62' : '0.32'} to="0.16" dur={dur} fill="freeze" />
      </rect>
    </g>
  );
}

/**
 * Truchet Mosaic: twin opposing quarter-arcs orbiting open around the active tile center.
 */
function TruchetArcEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const r = Math.max(9, e.size * 0.5);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const dur = `${Math.max(0.3, durationSec).toFixed(2)}s`;
  const arcR = r * 0.85;
  const arc1 = `M ${(-arcR).toFixed(1)} 0 A ${arcR.toFixed(1)} ${arcR.toFixed(1)} 0 0 1 0 ${(-arcR).toFixed(1)}`;
  const arc2 = `M ${arcR.toFixed(1)} 0 A ${arcR.toFixed(1)} ${arcR.toFixed(1)} 0 0 1 0 ${arcR.toFixed(1)}`;

  return (
    <g key={`truchet-strike-${strikeId}-${e.seqIndex}`}>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <g>
          <animateTransform attributeName="transform" type="rotate" from="0" to="90" dur={dur} fill="freeze" />
          <g>
            <animateTransform attributeName="transform" type="scale" from="0.9" to="1.95" dur={dur} fill="freeze" />
            <path d={arc1} fill="none" stroke={strokeColor} strokeWidth={Math.max(2.4, r * 0.22)} strokeLinecap="round">
              <animate attributeName="stroke-opacity" from={isPrimary ? '0.95' : '0.6'} to="0" dur={dur} fill="freeze" />
            </path>
            <path d={arc2} fill="none" stroke={strokeColor} strokeWidth={Math.max(2.4, r * 0.22)} strokeLinecap="round">
              <animate attributeName="stroke-opacity" from={isPrimary ? '0.95' : '0.6'} to="0" dur={dur} fill="freeze" />
            </path>
          </g>
        </g>
      </g>
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r * 0.55}
        fill="none"
        stroke={strokeColor}
        strokeWidth={Math.max(1.6, r * 0.12)}
        strokeOpacity={isPrimary ? 0.9 : 0.6}
      />
    </g>
  );
}

/**
 * Wang Tiles: crisp architectural tile frame with 4 corner-matched registration beacons pulsing outward.
 */
function WangTileEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const half = Math.max(8, e.size * 0.48);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillRgb = darkCanvas ? '255, 250, 242' : '194, 59, 38';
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
        fill={`rgba(${fillRgb}, ${isPrimary ? 0.28 : 0.16})`}
        stroke={strokeColor}
        strokeWidth={Math.max(1.8, half * 0.12)}
      >
        <animate attributeName="fill-opacity" from="1" to="0.18" dur={dur} fill="freeze" />
      </rect>
      {corners.map(([dx, dy], idx) => (
        <circle
          key={`wang-corner-${idx}`}
          cx={e.cx + dx}
          cy={e.cy + dy}
          r={dotR}
          fill={strokeColor}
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
function GlyphBracketEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const half = Math.max(8, e.size * 0.52);
  const arm = Math.max(4, half * 0.46);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillRgb = darkCanvas ? '255, 250, 242' : '194, 59, 38';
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
      <circle
        cx={e.cx}
        cy={e.cy}
        r={half * 0.85}
        fill={`rgba(${fillRgb}, ${isPrimary ? 0.3 : 0.16})`}
      >
        <animate attributeName="opacity" from="1" to="0.16" dur={dur} fill="freeze" />
      </circle>
      <g transform={`translate(${e.cx.toFixed(1)} ${e.cy.toFixed(1)})`}>
        <path d={bracketPath} fill="none" stroke={strokeColor} strokeWidth={sw} strokeLinecap="square">
          <animateTransform attributeName="transform" type="scale" from="1.45" to="1" dur={dur} fill="freeze" />
        </path>
      </g>
    </g>
  );
}

function DefaultRippleEffect({ e, isPrimary, darkCanvas, strikeId, durationSec }: EffectProps) {
  const r = Math.max(8, e.size * 0.56);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillRgb = darkCanvas ? '255, 250, 242' : '194, 59, 38';
  const dur = `${Math.max(0.28, durationSec).toFixed(2)}s`;

  return (
    <g key={`strike-${strikeId}-${e.seqIndex}`}>
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r * 0.8}
        fill="none"
        stroke={strokeColor}
        strokeWidth={Math.max(2, r * 0.16)}
        strokeOpacity={isPrimary ? 0.92 : 0.6}
      >
        <animate attributeName="r" from={`${r * 0.7}`} to={`${r * 2.35}`} dur={dur} fill="freeze" />
        <animate attributeName="stroke-opacity" from={isPrimary ? '0.92' : '0.6'} to="0" dur={dur} fill="freeze" />
        <animate attributeName="stroke-width" from={`${Math.max(2.2, r * 0.18)}`} to="0.6" dur={dur} fill="freeze" />
      </circle>
      <circle cx={e.cx} cy={e.cy} r={r * 1.05} fill={`rgba(${fillRgb}, ${isPrimary ? 0.34 : 0.18})`}>
        <animate attributeName="opacity" from="1" to="0.22" dur={dur} fill="freeze" />
      </circle>
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r}
        fill="none"
        stroke={strokeColor}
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
      return <HilbertConduitEffect {...props} />;
    case 'celtic_knot':
      return <CelticKnotEffect {...props} />;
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
  const r = Math.max(8, primaryEntry.size * 0.56);
  const dotRadius = Math.max(2.4, r * 0.15);
  const dotDist = r * 0.48;
  const trailStroke = darkCanvas ? 'rgba(255, 250, 242,' : 'rgba(194, 59, 38,';
  const isChordMode = mode === 'chord_projection';
  const isHilbertMode = mode === 'hilbert_labyrinth';

  return (
    <g pointerEvents="none" className="sonify-highlight" data-export-ignore="true">
      {/* Mode-aware trail: crisp conduit glow for Hilbert, subtle rim breadcrumbs for Chords, delicate comet otherwise */}
      {recentTrail.length > 1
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
                  fill={`${trailStroke} ${(progress * 0.42).toFixed(2)})`}
                />
              );
            }

            const lineOpacity = (progress * (isHilbertMode ? 0.72 : 0.36)).toFixed(2);
            const lineWidth = Math.max(1.4, r * (isHilbertMode ? 0.24 : 0.09) * progress);
            return (
              <g key={`trail-${prev.seqIndex}-${idx}`}>
                <line
                  x1={prev.cx}
                  y1={prev.cy}
                  x2={next.cx}
                  y2={next.cy}
                  stroke={`${trailStroke} ${lineOpacity})`}
                  strokeWidth={lineWidth}
                  strokeLinecap="round"
                />
                <circle
                  cx={prev.cx}
                  cy={prev.cy}
                  r={prevR}
                  fill={`${trailStroke} ${(progress * (isHilbertMode ? 0.52 : 0.32)).toFixed(2)})`}
                />
              </g>
            );
          })
        : null}

      {/* Geometry-native strike animation tailored to the active visualization method */}
      {entries.map((e, i) => (
        <ModeStrikeEffect
          key={`mode-strike-${mode ?? 'default'}-${strikeId}-${e.seqIndex}-${i}`}
          mode={mode}
          e={e}
          isPrimary={i === 0}
          darkCanvas={darkCanvas}
          strikeId={strikeId}
          durationSec={strikeDuration}
        />
      ))}

      {/* Drum hit accents on percussion strikes */}
      {drumHits &&
        drumHits.map((voice, i) => {
          const offset = DRUM_OFFSETS[i % DRUM_OFFSETS.length];
          return (
            <circle
              key={`drum-${strikeId}-${voice}-${i}`}
              cx={primaryEntry.cx + offset[0] * dotDist}
              cy={primaryEntry.cy + offset[1] * dotDist}
              r={dotRadius}
              fill={DRUM_COLORS[voice]}
              opacity={0.92}
            >
              <animate
                attributeName="r"
                values={`${dotRadius * 1.4};${dotRadius * 0.4}`}
                dur="0.28s"
                fill="freeze"
              />
              <animate attributeName="opacity" values="0.95;0" dur="0.28s" fill="freeze" />
            </circle>
          );
        })}
    </g>
  );
}
