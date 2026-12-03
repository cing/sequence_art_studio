import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AMINO_ACIDS_20, PROTEIN_STYLE_SCHEMES, buildProteinStyleMapFromScheme } from './lib/aa-map';
import {
  alignStructureToSequence,
  fetchAlphaFoldStructure,
  getCachedAlphaFoldStructure,
  isLikelyUniProtAccession,
  parsePdbStructure,
  type ProteinStructure3D,
} from './lib/alphafold';
import { extractDominantPalette } from './lib/color-utils';
import {
  CUSTOM_DNA_SCHEME_ID,
  CUSTOM_PROTEIN_SCHEME_ID,
  DEFAULT_EXPORT_SETTINGS,
  createDefaultArtSettings,
  deriveMetadata,
  fromFastaEntry,
  toFileName,
  type MetadataFields,
} from './lib/defaults';
import { DNA_STYLE_SCHEMES, DNA_SYMBOLS, buildDnaStyleMapFromScheme } from './lib/dna-map';
import { parseFasta } from './lib/fasta';
import { buildLayout, getPrintPreset } from './lib/layout';
import { buildLegendEntries, computeLegendLayout } from './lib/legend-layout';
import { fetchNcbiNucleotide } from './lib/ncbi-nucleotide';
import { SHOWCASE_SPECIMENS, specimenToSequenceRecord } from './lib/showcase-sequences';
import { getStyleForSequenceSymbol } from './lib/style-map';
import { fetchHumanDiscoveryBatch, fetchUniProt } from './lib/uniprot';
import { clamp } from './lib/utils';
import { exportPdf, exportPng, exportSvg } from './export/exporters';
import { renderArt } from './renderers';
import { buildWangSymbolProfiles, resolveWangTerrainStates } from './renderers/wangMaze';
import {
  JUKEBOX_SCENES,
  applyJukeboxScene,
  generateRemixScene,
  orderTracksByTempoWave,
  pickNextMoodInWave,
  pickNextTrackByTempo,
  useSonification,
  type MoodCycleSetting,
} from './sonification';
import { JukeboxTvMode, computeTvArtRect, isFullBleedTvMode } from './components/JukeboxTvMode';
import type { ActiveShaderPoint } from './components/ShaderBackdrop';
import { PreviewStage } from './components/PreviewStage';
import { StudioSidebar, type SidebarTab } from './components/StudioSidebar';
import { TopBar } from './components/TopBar';
import type {
  ArtMode,
  ArtSettings,
  ExportSettings,
  FastaEntry,
  ResidueStyle,
  SequenceInputSource,
  SequenceRecord,
  SequenceType,
  SonificationMood,
} from './types';

const PREVIEW_ZOOM_MIN = 0.5;
const PREVIEW_ZOOM_MAX = 4;

function App() {
  const initialSpecimen = SHOWCASE_SPECIMENS[0];
  const initialRecord = specimenToSequenceRecord(initialSpecimen);

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('form');
  const [inputMode, setInputMode] = useState<'curated' | 'fasta_file' | 'fasta_text' | 'accession'>('curated');
  const [accessionProvider, setAccessionProvider] = useState<'uniprot' | 'ncbi_nucleotide'>('uniprot');
  const [artSettings, setArtSettings] = useState<ArtSettings>(() => createDefaultArtSettings());
  const [exportSettings, setExportSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);

  const [activeSpecimenId, setActiveSpecimenId] = useState<string | null>(initialSpecimen.id);
  const [record, setRecord] = useState<SequenceRecord | null>(initialRecord);
  const [metadata, setMetadata] = useState<MetadataFields>(() => deriveMetadata(initialRecord));

  const [fastaText, setFastaText] = useState('');
  const [fastaEntries, setFastaEntries] = useState<FastaEntry[]>([]);
  const [selectedFastaIndex, setSelectedFastaIndex] = useState(0);
  const [accessionInput, setAccessionInput] = useState('');

  const [inputError, setInputError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [alphaFoldStructure, setAlphaFoldStructure] = useState<ProteinStructure3D | null>(null);
  const [uploadedStructure, setUploadedStructure] = useState<ProteinStructure3D | null>(null);
  const [structureStatus, setStructureStatus] = useState<'idle' | 'loading' | 'loaded' | 'unavailable'>('idle');

  const [previewScale, setPreviewScale] = useState(1);
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
  const [previewDragging, setPreviewDragging] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  // Audio & Jukebox Party TV state
  const [mood, setMood] = useState<SonificationMood>('downtempo');
  const [moodCycle, setMoodCycle] = useState<MoodCycleSetting>('60');
  const [volume, setVolume] = useState(0.68);
  const [jukeboxActive, setJukeboxActive] = useState(false);
  const [jukeboxAutoCycle, setJukeboxAutoCycle] = useState(true);
  const [jukeboxShuffle, setJukeboxShuffle] = useState(false);
  const [remixMode, setRemixMode] = useState(true);
  const [activeSceneLabel, setActiveSceneLabel] = useState(JUKEBOX_SCENES[0].label);
  const [endlessDiscovery, setEndlessDiscovery] = useState(true);
  const [discoveringProteins, setDiscoveringProteins] = useState(false);
  const [styleIntervalSec, setStyleIntervalSec] = useState(18);
  const [jukeboxPlaylist, setJukeboxPlaylist] = useState<SequenceRecord[]>(() =>
    orderTracksByTempoWave(
      SHOWCASE_SPECIMENS.map(specimenToSequenceRecord),
      SHOWCASE_SPECIMENS[0].accession,
    ),
  );
  const [jukeboxTrackIdx, setJukeboxTrackIdx] = useState(0);
  const [jukeboxSceneIdx, setJukeboxSceneIdx] = useState(0);
  const [tvViewport, setTvViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? Math.max(640, window.innerWidth) : 1920,
    height: typeof window !== 'undefined' ? Math.max(400, window.innerHeight) : 1080,
  }));

  useEffect(() => {
    if (!jukeboxActive) return;
    const syncViewport = () => {
      setTvViewport({
        width: Math.max(640, window.innerWidth),
        height: Math.max(400, window.innerHeight),
      });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, [jukeboxActive]);

  const savedStudioSettingsRef = useRef<ArtSettings | null>(null);
  const styleTickCountRef = useRef(0);
  const shuffleStepRef = useRef(0);
  const moodStepRef = useRef(Math.floor(Date.now() % 10000));
  const moodDirectionRef = useRef<1 | -1>(1);
  const recentMoodsRef = useRef<SonificationMood[]>([]);
  const trackTempoDirRef = useRef<1 | -1>(1);
  const recentTrackIndicesRef = useRef<number[]>([]);
  const moodRef = useRef<SonificationMood>(mood);
  moodRef.current = mood;
  const moodCycleRef = useRef<MoodCycleSetting>(moodCycle);
  moodCycleRef.current = moodCycle;
  const jukeboxPlaylistRef = useRef<SequenceRecord[]>(jukeboxPlaylist);
  jukeboxPlaylistRef.current = jukeboxPlaylist;
  const proteomeLoadedRef = useRef(false);
  const discoveryCursorRef = useRef<string | null>(null);
  const discoveryInFlightRef = useRef(false);
  const jukeboxSceneIdxRef = useRef(0);
  const jukeboxTrackIdxRef = useRef(0);
  const remixModeRef = useRef(remixMode);
  remixModeRef.current = remixMode;
  const remixCounterRef = useRef(Math.floor(Date.now() % 100000));
  const recentRemixModesRef = useRef<ArtMode[]>([]);
  const recentRemixSchemesRef = useRef<string[]>([]);
  const currentArtModeRef = useRef(artSettings.mode);
  currentArtModeRef.current = artSettings.mode;
  const pendingAutoAdvanceRef = useRef(false);
  const pendingMoodAdvanceRef = useRef(false);
  const pendingTrackSwitchRef = useRef<1 | -1 | null>(null);
  const isPlayingRef = useRef(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const uidRef = useRef(`seq-art-${Math.random().toString(36).slice(2, 9)}`);
  const beatEnergyRef = useRef(0);
  const melodyEnergyRef = useRef(0);
  const activePointRef = useRef<ActiveShaderPoint>({ nx: 0.5, ny: 0.5, energy: 0 });

  const previewDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const legendDragRef = useRef<{
    mode: 'move' | 'resize';
    pointerId: number;
    startX: number;
    startY: number;
    scaleToSvgX: number;
    scaleToSvgY: number;
    startOffsetX: number;
    startOffsetY: number;
    startWidthScale: number;
    startHeightScale: number;
    startBoxWidth: number;
    startBoxHeight: number;
    maxOffsetX: number;
    maxOffsetY: number;
  } | null>(null);

  // Sync theme ground/ink when toggling Archival Paper vs Darkroom mode outside Jukebox
  const prevDarkModeRef = useRef(darkMode);
  useEffect(() => {
    if (prevDarkModeRef.current === darkMode || jukeboxActive) {
      prevDarkModeRef.current = darkMode;
      return;
    }
    prevDarkModeRef.current = darkMode;
    setArtSettings((current) => ({
      ...current,
      canvasBg: darkMode ? '#07090f' : '#fbf9f4',
      shader: darkMode
        ? current.shader === 'risograph_light' || current.shader === 'none'
          ? 'bioluminescent_caustics'
          : current.shader
        : current.shader === 'bioluminescent_caustics'
          ? 'risograph_light'
          : current.shader,
      legend: {
        ...current.legend,
        textColor: darkMode ? '#eae6dd' : '#171614',
      },
    }));
  }, [darkMode, jukeboxActive]);

  // Load sequence from URL query params (?uniprot=P69905 or ?ncbi=NM_000546.6) on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const uniprotId = params.get('uniprot');
    const ncbiId = params.get('ncbi');
    if (!uniprotId && !ncbiId) return;

    const accession = (uniprotId ?? ncbiId)!;
    const provider: 'uniprot' | 'ncbi_nucleotide' = uniprotId ? 'uniprot' : 'ncbi_nucleotide';

    setSidebarTab('sequence');
    setInputMode('accession');
    setAccessionProvider(provider);
    setAccessionInput(accession);

    (async () => {
      try {
        setLoadingRemote(true);
        if (provider === 'uniprot') {
          const remote = await fetchUniProt(accession);
          const nextRecord: SequenceRecord = {
            sequence: remote.sequence,
            sequenceType: 'protein',
            accession: remote.accession,
            geneName: remote.geneName,
            proteinName: remote.proteinName,
            displayName: remote.proteinName ?? remote.geneName ?? remote.accession,
            organism: remote.organism,
            source: 'uniprot',
          };
          setActiveSpecimenId(null);
          setRecord(nextRecord);
          setMetadata(deriveMetadata(nextRecord));
          setStatus(`Loaded UniProt ${remote.accession} (protein).`);
        } else {
          const remote = await fetchNcbiNucleotide(accession);
          const nextRecord: SequenceRecord = {
            sequence: remote.sequence,
            sequenceType: 'dna',
            accession: remote.accession,
            displayName: remote.title ?? remote.accession,
            organism: remote.organism,
            source: 'ncbi_nucleotide',
          };
          setActiveSpecimenId(null);
          setRecord(nextRecord);
          setMetadata(deriveMetadata(nextRecord));
          setStatus(`Loaded NCBI nucleotide ${remote.accession} (DNA).`);
        }
        setInputError(null);
      } catch (error) {
        setInputError(error instanceof Error ? error.message : 'Failed to load accession from URL.');
      } finally {
        setLoadingRemote(false);
      }
    })();
  }, []);

  const activeSequenceType: SequenceType = record?.sequenceType ?? 'protein';
  const activeStructure3d: ProteinStructure3D | null =
    activeSequenceType === 'protein' ? (uploadedStructure ?? alphaFoldStructure) : null;

  // Clear custom uploaded PDB override whenever the user switches to a different sequence
  const recordSeqIdentity = `${record?.accession ?? ''}::${record?.sequence ?? ''}`;
  const prevRecordIdentityRef = useRef(recordSeqIdentity);
  useEffect(() => {
    if (prevRecordIdentityRef.current !== recordSeqIdentity) {
      prevRecordIdentityRef.current = recordSeqIdentity;
      setUploadedStructure((prev) => {
        if (!prev || !record || record.sequenceType !== 'protein') return null;
        const aligned = alignStructureToSequence(prev, record.sequence);
        const mappedCount = aligned.filter(Boolean).length;
        return mappedCount >= 6 ? prev : null;
      });
    }
  }, [recordSeqIdentity, record]);

  // Fetch AlphaFold DB 3D structure on the fly when Contact Chords or Jukebox TV is active
  const wantSpatial3d =
    record?.sequenceType === 'protein' &&
    artSettings.chord?.contactSource !== 'heuristic' &&
    (artSettings.mode === 'chord_projection' || jukeboxActive);

  useEffect(() => {
    if (uploadedStructure) {
      setStructureStatus('loaded');
      return;
    }
    const acc = record?.accession;
    if (!record || record.sequenceType !== 'protein' || !isLikelyUniProtAccession(acc)) {
      setAlphaFoldStructure(null);
      setStructureStatus('unavailable');
      return;
    }

    const cached = getCachedAlphaFoldStructure(acc);
    if (cached !== undefined) {
      setAlphaFoldStructure(cached);
      setStructureStatus(cached ? 'loaded' : 'unavailable');
      return;
    }

    if (!wantSpatial3d) {
      setAlphaFoldStructure(null);
      setStructureStatus('idle');
      return;
    }

    let cancelled = false;
    setAlphaFoldStructure(null);
    setStructureStatus('loading');

    void fetchAlphaFoldStructure(acc!).then((structure) => {
      if (cancelled) return;
      setAlphaFoldStructure(structure);
      setStructureStatus(structure ? 'loaded' : 'unavailable');
    });

    return () => {
      cancelled = true;
    };
  }, [record?.accession, record?.sequenceType, wantSpatial3d, uploadedStructure]);

  const layout = useMemo(
    () => buildLayout(exportSettings.presetId, artSettings.legend),
    [artSettings.legend, exportSettings.presetId],
  );

  // Single unified synchronous model build for Studio or Jukebox TV (eliminates 1-frame stale playback coordinates)
  const renderResult = useMemo(() => {
    if (!record || jukeboxActive) return null;
    return renderArt(record.sequence, record.sequenceType, layout.artRect, artSettings, uidRef.current, {
      structure3d: activeStructure3d,
    });
  }, [record, layout.artRect, artSettings, jukeboxActive, activeStructure3d]);

  const tvIsFullBleed = isFullBleedTvMode(artSettings);
  const tvArtRect = useMemo(
    () => computeTvArtRect(tvViewport.width, tvViewport.height, artSettings),
    [tvViewport.width, tvViewport.height, artSettings],
  );

  const tvRenderResult = useMemo(() => {
    if (!record || !jukeboxActive) return null;
    return renderArt(record.sequence, record.sequenceType, tvArtRect, artSettings, `${uidRef.current}-tv`, {
      structure3d: activeStructure3d,
    });
  }, [record, tvArtRect, artSettings, jukeboxActive, activeStructure3d]);

  const activePlaybackMap = jukeboxActive
    ? (tvRenderResult?.playbackEntries ?? null)
    : (renderResult?.playbackEntries ?? null);

  const handleEnergyPulse = useCallback((beat: number, melody: number) => {
    beatEnergyRef.current = Math.max(beatEnergyRef.current, beat);
    melodyEnergyRef.current = Math.max(melodyEnergyRef.current, melody);
  }, []);

  const barDownbeatHandlerRef = useRef<() => void>(() => {});
  const handleBarDownbeat = useCallback(() => {
    barDownbeatHandlerRef.current();
  }, []);

  const {
    isPlaying,
    currentEntry,
    codonEntries,
    recentTrail,
    strikeId,
    strikeDuration,
    activeDrumHits,
    palette,
    liveBpm,
    toggle: toggleSonification,
    play: playSonification,
    stop: stopSonification,
  } = useSonification(activePlaybackMap, record?.sequenceType ?? 'protein', record?.sequence ?? '', {
    mood,
    volume,
    onEnergyPulse: handleEnergyPulse,
    onBarDownbeat: handleBarDownbeat,
  });
  isPlayingRef.current = isPlaying;

  // Feed exact normalized coordinates of the struck glyph into the WebGL shader light field
  useEffect(() => {
    if (!currentEntry || !isPlaying) {
      activePointRef.current.energy = 0;
      return;
    }
    const vbWidth = jukeboxActive ? tvViewport.width : layout.widthPx;
    const vbHeight = jukeboxActive ? tvViewport.height : layout.heightPx;
    activePointRef.current = {
      nx: clamp(currentEntry.cx / Math.max(1, vbWidth), 0, 1),
      ny: clamp(currentEntry.cy / Math.max(1, vbHeight), 0, 1),
      energy: 1,
    };
  }, [currentEntry, strikeId, isPlaying, jukeboxActive, tvViewport.width, tvViewport.height, layout.widthPx, layout.heightPx]);

  const shaderColors = useMemo<[string, string, string, string]>(() => {
    if (!record) return ['#2a9d8f', '#c8422b', '#24527a', '#e5a01d'];
    return extractDominantPalette(record.sequence, record.sequenceType, artSettings);
  }, [record, artSettings]);

  const dnaSymbolsInSequence = useMemo(() => {
    if (!record || record.sequenceType !== 'dna') return [...DNA_SYMBOLS];
    const present = new Set(record.sequence.toUpperCase().split(''));
    const filtered = DNA_SYMBOLS.filter((s) => present.has(s));
    return filtered.length > 0 ? filtered : [...DNA_SYMBOLS];
  }, [record]);

  const activeSymbols = useMemo(
    () => (activeSequenceType === 'dna' ? dnaSymbolsInSequence : [...AMINO_ACIDS_20]),
    [activeSequenceType, dnaSymbolsInSequence],
  );

  const wangLegendSymbols = useMemo(() => {
    if (!record) return activeSymbols;
    const present = new Set(record.sequence.toUpperCase().split(''));
    const filtered = activeSymbols.filter((s) => present.has(s));
    return filtered.length > 0 ? filtered : activeSymbols;
  }, [record, activeSymbols]);

  const wangTerrainStates = useMemo(
    () => resolveWangTerrainStates(activeSequenceType, artSettings, wangLegendSymbols),
    [activeSequenceType, artSettings, wangLegendSymbols],
  );

  const wangSymbolProfiles = useMemo(
    () => buildWangSymbolProfiles(activeSequenceType, wangTerrainStates, wangLegendSymbols),
    [activeSequenceType, wangTerrainStates, wangLegendSymbols],
  );

  const legendEntries = useMemo(
    () =>
      buildLegendEntries(
        activeSymbols,
        activeSequenceType,
        artSettings,
        wangLegendSymbols,
        wangTerrainStates,
        wangSymbolProfiles,
      ),
    [activeSymbols, activeSequenceType, artSettings, wangLegendSymbols, wangTerrainStates, wangSymbolProfiles],
  );

  const legendLayout = useMemo(
    () => computeLegendLayout(layout.legendRect, record, metadata, artSettings, legendEntries),
    [layout.legendRect, record, metadata, artSettings, legendEntries],
  );

  const wangPaletteEntries = useMemo(() => {
    if (artSettings.mode !== 'wang_maze') return [];
    const uniqueColorDrivers: string[] = [];
    const seenColors = new Set<string>();
    for (const symbol of wangLegendSymbols) {
      const style = getStyleForSequenceSymbol(symbol, activeSequenceType, artSettings);
      const colorKey = style.color.trim().toLowerCase();
      if (seenColors.has(colorKey)) continue;
      seenColors.add(colorKey);
      uniqueColorDrivers.push(symbol);
      if (uniqueColorDrivers.length >= wangTerrainStates.length) break;
    }
    return wangTerrainStates.map((color, index) => ({
      id: `w${index + 1}`,
      label: `W${index + 1}`,
      color,
      driverSymbol: uniqueColorDrivers[index] ?? null,
    }));
  }, [artSettings, wangLegendSymbols, activeSequenceType, wangTerrainStates]);

  function resetPreviewView(): void {
    previewDragRef.current = null;
    setPreviewDragging(false);
    setPreviewScale(1);
    setPreviewPan({ x: 0, y: 0 });
  }

  function clearUrlParams(): void {
    const url = new URL(window.location.href);
    if (url.searchParams.has('uniprot') || url.searchParams.has('ncbi')) {
      url.searchParams.delete('uniprot');
      url.searchParams.delete('ncbi');
      window.history.replaceState(null, '', url.toString());
    }
  }

  const selectSpecimenByIndex = useCallback((index: number, applyRecommendedStyle = false) => {
    const wrapped = ((index % SHOWCASE_SPECIMENS.length) + SHOWCASE_SPECIMENS.length) % SHOWCASE_SPECIMENS.length;
    const spec = SHOWCASE_SPECIMENS[wrapped];
    const nextRecord = specimenToSequenceRecord(spec);
    jukeboxTrackIdxRef.current = wrapped;
    setJukeboxTrackIdx(wrapped);
    setActiveSpecimenId(spec.id);
    setRecord(nextRecord);
    setMetadata(deriveMetadata(nextRecord));
    setInputError(null);
    setStatus(`Loaded ${spec.displayName} (${spec.accession}).`);
    clearUrlParams();

    if (applyRecommendedStyle) {
      setArtSettings((cur) => ({
        ...cur,
        mode: spec.recommendedMode,
        ...(spec.sequenceType === 'dna'
          ? {
              dnaSchemeId: spec.recommendedSchemeId,
              dnaResidueStyles: buildDnaStyleMapFromScheme(spec.recommendedSchemeId),
            }
          : {
              proteinSchemeId: spec.recommendedSchemeId,
              proteinResidueStyles: buildProteinStyleMapFromScheme(spec.recommendedSchemeId),
            }),
      }));
    }
  }, []);

  const handleSelectSpecimen = useCallback(
    (specimenId: string) => {
      const idx = SHOWCASE_SPECIMENS.findIndex((s) => s.id === specimenId);
      if (idx >= 0) {
        selectSpecimenByIndex(idx, false);
        resetPreviewView();
      }
    },
    [selectSpecimenByIndex],
  );

  // Jukebox TV mode transitions
  const enterJukeboxMode = useCallback(() => {
    if (!record) selectSpecimenByIndex(0, false);
    savedStudioSettingsRef.current = artSettings;
    styleTickCountRef.current = 0;

    const foundIdx = record?.accession
      ? jukeboxPlaylistRef.current.findIndex((item) => item.accession === record.accession)
      : -1;
    const currentIdx = foundIdx >= 0 ? foundIdx : 0;
    jukeboxTrackIdxRef.current = currentIdx;
    setJukeboxTrackIdx(currentIdx);
    recentTrackIndicesRef.current = [];
    pendingAutoAdvanceRef.current = false;
    pendingMoodAdvanceRef.current = false;
    pendingTrackSwitchRef.current = null;

    const seqType = record?.sequenceType ?? 'protein';
    const startScene = remixModeRef.current
      ? generateRemixScene(null, seqType, ++remixCounterRef.current, [], [])
      : JUKEBOX_SCENES[jukeboxSceneIdxRef.current % JUKEBOX_SCENES.length];
    recentRemixModesRef.current = [startScene.mode];
    recentRemixSchemesRef.current = [seqType === 'dna' ? startScene.dnaSchemeId : startScene.proteinSchemeId];
    currentArtModeRef.current = startScene.mode;
    setActiveSceneLabel(startScene.label);
    setArtSettings((cur) => applyJukeboxScene(cur, startScene, seqType));
    setJukeboxActive(true);
    playSonification();

    // Request native fullscreen softly when supported; falls back cleanly to viewport-filling TV stage
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {
        /* ignore embedded/headless fullscreen denial */
      });
    }
  }, [record, artSettings, activeSpecimenId, jukeboxSceneIdx, playSonification, selectSpecimenByIndex]);

  const exitJukeboxMode = useCallback(() => {
    setJukeboxActive(false);
    stopSonification();
    if (savedStudioSettingsRef.current) {
      setArtSettings(savedStudioSettingsRef.current);
      savedStudioSettingsRef.current = null;
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {
        /* ignore */
      });
    }
  }, [stopSonification]);

  const fetchMoreUniProtProteins = useCallback(async () => {
    if (discoveryInFlightRef.current) return;
    discoveryInFlightRef.current = true;
    setDiscoveringProteins(true);
    try {
      const batch = await fetchHumanDiscoveryBatch(discoveryCursorRef.current, 20);
      discoveryCursorRef.current = batch.nextCursorUrl;
      const incoming: SequenceRecord[] = batch.records.map((remote) => ({
        sequence: remote.sequence,
        sequenceType: 'protein',
        accession: remote.accession,
        proteinName: remote.proteinName,
        geneName: remote.geneName,
        displayName: remote.proteinName ?? remote.geneName ?? remote.accession,
        organism: remote.organism ?? 'Homo sapiens',
        source: 'uniprot',
      }));
      if (incoming.length > 0) {
        setJukeboxPlaylist((prev) => {
          const seen = new Set(prev.map((item) => item.accession?.toUpperCase()).filter(Boolean));
          const fresh = incoming.filter((item) => !item.accession || !seen.has(item.accession.toUpperCase()));
          if (fresh.length === 0) return prev;
          const curIdx = Math.max(0, Math.min(prev.length - 1, jukeboxTrackIdxRef.current));
          const anchorAcc = prev[curIdx]?.accession;
          const prefix = prev.slice(0, curIdx);
          const smoothedTail = orderTracksByTempoWave([...prev.slice(curIdx), ...fresh], anchorAcc);
          return [...prefix, ...smoothedTail];
        });
      }
    } catch {
      /* gracefully continue cycling over the 100+ local curated catalog if offline */
    } finally {
      discoveryInFlightRef.current = false;
      setDiscoveringProteins(false);
    }
  }, []);

  // Lazily hydrate the 91-protein precomputed human proteome catalog as soon as Jukebox TV opens
  useEffect(() => {
    if (!jukeboxActive || proteomeLoadedRef.current) return;
    proteomeLoadedRef.current = true;
    void import('./lib/human-proteome-catalog')
      .then(({ HUMAN_PROTEOME_CATALOG, proteomeEntryToRecord }) => {
        const expanded = HUMAN_PROTEOME_CATALOG.map(proteomeEntryToRecord);
        setJukeboxPlaylist((prev) => {
          const seen = new Set(prev.map((item) => item.accession?.toUpperCase()).filter(Boolean));
          const fresh = expanded.filter((item) => !item.accession || !seen.has(item.accession.toUpperCase()));
          if (fresh.length === 0) return prev;
          const curIdx = Math.max(0, Math.min(prev.length - 1, jukeboxTrackIdxRef.current));
          const anchorAcc = prev[curIdx]?.accession;
          const prefix = prev.slice(0, curIdx);
          const smoothedTail = orderTracksByTempoWave([...prev.slice(curIdx), ...fresh], anchorAcc);
          return [...prefix, ...smoothedTail];
        });
      })
      .catch(() => {
        proteomeLoadedRef.current = false;
      });
  }, [jukeboxActive]);

  const loadPlaylistTrack = useCallback((index: number) => {
    const list = jukeboxPlaylistRef.current;
    if (list.length === 0) return null;
    const wrapped = ((index % list.length) + list.length) % list.length;
    const nextRecord = list[wrapped];
    jukeboxTrackIdxRef.current = wrapped;
    setJukeboxTrackIdx(wrapped);
    const matchingShowcase = SHOWCASE_SPECIMENS.find((s) => s.accession === nextRecord.accession);
    setActiveSpecimenId(matchingShowcase?.id ?? null);
    setRecord(nextRecord);
    setMetadata(deriveMetadata(nextRecord));
    setInputError(null);
    clearUrlParams();
    return nextRecord;
  }, []);

  const applyNextJukeboxVisual = useCallback((seqType: SequenceType, forceRemix = false) => {
    if (forceRemix || remixModeRef.current) {
      remixCounterRef.current += 1;
      const remixScene = generateRemixScene(
        currentArtModeRef.current,
        seqType,
        remixCounterRef.current,
        recentRemixModesRef.current,
        recentRemixSchemesRef.current,
      );
      const prevBag = recentRemixModesRef.current;
      recentRemixModesRef.current = prevBag.length >= 10 ? [remixScene.mode] : [...prevBag, remixScene.mode];
      const activeScheme = seqType === 'dna' ? remixScene.dnaSchemeId : remixScene.proteinSchemeId;
      recentRemixSchemesRef.current = [...recentRemixSchemesRef.current.slice(-4), activeScheme];
      currentArtModeRef.current = remixScene.mode;
      setActiveSceneLabel(remixScene.label);
      setArtSettings((cur) => applyJukeboxScene(cur, remixScene, seqType));
      return;
    }
    const next = (jukeboxSceneIdxRef.current + 1) % JUKEBOX_SCENES.length;
    jukeboxSceneIdxRef.current = next;
    setJukeboxSceneIdx(next);
    const scene = JUKEBOX_SCENES[next];
    setActiveSceneLabel(scene.label);
    setArtSettings((cur) => applyJukeboxScene(cur, scene, seqType));
  }, []);

  const advanceJukeboxStyle = useCallback(() => {
    applyNextJukeboxVisual(record?.sequenceType ?? 'protein');
  }, [applyNextJukeboxVisual, record?.sequenceType]);

  const advanceJukeboxMood = useCallback(() => {
    moodStepRef.current += 1;
    const prevMood = moodRef.current;
    const { mood: nextMood, direction: nextDir } = pickNextMoodInWave(
      prevMood,
      moodDirectionRef.current,
      jukeboxShuffle,
      moodStepRef.current,
      recentMoodsRef.current,
    );
    recentMoodsRef.current = [...recentMoodsRef.current.slice(-5), prevMood];
    moodDirectionRef.current = nextDir;
    moodRef.current = nextMood;
    setMood(nextMood);
  }, [jukeboxShuffle]);

  const advanceJukeboxTrack = useCallback(
    (direction: 1 | -1 = 1) => {
      const list = jukeboxPlaylistRef.current;
      if (list.length === 0) return;

      shuffleStepRef.current += 1;
      styleTickCountRef.current = 0;
      pendingAutoAdvanceRef.current = false;
      pendingTrackSwitchRef.current = null;

      let nextIdx: number;
      if (direction === 1) {
        const picked = pickNextTrackByTempo(
          list,
          jukeboxTrackIdxRef.current,
          jukeboxShuffle,
          shuffleStepRef.current,
          trackTempoDirRef.current,
          recentTrackIndicesRef.current,
        );
        nextIdx = picked.index;
        trackTempoDirRef.current = picked.direction;
      } else {
        nextIdx = (jukeboxTrackIdxRef.current - 1 + list.length) % list.length;
      }

      recentTrackIndicesRef.current = [...recentTrackIndicesRef.current.slice(-17), jukeboxTrackIdxRef.current];

      const loaded = loadPlaylistTrack(nextIdx);
      if (!loaded) return;

      // Apply next visual scene (remixed or curated) cleanly with the incoming specimen's sequenceType
      applyNextJukeboxVisual(loaded.sequenceType);

      if (moodCycleRef.current === 'per_track') {
        advanceJukeboxMood();
      }

      // Continuously prefetch fresh 5/5 human proteins from UniProtKB whenever nearing the end of the queue
      if (endlessDiscovery && list.length - nextIdx <= 8) {
        void fetchMoreUniProtProteins();
      }
    },
    [jukeboxShuffle, loadPlaylistTrack, applyNextJukeboxVisual, advanceJukeboxMood, endlessDiscovery, fetchMoreUniProtProteins],
  );

  // Beat-quantized execution: runs queued style, protein, and music-mood transitions right on the musical downbeat
  barDownbeatHandlerRef.current = () => {
    if (!jukeboxActive) return;

    if (pendingMoodAdvanceRef.current) {
      pendingMoodAdvanceRef.current = false;
      advanceJukeboxMood();
    }

    if (pendingTrackSwitchRef.current !== null) {
      const dir = pendingTrackSwitchRef.current;
      pendingTrackSwitchRef.current = null;
      advanceJukeboxTrack(dir);
      return;
    }

    if (!pendingAutoAdvanceRef.current) return;
    pendingAutoAdvanceRef.current = false;
    styleTickCountRef.current += 1;
    if (styleTickCountRef.current >= 3) {
      styleTickCountRef.current = 0;
      advanceJukeboxTrack(1);
    } else {
      advanceJukeboxStyle();
    }
  };

  // Unattended Jukebox Party TV timer: arms style/protein transitions to fire quantized to the next musical downbeat
  useEffect(() => {
    if (!jukeboxActive || !jukeboxAutoCycle) {
      pendingAutoAdvanceRef.current = false;
      return;
    }
    const timer = window.setInterval(() => {
      if (isPlayingRef.current) {
        pendingAutoAdvanceRef.current = true;
      } else {
        styleTickCountRef.current += 1;
        if (styleTickCountRef.current >= 3) {
          styleTickCountRef.current = 0;
          advanceJukeboxTrack(1);
        } else {
          advanceJukeboxStyle();
        }
      }
    }, styleIntervalSec * 1000);

    return () => window.clearInterval(timer);
  }, [jukeboxActive, jukeboxAutoCycle, styleIntervalSec, advanceJukeboxStyle, advanceJukeboxTrack]);

  // Timed music mood evolution in Jukebox TV mode (quantized cleanly to bar downbeats)
  useEffect(() => {
    if (!jukeboxActive || moodCycle === 'off' || moodCycle === 'per_track') {
      pendingMoodAdvanceRef.current = false;
      return;
    }
    const seconds = Number(moodCycle);
    if (!Number.isFinite(seconds) || seconds <= 0) return;

    const timer = window.setInterval(() => {
      if (isPlayingRef.current) {
        pendingMoodAdvanceRef.current = true;
      } else {
        advanceJukeboxMood();
      }
    }, seconds * 1000);

    return () => window.clearInterval(timer);
  }, [jukeboxActive, moodCycle, advanceJukeboxMood]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && jukeboxActive) {
        e.preventDefault();
        exitJukeboxMode();
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleSonification();
      } else if (e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (jukeboxActive) exitJukeboxMode();
        else enterJukeboxMode();
      } else if (jukeboxActive && e.key === 'ArrowRight') {
        e.preventDefault();
        advanceJukeboxTrack(1);
      } else if (jukeboxActive && e.key === 'ArrowLeft') {
        e.preventDefault();
        advanceJukeboxTrack(-1);
      } else if (jukeboxActive && e.key.toLowerCase() === 's') {
        e.preventDefault();
        advanceJukeboxStyle();
      } else if (jukeboxActive && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRemixMode(true);
        remixModeRef.current = true;
        applyNextJukeboxVisual(record?.sequenceType ?? 'protein', true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jukeboxActive, exitJukeboxMode, enterJukeboxMode, toggleSonification, advanceJukeboxTrack, advanceJukeboxStyle, applyNextJukeboxVisual, record?.sequenceType]);

  function applyStyleScheme(schemeId: string): void {
    if (activeSequenceType === 'dna') {
      const scheme = DNA_STYLE_SCHEMES.find((item) => item.id === schemeId);
      setArtSettings((current) => ({
        ...current,
        dnaSchemeId: schemeId,
        dnaResidueStyles: buildDnaStyleMapFromScheme(schemeId),
      }));
      if (scheme) setStatus(`Applied ${scheme.label}.`);
      return;
    }

    const scheme = PROTEIN_STYLE_SCHEMES.find((item) => item.id === schemeId);
    setArtSettings((current) => ({
      ...current,
      proteinSchemeId: schemeId,
      proteinResidueStyles: buildProteinStyleMapFromScheme(schemeId),
    }));
    if (scheme) setStatus(`Applied ${scheme.label}.`);
  }

  function updateSymbolStyle(symbol: string, patch: Partial<ResidueStyle>): void {
    if (activeSequenceType === 'dna') {
      setArtSettings((current) => {
        const existing = current.dnaResidueStyles[symbol] ?? getStyleForSequenceSymbol(symbol, 'dna', current);
        return {
          ...current,
          dnaSchemeId: CUSTOM_DNA_SCHEME_ID,
          dnaResidueStyles: {
            ...current.dnaResidueStyles,
            [symbol]: { ...existing, ...patch, glyph: symbol },
          },
        };
      });
      return;
    }

    setArtSettings((current) => {
      const existing = current.proteinResidueStyles[symbol] ?? getStyleForSequenceSymbol(symbol, 'protein', current);
      return {
        ...current,
        proteinSchemeId: CUSTOM_PROTEIN_SCHEME_ID,
        proteinResidueStyles: {
          ...current.proteinResidueStyles,
          [symbol]: { ...existing, ...patch, glyph: symbol },
        },
      };
    });
  }

  async function loadFasta(rawInput: string, source: SequenceInputSource): Promise<void> {
    const parsed = parseFasta(rawInput);
    setFastaEntries(parsed.entries);
    setSelectedFastaIndex(0);

    const nextRecord = fromFastaEntry(parsed.entries[0], source);
    setActiveSpecimenId(null);
    setRecord(nextRecord);
    resetPreviewView();
    setMetadata(deriveMetadata(nextRecord));
    setInputError(null);
    setStatus(
      `Loaded ${parsed.entries.length} FASTA entr${parsed.entries.length === 1 ? 'y' : 'ies'} (${nextRecord.sequenceType.toUpperCase()}).`,
    );
  }

  async function handleFastaFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await loadFasta(text, 'fasta_file');
      clearUrlParams();
    } catch (error) {
      setInputError(error instanceof Error ? error.message : 'Failed to read FASTA file.');
    } finally {
      event.target.value = '';
    }
  }

  async function handleUploadPdbFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parsePdbStructure(text, {
        source: 'uploaded_pdb',
        modelId: file.name.replace(/\.pdb$/i, ''),
      });
      if (!parsed) {
        setInputError('Could not parse 3D protein coordinates from that PDB file.');
        return;
      }

      const alignedCount =
        record && record.sequenceType === 'protein'
          ? alignStructureToSequence(parsed, record.sequence).filter(Boolean).length
          : 0;

      if (!record || record.sequenceType !== 'protein' || alignedCount < 6) {
        const nextRecord: SequenceRecord = {
          sequence: parsed.sequence,
          sequenceType: 'protein',
          displayName: parsed.modelId,
          source: 'fasta_file',
        };
        setActiveSpecimenId(null);
        setRecord(nextRecord);
        setMetadata(deriveMetadata(nextRecord));
        resetPreviewView();
      }

      setUploadedStructure(parsed);
      setStructureStatus('loaded');
      setArtSettings((cur) => ({
        ...cur,
        mode: 'chord_projection',
        chord: {
          showContacts: true,
          ringStyle: cur.chord?.ringStyle ?? 'arc',
          arcOpacity: cur.chord?.arcOpacity ?? 0.52,
          contactSource: 'spatial_3d',
          distanceCutoff: cur.chord?.distanceCutoff ?? 8.0,
          minSeqSep: cur.chord?.minSeqSep ?? 6,
        },
      }));
      setInputError(null);
      setStatus(`Loaded 3D structure from ${file.name} (${parsed.residues.length} residues).`);
    } catch (error) {
      setInputError(error instanceof Error ? error.message : 'Failed to read PDB file.');
    } finally {
      event.target.value = '';
    }
  }

  async function handleParseFastaText(): Promise<void> {
    try {
      await loadFasta(fastaText, 'fasta_text');
      clearUrlParams();
    } catch (error) {
      setInputError(error instanceof Error ? error.message : 'Failed to parse FASTA text.');
    }
  }

  function handleFastaSelection(index: number): void {
    if (!fastaEntries[index]) return;
    setSelectedFastaIndex(index);
    const source: SequenceInputSource = inputMode === 'fasta_file' ? 'fasta_file' : 'fasta_text';
    const nextRecord = fromFastaEntry(fastaEntries[index], source);
    setActiveSpecimenId(null);
    setRecord(nextRecord);
    resetPreviewView();
    setMetadata(deriveMetadata(nextRecord));
    setInputError(null);
  }

  async function handleAccessionFetch(): Promise<void> {
    try {
      setLoadingRemote(true);
      if (accessionProvider === 'uniprot') {
        const remote = await fetchUniProt(accessionInput);
        const nextRecord: SequenceRecord = {
          sequence: remote.sequence,
          sequenceType: 'protein',
          accession: remote.accession,
          geneName: remote.geneName,
          proteinName: remote.proteinName,
          displayName: remote.proteinName ?? remote.geneName ?? remote.accession,
          organism: remote.organism,
          source: 'uniprot',
        };
        setActiveSpecimenId(null);
        setRecord(nextRecord);
        resetPreviewView();
        setMetadata(deriveMetadata(nextRecord));
        setStatus(`Loaded UniProt ${remote.accession} (protein).`);
        const url = new URL(window.location.href);
        url.searchParams.delete('ncbi');
        url.searchParams.set('uniprot', remote.accession);
        window.history.replaceState(null, '', url.toString());
      } else {
        const remote = await fetchNcbiNucleotide(accessionInput);
        const nextRecord: SequenceRecord = {
          sequence: remote.sequence,
          sequenceType: 'dna',
          accession: remote.accession,
          displayName: remote.title ?? remote.accession,
          organism: remote.organism,
          source: 'ncbi_nucleotide',
        };
        setActiveSpecimenId(null);
        setRecord(nextRecord);
        resetPreviewView();
        setMetadata(deriveMetadata(nextRecord));
        setStatus(`Loaded NCBI nucleotide ${remote.accession} (DNA).`);
        const url = new URL(window.location.href);
        url.searchParams.delete('uniprot');
        url.searchParams.set('ncbi', remote.accession);
        window.history.replaceState(null, '', url.toString());
      }
      setInputError(null);
    } catch (error) {
      setInputError(error instanceof Error ? error.message : 'Failed to load accession record.');
    } finally {
      setLoadingRemote(false);
    }
  }

  async function handleExport(): Promise<void> {
    const svg = svgRef.current;
    if (!svg || !record) return;

    const preset = getPrintPreset(exportSettings.presetId);
    const base = toFileName(metadata.title || metadata.accession || record.displayName || 'sequence-art');
    const includeLegend = artSettings.legend.enabled;

    try {
      setExporting(true);
      setStatus('Preparing plate export…');
      if (exportSettings.format === 'svg') {
        exportSvg(svg, `${base}.svg`, includeLegend);
      } else if (exportSettings.format === 'png') {
        await exportPng(svg, `${base}.png`, includeLegend, layout.widthPx, layout.heightPx, exportSettings.dpiScale);
      } else {
        await exportPdf(svg, `${base}.pdf`, includeLegend, preset.widthIn, preset.heightIn);
      }
      setStatus(`Exported ${base}.${exportSettings.format}`);
    } catch (error) {
      setInputError(error instanceof Error ? error.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }

  // Pan & Zoom handlers
  function zoomPreview(delta: number): void {
    setPreviewScale((current) => clamp(Number((current + delta).toFixed(3)), PREVIEW_ZOOM_MIN, PREVIEW_ZOOM_MAX));
  }

  function handlePreviewPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (!record) return;
    event.preventDefault();
    previewDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: previewPan.x,
      originY: previewPan.y,
    };
    setPreviewDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePreviewPointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = previewDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setPreviewPan({
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    });
  }

  function handlePreviewPointerEnd(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = previewDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    previewDragRef.current = null;
    setPreviewDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  // Legend move/resize with accurate screen-px -> SVG viewBox coordinate scaling
  function startLegendDrag(event: ReactPointerEvent<SVGGraphicsElement>, mode: 'move' | 'resize'): void {
    if (!legendLayout || !layout.legendRect) return;
    event.preventDefault();
    event.stopPropagation();

    const svgBounds = svgRef.current?.getBoundingClientRect();
    const scaleToSvgX = svgBounds && svgBounds.width > 0 ? layout.widthPx / svgBounds.width : 1;
    const scaleToSvgY = svgBounds && svgBounds.height > 0 ? layout.heightPx / svgBounds.height : 1;

    legendDragRef.current = {
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scaleToSvgX,
      scaleToSvgY,
      startOffsetX: artSettings.legend.xOffset,
      startOffsetY: artSettings.legend.yOffset,
      startWidthScale: artSettings.legend.widthScale,
      startHeightScale: artSettings.legend.heightScale,
      startBoxWidth: legendLayout.boxWidth,
      startBoxHeight: legendLayout.boxHeight,
      maxOffsetX: Math.max(0, (layout.legendRect.width - legendLayout.boxWidth) * 0.5),
      maxOffsetY: Math.max(0, (layout.legendRect.height - legendLayout.boxHeight) * 0.5),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleLegendDragPointerMove(event: ReactPointerEvent<SVGGraphicsElement>): void {
    const drag = legendDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();

    const dxSvg = (event.clientX - drag.startX) * drag.scaleToSvgX;
    const dySvg = (event.clientY - drag.startY) * drag.scaleToSvgY;

    if (drag.mode === 'move') {
      setArtSettings((current) => ({
        ...current,
        legend: {
          ...current.legend,
          xOffset: clamp(drag.startOffsetX + dxSvg, -drag.maxOffsetX, drag.maxOffsetX),
          yOffset: clamp(drag.startOffsetY + dySvg, -drag.maxOffsetY, drag.maxOffsetY),
        },
      }));
      return;
    }

    const widthDeltaScale = dxSvg / Math.max(80, drag.startBoxWidth);
    const heightDeltaScale = dySvg / Math.max(70, drag.startBoxHeight);
    setArtSettings((current) => ({
      ...current,
      legend: {
        ...current.legend,
        widthScale: clamp(drag.startWidthScale + widthDeltaScale, 0.55, 2.4),
        heightScale: clamp(drag.startHeightScale + heightDeltaScale, 0.6, 2.6),
      },
    }));
  }

  function handleLegendDragPointerEnd(event: ReactPointerEvent<SVGGraphicsElement>): void {
    const drag = legendDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    legendDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  if (jukeboxActive && record && tvRenderResult) {
    const fallbackScene = JUKEBOX_SCENES[jukeboxSceneIdx % JUKEBOX_SCENES.length];
    return (
      <JukeboxTvMode
        record={record}
        artSettings={artSettings}
        renderResult={tvRenderResult}
        viewportWidth={tvViewport.width}
        viewportHeight={tvViewport.height}
        isFullBleed={tvIsFullBleed}
        shaderColors={shaderColors}
        uid={uidRef.current}
        isPlaying={isPlaying}
        mood={mood}
        moodCycle={moodCycle}
        volume={volume}
        shuffle={jukeboxShuffle}
        remixMode={remixMode}
        autoCycle={jukeboxAutoCycle}
        endlessDiscovery={endlessDiscovery}
        discoveringProteins={discoveringProteins}
        styleIntervalSec={styleIntervalSec}
        trackLabelIndex={jukeboxTrackIdx}
        totalTracks={jukeboxPlaylist.length}
        sceneLabel={activeSceneLabel || fallbackScene.label}
        palette={palette}
        liveBpm={liveBpm}
        currentEntry={currentEntry}
        codonEntries={codonEntries}
        recentTrail={recentTrail}
        strikeId={strikeId}
        strikeDuration={strikeDuration}
        activeDrumHits={activeDrumHits}
        beatEnergyRef={beatEnergyRef}
        melodyEnergyRef={melodyEnergyRef}
        activePointRef={activePointRef}
        onTogglePlay={toggleSonification}
        onNextTrack={() => advanceJukeboxTrack(1)}
        onPrevTrack={() => advanceJukeboxTrack(-1)}
        onNextStyle={advanceJukeboxStyle}
        onChangeMood={setMood}
        onChangeMoodCycle={setMoodCycle}
        onChangeVolume={setVolume}
        onToggleShuffle={() => setJukeboxShuffle((s) => !s)}
        onToggleRemix={() => {
          setRemixMode((prev) => {
            const next = !prev;
            remixModeRef.current = next;
            if (next) {
              applyNextJukeboxVisual(record.sequenceType, true);
            }
            return next;
          });
        }}
        onToggleAutoCycle={() => setJukeboxAutoCycle((a) => !a)}
        onToggleEndlessDiscovery={() => {
          setEndlessDiscovery((prev) => {
            const next = !prev;
            if (next) void fetchMoreUniProtProteins();
            return next;
          });
        }}
        onChangeStyleInterval={setStyleIntervalSec}
        onExit={exitJukeboxMode}
      />
    );
  }

  const previewIsDefault =
    Math.abs(previewScale - 1) < 0.0001 && Math.abs(previewPan.x) < 0.1 && Math.abs(previewPan.y) < 0.1;

  return (
    <div className={`atelier-shell${darkMode ? ' dark' : ''}`}>
      <TopBar
        record={record}
        activeSpecimenId={activeSpecimenId}
        darkMode={darkMode}
        isPlaying={isPlaying}
        exporting={exporting}
        onSelectSpecimen={handleSelectSpecimen}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onLaunchJukebox={enterJukeboxMode}
        onQuickExport={handleExport}
      />

      <div className="atelier-workspace">
        <StudioSidebar
          activeTab={sidebarTab}
          onChangeTab={setSidebarTab}
          record={record}
          activeSpecimenId={activeSpecimenId}
          activeSequenceType={activeSequenceType}
          metadata={metadata}
          onChangeMetadata={(patch) => setMetadata((cur) => ({ ...cur, ...patch }))}
          inputMode={inputMode}
          onChangeInputMode={setInputMode}
          fastaText={fastaText}
          onChangeFastaText={setFastaText}
          fastaEntries={fastaEntries}
          selectedFastaIndex={selectedFastaIndex}
          onSelectFastaEntry={handleFastaSelection}
          onUploadFastaFile={handleFastaFile}
          onParseFastaText={handleParseFastaText}
          accessionProvider={accessionProvider}
          onChangeAccessionProvider={setAccessionProvider}
          accessionInput={accessionInput}
          onChangeAccessionInput={setAccessionInput}
          loadingRemote={loadingRemote}
          onFetchAccession={handleAccessionFetch}
          onSelectSpecimen={handleSelectSpecimen}
          artSettings={artSettings}
          onUpdateArtSettings={setArtSettings}
          onApplyStyleScheme={applyStyleScheme}
          onUpdateSymbolStyle={updateSymbolStyle}
          activeSymbols={activeSymbols}
          wangPaletteEntries={wangPaletteEntries}
          structure3d={activeStructure3d}
          structureStatus={structureStatus}
          onUploadPdbFile={handleUploadPdbFile}
          onClearUploadedPdb={() => setUploadedStructure(null)}
          exportSettings={exportSettings}
          onChangeExportSettings={setExportSettings}
          exporting={exporting}
          onExport={handleExport}
          mood={mood}
          onChangeMood={setMood}
          inputError={inputError}
          status={status}
        />

        <PreviewStage
          record={record}
          artSettings={artSettings}
          layout={layout}
          renderResult={renderResult}
          structureStatus={structureStatus}
          legendLayout={legendLayout}
          legendEntries={legendEntries}
          wangTerrainStates={wangTerrainStates}
          shaderColors={shaderColors}
          uid={uidRef.current}
          darkMode={darkMode}
          svgRef={svgRef}
          previewScale={previewScale}
          previewPan={previewPan}
          previewDragging={previewDragging}
          previewIsDefault={previewIsDefault}
          isPlaying={isPlaying}
          mood={mood}
          palette={palette}
          liveBpm={liveBpm}
          currentEntry={currentEntry}
          codonEntries={codonEntries}
          recentTrail={recentTrail}
          strikeId={strikeId}
          strikeDuration={strikeDuration}
          activeDrumHits={activeDrumHits}
          beatEnergyRef={beatEnergyRef}
          melodyEnergyRef={melodyEnergyRef}
          activePointRef={activePointRef}
          onPointerDown={handlePreviewPointerDown}
          onPointerMove={handlePreviewPointerMove}
          onPointerUp={handlePreviewPointerEnd}
          onResetView={resetPreviewView}
          onZoom={zoomPreview}
          onTogglePlay={toggleSonification}
          onChangeMood={setMood}
          onLaunchJukebox={enterJukeboxMode}
          onStartLegendDrag={startLegendDrag}
          onMoveLegendDrag={handleLegendDragPointerMove}
          onEndLegendDrag={handleLegendDragPointerEnd}
        />
      </div>
    </div>
  );
}

export default App;
