import { describe, expect, it } from 'vitest';
import { AMINO_ACIDS_20 } from '../lib/aa-map';
import { createDefaultArtSettings } from '../lib/defaults';
import { HUMAN_PROTEOME_CATALOG, proteomeEntryToRecord } from '../lib/human-proteome-catalog';
import { validateSequenceForType } from '../lib/sequence-type';
import {
  JUKEBOX_SCENES,
  applyJukeboxScene,
  buildDrumPattern,
  computeBridgeMix,
  deriveSequencePalette,
  euclideanRhythm,
  generateRemixScene,
  getEffectiveMoodBpm,
  getScaleChordFrequencies,
  interpolateBpmStep,
  pickNextIndex,
  pickNextMood,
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

  it('paces melody strikes cleanly across all 8 musical styles for 1-to-1 visual-audio synchronization', () => {
    const countStrikes = (
      mood:
        | 'minimal'
        | 'ambient'
        | 'downtempo'
        | 'lofi_jazz'
        | 'synthwave'
        | 'marimba_polyrhythm'
        | 'crystalline_harp'
        | 'pulse',
    ) => Array.from({ length: 16 }, (_, s) => shouldPlayMelodyStep(mood, s)).filter(Boolean).length;

    expect(countStrikes('minimal')).toBe(4);
    expect(countStrikes('ambient')).toBe(3);
    expect(countStrikes('lofi_jazz')).toBe(6);
    expect(countStrikes('marimba_polyrhythm')).toBe(6);
    expect(countStrikes('crystalline_harp')).toBe(6);
    expect(countStrikes('downtempo')).toBe(8);
    expect(countStrikes('synthwave')).toBe(8);
    expect(countStrikes('pulse')).toBe(10);
  });

  it('cycles all 8 music moods sequentially and avoids immediate repeats when shuffled', () => {
    expect(pickNextMood('downtempo', false, 1)).toBe('lofi_jazz');
    expect(pickNextMood('lofi_jazz', false, 2)).toBe('ambient');
    expect(pickNextMood('ambient', false, 3)).toBe('synthwave');
    expect(pickNextMood('synthwave', false, 4)).toBe('marimba_polyrhythm');
    expect(pickNextMood('marimba_polyrhythm', false, 5)).toBe('crystalline_harp');
    expect(pickNextMood('crystalline_harp', false, 6)).toBe('pulse');
    expect(pickNextMood('pulse', false, 7)).toBe('minimal');
    expect(pickNextMood('minimal', false, 8)).toBe('downtempo');

    for (let step = 0; step < 12; step += 1) {
      expect(pickNextMood('downtempo', true, step)).not.toBe('downtempo');
    }
  });

  it('ships a large verified precomputed human proteome catalog with valid protein sequences', () => {
    expect(HUMAN_PROTEOME_CATALOG.length).toBeGreaterThanOrEqual(80);
    const accessions = new Set<string>();
    for (const entry of HUMAN_PROTEOME_CATALOG) {
      expect(accessions.has(entry.accession)).toBe(false);
      accessions.add(entry.accession);
      const record = proteomeEntryToRecord(entry);
      expect(record.organism).toBe('Homo sapiens');
      expect(validateSequenceForType(record.sequence, 'protein').valid).toBe(true);
    }
  });

  it('generates varied cohesive remix scenes without repeating the immediate previous mode', () => {
    const base = createDefaultArtSettings();
    const seenModes = new Set<string>();
    const seenSchemes = new Set<string>();
    let prevMode: typeof base.mode | null = null;

    for (let i = 1; i <= 40; i += 1) {
      const remix = generateRemixScene(prevMode, 'protein', i * 37);
      expect(remix.mode).not.toBe(prevMode);
      seenModes.add(remix.mode);
      seenSchemes.add(remix.proteinSchemeId);

      const applied = applyJukeboxScene(base, remix, 'protein');
      expect(applied.mode).toBe(remix.mode);
      expect(applied.fullBleed).toBe(true);
      expect(applied.showArtBorder).toBe(false);
      prevMode = remix.mode;
    }

    expect(seenModes.size).toBeGreaterThanOrEqual(7);
    expect(seenSchemes.size).toBeGreaterThanOrEqual(5);
  });

  it('smoothly glides BPM and shapes DJ breakdown/build curves across a 16-step transition bridge', () => {
    const startBpm = getEffectiveMoodBpm(100, 'ambient');
    const targetBpm = getEffectiveMoodBpm(100, 'synthwave');
    expect(targetBpm).toBeGreaterThan(startBpm + 25);

    let bpm = startBpm;
    for (let step = 0; step < 16; step += 1) {
      const next = interpolateBpmStep(bpm, targetBpm, 0.16);
      expect(next).toBeGreaterThanOrEqual(bpm);
      expect(next).toBeLessThanOrEqual(targetBpm);
      bpm = next;
    }
    expect(bpm).toBeGreaterThan(startBpm + (targetBpm - startBpm) * 0.85);

    const earlyBridge = computeBridgeMix(14, 16);
    const lateBridge = computeBridgeMix(3, 16);
    const postBridge = computeBridgeMix(0, 16);

    expect(earlyBridge.inBridge).toBe(true);
    expect(earlyBridge.useIncomingStyle).toBe(false);
    expect(earlyBridge.allowBass).toBe(false);
    expect(earlyBridge.drumDuck).toBeLessThan(0.5);

    expect(lateBridge.inBridge).toBe(true);
    expect(lateBridge.useIncomingStyle).toBe(true);
    expect(lateBridge.drumDuck).toBeGreaterThan(earlyBridge.drumDuck);

    expect(postBridge.inBridge).toBe(false);
    expect(postBridge.drumDuck).toBe(1);
    expect(postBridge.allowBass).toBe(true);
  });
});
