import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { ArtSettings, SequenceRecord, ShaderMode, SonificationMood } from '../types';
import { getModeLabel, sequenceUnit, SONIFICATION_MOOD_OPTIONS } from '../lib/defaults';
import { renderArt } from '../renderers';
import { getSvgFilterId, renderSvgFinishDefs } from '../renderers/svgFilters';
import {
  SonificationHighlight,
  type DrumVoice,
  type PlaybackEntry,
  type SequencePalette,
} from '../sonification';
import { ShaderBackdrop } from './ShaderBackdrop';

interface JukeboxTvModeProps {
  record: SequenceRecord;
  artSettings: ArtSettings;
  shaderColors: [string, string, string, string];
  uid: string;
  isPlaying: boolean;
  mood: SonificationMood;
  volume: number;
  shuffle: boolean;
  autoCycle: boolean;
  styleIntervalSec: number;
  trackLabelIndex: number;
  totalTracks: number;
  sceneLabel: string;
  palette: SequencePalette | null;
  currentEntry: PlaybackEntry | null;
  codonEntries: PlaybackEntry[] | null;
  recentTrail: PlaybackEntry[];
  strikeId: number;
  strikeDuration: number;
  activeDrumHits: DrumVoice[];
  beatEnergyRef: MutableRefObject<number>;
  melodyEnergyRef: MutableRefObject<number>;
  onPlaybackEntriesChange: (entries: PlaybackEntry[]) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onNextStyle: () => void;
  onChangeMood: (mood: SonificationMood) => void;
  onChangeVolume: (vol: number) => void;
  onToggleShuffle: () => void;
  onToggleAutoCycle: () => void;
  onChangeStyleInterval: (sec: number) => void;
  onExit: () => void;
}

const TV_WIDTH = 1920;
const TV_HEIGHT = 1080;
const TV_ART_RECT = { x: 80, y: 54, width: 1760, height: 972 };

export function JukeboxTvMode({
  record,
  artSettings,
  shaderColors,
  uid,
  isPlaying,
  mood,
  volume,
  shuffle,
  autoCycle,
  styleIntervalSec,
  trackLabelIndex,
  totalTracks,
  sceneLabel,
  palette,
  currentEntry,
  codonEntries,
  recentTrail,
  strikeId,
  strikeDuration,
  activeDrumHits,
  beatEnergyRef,
  melodyEnergyRef,
  onPlaybackEntriesChange,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onNextStyle,
  onChangeMood,
  onChangeVolume,
  onToggleShuffle,
  onToggleAutoCycle,
  onChangeStyleInterval,
  onExit,
}: JukeboxTvModeProps) {
  const [controlsVisible, setControlsVisible] = useState(true);
  const [plaqueVisible, setPlaqueVisible] = useState(true);
  const [fadeKey, setFadeKey] = useState(0);
  const idleTimerRef = useRef<number | null>(null);
  const plaqueTimerRef = useRef<number | null>(null);

  const renderResult = useMemo(
    () => renderArt(record.sequence, record.sequenceType, TV_ART_RECT, artSettings, `${uid}-tv`),
    [record.sequence, record.sequenceType, artSettings, uid],
  );

  // Synchronize TV art coordinates to sonification highlight engine without rebuilding SVG on note ticks
  useEffect(() => {
    onPlaybackEntriesChange(renderResult.playbackEntries);
  }, [renderResult, onPlaybackEntriesChange]);

  // Brief gallery plaque reveal whenever specimen or visual style transitions
  useEffect(() => {
    setFadeKey((k) => k + 1);
    setPlaqueVisible(true);
    if (plaqueTimerRef.current) window.clearTimeout(plaqueTimerRef.current);
    plaqueTimerRef.current = window.setTimeout(() => {
      setPlaqueVisible(false);
    }, 5500);
    return () => {
      if (plaqueTimerRef.current) window.clearTimeout(plaqueTimerRef.current);
    };
  }, [record.accession, record.displayName, artSettings.mode, sceneLabel]);

  // Auto-hide controls after pointer inactivity so TV stays completely clean at a party
  const wakeControls = () => {
    setControlsVisible(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3400);
  };

  useEffect(() => {
    wakeControls();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, []);

  const shaderMode: ShaderMode = artSettings.shader && artSettings.shader !== 'none'
    ? artSettings.shader
    : 'bioluminescent_caustics';
  const filterId = getSvgFilterId(artSettings.svgFinish, `${uid}-tv`);

  return (
    <div
      className={`jukebox-tv-stage${controlsVisible ? '' : ' cursor-hidden'}`}
      onMouseMove={wakeControls}
      onPointerDown={wakeControls}
      role="region"
      aria-label="Sequence Art Jukebox TV Mode"
    >
      <ShaderBackdrop
        mode={shaderMode}
        colors={shaderColors}
        darkMode
        beatEnergyRef={beatEnergyRef}
        melodyEnergyRef={melodyEnergyRef}
        className="jukebox-shader-layer"
      />

      <div key={fadeKey} className="jukebox-art-wrap">
        <svg
          viewBox={`0 0 ${TV_WIDTH} ${TV_HEIGHT}`}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${record.displayName ?? 'Sequence'} in ${getModeLabel(artSettings.mode)}`}
        >
          {renderSvgFinishDefs(artSettings.svgFinish, `${uid}-tv`)}
          <g filter={filterId ? `url(#${filterId})` : undefined}>{renderResult.nodes}</g>
          <SonificationHighlight
            entry={currentEntry}
            codonEntries={codonEntries}
            recentTrail={recentTrail}
            strikeId={strikeId}
            strikeDuration={strikeDuration}
            drumHits={activeDrumHits}
            darkCanvas
          />
        </svg>
      </div>

      {/* Whisper-quiet museum exhibition plaque: shifts cleanly above control dock when controls are awake */}
      <div className={`jukebox-plaque${plaqueVisible || controlsVisible ? ' visible' : ''}${controlsVisible ? ' lifted' : ''}`}>
        <div className="jukebox-plaque-eyebrow">
          <span>{record.organism ?? record.sequenceType.toUpperCase()}</span>
          {record.accession ? <span>· {record.accession}</span> : null}
          <span>
            · {record.sequence.length} {sequenceUnit(record.sequenceType)}
          </span>
        </div>
        <h2>{record.displayName ?? record.proteinName ?? record.accession ?? 'Specimen'}</h2>
        <div className="jukebox-plaque-meta">
          <span>{sceneLabel || getModeLabel(artSettings.mode)}</span>
          {palette ? (
            <>
              <span>·</span>
              <span>
                {palette.rootName} {palette.scaleName} · {palette.bpm} BPM
              </span>
            </>
          ) : null}
          <span>·</span>
          <span>
            {trackLabelIndex + 1} / {totalTracks}
          </span>
        </div>
      </div>

      {/* Auto-hiding party TV control dock */}
      <div
        className={`jukebox-dock${controlsVisible ? ' visible' : ''}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="jukebox-dock-group">
          <button type="button" className="tv-btn" onClick={onPrevTrack} title="Previous specimen (Left arrow)">
            ⏮
          </button>
          <button
            type="button"
            className={`tv-btn tv-btn-primary${isPlaying ? ' playing' : ''}`}
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause music (Space)' : 'Play music (Space)'}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="tv-btn" onClick={onNextTrack} title="Next specimen (Right arrow)">
            ⏭
          </button>
          <button type="button" className="tv-btn" onClick={onNextStyle} title="Morph visual style now (S)">
            Next Style
          </button>
        </div>

        <div className="jukebox-dock-group">
          <select
            className="tv-select"
            aria-label="Music mood"
            value={mood}
            onChange={(e) => onChangeMood(e.target.value as SonificationMood)}
          >
            {SONIFICATION_MOOD_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            className="tv-select"
            aria-label="Style morph cadence"
            value={styleIntervalSec}
            onChange={(e) => onChangeStyleInterval(Number(e.target.value))}
            title="How often to morph visual styles"
          >
            <option value={12}>Style / 12s</option>
            <option value={18}>Style / 18s</option>
            <option value={30}>Style / 30s</option>
            <option value={45}>Style / 45s</option>
          </select>

          <button
            type="button"
            className={`tv-btn${autoCycle ? ' active' : ''}`}
            onClick={onToggleAutoCycle}
            title="Toggle unattended auto-cycling"
          >
            {autoCycle ? 'Auto On' : 'Auto Off'}
          </button>

          <button
            type="button"
            className={`tv-btn${shuffle ? ' active' : ''}`}
            onClick={onToggleShuffle}
            title="Shuffle specimens"
          >
            Shuffle
          </button>

          <label className="tv-volume" title="Master volume">
            <span>Vol</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
            />
          </label>
        </div>

        <button type="button" className="tv-btn tv-btn-exit" onClick={onExit} title="Exit Jukebox TV (Esc)">
          Exit TV
        </button>
      </div>
    </div>
  );
}
