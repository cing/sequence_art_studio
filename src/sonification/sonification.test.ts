import { describe, expect, it } from 'vitest';
import { AMINO_ACIDS_20 } from '../lib/aa-map';
import { createDefaultArtSettings } from '../lib/defaults';
import {
  JUKEBOX_SCENES,
  applyJukeboxScene,
  buildDrumPattern,
  deriveSequencePalette,
  euclideanRhythm,
  getScaleChordFrequencies,
  pickNextIndex,
  shouldPlayMelodyStep,
} from './index';
import { codonToMidi, getFrequency, quantizeToScale } from './pitchMap';

describe('sonification & jukebox engine', () => {
  it('derives deterministic musical palettes with valid BPM and scales for protein and DNA', () => {
    const gfp = 'MSKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLVTTFSYGVQCFSRYPDHMKQHDFFKSAMPEGYVQERTIFF';
    const dna = 'ATGGAGGAGCCGCAGTCAGATCCTAGCGTCGAGCCCCCTCTGAGTCAGGAAACATTTTCAGACCTATGGAAACTACTTCCTGAAAACAACGTTCTGTC';

    const p1 = deriveSequencePalette(gfp, 'protein');
    const p2 = deriveSequencePalette(gfp, 'protein');
    const d1 = deriveSequencePalette(dna, 'dna');

    expect(p1).toEqual(p2);
    expect(p1.bpm).toBeGreaterThanOrEqual(80);
    expect(p1.bpm).toBeLessThanOrEqual(130);
    expect(p1.scaleName.length).toBeGreaterThan(0);
    expect(p1.rootName).toMatch(/^[A-G]$/);
    expect(d1.scaleIntervals.length).toBeGreaterThanOrEqual(5);

    const chord = getScaleChordFrequencies(p1, 0);
    expect(chord.bassHz).toBeGreaterThan(40);
    expect(chord.padHz.length).toBe(4);
  });

  it('quantizes pitches and translates DNA codons cleanly', () => {
    const scale = [0, 2, 4, 7, 9];
    const q = quantizeToScale(61, scale, 48);
    expect(scale).toContain(((q - 48) % 12 + 12) % 12);

    const atgMidi = codonToMidi('ATG');
    expect(atgMidi).toBeGreaterThanOrEqual(48);

    const palette = deriveSequencePalette('ACDEFGHIKLMNPQRSTVWY', 'protein');
    const hz = getFrequency('K', 'protein', palette);
    expect(hz).toBeGreaterThan(100);
    expect(hz).toBeLessThan(2000);
  });

  it('builds balanced Euclidean drum rhythms', () => {
    const r = euclideanRhythm(4, 16);
    expect(r.filter(Boolean).length).toBe(4);

    const palette = deriveSequencePalette('MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPT', 'protein');
    const pattern = buildDrumPattern('MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPT', 'protein', palette);
    expect(pattern.steps.length).toBe(16);
    expect(pattern.steps.some((step) => step !== null && step.length > 0)).toBe(true);
  });

  it('applies jukebox scenes without leaving borders or labels cluttering TV mode', () => {
    const base = createDefaultArtSettings();
    const scene = JUKEBOX_SCENES[0];
    const applied = applyJukeboxScene(base, scene, 'protein');

    expect(applied.mode).toBe(scene.mode);
    expect(applied.shader).toBe(scene.shader);
    expect(applied.showArtBorder).toBe(false);
    expect(applied.glyphLabels.enabled).toBe(false);
  });

  it('cycles track indices deterministically and avoids immediate shuffle repeats', () => {
    expect(pickNextIndex(0, 10, false, 1)).toBe(1);
    expect(pickNextIndex(9, 10, false, 2)).toBe(0);
    for (let step = 0; step < 20; step += 1) {
      const next = pickNextIndex(3, 12, true, step);
      expect(next).not.toBe(3);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(12);
    }
  });

  it('keeps all 20 canonical amino acids in a clear audible melodic register (>= 230 Hz)', () => {
    const palette = deriveSequencePalette('ACDEFGHIKLMNPQRSTVWY', 'protein');
    for (const aa of AMINO_ACIDS_20) {
      const hz = getFrequency(aa, 'protein', palette);
      expect(hz, `Low frequency for ${aa}`).toBeGreaterThanOrEqual(230);
      expect(hz).toBeLessThanOrEqual(1400);
    }
  });

  it('paces melody strikes cleanly per mood for 1-to-1 visual-audio synchronization', () => {
    const countStrikes = (mood: 'minimal' | 'ambient' | 'downtempo' | 'pulse') =>
      Array.from({ length: 16 }, (_, s) => shouldPlayMelodyStep(mood, s)).filter(Boolean).length;

    expect(countStrikes('minimal')).toBe(4); // 1 crisp pluck per beat
    expect(countStrikes('ambient')).toBe(3);
    expect(countStrikes('downtempo')).toBe(8);
    expect(countStrikes('pulse')).toBe(10);
  });
});
