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
  codonEntries?: PlaybackEntry[] | null;
  recentTrail?: PlaybackEntry[];
  strikeId?: number;
  strikeDuration?: number;
  drumHits?: DrumVoice[];
  darkCanvas?: boolean;
}

function StrikeRipple({
  e,
  isPrimary,
  darkCanvas,
  strikeId,
  durationSec,
}: {
  e: PlaybackEntry;
  isPrimary: boolean;
  darkCanvas: boolean;
  strikeId: number;
  durationSec: number;
}) {
  const r = Math.max(8, e.size * 0.56);
  const strokeColor = darkCanvas ? '#fffaf2' : '#c23b26';
  const fillRgb = darkCanvas ? '255, 250, 242' : '194, 59, 38';
  const dur = `${Math.max(0.28, durationSec).toFixed(2)}s`;

  return (
    <g key={`strike-${strikeId}-${e.seqIndex}`}>
      {/* One-shot expanding shockwave burst triggered at exact note strike */}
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

      {/* Luminous strike flash filling the active tile/cell */}
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r * 1.05}
        fill={`rgba(${fillRgb}, ${isPrimary ? 0.34 : 0.18})`}
      >
        <animate attributeName="opacity" from="1" to="0.22" dur={dur} fill="freeze" />
      </circle>

      {/* Steady focus reticle resting cleanly on the currently ringing residue */}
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

export function SonificationHighlight({
  entry,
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

  return (
    <g pointerEvents="none" className="sonify-highlight" data-export-ignore="true">
      {/* Subtle fading comet trail connecting the last few struck residues */}
      {recentTrail.length > 1
        ? recentTrail.slice(0, -1).map((prev, idx) => {
            const next = recentTrail[idx + 1];
            const progress = (idx + 1) / recentTrail.length;
            const opacity = (progress * 0.42).toFixed(2);
            const prevR = Math.max(4, prev.size * 0.24 * progress);
            return (
              <g key={`trail-${prev.seqIndex}-${idx}`}>
                <line
                  x1={prev.cx}
                  y1={prev.cy}
                  x2={next.cx}
                  y2={next.cy}
                  stroke={`${trailStroke} ${opacity})`}
                  strokeWidth={Math.max(1.2, r * 0.09 * progress)}
                  strokeLinecap="round"
                />
                <circle
                  cx={prev.cx}
                  cy={prev.cy}
                  r={prevR}
                  fill={`${trailStroke} ${(progress * 0.35).toFixed(2)})`}
                />
              </g>
            );
          })
        : null}

      {/* Strike-locked expanding ripple + focus ring */}
      {entries.map((e, i) => (
        <StrikeRipple
          key={`ring-${strikeId}-${e.seqIndex}-${i}`}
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
