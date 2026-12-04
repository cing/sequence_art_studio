import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { ArtSettings, SequenceRecord, ShaderMode, SonificationMood } from '../types';
import { isDarkHex } from '../lib/color-utils';
import { getModeLabel, sequenceUnit, SONIFICATION_MOOD_OPTIONS } from '../lib/defaults';
import type { RenderOutput } from '../renderers';
import { getSvgFilterId, renderSvgFinishDefs } from '../renderers/svgFilters';
import {
  SonificationHighlight,
  getEffectiveMoodBpm,
  type DrumVoice,
  type MoodCycleSetting,
  type PlaybackEntry,
  type SequencePalette,
} from '../sonification';
import { ShaderBackdrop, type ActiveShaderPoint } from './ShaderBackdrop';

export function isFullBleedTvMode(settings: ArtSettings): boolean {
  return (
    settings.mode === 'celtic_knot' ||
    settings.mode === 'truchet_tiles' ||
    settings.mode === 'wang_maze' ||
    settings.mode === 'hex_weave' ||
    settings.mode === 'ribbon_stripes' ||
    (settings.mode === 'voronoi_cells' && settings.voronoi?.distribution === 'jitter_grid')
  );
}

export function computeTvArtRect(width: number, height: number, settings: ArtSettings) {
  if (isFullBleedTvMode(settings)) {
    return { x: 0, y: 0, width, height };
  }
  // Generous vertical breathing room so Contact Chords / Radial Bloom / Voronoi Rose ripples never clip top/bottom!
  const padY = Math.round(height * 0.095);
  const padX = Math.round(width * 0.055);
  return {
    x: padX,
    y: padY,
    width: Math.max(100, width - padX * 2),
    height: Math.max(100, height - padY * 2),
  };
}

interface JukeboxTvModeProps {
  record: SequenceRecord;
  artSettings: ArtSettings;
  renderResult: RenderOutput;
  viewportWidth: number;
  viewportHeight: number;
  isFullBleed: boolean;
  shaderColors: [string, string, string, string];
  uid: string;
  isPlaying: boolean;
  mood: SonificationMood;
  moodCycle: MoodCycleSetting;
  volume: number;
  shuffle: boolean;
  remixMode: boolean;
  autoCycle: boolean;
  endlessDiscovery: boolean;
  discoveringProteins: boolean;
  styleIntervalSec: number;
  trackLabelIndex: number;
  totalTracks: number;
  sceneLabel: string;
  palette: SequencePalette | null;
  liveBpm?: number | null;
  currentEntry: PlaybackEntry | null;
  codonEntries: PlaybackEntry[] | null;
  recentTrail: PlaybackEntry[];
  strikeId: number;
  strikeDuration: number;
  activeDrumHits: DrumVoice[];
  beatEnergyRef: MutableRefObject<number>;
  melodyEnergyRef: MutableRefObject<number>;
  activePointRef: MutableRefObject<ActiveShaderPoint>;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onNextStyle: () => void;
  onChangeMood: (mood: SonificationMood) => void;
  onChangeMoodCycle: (cycle: MoodCycleSetting) => void;
  onChangeVolume: (vol: number) => void;
  onToggleShuffle: () => void;
  onToggleRemix: () => void;
  onToggleAutoCycle: () => void;
  onToggleEndlessDiscovery: () => void;
  onChangeStyleInterval: (sec: number) => void;
  onExit: () => void;
}

export function JukeboxTvMode({
  record,
  artSettings,
  renderResult,
  viewportWidth,
  viewportHeight,
  isFullBleed,
  shaderColors,
  uid,
  isPlaying,
  mood,
  moodCycle,
  volume,
  shuffle,
  remixMode,
  autoCycle,
  endlessDiscovery,
  discoveringProteins,
  styleIntervalSec,
  trackLabelIndex,
  totalTracks,
  sceneLabel,
  palette,
  liveBpm,
  currentEntry,
  codonEntries,
  recentTrail,
  strikeId,
  strikeDuration,
  activeDrumHits,
  beatEnergyRef,
  melodyEnergyRef,
  activePointRef,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onNextStyle,
  onChangeMood,
  onChangeMoodCycle,
  onChangeVolume,
  onToggleShuffle,
  onToggleRemix,
  onToggleAutoCycle,
  onToggleEndlessDiscovery,
  onChangeStyleInterval,
  onExit,
}: JukeboxTvModeProps) {
  const [controlsVisible, setControlsVisible] = useState(true);
  const [plaqueVisible, setPlaqueVisible] = useState(true);
  const [kineticMotion, setKineticMotion] = useState(true);
  const [fadeKey, setFadeKey] = useState(0);
  const idleTimerRef = useRef<number | null>(null);
  const plaqueTimerRef = useRef<number | null>(null);
  const svgFrameRef = useRef<HTMLDivElement | null>(null);

  // Subtle GPU-composited audio-reactive saturation & bloom lift on the glyphs in Jukebox TV
  useEffect(() => {
    const el = svgFrameRef.current;
    if (!el || !isPlaying) {
      if (el) {
        el.style.removeProperty('--audio-bloom');
        el.style.removeProperty('--audio-sat');
      }
      return;
    }
    let raf = 0;
    let smooth = 0;
    const tick = () => {
      const target = Math.min(1, beatEnergyRef.current * 0.8 + melodyEnergyRef.current * 0.6);
      smooth += (target - smooth) * 0.22;
      el.style.setProperty('--audio-bloom', `${(smooth * 18).toFixed(1)}px`);
      el.style.setProperty('--audio-sat', (1 + smooth * 0.22).toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.style.removeProperty('--audio-bloom');
      el.style.removeProperty('--audio-sat');
    };
  }, [isPlaying, beatEnergyRef, melodyEnergyRef]);

  // Brief gallery plaque reveal whenever specimen, visual style, or music mood transitions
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

  // Gently reveal plaque (without re-fading the artwork!) when music mood shifts automatically
  useEffect(() => {
    setPlaqueVisible(true);
    if (plaqueTimerRef.current) window.clearTimeout(plaqueTimerRef.current);
    plaqueTimerRef.current = window.setTimeout(() => {
      setPlaqueVisible(false);
    }, 4500);
  }, [mood]);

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

  const isDarkScene = isDarkHex(artSettings.canvasBg);
  const activeMoodLabel = SONIFICATION_MOOD_OPTIONS.find((opt) => opt.id === mood)?.label ?? mood;
  const effectiveBpm = liveBpm ?? (palette ? Math.round(getEffectiveMoodBpm(palette.bpm, mood)) : 96);
  // Sync living ambient kinetic cycle duration cleanly to musical tempo (2 bars per breath wave)
  const kineticCycleSec = Number((((60 / Math.max(60, effectiveBpm)) * 8)).toFixed(2));

  return (
    <div
      className={`jukebox-tv-stage${isDarkScene ? '' : ' daylight'}${controlsVisible ? '' : ' cursor-hidden'}`}
      style={{ backgroundColor: artSettings.canvasBg }}
      onMouseMove={wakeControls}
      onPointerDown={wakeControls}
      role="region"
      aria-label="Sequence Art Jukebox TV Mode"
    >
      <ShaderBackdrop
        mode={shaderMode}
        colors={shaderColors}
        darkMode={isDarkScene}
        layer="backdrop"
        beatEnergyRef={beatEnergyRef}
        melodyEnergyRef={melodyEnergyRef}
        activePointRef={activePointRef}
        className="jukebox-shader-layer"
      />

      <div key={fadeKey} className={`jukebox-art-wrap${isFullBleed ? ' full-bleed' : ''}`}>
        <div
          ref={svgFrameRef}
          className={`jukebox-svg-frame${isPlaying ? ' audio-live' : ''}`}
          style={{ '--kinetic-dur': `${kineticCycleSec}s` } as React.CSSProperties}
        >
          <svg
            className={kineticMotion ? `tv-kinetic tv-kinetic-${artSettings.mode}` : undefined}
            viewBox={`0 0 ${viewportWidth} ${viewportHeight}`}
            width="100%"
            height="100%"
            overflow="visible"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={`${record.displayName ?? 'Sequence'} in ${getModeLabel(artSettings.mode)}`}
          >
            {renderSvgFinishDefs(artSettings.svgFinish, `${uid}-tv`)}
            <g className="tv-kinetic-world">
              <g filter={filterId ? `url(#${filterId})` : undefined}>{renderResult.nodes}</g>
              <SonificationHighlight
                entry={currentEntry}
                mode={artSettings.mode}
                paletteColors={shaderColors}
                codonEntries={codonEntries}
                recentTrail={recentTrail}
                strikeId={strikeId}
                strikeDuration={strikeDuration}
                drumHits={activeDrumHits}
                darkCanvas={isDarkScene}
              />
            </g>
          </svg>
          {artSettings.shaderOverlay !== false ? (
            <ShaderBackdrop
              mode={shaderMode}
              colors={shaderColors}
              darkMode={isDarkScene}
              layer="overlay"
              beatEnergyRef={beatEnergyRef}
              melodyEnergyRef={melodyEnergyRef}
              activePointRef={activePointRef}
              className={`art-shader-overlay ${isDarkScene ? 'dark' : 'light'}`}
            />
          ) : null}
        </div>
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
          {renderResult.summary.contactBadge ? (
            <>
              <span>·</span>
              <span>{renderResult.summary.contactBadge}</span>
            </>
          ) : null}
          {palette ? (
            <>
              <span>·</span>
              <span>
                {palette.rootName} {palette.scaleName} · {liveBpm ?? Math.round(getEffectiveMoodBpm(palette.bpm, mood))} BPM
              </span>
            </>
          ) : null}
          <span>·</span>
          <span>{activeMoodLabel}</span>
          <span>·</span>
          <span>
            {trackLabelIndex + 1} / {totalTracks}
            {endlessDiscovery ? '+' : ''}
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
            {remixMode ? 'Remix Now' : 'Next Style'}
          </button>
          <button
            type="button"
            className={`tv-btn${remixMode ? ' active' : ''}`}
            onClick={onToggleRemix}
            title="Remix Mode: randomly combine modes, variants, palettes, shaders, and daylight/darkroom plates (R)"
          >
            {remixMode ? 'Remix On' : 'Curated'}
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
            aria-label="Music mood auto-evolution"
            value={moodCycle}
            onChange={(e) => onChangeMoodCycle(e.target.value as MoodCycleSetting)}
            title="Automatically evolve musical style on bar downbeats"
          >
            <option value="60">Mood / 60s</option>
            <option value="120">Mood / 2m</option>
            <option value="180">Mood / 3m</option>
            <option value="per_track">Mood / Track</option>
            <option value="off">Mood Lock</option>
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
            className={`tv-btn${kineticMotion ? ' active' : ''}`}
            onClick={() => setKineticMotion((m) => !m)}
            title="Toggle living ambient motion across the artwork glyphs"
          >
            {kineticMotion ? 'Motion On' : 'Still'}
          </button>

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
            title="Shuffle protein playlist"
          >
            Shuffle
          </button>

          <button
            type="button"
            className={`tv-btn${endlessDiscovery ? ' active' : ''}`}
            onClick={onToggleEndlessDiscovery}
            title="Continuously discover additional 5/5 annotated human proteins from UniProtKB"
          >
            {discoveringProteins ? 'Discovering…' : endlessDiscovery ? 'Endless Proteome' : 'Local Only'}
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
