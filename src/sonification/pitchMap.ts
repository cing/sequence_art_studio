import type { SequenceType } from '../types';
import type { SequencePalette } from './sequencePalette';

// MIDI note -> Hz
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// DNA: purine/pyrimidine split in clear mid-high register (C4-B4)
const DNA_MIDI: Record<string, number> = {
  A: 60, // C4 - purine
  G: 64, // E4 - purine
  T: 67, // G4 - pyrimidine
  U: 67, // G4 - pyrimidine (RNA)
  C: 71, // B4 - pyrimidine
};
const DNA_AMBIGUITY_MIDI = 62; // D4

// Protein: physicochemical grouping -> clear audible melodic register (C4-G5, 261-784 Hz)
// Sits cleanly above the bass & pad chords so every residue strikes distinctly on all speakers.
const PROTEIN_MIDI: Record<string, number> = {
  // Hydrophobic (warm mid register, C4-E4: 60-64)
  A: 60, V: 61, L: 62, I: 63, M: 64, F: 60, W: 62,
  // Polar uncharged (mid-upper register, F4-A4: 65-69)
  S: 65, T: 66, N: 67, Q: 68, Y: 69, C: 65,
  // Positive charge (bright upper register, C5-E5: 72-76)
  K: 72, R: 74, H: 76,
  // Negative charge (shimmer register, F5-G5: 77-79)
  D: 77, E: 79,
  // Structural (expressive accent, B4: 71)
  G: 71, P: 71,
};

const STRUCTURAL_RESIDUES = new Set(['G', 'P']);

// Hydrophobicity scale (Kyte-Doolittle, normalized 0-1 for velocity)
const HYDROPHOBICITY: Record<string, number> = {
  I: 1.0, V: 0.93, L: 0.84, F: 0.64, C: 0.56, M: 0.43, A: 0.40,
  G: 0.18, T: 0.16, S: 0.13, W: 0.12, Y: 0.07, P: 0.05, H: 0.0,
  D: 0.0, E: 0.0, N: 0.0, Q: 0.0, K: 0.0, R: 0.0,
};

export function quantizeToScale(midi: number, scaleIntervals: number[], rootMidi: number): number {
  let best = midi;
  let bestDist = Infinity;
  // Check scale degrees across octaves around the note (always keeping melody in clear register >= 58)
  for (let octave = 0; octave <= 3; octave += 1) {
    for (const interval of scaleIntervals) {
      const candidate = rootMidi + octave * 12 + interval;
      if (candidate < 58) continue;
      const dist = Math.abs(midi - candidate);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
  }
  return best;
}

// Standard genetic code: codon -> amino acid single letter
const CODON_TABLE: Record<string, string> = {
  TTT: 'F', TTC: 'F', TTA: 'L', TTG: 'L', CTT: 'L', CTC: 'L', CTA: 'L', CTG: 'L',
  ATT: 'I', ATC: 'I', ATA: 'I', ATG: 'M', GTT: 'V', GTC: 'V', GTA: 'V', GTG: 'V',
  TCT: 'S', TCC: 'S', TCA: 'S', TCG: 'S', CCT: 'P', CCC: 'P', CCA: 'P', CCG: 'P',
  ACT: 'T', ACC: 'T', ACA: 'T', ACG: 'T', GCT: 'A', GCC: 'A', GCA: 'A', GCG: 'A',
  TAT: 'Y', TAC: 'Y', TAA: '*', TAG: '*', CAT: 'H', CAC: 'H', CAA: 'Q', CAG: 'Q',
  AAT: 'N', AAC: 'N', AAA: 'K', AAG: 'K', GAT: 'D', GAC: 'D', GAA: 'E', GAG: 'E',
  TGT: 'C', TGC: 'C', TGA: '*', TGG: 'W', CGT: 'R', CGC: 'R', CGA: 'R', CGG: 'R',
  AGT: 'S', AGC: 'S', AGA: 'R', AGG: 'R', GGT: 'G', GGC: 'G', GGA: 'G', GGG: 'G',
};

function normalizeCodon(c: string): string {
  return c.replace(/U/g, 'T');
}

/** Translate a codon (3 bases) to an amino acid and return its MIDI note. */
export function codonToMidi(codon: string): number {
  const aa = CODON_TABLE[normalizeCodon(codon.toUpperCase())];
  if (!aa || aa === '*') return PROTEIN_MIDI.G ?? 71;
  return PROTEIN_MIDI[aa] ?? 67;
}

export function getFrequency(
  residue: string,
  seqType: SequenceType,
  palette?: SequencePalette,
  codon?: string,
): number {
  let midi: number;

  if (seqType === 'dna' && codon) {
    midi = codonToMidi(codon);
  } else if (seqType === 'dna') {
    midi = DNA_MIDI[residue.toUpperCase()] ?? DNA_AMBIGUITY_MIDI;
  } else {
    midi = PROTEIN_MIDI[residue.toUpperCase()] ?? 67;
  }

  if (palette) {
    midi = quantizeToScale(midi, palette.scaleIntervals, palette.rootMidi);
  }

  return midiToHz(midi);
}

export function getVelocity(
  residue: string,
  seqType: SequenceType,
  sequence: string,
  position: number,
): number {
  if (seqType === 'dna') {
    const start = Math.max(0, position - 5);
    const end = Math.min(sequence.length, position + 6);
    let gc = 0;
    let total = 0;
    for (let i = start; i < end; i += 1) {
      const ch = sequence[i].toUpperCase();
      if (ch === 'G' || ch === 'C') gc += 1;
      total += 1;
    }
    const ratio = total > 0 ? gc / total : 0.5;
    return 0.66 + ratio * 0.32;
  }
  const h = HYDROPHOBICITY[residue.toUpperCase()] ?? 0.25;
  return 0.64 + h * 0.34;
}

export function getNoteDuration(residue: string, seqType: SequenceType): number {
  if (seqType === 'protein' && STRUCTURAL_RESIDUES.has(residue.toUpperCase())) {
    return 0.14;
  }
  return 0.26;
}
