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
const TRAIL_LENGTH = 4;

interface ScheduledVisual {
  entry: PlaybackEntry | null;
  codonEntries: PlaybackEntry[] | null;
  isNoteStrike: boolean;
  isBarDownbeat: boolean;
  strikeId: number;
  noteDuration: number;
  time: number;
  activeDrumHits: DrumVoice[];
  beatImpulse: number;
  melodyImpulse: number;
}

export interface UseSonificationOptions {
  mood?: SonificationMood;
  volume?: number;
  onEnergyPulse?: (beat: number, melody: number) => void;
  onBarDownbeat?: () => void;
}

function remapEntryToMap(entry: PlaybackEntry | null, map: PlaybackEntry[] | null): PlaybackEntry | null {
  if (!entry || !map || map.length === 0) return null;
  const exact = map.find((item) => item.seqIndex === entry.seqIndex);
  if (exact) return exact;
  // Nearest seqIndex fallback when two renderers sample long sequences at slightly different steps
  let best = map[0];
  let bestDist = Math.abs(best.seqIndex - entry.seqIndex);
  for (let i = 1; i < map.length; i += 1) {
    const dist = Math.abs(map[i].seqIndex - entry.seqIndex);
    if (dist < bestDist) {
      bestDist = dist;
      best = map[i];
    }
  }
  return best;
}

const AROMATIC_RESIDUES = new Set(['F', 'W', 'Y']);
const CHARGED_RESIDUES = new Set(['K', 'R', 'H', 'D', 'E']);

/**
 * Determines which 16th-note steps within a bar trigger a residue melody note
 * (and therefore advance & strike the visual cell highlight 1-to-1).
 */
export function shouldPlayMelodyStep(mood: SonificationMood, stepNum: number): boolean {
  const s = ((stepNum % 16) + 16) % 16;
  switch (mood) {
    case 'minimal':
      // One crisp plucked residue per quarter-note beat: crystal-clear 1:1 audio-visual lock
      return s % 4 === 0;
    case 'ambient':
      // Spacious breathing phrases (3 notes per bar)
      return s === 0 || s === 6 || s === 10;
    case 'downtempo':
      // Steady musical 8th-note groove (8 notes per bar)
      return s % 2 === 0;
    case 'pulse':
      // Lively syncopated electronic pattern (10 notes per bar)
      return s % 2 === 0 || s === 3 || s === 11;
  }
}

function pickTimbre(residue: string, seqType: SequenceType, mood: SonificationMood): SynthTimbre {
  const ch = residue.toUpperCase();
  if (mood === 'minimal') return 'pluck';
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
  const { mood = 'downtempo', volume = 0.65, onEnergyPulse, onBarDownbeat } = options;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentEntry, setCurrentEntry] = useState<PlaybackEntry | null>(null);
  const [codonEntries, setCodonEntries] = useState<PlaybackEntry[] | null>(null);
  const [recentTrail, setRecentTrail] = useState<PlaybackEntry[]>([]);
  const [strikeId, setStrikeId] = useState(0);
  const [strikeDuration, setStrikeDuration] = useState(0.45);
  const [activeDrumHits, setActiveDrumHits] = useState<DrumVoice[]>([]);

  const engineRef = useRef<SequenceAudioEngine | null>(null);
  const rafRef = useRef<number>(0);
  const audioIndexRef = useRef(0);
  const strikeCounterRef = useRef(0);
  const nextNoteTimeRef = useRef(0);
  const visualQueueRef = useRef<ScheduledVisual[]>([]);
  const activeVisualIndexRef = useRef(-1);
  const drumStepRef = useRef(0);
  const chordStepRef = useRef(0);

  // Keep latest playbackMap, mood, volume, and callbacks in refs so visual/mood/volume changes never stall audio
  const playbackMapRef = useRef<PlaybackEntry[] | null>(playbackMap);
  playbackMapRef.current = playbackMap;
  const moodRef = useRef<SonificationMood>(mood);
  moodRef.current = mood;
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const onEnergyPulseRef = useRef(onEnergyPulse);
  onEnergyPulseRef.current = onEnergyPulse;
  const onBarDownbeatRef = useRef(onBarDownbeat);
  onBarDownbeatRef.current = onBarDownbeat;

  const palette = useMemo<SequencePalette | null>(() => {
    if (!sequence) return null;
    return deriveSequencePalette(sequence, sequenceType);
  }, [sequence, sequenceType]);

  const drumPattern = useMemo<DrumPattern | null>(() => {
    if (!sequence || !palette) return null;
    return buildDrumPattern(sequence, sequenceType, palette);
  }, [sequence, sequenceType, palette]);

  // Reset cursor & crossfade outgoing voice bus cleanly when the actual sequence changes
  const prevSequenceRef = useRef<string>(sequence);
  useEffect(() => {
    if (prevSequenceRef.current && prevSequenceRef.current !== sequence) {
      engineRef.current?.crossfadeTrack(0.2);
      audioIndexRef.current = 0;
      drumStepRef.current = 0;
      chordStepRef.current = 0;
      visualQueueRef.current = [];
      activeVisualIndexRef.current = -1;
      setCurrentEntry(null);
      setCodonEntries(null);
      setRecentTrail([]);
      setActiveDrumHits([]);
    }
    prevSequenceRef.current = sequence;
  }, [sequence]);

  // When playbackMap geometry changes on the same sequence (visual style morph),
  // immediately remap current highlight and queued visuals to the new layout's coordinates!
  const prevMapRef = useRef<PlaybackEntry[] | null>(playbackMap);
  useEffect(() => {
    if (prevMapRef.current !== playbackMap) {
      prevMapRef.current = playbackMap;
      setRecentTrail([]);
      if (playbackMap && playbackMap.length > 0) {
        setCurrentEntry((cur) => remapEntryToMap(cur, playbackMap));
        setCodonEntries((cur) =>
          cur ? cur.map((e) => remapEntryToMap(e, playbackMap)).filter((e): e is PlaybackEntry => e !== null) : null,
        );
        visualQueueRef.current = visualQueueRef.current.map((item) => ({
          ...item,
          entry: remapEntryToMap(item.entry, playbackMap),
          codonEntries: item.codonEntries
            ? item.codonEntries
                .map((e) => remapEntryToMap(e, playbackMap))
                .filter((e): e is PlaybackEntry => e !== null)
            : null,
        }));
      }
    }
  }, [playbackMap]);

  // Update volume smoothly without restarting scheduler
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
        setRecentTrail([]);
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
    engine.setVolume(volumeRef.current);
    engine.setTempo(palette.bpm);
    engine.resume();

    nextNoteTimeRef.current = engine.currentTime + 0.06;
    visualQueueRef.current = [];
    activeVisualIndexRef.current = -1;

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

      const tempoMult =
        activeMood === 'ambient'
          ? 0.72
          : activeMood === 'pulse'
            ? 1.08
            : activeMood === 'minimal'
              ? 0.88
              : 0.96;
      const sixteenthSec = 60 / (palette.bpm * tempoMult) / 4;

      while (nextNoteTimeRef.current < now + LOOKAHEAD) {
        const stepNum = drumStepRef.current % 16;
        const swingOffset = stepNum % 2 === 1 ? palette.swingAmount * sixteenthSec : 0;
        const noteTime = nextNoteTimeRef.current + swingOffset;

        // 1. Evolving pad chord & bass (omitted in Minimal Plucked so every single sound maps 1:1 to a cell!)
        const isBarDownbeat = stepNum === 0 && chordStepRef.current > 0;
        if (stepNum === 0) {
          if (activeMood !== 'minimal') {
            const degree = chordProg[chordStepRef.current % chordProg.length];
            const { bassHz, padHz } = getScaleChordFrequencies(palette, degree);
            engine.playPadChord(
              padHz,
              activeMood === 'ambient' ? 0.78 : 0.56,
              sixteenthSec * 16,
              nextNoteTimeRef.current,
            );
            engine.playBass(bassHz, activeMood === 'pulse' ? 0.72 : 0.52, sixteenthSec * 6, nextNoteTimeRef.current);
          }
          chordStepRef.current += 1;
        } else if (
          activeMood !== 'minimal' &&
          (stepNum === 6 || stepNum === 10) &&
          (activeMood === 'downtempo' || activeMood === 'pulse')
        ) {
          const prevDegree = chordProg[Math.max(0, chordStepRef.current - 1) % chordProg.length];
          const { bassHz } = getScaleChordFrequencies(palette, prevDegree);
          engine.playBass(bassHz * (stepNum === 10 ? 1.5 : 1), 0.42, sixteenthSec * 3.5, noteTime);
        }

        // 2. Melodic residue strike — STRICTLY 1-to-1 with advancing the visual cell highlight!
        const playMelodyThisStep = shouldPlayMelodyStep(activeMood, stepNum);
        let struckEntry: PlaybackEntry | null = null;
        let codonEntriesForStep: PlaybackEntry[] | null = null;
        let melodyImpulse = 0;
        let struckDur = 0.45;
        let currentStrikeId = strikeCounterRef.current;

        if (playMelodyThisStep) {
          const idx = audioIndexRef.current % map.length;
          struckEntry = map[idx];

          let codon: string | undefined;
          if (isDna) {
            codonEntriesForStep = [];
            for (let k = 0; k < 3; k += 1) {
              codonEntriesForStep.push(map[(audioIndexRef.current + k) % map.length]);
            }
            codon = codonEntriesForStep.map((e) => e.residue).join('');
          }

          const freq = getFrequency(struckEntry.residue, sequenceType, palette, codon);
          const vel = getVelocity(struckEntry.residue, sequenceType, sequence, struckEntry.seqIndex);
          const baseDur = getNoteDuration(struckEntry.residue, sequenceType);
          const dur =
            activeMood === 'ambient'
              ? baseDur * 2.6
              : activeMood === 'minimal'
                ? baseDur * 1.9
                : baseDur * 1.25;
          const timbre = pickTimbre(struckEntry.residue, sequenceType, activeMood);
          const pan = (((idx % 9) / 8) - 0.5) * 0.65;

          engine.playNote(freq, vel, dur, noteTime, timbre, pan);
          melodyImpulse = vel;
          struckDur = Math.max(0.28, Math.min(1.1, dur * 1.5));
          strikeCounterRef.current += 1;
          currentStrikeId = strikeCounterRef.current;

          // Advance sequence cursor ONLY when a residue note actually strikes!
          audioIndexRef.current += stepSize;
        }

        // 3. Percussion layer (Euclidean groove — disabled in Minimal Plucked)
        const drumHitsForStep: DrumVoice[] = [];
        let beatImpulse = 0;
        const stepHits = drumPattern.steps[stepNum];
        const drumScale =
          activeMood === 'ambient' ? 0.26 : activeMood === 'minimal' ? 0 : activeMood === 'pulse' ? 0.95 : 0.7;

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

        // Only enqueue a visual event when a note struck, percussion pulsed, or a bar downbeat arrived,
        // using the exact swung `noteTime` so visuals fire at the exact millisecond the sound hits!
        if (playMelodyThisStep || drumHitsForStep.length > 0 || isBarDownbeat) {
          visualQueueRef.current.push({
            entry: struckEntry,
            codonEntries: codonEntriesForStep,
            isNoteStrike: playMelodyThisStep,
            isBarDownbeat,
            strikeId: currentStrikeId,
            noteDuration: struckDur,
            time: noteTime,
            activeDrumHits: drumHitsForStep,
            beatImpulse,
            melodyImpulse,
          });
        }

        nextNoteTimeRef.current += sixteenthSec;
      }

      // Apply all visual events whose exact audio-clock time has arrived
      const queue = visualQueueRef.current;
      let newVisualIdx = activeVisualIndexRef.current;
      let barDownbeatTriggered = false;
      while (newVisualIdx + 1 < queue.length && queue[newVisualIdx + 1].time <= now) {
        newVisualIdx += 1;
        const item = queue[newVisualIdx];

        if (item.isBarDownbeat) {
          barDownbeatTriggered = true;
        }

        if (item.isNoteStrike && item.entry) {
          const struck = item.entry;
          setCurrentEntry(struck);
          setCodonEntries(item.codonEntries);
          setStrikeId(item.strikeId);
          setStrikeDuration(item.noteDuration);
          setRecentTrail((prev) => {
            const next = [...prev, struck];
            return next.length > TRAIL_LENGTH ? next.slice(next.length - TRAIL_LENGTH) : next;
          });
        }

        if (item.activeDrumHits.length > 0 || item.isNoteStrike) {
          setActiveDrumHits(item.activeDrumHits);
        }

        if (item.beatImpulse > 0 || item.melodyImpulse > 0) {
          onEnergyPulseRef.current?.(item.beatImpulse, item.melodyImpulse);
        }
      }

      if (newVisualIdx !== activeVisualIndexRef.current) {
        activeVisualIndexRef.current = newVisualIdx;
        if (newVisualIdx > 50) {
          const trim = newVisualIdx - 10;
          queue.splice(0, trim);
          activeVisualIndexRef.current -= trim;
        }
      }

      if (barDownbeatTriggered) {
        onBarDownbeatRef.current?.();
      }

      rafRef.current = requestAnimationFrame(scheduler);
    };

    rafRef.current = requestAnimationFrame(scheduler);
    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, sequenceType, sequence, palette, drumPattern]);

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
    recentTrail,
    strikeId,
    strikeDuration,
    activeDrumHits,
    palette,
    toggle,
    play,
    stop,
  };
}
