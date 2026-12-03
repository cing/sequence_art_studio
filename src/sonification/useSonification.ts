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
const BRIDGE_STEPS = 16;
const LONG_BRIDGE_STEPS = 32;
/** Max BPM change per 16th-note step (~5 BPM per bar) for imperceptible DJ pitch-fader ramps */
export const MAX_BPM_SLEW_PER_STEP = 0.32;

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

export interface BridgeMixState {
  inBridge: boolean;
  progress: number; // 0 (start of breakdown) -> 1 (ready for drop)
  drumDuck: number; // 0..1 multiplier on percussion velocity
  melodyGain: number; // gentle attenuation during breakdown
  useIncomingStyle: boolean; // false during 1st half (outgoing echoes), true during 2nd half (incoming teases in)
  allowBass: boolean;
}

const TEMPO_MULT_BY_MOOD: Record<SonificationMood, number> = {
  ambient: 0.72,
  crystalline_harp: 0.78,
  lofi_jazz: 0.84,
  minimal: 0.88,
  kalimba_zen: 0.9,
  dub_chill: 0.92,
  downtempo: 0.96,
  cosmic_arp: 1.0,
  marimba_polyrhythm: 1.02,
  deep_house: 1.04,
  synthwave: 1.08,
  pulse: 1.1,
};

export function getEffectiveMoodBpm(baseBpm: number, mood: SonificationMood): number {
  return baseBpm * TEMPO_MULT_BY_MOOD[mood];
}

/**
 * Chooses a 1-bar (16-step) bridge for gentle tempo moves and extends to a 2-bar (32-step)
 * pitch-riding breakdown whenever a manual switch spans > 14 BPM.
 */
export function computeBridgeSteps(currentBpm: number | null, targetBpm: number): number {
  if (currentBpm === null) return BRIDGE_STEPS;
  return Math.abs(targetBpm - currentBpm) > 14 ? LONG_BRIDGE_STEPS : BRIDGE_STEPS;
}

/**
 * Smooth DJ pitch-fader tempo interpolation per 16th-note step with a gentle slew-rate cap
 * (~5 BPM per bar by default) so transitioning to a slower or faster song glides gradually
 * across bars instead of jumping abruptly.
 */
export function interpolateBpmStep(
  currentBpm: number,
  targetBpm: number,
  alpha = 0.08,
  maxStepDelta: number = MAX_BPM_SLEW_PER_STEP,
): number {
  const diff = targetBpm - currentBpm;
  if (Math.abs(diff) <= 0.18) return targetBpm;
  let step = diff * alpha;
  if (maxStepDelta > 0) {
    // Keep a gentle floor speed when very close so ramps finish cleanly instead of crawling forever
    const minStep = Math.min(Math.abs(diff), 0.12);
    if (Math.abs(step) < minStep) {
      step = Math.sign(diff) * minStep;
    }
    step = Math.max(-maxStepDelta, Math.min(maxStepDelta, step));
  }
  return currentBpm + step;
}

/**
 * Computes DJ interlude bridge mixing curves across a 16-step (1-bar) transition:
 * - First half (0..0.5): filter sweeps down, drums duck out, outgoing style echoes softly.
 * - Second half (0.5..1): filter sweeps open, incoming timbre teases in, light percussion builds to beat 1.
 */
export function computeBridgeMix(stepsRemaining: number, totalSteps = BRIDGE_STEPS): BridgeMixState {
  if (stepsRemaining <= 0 || totalSteps <= 0) {
    return {
      inBridge: false,
      progress: 1,
      drumDuck: 1,
      melodyGain: 1,
      useIncomingStyle: true,
      allowBass: true,
    };
  }
  const progress = Math.max(0, Math.min(1, 1 - stepsRemaining / totalSteps));
  const isSecondHalf = progress >= 0.5;
  // V-shaped drum ducking: drops gently into breakdown (0.16) then swells up toward the drop (0.72)
  const drumDuck = isSecondHalf
    ? 0.2 + (progress - 0.5) * 1.1
    : Math.max(0.14, 0.55 - progress * 0.82);
  const melodyGain = isSecondHalf ? 0.78 + (progress - 0.5) * 0.44 : 0.82 - progress * 0.24;

  return {
    inBridge: true,
    progress,
    drumDuck,
    melodyGain,
    useIncomingStyle: isSecondHalf,
    allowBass: false,
  };
}

function remapEntryToMap(entry: PlaybackEntry | null, map: PlaybackEntry[] | null): PlaybackEntry | null {
  if (!entry || !map || map.length === 0) return null;
  const exact = map.find((item) => item.seqIndex === entry.seqIndex);
  if (exact) return exact;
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
      return s % 4 === 0;
    case 'ambient':
      return s === 0 || s === 6 || s === 10;
    case 'dub_chill':
      return s === 0 || s === 3 || s === 7 || s === 10 || s === 14;
    case 'kalimba_zen':
      return s === 0 || s === 2 || s === 6 || s === 8 || s === 11 || s === 14;
    case 'lofi_jazz':
      return s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14;
    case 'deep_house':
      return s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14;
    case 'marimba_polyrhythm':
      return s === 0 || s === 3 || s === 6 || s === 9 || s === 12 || s === 14;
    case 'crystalline_harp':
      return s === 0 || s === 2 || s === 4 || s === 8 || s === 10 || s === 12;
    case 'downtempo':
    case 'cosmic_arp':
    case 'synthwave':
      return s % 2 === 0;
    case 'pulse':
      return s % 2 === 0 || s === 3 || s === 11;
  }
}

function pickTimbre(residue: string, seqType: SequenceType, mood: SonificationMood): SynthTimbre {
  const ch = residue.toUpperCase();
  if (mood === 'minimal') return 'pluck';
  if (mood === 'lofi_jazz') return 'rhodes';
  if (mood === 'dub_chill') return AROMATIC_RESIDUES.has(ch) ? 'glass' : 'rhodes';
  if (mood === 'kalimba_zen') return AROMATIC_RESIDUES.has(ch) ? 'harp' : 'kalimba';
  if (mood === 'cosmic_arp') return AROMATIC_RESIDUES.has(ch) ? 'glass' : 'analog_arp';
  if (mood === 'deep_house') return CHARGED_RESIDUES.has(ch) ? 'rhodes' : 'organ_stab';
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
  const [liveBpm, setLiveBpm] = useState<number | null>(null);
  const lastReportedBpmRef = useRef<number | null>(null);

  const engineRef = useRef<SequenceAudioEngine | null>(null);
  const rafRef = useRef<number>(0);
  const audioIndexRef = useRef(0);
  const strikeCounterRef = useRef(0);
  const nextNoteTimeRef = useRef(0);
  const visualQueueRef = useRef<ScheduledVisual[]>([]);
  const activeVisualIndexRef = useRef(-1);
  const drumStepRef = useRef(0);
  const chordStepRef = useRef(0);

  // Smooth DJ tempo & interlude bridge state
  const currentBpmRef = useRef<number | null>(null);
  const bridgeStepsRemainingRef = useRef(0);
  const bridgeTotalStepsRef = useRef(BRIDGE_STEPS);
  const bridgeNeedsAudioTriggerRef = useRef(false);
  const bridgeFromMoodRef = useRef<SonificationMood>(mood);

  const palette = useMemo<SequencePalette | null>(() => {
    if (!sequence) return null;
    return deriveSequencePalette(sequence, sequenceType);
  }, [sequence, sequenceType]);

  const drumPattern = useMemo<DrumPattern | null>(() => {
    if (!sequence || !palette) return null;
    return buildDrumPattern(sequence, sequenceType, palette);
  }, [sequence, sequenceType, palette]);

  // Keep live parameters in refs so the audio clock NEVER stutters or resets on mood/sequence/style switches!
  const playbackMapRef = useRef<PlaybackEntry[] | null>(playbackMap);
  playbackMapRef.current = playbackMap;
  const sequenceRef = useRef(sequence);
  sequenceRef.current = sequence;
  const sequenceTypeRef = useRef(sequenceType);
  sequenceTypeRef.current = sequenceType;
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const drumPatternRef = useRef(drumPattern);
  drumPatternRef.current = drumPattern;
  const moodRef = useRef<SonificationMood>(mood);
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const onEnergyPulseRef = useRef(onEnergyPulse);
  onEnergyPulseRef.current = onEnergyPulse;
  const onBarDownbeatRef = useRef(onBarDownbeat);
  onBarDownbeatRef.current = onBarDownbeat;

  // Trigger a smooth 1- or 2-bar DJ interlude bridge when music mood changes during playback
  const prevMoodRef = useRef<SonificationMood>(mood);
  useEffect(() => {
    if (prevMoodRef.current !== mood) {
      if (isPlaying) {
        const nextBaseBpm = paletteRef.current?.bpm ?? 100;
        const nextTargetBpm = getEffectiveMoodBpm(nextBaseBpm, mood);
        const steps = computeBridgeSteps(currentBpmRef.current, nextTargetBpm);
        bridgeFromMoodRef.current = prevMoodRef.current;
        bridgeTotalStepsRef.current = steps;
        bridgeStepsRemainingRef.current = steps;
        bridgeNeedsAudioTriggerRef.current = true;
      }
      prevMoodRef.current = mood;
    }
    moodRef.current = mood;
  }, [mood, isPlaying]);

  // Crossfade outgoing voice bus & arm a gentle DJ bridge when the sequence itself changes during playback
  const prevSequenceRef = useRef<string>(sequence);
  useEffect(() => {
    if (prevSequenceRef.current && prevSequenceRef.current !== sequence) {
      if (isPlaying) {
        engineRef.current?.crossfadeTrack(0.32);
        const nextBaseBpm = palette?.bpm ?? paletteRef.current?.bpm ?? 100;
        const nextTargetBpm = getEffectiveMoodBpm(nextBaseBpm, moodRef.current);
        const steps = computeBridgeSteps(currentBpmRef.current, nextTargetBpm);
        bridgeFromMoodRef.current = moodRef.current;
        bridgeTotalStepsRef.current = steps;
        bridgeStepsRemainingRef.current = steps;
        bridgeNeedsAudioTriggerRef.current = true;
      }
      audioIndexRef.current = 0;
      chordStepRef.current = 0;
      visualQueueRef.current = [];
      activeVisualIndexRef.current = -1;
      setCurrentEntry(null);
      setCodonEntries(null);
      setRecentTrail([]);
      setActiveDrumHits([]);
    }
    prevSequenceRef.current = sequence;
  }, [sequence, isPlaying, palette]);

  // Immediately remap active highlight & queued visuals when visual style changes on the same sequence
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

  // Update volume smoothly without touching scheduler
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

  // Continuous DJ-clock scheduler loop: never tears down on mood or track switches!
  useEffect(() => {
    if (!isPlaying) {
      cancelAnimationFrame(rafRef.current);
      engineRef.current?.stop();
      setCurrentEntry(null);
      setCodonEntries(null);
      setRecentTrail([]);
      setActiveDrumHits([]);
      visualQueueRef.current = [];
      activeVisualIndexRef.current = -1;
      currentBpmRef.current = null;
      lastReportedBpmRef.current = null;
      setLiveBpm(null);
      bridgeStepsRemainingRef.current = 0;
      bridgeNeedsAudioTriggerRef.current = false;
      return;
    }

    if (!engineRef.current) {
      engineRef.current = new SequenceAudioEngine();
    }
    const engine = engineRef.current;
    engine.init();
    engine.setVolume(volumeRef.current);
    engine.resume();

    const initPalette = paletteRef.current;
    if (initPalette) {
      const startBpm = getEffectiveMoodBpm(initPalette.bpm, moodRef.current);
      currentBpmRef.current = startBpm;
      const roundedStart = Math.round(startBpm);
      lastReportedBpmRef.current = roundedStart;
      setLiveBpm(roundedStart);
      engine.setTempo(startBpm);
    }

    nextNoteTimeRef.current = engine.currentTime + 0.06;
    visualQueueRef.current = [];
    activeVisualIndexRef.current = -1;

    const chordProg = [0, 5, 3, 4];

    const scheduler = () => {
      const map = playbackMapRef.current;
      const curPalette = paletteRef.current;
      const curDrumPattern = drumPatternRef.current;
      const curSeq = sequenceRef.current;
      const curSeqType = sequenceTypeRef.current;

      if (!map || map.length === 0 || !curPalette || !curDrumPattern || !curSeq) {
        rafRef.current = requestAnimationFrame(scheduler);
        return;
      }

      const targetMood = moodRef.current;
      const now = engine.currentTime;
      const isDna = curSeqType === 'dna';
      const stepSize = isDna ? 3 : 1;

      const targetBpm = getEffectiveMoodBpm(curPalette.bpm, targetMood);
      if (currentBpmRef.current === null) {
        currentBpmRef.current = targetBpm;
      }

      while (nextNoteTimeRef.current < now + LOOKAHEAD) {
        const stepNum = drumStepRef.current % 16;

        // Gradual DJ pitch-fader tempo glide (~5 BPM/bar max) so song/mood shifts ramp effortlessly
        const prevBpm = currentBpmRef.current;
        const smoothBpm = interpolateBpmStep(prevBpm, targetBpm, 0.08, MAX_BPM_SLEW_PER_STEP);
        currentBpmRef.current = smoothBpm;
        if (Math.abs(smoothBpm - prevBpm) > 0.08) {
          engine.setTempo(smoothBpm);
        }
        const roundedBpm = Math.round(smoothBpm);
        if (lastReportedBpmRef.current !== roundedBpm) {
          lastReportedBpmRef.current = roundedBpm;
          setLiveBpm(roundedBpm);
        }

        const sixteenthSec = 60 / smoothBpm / 4;

        // Evaluate DJ interlude bridge state (if transitioning between moods or proteins)
        const bridge = computeBridgeMix(bridgeStepsRemainingRef.current, bridgeTotalStepsRef.current);
        if (bridge.inBridge && bridgeNeedsAudioTriggerRef.current) {
          bridgeNeedsAudioTriggerRef.current = false;
          const avgBpm = (smoothBpm + targetBpm) * 0.5;
          const bridgeSec = (60 / avgBpm / 4) * bridgeStepsRemainingRef.current;
          // Open suspended 5th bridge chord from incoming key to glide smoothly across harmonic shifts
          const { padHz } = getScaleChordFrequencies(curPalette, 0);
          const openBridgeChord = [padHz[0], padHz[2], padHz[3]];
          engine.triggerDjBridge(bridgeSec, nextNoteTimeRef.current, openBridgeChord);
        }

        // During the 1st half of a DJ bridge, echo the outgoing mood; during the 2nd half, blend in the incoming mood!
        const activeMood = bridge.inBridge && !bridge.useIncomingStyle ? bridgeFromMoodRef.current : targetMood;

        const effectiveSwing =
          activeMood === 'lofi_jazz' || activeMood === 'dub_chill'
            ? Math.max(0.26, curPalette.swingAmount + 0.12)
            : activeMood === 'deep_house'
              ? Math.max(0.18, curPalette.swingAmount + 0.06)
              : activeMood === 'synthwave' || activeMood === 'cosmic_arp'
                ? 0
                : curPalette.swingAmount;
        const swingOffset = stepNum % 2 === 1 ? effectiveSwing * sixteenthSec : 0;
        const noteTime = nextNoteTimeRef.current + swingOffset;

        // 1. Evolving pad chord & bass (bass rests during DJ breakdown bridge for authentic airiness)
        const isBarDownbeat = stepNum === 0 && chordStepRef.current > 0;
        if (stepNum === 0) {
          if (activeMood !== 'minimal' && !bridge.inBridge) {
            const degree = chordProg[chordStepRef.current % chordProg.length];
            const { bassHz, padHz } = getScaleChordFrequencies(curPalette, degree);
            if (activeMood !== 'marimba_polyrhythm') {
              const padVel =
                activeMood === 'ambient' || activeMood === 'crystalline_harp' || activeMood === 'cosmic_arp'
                  ? 0.78
                  : activeMood === 'synthwave' || activeMood === 'dub_chill'
                    ? 0.66
                    : activeMood === 'kalimba_zen'
                      ? 0.48
                      : 0.56;
              engine.playPadChord(padHz, padVel, sixteenthSec * 16, nextNoteTimeRef.current);
            }
            if (activeMood !== 'crystalline_harp' && bridge.allowBass) {
              const bassStyle =
                activeMood === 'synthwave'
                  ? 'synth_saw'
                  : activeMood === 'dub_chill' || activeMood === 'deep_house' || activeMood === 'cosmic_arp'
                    ? 'deep_sub'
                    : 'warm';
              const bassVel =
                activeMood === 'pulse' || activeMood === 'synthwave' || activeMood === 'dub_chill' || activeMood === 'deep_house'
                  ? 0.74
                  : activeMood === 'kalimba_zen'
                    ? 0.42
                    : 0.54;
              engine.playBass(
                bassHz,
                bassVel,
                activeMood === 'synthwave'
                  ? sixteenthSec * 1.9
                  : activeMood === 'dub_chill'
                    ? sixteenthSec * 7.5
                    : sixteenthSec * 5.5,
                nextNoteTimeRef.current,
                bassStyle,
              );
            }
          }
          chordStepRef.current += 1;
        } else if (bridge.allowBass) {
          const prevDegree = chordProg[Math.max(0, chordStepRef.current - 1) % chordProg.length];
          if (activeMood === 'synthwave' && stepNum % 2 === 0) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            const octMult = stepNum % 4 === 2 ? 2 : 1;
            engine.playBass(bassHz * octMult, 0.58, sixteenthSec * 1.8, nextNoteTimeRef.current, 'synth_saw');
          } else if (activeMood === 'deep_house' && (stepNum === 3 || stepNum === 6 || stepNum === 10 || stepNum === 14)) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            const houseMult = stepNum === 6 ? 1.5 : stepNum === 14 ? 1.122 : 1;
            engine.playBass(bassHz * houseMult, 0.62, sixteenthSec * 2.6, noteTime, 'deep_sub');
          } else if (activeMood === 'dub_chill' && (stepNum === 6 || stepNum === 11)) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            engine.playBass(bassHz * (stepNum === 11 ? 1.5 : 1), 0.64, sixteenthSec * 5.2, noteTime, 'deep_sub');
          } else if (activeMood === 'cosmic_arp' && stepNum % 4 === 0) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            engine.playBass(bassHz, 0.54, sixteenthSec * 3.4, nextNoteTimeRef.current, 'deep_sub');
          } else if (activeMood === 'lofi_jazz' && (stepNum === 6 || stepNum === 10 || stepNum === 14)) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            const walkMult = stepNum === 6 ? 1.122 : stepNum === 10 ? 1.335 : 1.498;
            engine.playBass(bassHz * walkMult, 0.46, sixteenthSec * 3.2, noteTime, 'warm');
          } else if (activeMood === 'marimba_polyrhythm' && stepNum === 9) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            engine.playBass(bassHz * 1.5, 0.44, sixteenthSec * 4, noteTime, 'warm');
          } else if ((stepNum === 6 || stepNum === 10) && (activeMood === 'downtempo' || activeMood === 'pulse')) {
            const { bassHz } = getScaleChordFrequencies(curPalette, prevDegree);
            engine.playBass(bassHz * (stepNum === 10 ? 1.5 : 1), 0.42, sixteenthSec * 3.5, noteTime, 'warm');
          }
        }

        // 2. Melodic residue strike — strictly 1-to-1 with advancing the visual cell highlight!
        // During the breakdown half of a bridge, thin out strikes gently to let the transition breathe
        const rawPlayMelody = shouldPlayMelodyStep(activeMood, stepNum);
        const playMelodyThisStep = bridge.inBridge
          ? rawPlayMelody && (bridge.useIncomingStyle || stepNum % 4 === 0)
          : rawPlayMelody;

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

          const freq = getFrequency(struckEntry.residue, curSeqType, curPalette, codon);
          const vel = getVelocity(struckEntry.residue, curSeqType, curSeq, struckEntry.seqIndex) * bridge.melodyGain;
          const baseDur = getNoteDuration(struckEntry.residue, curSeqType);
          const dur =
            bridge.inBridge
              ? baseDur * 2.1
              : activeMood === 'ambient' || activeMood === 'crystalline_harp'
                ? baseDur * 2.5
                : activeMood === 'dub_chill' || activeMood === 'kalimba_zen'
                  ? baseDur * 2.0
                  : activeMood === 'minimal' || activeMood === 'lofi_jazz'
                    ? baseDur * 1.8
                    : activeMood === 'marimba_polyrhythm' || activeMood === 'cosmic_arp'
                      ? baseDur * 1.05
                      : baseDur * 1.25;
          const timbre = pickTimbre(struckEntry.residue, curSeqType, activeMood);
          const pan = (((idx % 9) / 8) - 0.5) * 0.65;

          engine.playNote(freq, vel, dur, noteTime, timbre, pan);
          melodyImpulse = vel;
          struckDur = Math.max(0.28, Math.min(1.1, dur * 1.5));
          strikeCounterRef.current += 1;
          currentStrikeId = strikeCounterRef.current;

          audioIndexRef.current += stepSize;
        }

        // 3. Percussion layer (gently ducked during DJ breakdown and brought back on the build)
        const drumHitsForStep: DrumVoice[] = [];
        let beatImpulse = 0;
        const duck = bridge.drumDuck;

        if (activeMood === 'synthwave') {
          if (stepNum % 4 === 0 && (!bridge.inBridge || bridge.useIncomingStyle)) {
            const v = 0.88 * duck;
            engine.playDrumHit('kick', v, nextNoteTimeRef.current);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, v);
          }
          if ((stepNum === 4 || stepNum === 12) && !bridge.inBridge) {
            const v = 0.78 * duck;
            engine.playDrumHit('snare', v, nextNoteTimeRef.current);
            drumHitsForStep.push('snare');
            beatImpulse = Math.max(beatImpulse, v * 0.7);
          }
          if (stepNum % 2 === 1) {
            engine.playDrumHit('closedHH', 0.42 * duck, nextNoteTimeRef.current);
            drumHitsForStep.push('closedHH');
          }
        } else if (activeMood === 'deep_house') {
          if (stepNum % 4 === 0 && (!bridge.inBridge || bridge.useIncomingStyle)) {
            const v = 0.78 * duck;
            engine.playDrumHit('kick', v, nextNoteTimeRef.current);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, v);
          }
          if ((stepNum === 4 || stepNum === 12) && !bridge.inBridge) {
            const v = 0.56 * duck;
            engine.playDrumHit('snare', v, nextNoteTimeRef.current);
            drumHitsForStep.push('snare');
            beatImpulse = Math.max(beatImpulse, v * 0.65);
          }
          if (stepNum % 4 === 2) {
            const hat: DrumVoice = stepNum === 6 || stepNum === 14 ? 'openHH' : 'closedHH';
            engine.playDrumHit(hat, 0.42 * duck, noteTime);
            drumHitsForStep.push(hat);
          }
        } else if (activeMood === 'dub_chill') {
          if ((stepNum === 0 || stepNum === 10) && !bridge.inBridge) {
            const v = 0.74 * duck;
            engine.playDrumHit('kick', v, noteTime);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, v);
          }
          if (stepNum === 8 && !bridge.inBridge) {
            const v = 0.58 * duck;
            engine.playDrumHit('snare', v, noteTime);
            drumHitsForStep.push('snare');
            beatImpulse = Math.max(beatImpulse, v * 0.75);
          }
          if (stepNum === 2 || stepNum === 6 || stepNum === 12 || stepNum === 14) {
            const hat: DrumVoice = stepNum === 14 ? 'openHH' : 'closedHH';
            engine.playDrumHit(hat, 0.3 * duck, noteTime);
            drumHitsForStep.push(hat);
          }
        } else if (activeMood === 'kalimba_zen') {
          if (stepNum === 0 && !bridge.inBridge) {
            const v = 0.38 * duck;
            engine.playDrumHit('kick', v, noteTime);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, v * 0.6);
          }
          if (stepNum === 4 || stepNum === 10 || stepNum === 14) {
            engine.playDrumHit('closedHH', 0.24 * duck, noteTime);
            drumHitsForStep.push('closedHH');
          }
        } else if (activeMood === 'cosmic_arp') {
          if (stepNum === 0 && !bridge.inBridge) {
            const v = 0.44 * duck;
            engine.playDrumHit('kick', v, nextNoteTimeRef.current);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, v * 0.65);
          }
          if (stepNum % 4 === 2) {
            engine.playDrumHit('closedHH', 0.28 * duck, nextNoteTimeRef.current);
            drumHitsForStep.push('closedHH');
          }
        } else if (activeMood === 'lofi_jazz') {
          if ((stepNum === 0 || stepNum === 10) && !bridge.inBridge) {
            const v = 0.62 * duck;
            engine.playDrumHit('kick', v, noteTime);
            drumHitsForStep.push('kick');
            beatImpulse = Math.max(beatImpulse, v);
          }
          if ((stepNum === 4 || stepNum === 12) && !bridge.inBridge) {
            const v = 0.48 * duck;
            engine.playDrumHit('snare', v, noteTime);
            drumHitsForStep.push('snare');
            beatImpulse = Math.max(beatImpulse, v * 0.8);
          }
          if (stepNum % 2 === 0) {
            const hat: DrumVoice = stepNum === 14 ? 'openHH' : 'closedHH';
            engine.playDrumHit(hat, 0.34 * duck, noteTime);
            drumHitsForStep.push(hat);
          }
        } else {
          const stepHits = curDrumPattern.steps[stepNum];
          const drumScaleByMood: Record<SonificationMood, number> = {
            minimal: 0,
            crystalline_harp: 0,
            ambient: 0.26,
            kalimba_zen: 0.28,
            cosmic_arp: 0.32,
            marimba_polyrhythm: 0.38,
            lofi_jazz: 0.5,
            dub_chill: 0.58,
            downtempo: 0.7,
            deep_house: 0.78,
            synthwave: 0.85,
            pulse: 0.95,
          };
          const drumScale = drumScaleByMood[activeMood] * duck;

          if (stepHits && drumScale > 0.04) {
            for (const hit of stepHits) {
              if ((activeMood === 'ambient' || activeMood === 'marimba_polyrhythm' || bridge.inBridge) && hit.voice === 'snare') {
                continue;
              }
              engine.playDrumHit(hit.voice, hit.velocity * drumScale, noteTime);
              drumHitsForStep.push(hit.voice);
              if (hit.voice === 'kick') beatImpulse = Math.max(beatImpulse, hit.velocity * drumScale);
              if (hit.voice === 'snare') beatImpulse = Math.max(beatImpulse, hit.velocity * 0.65 * drumScale);
            }
          }
        }

        if (bridgeStepsRemainingRef.current > 0) {
          bridgeStepsRemainingRef.current -= 1;
        }
        drumStepRef.current = (drumStepRef.current + 1) % 16;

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
  }, [isPlaying]);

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
    liveBpm,
    toggle,
    play,
    stop,
  };
}
