export {
  useSonification,
  shouldPlayMelodyStep,
  getEffectiveMoodBpm,
  computeBridgeSteps,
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
export {
  JUKEBOX_SCENES,
  MOOD_CYCLE_ORDER,
  MOOD_TEMPO_LADDER,
  applyJukeboxScene,
  generateRemixScene,
  getTrackBaseBpm,
  orderTracksByTempoWave,
  pickNextIndex,
  pickNextMood,
  pickNextMoodInWave,
  pickNextTrackByTempo,
} from './jukebox';
export type { JukeboxScene, MoodCycleSetting, MoodStepResult } from './jukebox';
