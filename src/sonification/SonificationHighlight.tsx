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
  drumHits?: DrumVoice[];
  darkCanvas?: boolean;
}

function HighlightRing({
  e,
  isPrimary,
  darkCanvas,
}: {
  e: PlaybackEntry;
  isPrimary: boolean;
  darkCanvas: boolean;
}) {
  const r = Math.max(8, e.size * 0.62);
  const glowColor = darkCanvas ? 'rgba(255,255,255,' : 'rgba(200,66,43,';
  const strokeColor = darkCanvas ? 'rgba(255,255,255,0.92)' : 'rgba(200,66,43,0.92)';
  const glowOpacity = isPrimary ? 0.22 : 0.12;
  const strokeOpacity = isPrimary ? '0.95;0.55;0.95' : '0.6;0.35;0.6';

  return (
    <>
      <circle cx={e.cx} cy={e.cy} r={r * 1.7} fill={`${glowColor}${glowOpacity})`}>
        <animate attributeName="r" values={`${r * 1.45};${r * 1.95};${r * 1.45}`} dur="0.45s" repeatCount="indefinite" />
      </circle>
      <circle
        cx={e.cx}
        cy={e.cy}
        r={r}
        fill="none"
        stroke={strokeColor}
        strokeWidth={Math.max(1.8, r * 0.14)}
      >
        <animate attributeName="r" values={`${r * 0.9};${r * 1.12};${r * 0.9}`} dur="0.45s" repeatCount="indefinite" />
        <animate attributeName="stroke-opacity" values={strokeOpacity} dur="0.45s" repeatCount="indefinite" />
      </circle>
    </>
  );
}

export function SonificationHighlight({ entry, codonEntries, drumHits, darkCanvas = true }: Props) {
  if (!entry) return null;

  const entries = codonEntries ?? [entry];
  const primaryEntry = entries[0];
  const r = Math.max(8, primaryEntry.size * 0.62);
  const dotRadius = Math.max(2.4, r * 0.16);
  const dotDist = r * 0.45;

  return (
    <g pointerEvents="none" className="sonify-highlight" data-export-ignore="true">
      {entries.map((e, i) => (
        <HighlightRing key={`ring-${e.seqIndex}-${i}`} e={e} isPrimary={i === 0} darkCanvas={darkCanvas} />
      ))}
      {drumHits &&
        drumHits.map((voice, i) => {
          const offset = DRUM_OFFSETS[i % DRUM_OFFSETS.length];
          return (
            <circle
              key={`${voice}-${i}`}
              cx={primaryEntry.cx + offset[0] * dotDist}
              cy={primaryEntry.cy + offset[1] * dotDist}
              r={dotRadius}
              fill={DRUM_COLORS[voice]}
              opacity={0.92}
            >
              <animate
                attributeName="r"
                values={`${dotRadius * 1.35};${dotRadius * 0.6};${dotRadius}`}
                dur="0.32s"
                fill="freeze"
              />
            </circle>
          );
        })}
    </g>
  );
}
