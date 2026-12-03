import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SequenceType, SonificationMood } from '../types';
import type { PlaybackEntry } from './playbackMap';
import { SequenceAudioEngine, type SynthTimbre } from './audioEngine';
import { getFrequency, getNoteDuration, getVelocity } from './pitchMap';
import {
  deriveSequencePalette,
  getScaleChordFrequencies,
  type SequencePalette,
} from './sequencePalette';
import { buildDrumPattern, type DrumPattern, type DrumVoice } from './drumPatterns';

const LOOKAHEAD = 0.16;

interface ScheduledVisual {
  entry: PlaybackEntry;
  codonEntries: PlaybackEntry[] | null;
  time: number;
  activeDrumHits: DrumVoice[];
  beatImpulse: number;
  melodyImpulse: number;
}

export interface UseSonificationOptions {
  mood?: SonificationMood;
  volume?: number;
  onEnergyPulse?: (beat: number, melody: number) => void;
}

const AROMATIC_RESIDUES = new Set(['F', 'W', 'Y']);
const CHARGED_RESIDUES = new Set(['K', 'R', 'H', 'D', 'E']);

function pickTimbre(residue: string, seqType: SequenceType, mood: SonificationMood): SynthTimbre {
  const ch = residue.toUpperCase();
  if (mood === 'ambient') return AROMATIC_RESIDUES.has(ch) ? 'glass' : 'rhodes';
  if (seqType === 'dna') {
    if (ch === 'G' || ch === 'C') return 'glass';
    return mood === 'pulse' ? 'pluck' : 'rhodes';
  }
  if (AROMATIC_RESIDUES.has(ch)) return 'glass';
  if (CHARGED_RESIDUES.has(ch)) return 'pluck';
  return 'rhodes';
}

export function useSonification(
  playbackMap: PlaybackEntry[] | null,
  sequenceType: SequenceType,
  sequence: string,
  options: UseSonificationOptions = {},
) {
  const { mood = 'downtempo', volume = 0.65, onEnergyPulse } = options;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentEntry, setCurrentEntry] = useState<PlaybackEntry | null>(null);
  const [codonEntries, setCodonEntries] = useState<PlaybackEntry[] | null>(null);
  const [activeDrumHits, setActiveDrumHits] = useState<DrumVoice[]>([]);

  const engineRef = useRef<SequenceAudioEngine | null>(null);
  const rafRef = useRef<number>(0);
  const audioIndexRef = useRef(0);
  const nextNoteTimeRef = useRef(0);
  const visualQueueRef = useRef<ScheduledVisual[]>([]);
  const activeVisualIndexRef = useRef(-1);
  const drumStepRef = useRef(0);
  const chordStepRef = useRef(0);

  // Keep latest playbackMap & callbacks in refs so switching visual modes does NOT interrupt audio!
  const playbackMapRef = useRef<PlaybackEntry[] | null>(playbackMap);
  playbackMapRef.current = playbackMap;
  const moodRef = useRef<SonificationMood>(mood);
  moodRef.current = mood;
  const onEnergyPulseRef = useRef(onEnergyPulse);
  onEnergyPulseRef.current = onEnergyPulse;

  const palette = useMemo<SequencePalette | null>(() => {
    if (!sequence) return null;
    return deriveSequencePalette(sequence, sequenceType);
  }, [sequence, sequenceType]);

  const drumPattern = useMemo<DrumPattern | null>(() => {
    if (!sequence || !palette) return null;
    return buildDrumPattern(sequence, sequenceType, palette);
  }, [sequence, sequenceType, palette]);

  // Reset playback cursor smoothly only when the actual sequence changes (not when art mode changes!)
  const prevSequenceRef = useRef<string>(sequence);
  useEffect(() => {
    if (prevSequenceRef.current && prevSequenceRef.current !== sequence) {
      audioIndexRef.current = 0;
      drumStepRef.current = 0;
      chordStepRef.current = 0;
      visualQueueRef.current = [];
      activeVisualIndexRef.current = -1;
      setCurrentEntry(null);
      setCodonEntries(null);
      setActiveDrumHits([]);
    }
    prevSequenceRef.current = sequence;
  }, [sequence]);

  // Update volume live
  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Main scheduler loop
  useEffect(() => {
    if (!isPlaying || !sequence || !palette || !drumPattern) {
      cancelAnimationFrame(rafRef.current);
      if (!isPlaying) {
        engineRef.current?.stop();
        setCurrentEntry(null);
        setCodonEntries(null);
        setActiveDrumHits([]);
        visualQueueRef.current = [];
        activeVisualIndexRef.current = -1;
      }
      return;
    }

    if (!engineRef.current) {
      engineRef.current = new SequenceAudioEngine();
    }
    const engine = engineRef.current;
    engine.init();
    engine.setVolume(volume);
    engine.setTempo(palette.bpm);
    engine.resume();

    nextNoteTimeRef.current = engine.currentTime + 0.06;
    visualQueueRef.current = [];
    activeVisualIndexRef.current = -1;

    // 4-chord diatonic progression seeded by sequence length & first residue
    const chordProg = [0, 5, 3, 4];

    const scheduler = () => {
      const map = playbackMapRef.current;
      if (!map || map.length === 0) {
        rafRef.current = requestAnimationFrame(scheduler);
        return;
      }

      const activeMood = moodRef.current;
      const now = engine.currentTime;
      const isDna = sequenceType === 'dna';
      const stepSize = isDna ? 3 : 1;

      // Tempo scales gently by mood
      const tempoMult = activeMood === 'ambient' ? 0.72 : activeMood === 'pulse' ? 1.12 : activeMood === 'minimal' ? 0.85 : 1.0;
      const sixteenthSec = 60 / (palette.bpm * tempoMult) / 4;

      while (nextNoteTimeRef.current < now + LOOKAHEAD) {
        const stepNum = drumStepRef.current % 16;
        const idx = audioIndexRef.current % map.length;
        const entry = map[idx];
        const swingOffset = stepNum % 2 === 1 ? palette.swingAmount * sixteenthSec : 0;
        const noteTime = nextNoteTimeRef.current + swingOffset;

        let codon: string | undefined;
        let codonEntriesForStep: PlaybackEntry[] | null = null;
        if (isDna) {
          codonEntriesForStep = [];
          for (let k = 0; k < 3; k += 1) {
            codonEntriesForStep.push(map[(audioIndexRef.current + k) % map.length]);
          }
          codon = codonEntriesForStep.map((e) => e.residue).join('');
        }

        // 1. Evolving pad chord every 16 steps (bar boundary)
        if (stepNum === 0) {
          const degree = chordProg[chordStepRef.current % chordProg.length];
          const { bassHz, padHz } = getScaleChordFrequencies(palette, degree);
          if (activeMood !== 'minimal') {
            engine.playPadChord(padHz, activeMood === 'ambient' ? 0.85 : 0.65, sixteenthSec * 16, nextNoteTimeRef.current);
          }
          // Anchor bass on downbeat
          engine.playBass(bassHz, activeMood === 'pulse' ? 0.85 : 0.65, sixteenthSec * 6, nextNoteTimeRef.current);
          chordStepRef.current += 1;
        } else if ((stepNum === 6 || stepNum === 10) && (activeMood === 'downtempo' || activeMood === 'pulse')) {
          // Syncopated groovy bass accent
          const prevDegree = chordProg[(Math.max(0, chordStepRef.current - 1)) % chordProg.length];
          const { bassHz } = getScaleChordFrequencies(palette, prevDegree);
          engine.playBass(bassHz * (stepNum === 10 ? 1.5 : 1), 0.48, sixteenthSec * 3.5, noteTime);
        }

        // 2. Melodic voice — spacious rests in ambient/minimal for genuine musical phrasing
        const playMelodyThisStep =
          activeMood === 'pulse'
            ? true
            : activeMood === 'downtempo'
              ? stepNum % 2 === 0 || (audioIndexRef.current % 5 === 0)
              : activeMood === 'ambient'
                ? stepNum % 4 === 0 || stepNum === 10
                : stepNum % 2 === 0;

        let melodyImpulse = 0;
        if (playMelodyThisStep) {
          const freq = getFrequency(entry.residue, sequenceType, palette, codon);
          const vel = getVelocity(entry.residue, sequenceType, sequence, entry.seqIndex);
          const baseDur = getNoteDuration(entry.residue, sequenceType);
          const dur = activeMood === 'ambient' ? baseDur * 2.4 : activeMood === 'minimal' ? baseDur * 1.4 : baseDur * 1.15;
          const timbre = pickTimbre(entry.residue, sequenceType, activeMood);
          // Subtle stereo panning derived from horizontal artwork position
          const pan = (((idx % 9) / 8) - 0.5) * 0.7;
          engine.playNote(freq, vel, dur, noteTime, timbre, pan);
          melodyImpulse = vel;
        }

        // 3. Percussion layer (Euclidean groove)
        const drumHitsForStep: DrumVoice[] = [];
        let beatImpulse = 0;
        const stepHits = drumPattern.steps[stepNum];
        const drumScale =
          activeMood === 'ambient' ? 0.28 : activeMood === 'minimal' ? 0 : activeMood === 'pulse' ? 1.05 : 0.78;

        if (stepHits && drumScale > 0) {
          for (const hit of stepHits) {
            if (activeMood === 'ambient' && hit.voice === 'snare') continue;
            engine.playDrumHit(hit.voice, hit.velocity * drumScale, noteTime);
            drumHitsForStep.push(hit.voice);
            if (hit.voice === 'kick') beatImpulse = Math.max(beatImpulse, hit.velocity * drumScale);
            if (hit.voice === 'snare') beatImpulse = Math.max(beatImpulse, hit.velocity * 0.65 * drumScale);
          }
        }

        drumStepRef.current = (drumStepRef.current + 1) % 16;

        visualQueueRef.current.push({
          entry,
          codonEntries: codonEntriesForStep,
          time: nextNoteTimeRef.current,
          activeDrumHits: drumHitsForStep,
          beatImpulse,
          melodyImpulse,
        });

        nextNoteTimeRef.current += sixteenthSec;
        audioIndexRef.current += stepSize;
      }

      // Update visual highlight synced to audio clock
      const queue = visualQueueRef.current;
      let newVisualIdx = activeVisualIndexRef.current;
      while (newVisualIdx + 1 < queue.length && queue[newVisualIdx + 1].time <= now) {
        newVisualIdx += 1;
      }

      if (newVisualIdx !== activeVisualIndexRef.current && newVisualIdx >= 0) {
        activeVisualIndexRef.current = newVisualIdx;
        const item = queue[newVisualIdx];
        setCurrentEntry(item.entry);
        setCodonEntries(item.codonEntries);
        setActiveDrumHits(item.activeDrumHits);
        if (item.beatImpulse > 0 || item.melodyImpulse > 0) {
          onEnergyPulseRef.current?.(item.beatImpulse, item.melodyImpulse);
        }

        if (newVisualIdx > 50) {
          const trim = newVisualIdx - 10;
          queue.splice(0, trim);
          activeVisualIndexRef.current -= trim;
        }
      }

      rafRef.current = requestAnimationFrame(scheduler);
    };

    rafRef.current = requestAnimationFrame(scheduler);
    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, sequenceType, sequence, palette, drumPattern, volume]);

  const toggle = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const play = useCallback(() => {
    setIsPlaying(true);
  }, []);

  const stop = useCallback(() => {
    setIsPlaying(false);
  }, []);

  return {
    isPlaying,
    currentEntry,
    codonEntries,
    activeDrumHits,
    palette,
    toggle,
    play,
    stop,
  };
}
