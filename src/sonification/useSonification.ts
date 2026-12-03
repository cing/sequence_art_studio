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
    case 'lofi_jazz':
      // Laid-back syncopated jazz keys phrasing (6 notes per bar)
      return s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14;
    case 'synthwave':
      // Driving retro 8th-note synth arpeggio (8 notes per bar)
      return s % 2 === 0;
    case 'marimba_polyrhythm':
      // Hypnotic 3-over-4 minimalist wooden marimba polyrhythm (6 notes per bar)
      return s === 0 || s === 3 || s === 6 || s === 9 || s === 12 || s === 14;
    case 'crystalline_harp':
      // Rippling concert harp arpeggio bursts with airy space (6 notes per bar)
      return s === 0 || s === 2 || s === 4 || s === 8 || s === 10 || s === 12;
    case 'pulse':
      // Lively syncopated electronic pattern (10 notes per bar)
      return s % 2 === 0 || s === 3 || s === 11;
  }
}

function pickTimbre(residue: string, seqType: SequenceType, mood: SonificationMood): SynthTimbre {
  const ch = residue.toUpperCase();
  if (mood === 'minimal') return 'pluck';
  if (mood === 'lofi_jazz') return 'rhodes';
  if (mood === 'synthwave') return 'synth_lead';
  if (mood === 'marimba_polyrhythm') return 'marimba';
  if (mood === 'crystalline_harp') return AROMATIC_RESIDUES.has(ch) ? 'glass' : 'harp';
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

      const tempoMultByMood: Record<SonificationMood, number> = {
        ambient: 0.72,
        crystalline_harp: 0.78,
        lofi_jazz: 0.84,
        minimal: 0.88,
        downtempo: 0.96,
        marimba_polyrhythm: 1.02,
        synthwave: 1.08,
        pulse: 1.1,
      };
      const tempoMult = tempoMultByMood[activeMood];
      const sixteenthSec = 60 / (palette.bpm * tempoMult) / 4;

      while (nextNoteTimeRef.current < now + LOOKAHEAD) {
        const stepNum = drumStepRef.current % 16;
        const effectiveSwing =
          activeMood === 'lofi_jazz'
            ? Math.max(0.28, palette.swingAmount + 0.14)
            : activeMood === 'synthwave'
              ? 0
              : palette.swingAmount;
        const swingOffset = stepNum % 2 === 1 ? effectiveSwing * sixteenthSec : 0;
        const noteTime = nextNoteTimeRef.current + swingOffset;

        // 1. Evolving pad chord & bass (omitted in Minimal Plucked so every single sound maps 1:1 to a cell!)
        const isBarDownbeat = stepNum === 0 && chordStepRef.current > 0;
        if (stepNum === 0) {
          if (activeMood !== 'minimal') {
            const degree = chordProg[chordStepRef.current % chordProg.length];
            const { bassHz, padHz } = getScaleChordFrequencies(palette, degree);
            if (activeMood !== 'marimba_polyrhythm') {
              const padVel =
                activeMood === 'ambient' || activeMood === 'crystalline_harp'
                  ? 0.78
                  : activeMood === 'synthwave'
                    ? 0.68
                    : 0.56;
              engine.playPadChord(padHz, padVel, sixteenthSec * 16, nextNoteTimeRef.current);
            }
            if (activeMood !== 'crystalline_harp') {
              const bassStyle = activeMood === 'synthwave' ? 'synth_saw' : 'warm';
              const bassVel = activeMood === 'pulse' || activeMood === 'synthwave' ? 0.74 : 0.52;
              engine.playBass(
                bassHz,
                bassVel,
                activeMood === 'synthwave' ? sixteenthSec * 1.9 : sixteenthSec * 6,
                nextNoteTimeRef.current,
                bassStyle,
              );
            }
          }
          chordStepRef.current += 1;
        } else if (activeMood === 'synthwave' && stepNum % 2 === 0) {
          // Classic pulsing 8th-note synthwave octave saw bassline
          const prevDegree = chordProg[Math.max(0, chordStepRef.current - 1) % chordProg.length];
          const { bassHz } = getScaleChordFrequencies(palette, prevDegree);
          const octMult = stepNum % 4 === 2 ? 2 : 1;
          engine.playBass(bassHz * octMult, 0.58, sixteenthSec * 1.8, nextNoteTimeRef.current, 'synth_saw');
        } else if (activeMood === 'lofi_jazz' && (stepNum === 6 || stepNum === 10 || stepNum === 14)) {
          // Walking warm jazz bass movement
          const prevDegree = chordProg[Math.max(0, chordStepRef.current - 1) % chordProg.length];
          const { bassHz } = getScaleChordFrequencies(palette, prevDegree);
          const walkMult = stepNum === 6 ? 1.122 : stepNum === 10 ? 1.335 : 1.498;
          engine.playBass(bassHz * walkMult, 0.46, sixteenthSec * 3.2, noteTime, 'warm');
        } else if (activeMood === 'marimba_polyrhythm' && stepNum === 9) {
          const prevDegree = chordProg[Math.max(0, chordStepRef.current - 1) % chordProg.length];
          const { bassHz } = getScaleChordFrequencies(palette, prevDegree);
          engine.playBass(bassHz * 1.5, 0.44, sixteenthSec * 4, noteTime, 'warm');
        } else if (
          (stepNum === 6 || stepNum === 10) &&
          (activeMood === 'downtempo' || activeMood === 'pulse')
        ) {
          const prevDegree = chordProg[Math.max(0, chordStepRef.current - 1) % chordProg.length];
          const { bassHz } = getScaleChordFrequencies(palette, prevDegree);
          engine.playBass(bassHz * (stepNum === 10 ? 1.5 : 1), 0.42, sixteenthSec * 3.5, noteTime, 'warm');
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
            activeMood === 'ambient' || activeMood === 'crystalline_harp'
              ? baseDur * 2.5
              : activeMood === 'minimal' || activeMood === 'lofi_jazz'
                ? baseDur * 1.8
                : activeMood === 'marimba_polyrhythm'
                  ? baseDur * 1.05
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

        // 3. Percussion layer (tailored per musical genre)
        const drumHitsForStep: DrumVoice[] = [];
        let beatImpulse = 0;

        if (activeMood === 'synthwave') {
          // Classic retro four-on-the-floor kick + crisp 2/4 backbeat snare + driving 8th hats
          if (stepNum % 4 === 0) {
            engine.playDrumHit('kick', 0.88, nextNoteTimeRef.current);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, 0.88);
          }
          if (stepNum === 4 || stepNum === 12) {
            engine.playDrumHit('snare', 0.78, nextNoteTimeRef.current);
            drumHitsForStep.push('snare');
            beatImpulse = Math.max(beatImpulse, 0.55);
          }
          if (stepNum % 2 === 1) {
            engine.playDrumHit('closedHH', 0.42, nextNoteTimeRef.current);
            drumHitsForStep.push('closedHH');
          }
        } else if (activeMood === 'lofi_jazz') {
          // Laid-back boom-bap brushed jazz kit
          if (stepNum === 0 || stepNum === 10) {
            engine.playDrumHit('kick', 0.62, noteTime);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, 0.62);
          }
          if (stepNum === 4 || stepNum === 12) {
            engine.playDrumHit('snare', 0.48, noteTime);
            drumHitsForStep.push('snare');
            beatImpulse = Math.max(beatImpulse, 0.4);
          }
          if (stepNum % 2 === 0) {
            engine.playDrumHit(stepNum === 14 ? 'openHH' : 'closedHH', 0.34, noteTime);
            drumHitsForStep.push(stepNum === 14 ? 'openHH' : 'closedHH');
          }
        } else {
          const stepHits = drumPattern.steps[stepNum];
          const drumScaleByMood: Record<SonificationMood, number> = {
            minimal: 0,
            crystalline_harp: 0,
            ambient: 0.26,
            marimba_polyrhythm: 0.38,
            downtempo: 0.7,
            pulse: 0.95,
            lofi_jazz: 0.5,
            synthwave: 0.85,
          };
          const drumScale = drumScaleByMood[activeMood];

          if (stepHits && drumScale > 0) {
            for (const hit of stepHits) {
              if ((activeMood === 'ambient' || activeMood === 'marimba_polyrhythm') && hit.voice === 'snare') continue;
              engine.playDrumHit(hit.voice, hit.velocity * drumScale, noteTime);
              drumHitsForStep.push(hit.voice);
              if (hit.voice === 'kick') beatImpulse = Math.max(beatImpulse, hit.velocity * drumScale);
              if (hit.voice === 'snare') beatImpulse = Math.max(beatImpulse, hit.velocity * 0.65 * drumScale);
            }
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
