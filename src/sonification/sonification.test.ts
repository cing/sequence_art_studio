import { describe, expect, it } from 'vitest';
import { AMINO_ACIDS_20 } from '../lib/aa-map';
import { createDefaultArtSettings } from '../lib/defaults';
import { HUMAN_PROTEOME_CATALOG, proteomeEntryToRecord } from '../lib/human-proteome-catalog';
import { SHOWCASE_SPECIMENS, specimenToSequenceRecord } from '../lib/showcase-sequences';
import { validateSequenceForType } from '../lib/sequence-type';
import {
  JUKEBOX_SCENES,
  MAX_BPM_SLEW_PER_STEP,
  MOOD_TEMPO_LADDER,
  MOOD_TRANSITION_GRAPH,
  applyJukeboxScene,
  buildDrumPattern,
  computeBridgeMix,
  computeBridgeSteps,
  deriveSequencePalette,
  euclideanRhythm,
  generateRemixScene,
  getEffectiveMoodBpm,
  getScaleChordFrequencies,
  getTrackBaseBpm,
  interpolateBpmStep,
  orderTracksByTempoWave,
  pickNextIndex,
  pickNextMood,
  pickNextMoodInWave,
  pickNextTrackByTempo,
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

  it('paces melody strikes cleanly across all 12 musical styles for 1-to-1 visual-audio synchronization', () => {
    const countStrikes = (mood: (typeof MOOD_TEMPO_LADDER)[number]) =>
      Array.from({ length: 16 }, (_, s) => shouldPlayMelodyStep(mood, s)).filter(Boolean).length;

    expect(countStrikes('ambient')).toBe(3);
    expect(countStrikes('minimal')).toBe(4);
    expect(countStrikes('dub_chill')).toBe(5);
    expect(countStrikes('lofi_jazz')).toBe(6);
    expect(countStrikes('kalimba_zen')).toBe(6);
    expect(countStrikes('deep_house')).toBe(6);
    expect(countStrikes('marimba_polyrhythm')).toBe(6);
    expect(countStrikes('crystalline_harp')).toBe(6);
    expect(countStrikes('downtempo')).toBe(8);
    expect(countStrikes('cosmic_arp')).toBe(8);
    expect(countStrikes('synthwave')).toBe(8);
    expect(countStrikes('pulse')).toBe(10);
  });

  it('walks the 12-style sonic-affinity mood graph semi-randomly with <= 12 BPM per edge', () => {
    // Structural guardrails against jarring transitions
    expect(MOOD_TRANSITION_GRAPH.minimal).not.toContain('synthwave');
    expect(MOOD_TRANSITION_GRAPH.minimal).not.toContain('pulse');
    expect(MOOD_TRANSITION_GRAPH.ambient).not.toContain('synthwave');
    expect(MOOD_TRANSITION_GRAPH.ambient).not.toContain('pulse');
    expect(MOOD_TRANSITION_GRAPH.crystalline_harp).not.toContain('synthwave');
    expect(MOOD_TRANSITION_GRAPH.crystalline_harp).not.toContain('pulse');
    expect(MOOD_TRANSITION_GRAPH.synthwave).toEqual(['cosmic_arp', 'deep_house', 'pulse']);

    // Tempo ladder has all 12 styles strictly ordered from ambient -> pulse
    expect(MOOD_TEMPO_LADDER.length).toBe(12);
    for (let i = 1; i < MOOD_TEMPO_LADDER.length; i += 1) {
      expect(getEffectiveMoodBpm(100, MOOD_TEMPO_LADDER[i])).toBeGreaterThan(
        getEffectiveMoodBpm(100, MOOD_TEMPO_LADDER[i - 1]),
      );
    }

    // Every single allowed edge in the 12-style graph stays within <= 12 BPM at 100 base BPM
    for (const fromMood of MOOD_TEMPO_LADDER) {
      for (const toMood of MOOD_TRANSITION_GRAPH[fromMood]) {
        const delta = Math.abs(getEffectiveMoodBpm(100, toMood) - getEffectiveMoodBpm(100, fromMood));
        expect(delta, `${fromMood} -> ${toMood} delta`).toBeLessThanOrEqual(12.1);
      }
    }

    // Semi-random walk (both normal & shuffle) stays strictly inside compatible neighbors & visits all 12 styles
    for (const shuffleMode of [false, true]) {
      let cur: (typeof MOOD_TEMPO_LADDER)[number] = 'downtempo';
      let dir: 1 | -1 = 1;
      const recent: Array<(typeof MOOD_TEMPO_LADDER)[number]> = [];
      const visited = new Set<(typeof MOOD_TEMPO_LADDER)[number]>([cur]);

      for (let step = 1; step <= 140; step += 1) {
        const res = pickNextMoodInWave(cur, dir, shuffleMode, step * 13, recent);
        expect(MOOD_TRANSITION_GRAPH[cur]).toContain(res.mood);
        expect(res.mood).not.toBe(cur);
        const bpmDelta = Math.abs(getEffectiveMoodBpm(100, res.mood) - getEffectiveMoodBpm(100, cur));
        expect(bpmDelta).toBeLessThanOrEqual(12.1);

        recent.push(cur);
        if (recent.length > 6) recent.shift();
        visited.add(res.mood);
        cur = res.mood;
        dir = res.direction;
      }

      expect(visited.size).toBe(12);
    }

    expect(MOOD_TRANSITION_GRAPH.downtempo).toContain(pickNextMood('downtempo', false, 1));
  });

  it('orders playlists into a smooth rising/falling BPM wave and keeps shuffle transitions tempo-matched', () => {
    const combined = [
      ...SHOWCASE_SPECIMENS.map(specimenToSequenceRecord),
      ...HUMAN_PROTEOME_CATALOG.map(proteomeEntryToRecord),
    ];
    const waved = orderTracksByTempoWave(combined, SHOWCASE_SPECIMENS[0].accession);
    expect(waved.length).toBe(combined.length);
    expect(waved[0].accession).toBe(SHOWCASE_SPECIMENS[0].accession);

    // Every consecutive pair in the cyclic wave (including wrap-around!) stays gentle (<= 8 BPM even across outliers, <= 2 BPM for >= 95% of transitions)
    const deltas: number[] = [];
    for (let i = 0; i < waved.length; i += 1) {
      const a = getTrackBaseBpm(waved[i]);
      const b = getTrackBaseBpm(waved[(i + 1) % waved.length]);
      const delta = Math.abs(b - a);
      expect(delta).toBeLessThanOrEqual(8);
      deltas.push(delta);
    }
    const gentleCount = deltas.filter((d) => d <= 2).length;
    expect(gentleCount / deltas.length).toBeGreaterThanOrEqual(0.95);

    // Shuffle track picking stays within a gentle <= 6 BPM window while visiting varied tracks
    let idx = 0;
    let dir: 1 | -1 = 1;
    const recent: number[] = [];
    const seen = new Set<number>([0]);
    for (let step = 1; step <= 30; step += 1) {
      const prevBpm = getTrackBaseBpm(waved[idx]);
      const picked = pickNextTrackByTempo(waved, idx, true, step, dir, recent);
      const nextBpm = getTrackBaseBpm(waved[picked.index]);
      expect(Math.abs(nextBpm - prevBpm)).toBeLessThanOrEqual(6);
      expect(picked.index).not.toBe(idx);
      recent.push(idx);
      if (recent.length > 18) recent.shift();
      seen.add(picked.index);
      idx = picked.index;
      dir = picked.direction;
    }
    expect(seen.size).toBeGreaterThanOrEqual(15);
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

  it('explores all 10 visualization modes across consecutive +1 seeds without getting trapped', () => {
    const base = createDefaultArtSettings();
    const seenModesNoBag = new Set<string>();
    const seenSchemesNoBag = new Set<string>();
    let prevMode: typeof base.mode | null = null;

    // 1. Consecutive +1 seeds (matching App.tsx remixCounterRef += 1) must NOT cluster into 2 modes
    for (let seed = 1001; seed <= 1040; seed += 1) {
      const remix = generateRemixScene(prevMode, 'protein', seed);
      expect(remix.mode).not.toBe(prevMode);
      seenModesNoBag.add(remix.mode);
      seenSchemesNoBag.add(remix.proteinSchemeId);

      const applied = applyJukeboxScene(base, remix, 'protein');
      expect(applied.mode).toBe(remix.mode);
      expect(applied.fullBleed).toBe(true);
      expect(applied.showArtBorder).toBe(false);
      prevMode = remix.mode;
    }

    expect(seenModesNoBag.size).toBeGreaterThanOrEqual(8);
    expect(seenSchemesNoBag.size).toBeGreaterThanOrEqual(5);

    // 2. Shuffle-bag rotation guarantees all 10 modes appear in every 10-step round with zero immediate repeats
    let bag: Array<typeof base.mode> = [];
    let recentSchemes: string[] = [];
    let curMode: typeof base.mode | null = null;
    for (let round = 0; round < 3; round += 1) {
      const roundModes = new Set<string>();
      for (let step = 0; step < 10; step += 1) {
        const seed = 5000 + round * 10 + step;
        const remix = generateRemixScene(curMode, 'protein', seed, bag, recentSchemes);
        expect(remix.mode).not.toBe(curMode);
        roundModes.add(remix.mode);
        bag = bag.length >= 10 ? [remix.mode] : [...bag, remix.mode];
        recentSchemes = [...recentSchemes.slice(-4), remix.proteinSchemeId];
        curMode = remix.mode;
      }
      expect(roundModes.size).toBe(10);
    }
  });

  it('gradually lowers and raises BPM across bars without abrupt jumps and shapes DJ bridge curves', () => {
    // Gradual ritardando: lowering from 112 BPM -> 84 BPM glides smoothly (~<= 0.32 BPM per 16th step)
    const highBpm = 112;
    const lowBpm = 84;
    let bpm = highBpm;
    for (let step = 0; step < 16; step += 1) {
      const next = interpolateBpmStep(bpm, lowBpm);
      expect(next).toBeLessThanOrEqual(bpm);
      expect(bpm - next).toBeLessThanOrEqual(MAX_BPM_SLEW_PER_STEP + 1e-6);
      bpm = next;
    }
    // After 1 bar (16 steps), tempo has eased down ~5 BPM rather than slamming straight to 84
    expect(bpm).toBeGreaterThan(lowBpm + 18);
    expect(bpm).toBeLessThan(highBpm - 3);

    // Continuing across ~6 bars settles cleanly onto the exact target BPM
    for (let step = 0; step < 110; step += 1) {
      bpm = interpolateBpmStep(bpm, lowBpm);
    }
    expect(bpm).toBe(lowBpm);

    // Accelerando from Ambient (72) -> Synthwave (108) also respects slew limit & extends bridge to 2 bars
    const startBpm = getEffectiveMoodBpm(100, 'ambient');
    const targetBpm = getEffectiveMoodBpm(100, 'synthwave');
    expect(targetBpm).toBeGreaterThan(startBpm + 25);
    expect(computeBridgeSteps(96, 102)).toBe(16);
    expect(computeBridgeSteps(startBpm, targetBpm)).toBe(32);
    expect(interpolateBpmStep(72, 108)).toBeCloseTo(72 + MAX_BPM_SLEW_PER_STEP, 3);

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
