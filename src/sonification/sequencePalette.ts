import type { SequenceType } from '../types';
import { residueHash } from '../lib/utils';

export interface SequencePalette {
  scaleIntervals: number[];
  scaleName: string;
  rootMidi: number;
  rootName: string;
  bpm: number;
  drumDensity: number;
  swingAmount: number;
}

const MAJOR_PENTATONIC = [0, 2, 4, 7, 9];
const MINOR_PENTATONIC = [0, 3, 5, 7, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];
const HIRAJOSHI = [0, 2, 3, 7, 8];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const CHARGED = new Set(['K', 'R', 'H', 'D', 'E']);
const HYDROPHOBIC = new Set(['A', 'V', 'L', 'I', 'M', 'F', 'W']);
const AROMATIC = new Set(['F', 'W', 'Y']);
const PRO_GLY = new Set(['P', 'G']);

const ROOT_OPTIONS: Array<{ midi: number; name: string }> = [
  { midi: 48, name: 'C' },
  { midi: 50, name: 'D' },
  { midi: 52, name: 'E' },
  { midi: 53, name: 'F' },
  { midi: 55, name: 'G' },
  { midi: 57, name: 'A' },
  { midi: 59, name: 'B' },
];

function shannonEntropy(sequence: string): number {
  const counts: Record<string, number> = {};
  for (const ch of sequence) {
    const u = ch.toUpperCase();
    counts[u] = (counts[u] ?? 0) + 1;
  }
  const len = sequence.length;
  if (len === 0) return 0;
  let entropy = 0;
  for (const key in counts) {
    const p = counts[key] / len;
    if (p > 0) entropy -= p * Math.log2(p);
  }
  return entropy;
}

function deriveProteinPalette(sequence: string): SequencePalette {
  const upper = sequence.toUpperCase();
  let charged = 0;
  let hydrophobic = 0;
  let aromatic = 0;
  let proGly = 0;

  for (const ch of upper) {
    if (CHARGED.has(ch)) charged += 1;
    if (HYDROPHOBIC.has(ch)) hydrophobic += 1;
    if (AROMATIC.has(ch)) aromatic += 1;
    if (PRO_GLY.has(ch)) proGly += 1;
  }

  const len = upper.length || 1;
  const chargedRatio = charged / len;
  const hydrophobicRatio = hydrophobic / len;
  const aromaticRatio = aromatic / len;
  const proGlyRatio = proGly / len;

  let scaleIntervals: number[];
  let scaleName: string;

  if (proGlyRatio > 0.22) {
    scaleIntervals = HIRAJOSHI;
    scaleName = 'Hirajoshi';
  } else if (aromaticRatio > 0.11) {
    scaleIntervals = LYDIAN;
    scaleName = 'Lydian';
  } else if (chargedRatio > hydrophobicRatio * 1.25) {
    scaleIntervals = MAJOR_PENTATONIC;
    scaleName = 'Major Pentatonic';
  } else if (hydrophobicRatio > chargedRatio * 1.35) {
    scaleIntervals = MINOR_PENTATONIC;
    scaleName = 'Minor Pentatonic';
  } else if (chargedRatio > 0.22) {
    scaleIntervals = MIXOLYDIAN;
    scaleName = 'Mixolydian';
  } else {
    scaleIntervals = DORIAN;
    scaleName = 'Dorian';
  }

  const first10 = upper.slice(0, 10);
  const root = ROOT_OPTIONS[residueHash(0, first10, 'palette') % ROOT_OPTIONS.length];

  const entropy = shannonEntropy(upper);
  const drumDensity = Math.min(1, entropy / 4.3);
  const swingAmount = Math.max(0, Math.min(0.28, 0.26 * (1 - proGlyRatio * 4.2)));
  // Organic downtempo-to-lively BPM (84..112) driven by sequence composition
  const bpm = Math.round(84 + Math.min(1, entropy / 4.2) * 18 + chargedRatio * 14);

  return {
    scaleIntervals,
    scaleName,
    rootMidi: root.midi,
    rootName: root.name,
    bpm,
    drumDensity,
    swingAmount,
  };
}

function deriveDnaPalette(sequence: string): SequencePalette {
  const upper = sequence.toUpperCase();
  let gc = 0;
  let at = 0;

  for (const ch of upper) {
    if (ch === 'G' || ch === 'C') gc += 1;
    if (ch === 'A' || ch === 'T' || ch === 'U') at += 1;
  }

  const len = upper.length || 1;
  const gcContent = gc / len;

  let scaleIntervals: number[];
  let scaleName: string;
  if (gcContent < 0.42) {
    scaleIntervals = MAJOR_PENTATONIC;
    scaleName = 'Major Pentatonic';
  } else if (gcContent < 0.52) {
    scaleIntervals = LYDIAN;
    scaleName = 'Lydian';
  } else if (gcContent <= 0.6) {
    scaleIntervals = MAJOR;
    scaleName = 'Ionian';
  } else {
    scaleIntervals = MINOR;
    scaleName = 'Aeolian';
  }

  const first10 = upper.slice(0, 10);
  const root = ROOT_OPTIONS[residueHash(0, first10, 'palette') % ROOT_OPTIONS.length];

  const dinucs = new Set<string>();
  for (let i = 0; i < upper.length - 1; i += 1) {
    dinucs.add(upper[i] + upper[i + 1]);
  }
  const drumDensity = Math.min(1, dinucs.size / 16);
  const atRatio = at / len;
  const swingAmount = Math.min(0.26, atRatio * 0.36);
  const bpm = Math.round(86 + gcContent * 24);

  return {
    scaleIntervals,
    scaleName,
    rootMidi: root.midi,
    rootName: root.name,
    bpm,
    drumDensity,
    swingAmount,
  };
}

export function deriveSequencePalette(sequence: string, seqType: SequenceType): SequencePalette {
  return seqType === 'dna' ? deriveDnaPalette(sequence) : deriveProteinPalette(sequence);
}

/**
 * Build a warm 3-note chord (in Hz) on a scale degree for ambient pad & bass harmony.
 */
export function getScaleChordFrequencies(palette: SequencePalette, degreeIndex: number): {
  bassHz: number;
  padHz: number[];
} {
  const { scaleIntervals, rootMidi } = palette;
  const n = scaleIntervals.length;
  const deg = ((degreeIndex % n) + n) % n;

  const midiAt = (offsetDeg: number, octaveShift = 0): number => {
    const totalDeg = deg + offsetDeg;
    const oct = Math.floor(totalDeg / n) + octaveShift;
    const idx = ((totalDeg % n) + n) % n;
    return rootMidi + oct * 12 + scaleIntervals[idx];
  };

  const toHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

  const bassMidi = midiAt(0, -1); // Warm sub/bass register (C2..B2)
  const chordMidis = [midiAt(0, 0), midiAt(2, 0), midiAt(4, 0), midiAt(1, 1)];

  return {
    bassHz: toHz(bassMidi),
    padHz: chordMidis.map(toHz),
  };
}
