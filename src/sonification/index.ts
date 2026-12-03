export {
  useSonification,
  shouldPlayMelodyStep,
  getEffectiveMoodBpm,
  interpolateBpmStep,
  computeBridgeMix,
} from './useSonification';
export type { UseSonificationOptions, BridgeMixState } from './useSonification';
export { SonificationHighlight } from './SonificationHighlight';
export { buildPlaybackMap } from './playbackMap';
export type { PlaybackEntry } from './playbackMap';
export { deriveSequencePalette, getScaleChordFrequencies } from './sequencePalette';
export type { SequencePalette } from './sequencePalette';
export { buildDrumPattern, euclideanRhythm } from './drumPatterns';
export type { DrumPattern, DrumStep, DrumVoice } from './drumPatterns';
export { JUKEBOX_SCENES, MOOD_CYCLE_ORDER, applyJukeboxScene, generateRemixScene, pickNextIndex, pickNextMood } from './jukebox';
export type { JukeboxScene, MoodCycleSetting } from './jukebox';
