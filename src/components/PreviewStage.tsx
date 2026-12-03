import { useEffect, useRef, type MutableRefObject, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { ArtSettings, LayoutResult, SequenceRecord, SonificationMood } from '../types';
import { isDarkHex } from '../lib/color-utils';
import { getModeLabel, SONIFICATION_MOOD_OPTIONS } from '../lib/defaults';
import { getStyleForSequenceSymbol } from '../lib/style-map';
import type { LegendEntry, LegendLayout } from '../lib/legend-layout';
import type { RenderOutput } from '../renderers';
import { renderSurface } from '../renderers/background';
import { getSvgFilterId, renderSvgFinishDefs } from '../renderers/svgFilters';
import {
  SonificationHighlight,
  getEffectiveMoodBpm,
  type DrumVoice,
  type PlaybackEntry,
  type SequencePalette,
} from '../sonification';
import { ShaderBackdrop, type ActiveShaderPoint } from './ShaderBackdrop';
import { SvgLegend } from './SvgLegend';

interface PreviewStageProps {
  record: SequenceRecord | null;
  artSettings: ArtSettings;
  layout: LayoutResult;
  renderResult: RenderOutput | null;
  structureStatus?: 'idle' | 'loading' | 'loaded' | 'unavailable';
  legendLayout: LegendLayout | null;
  legendEntries: LegendEntry[];
  wangTerrainStates: string[];
  shaderColors: [string, string, string, string];
  uid: string;
  darkMode: boolean;
  svgRef: RefObject<SVGSVGElement>;
  previewScale: number;
  previewPan: { x: number; y: number };
  previewDragging: boolean;
  previewIsDefault: boolean;
  isPlaying: boolean;
  mood: SonificationMood;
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
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onResetView: () => void;
  onZoom: (delta: number) => void;
  onTogglePlay: () => void;
  onChangeMood: (mood: SonificationMood) => void;
  onLaunchJukebox: () => void;
  onStartLegendDrag: (e: ReactPointerEvent<SVGGraphicsElement>, mode: 'move' | 'resize') => void;
  onMoveLegendDrag: (e: ReactPointerEvent<SVGGraphicsElement>) => void;
  onEndLegendDrag: (e: ReactPointerEvent<SVGGraphicsElement>) => void;
}

export function PreviewStage({
  record,
  artSettings,
  layout,
  renderResult,
  structureStatus,
  legendLayout,
  legendEntries,
  wangTerrainStates,
  shaderColors,
  uid,
  darkMode,
  svgRef,
  previewScale,
  previewPan,
  previewDragging,
  previewIsDefault,
  isPlaying,
  mood,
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
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onResetView,
  onZoom,
  onTogglePlay,
  onChangeMood,
  onLaunchJukebox,
  onStartLegendDrag,
  onMoveLegendDrag,
  onEndLegendDrag,
}: PreviewStageProps) {
  const filterId = getSvgFilterId(artSettings.svgFinish, uid);
  const effectiveDarkCanvas = artSettings.transparentPlate ? darkMode : isDarkHex(artSettings.canvasBg);
  const svgBoxRef = useRef<HTMLDivElement | null>(null);

  // Subtle GPU-composited audio-reactive glow/saturation pulse on the glyphs during Listen mode
  useEffect(() => {
    const el = svgBoxRef.current;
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
      const target = Math.min(1, (beatEnergyRef.current * 0.75 + melodyEnergyRef.current * 0.55));
      smooth += (target - smooth) * 0.22;
      el.style.setProperty('--audio-bloom', `${(smooth * 14).toFixed(1)}px`);
      el.style.setProperty('--audio-sat', (1 + smooth * 0.18).toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.style.removeProperty('--audio-bloom');
      el.style.removeProperty('--audio-sat');
    };
  }, [isPlaying, beatEnergyRef, melodyEnergyRef]);

  // Sliding 20-residue sequence tape centered on active playing residue
  const tapeWindow = (() => {
    if (!record) return [];
    const seq = record.sequence;
    const focusIdx = currentEntry?.seqIndex ?? 0;
    const windowSize = 20;
    const start = Math.max(0, Math.min(seq.length - windowSize, focusIdx - 8));
    const end = Math.min(seq.length, start + windowSize);
    const items: Array<{ idx: number; ch: string; color: string; active: boolean }> = [];
    for (let i = start; i < end; i += 1) {
      const ch = seq[i];
      const style = getStyleForSequenceSymbol(ch, record.sequenceType, artSettings);
      const isActive = currentEntry
        ? codonEntries
          ? codonEntries.some((c) => c.seqIndex === i)
          : currentEntry.seqIndex === i
        : false;
      items.push({ idx: i, ch, color: style.color, active: isActive });
    }
    return items;
  })();

  return (
    <main className="preview-stage" aria-label="Artwork exhibition stage">
      <ShaderBackdrop
        mode={artSettings.shader ?? 'none'}
        colors={shaderColors}
        darkMode={darkMode}
        layer="backdrop"
        beatEnergyRef={beatEnergyRef}
        melodyEnergyRef={melodyEnergyRef}
        activePointRef={activePointRef}
        className="stage-shader-backdrop"
      />

      {/* Archival drafting registration ticks */}
      <span className="reg-mark tl" aria-hidden="true" />
      <span className="reg-mark tr" aria-hidden="true" />
      <span className="reg-mark bl" aria-hidden="true" />
      <span className="reg-mark br" aria-hidden="true" />

      {/* Top subtle telemetry bar over drafting mat */}
      <div className="stage-meta-strip">
        <span className="stage-mode-tag">
          {getModeLabel(artSettings.mode)}
          {renderResult ? ` · ${renderResult.summary.plotted} plotted` : ''}
          {artSettings.mode === 'chord_projection' && structureStatus === 'loading'
            ? ' · Fetching AlphaFold 3D…'
            : renderResult?.summary.contactBadge
              ? ` · ${renderResult.summary.contactBadge}`
              : ''}
        </span>
        {renderResult?.summary.warning ? (
          <span className="stage-warning">{renderResult.summary.warning}</span>
        ) : null}
        {palette ? (
          <span className="stage-music-tag">
            {palette.rootName} {palette.scaleName} · {liveBpm ?? Math.round(getEffectiveMoodBpm(palette.bpm, mood))} BPM
          </span>
        ) : null}
      </div>

      <div className="stage-canvas-host">
        {record ? (
          <div
            className={`stage-plate-wrap${previewDragging ? ' dragging' : ''}`}
            style={{ transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewScale})` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={onResetView}
            title="Drag to pan · Double-click to reset view"
          >
            <div
              ref={svgBoxRef}
              className={`stage-svg-box${isPlaying ? ' audio-live' : ''}${artSettings.transparentPlate ? ' glass-plate' : ''}`}
              style={{ aspectRatio: `${layout.widthPx} / ${layout.heightPx}` }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${layout.widthPx} ${layout.heightPx}`}
                data-art-mode={artSettings.mode}
                role="img"
                aria-label="Sequence art preview"
                width="100%"
                height="100%"
                preserveAspectRatio="xMidYMid meet"
              >
                {renderSvgFinishDefs(artSettings.svgFinish, uid)}
                {artSettings.transparentPlate ? null : renderSurface(layout.widthPx, layout.heightPx, artSettings.canvasBg)}

                <g filter={filterId ? `url(#${filterId})` : undefined}>{renderResult?.nodes}</g>

                <SonificationHighlight
                  entry={currentEntry}
                  mode={artSettings.mode}
                  paletteColors={shaderColors}
                  codonEntries={codonEntries}
                  recentTrail={recentTrail}
                  strikeId={strikeId}
                  strikeDuration={strikeDuration}
                  drumHits={activeDrumHits}
                  darkCanvas={effectiveDarkCanvas}
                />

                {artSettings.showArtBorder ? (
                  <rect
                    x={layout.artRect.x}
                    y={layout.artRect.y}
                    width={layout.artRect.width}
                    height={layout.artRect.height}
                    fill="none"
                    stroke={effectiveDarkCanvas ? 'rgba(244, 240, 232, 0.16)' : 'rgba(23, 22, 20, 0.14)'}
                    strokeWidth={Math.max(1, Math.round(layout.widthPx * 0.001))}
                  />
                ) : null}

                {legendLayout ? (
                  <SvgLegend
                    legendLayout={legendLayout}
                    legendEntries={legendEntries}
                    record={record}
                    artSettings={artSettings}
                    wangTerrainStates={wangTerrainStates}
                    layoutWidthPx={layout.widthPx}
                    darkMode={effectiveDarkCanvas}
                    onStartDrag={onStartLegendDrag}
                    onMoveDrag={onMoveLegendDrag}
                    onEndDrag={onEndLegendDrag}
                  />
                ) : null}
              </svg>

              {artSettings.shader && artSettings.shader !== 'none' && artSettings.shaderOverlay !== false ? (
                <ShaderBackdrop
                  mode={artSettings.shader}
                  colors={shaderColors}
                  darkMode={effectiveDarkCanvas}
                  layer="overlay"
                  beatEnergyRef={beatEnergyRef}
                  melodyEnergyRef={melodyEnergyRef}
                  activePointRef={activePointRef}
                  className={`art-shader-overlay${effectiveDarkCanvas ? ' dark' : ' light'}`}
                />
              ) : null}
            </div>
          </div>
        ) : (
          <div className="stage-empty">
            <h2>Select or paste a sequence</h2>
            <p>Choose an archive specimen, upload FASTA, or fetch directly from UniProt or NCBI.</p>
          </div>
        )}
      </div>

      {/* Live sequence tape + unobtrusive floating bottom dock */}
      <div className="stage-bottom-bar">
        {tapeWindow.length > 0 ? (
          <div className="sequence-tape" aria-label="Sequence tape">
            <span className="tape-pos">
              {currentEntry ? `#${currentEntry.seqIndex + 1}` : '1..'}
            </span>
            <div className="tape-cells">
              {tapeWindow.map((item) => (
                <span
                  key={item.idx}
                  className={`tape-cell${item.active ? ' active' : ''}`}
                  style={{ '--cell-color': item.color } as React.CSSProperties}
                  title={`Position ${item.idx + 1}: ${item.ch}`}
                >
                  {item.ch}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="stage-dock">
          <button
            type="button"
            className={`dock-btn dock-play${isPlaying ? ' playing' : ''}`}
            onClick={onTogglePlay}
            disabled={!record}
            title={isPlaying ? 'Pause sonification (Space)' : 'Listen to sequence (Space)'}
          >
            {isPlaying ? '■ Stop' : '▶ Listen'}
          </button>

          <select
            className="dock-select"
            aria-label="Audio mood"
            value={mood}
            onChange={(e) => onChangeMood(e.target.value as SonificationMood)}
          >
            {SONIFICATION_MOOD_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <span className="dock-divider" />

          <button type="button" className="dock-icon-btn" onClick={() => onZoom(-0.2)} aria-label="Zoom out">
            −
          </button>
          <span className="dock-zoom-val">{Math.round(previewScale * 100)}%</span>
          <button type="button" className="dock-icon-btn" onClick={() => onZoom(0.2)} aria-label="Zoom in">
            +
          </button>
          {!previewIsDefault ? (
            <button type="button" className="dock-btn" onClick={onResetView}>
              Fit
            </button>
          ) : null}

          <span className="dock-divider" />

          <button
            type="button"
            className="dock-btn dock-tv"
            onClick={onLaunchJukebox}
            disabled={!record}
            title="Enter Fullscreen Jukebox Party TV mode (J)"
          >
            TV Mode
          </button>
        </div>
      </div>
    </main>
  );
}
