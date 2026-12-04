import type {
  ArtMode,
  ArtSettings,
  SequenceRecord,
  SequenceType,
  ShaderMode,
  ShapeKind,
  SonificationMood,
  SvgFinishMode,
  TruchetVariant,
  WangVariant,
} from '../types';
import { PROTEIN_STYLE_SCHEMES, buildProteinStyleMapFromScheme } from '../lib/aa-map';
import { DNA_STYLE_SCHEMES, buildDnaStyleMapFromScheme } from '../lib/dna-map';
import { getModeLabel } from '../lib/defaults';
import { deriveSequencePalette } from './sequencePalette';

export interface JukeboxScene {
  id: string;
  label: string;
  mode: ArtMode;
  proteinSchemeId: string;
  dnaSchemeId: string;
  shader: ShaderMode;
  svgFinish: SvgFinishMode;
  canvasBg: string;
  truchetVariant?: TruchetVariant;
  wangVariant?: WangVariant;
  wangTerrainCap?: number;
  wangLockSymbolTiles?: boolean;
  chordRingStyle?: 'arc' | 'helical';
  chordArcOpacity?: number;
  voronoiDistribution?: 'phyllotaxis' | 'jitter_grid';
  voronoiGroutWidth?: number;
  voronoiInnerFacet?: boolean;
  hilbertWallOpacity?: number;
  hilbertRoundedCorners?: boolean;
  hilbertShowNodes?: boolean;
  celticRibbonWidth?: number;
  glyphUniformShape?: boolean;
  glyphShape?: ShapeKind;
  scale?: number;
  spacing?: number;
  density?: number;
  jitter?: number;
}

export const JUKEBOX_SCENES: JukeboxScene[] = [
  {
    id: 'hilbert_biolum',
    label: 'Hilbert Labyrinth · Bioluminescence',
    mode: 'hilbert_labyrinth',
    proteinSchemeId: 'protein_bioluminescent',
    dnaSchemeId: 'dna_bioluminescent',
    shader: 'bioluminescent_caustics',
    svgFinish: 'soft_bloom',
    canvasBg: '#06080f',
  },
  {
    id: 'chord_arc_aurora',
    label: 'Contact Arc Projection · Aurora',
    mode: 'chord_projection',
    proteinSchemeId: 'protein_bioluminescent',
    dnaSchemeId: 'dna_bioluminescent',
    shader: 'silk_aurora',
    svgFinish: 'chromatic_glow',
    canvasBg: '#070912',
    chordRingStyle: 'arc',
  },
  {
    id: 'voronoi_cathedral',
    label: 'Cellular Stained Glass · Prism',
    mode: 'voronoi_cells',
    proteinSchemeId: 'protein_risograph',
    dnaSchemeId: 'dna_risograph',
    shader: 'prism_drift',
    svgFinish: 'none',
    canvasBg: '#090b10',
    voronoiDistribution: 'phyllotaxis',
  },
  {
    id: 'celtic_tapestries',
    label: 'Celtic Knotwork · Ochre Night',
    mode: 'celtic_knot',
    proteinSchemeId: 'protein_mineral_ochre',
    dnaSchemeId: 'dna_mosaic_4',
    shader: 'risograph_light',
    svgFinish: 'none',
    canvasBg: '#0b0c10',
  },
  {
    id: 'chord_helical_nebula',
    label: 'Helical Wheel Projection · Caustics',
    mode: 'chord_projection',
    proteinSchemeId: 'protein_gallery_20',
    dnaSchemeId: 'dna_bioluminescent',
    shader: 'bioluminescent_caustics',
    svgFinish: 'soft_bloom',
    canvasBg: '#05070d',
    chordRingStyle: 'helical',
  },
  {
    id: 'radial_bloom_neon',
    label: 'Radial Bloom · Silk Aurora',
    mode: 'radial_bloom',
    proteinSchemeId: 'protein_bioluminescent',
    dnaSchemeId: 'dna_bioluminescent',
    shader: 'silk_aurora',
    svgFinish: 'soft_bloom',
    canvasBg: '#070811',
  },
  {
    id: 'truchet_arcs_prism',
    label: 'Truchet Quarter Arcs · Prism Drift',
    mode: 'truchet_tiles',
    proteinSchemeId: 'protein_risograph',
    dnaSchemeId: 'dna_risograph',
    shader: 'prism_drift',
    svgFinish: 'none',
    canvasBg: '#080a0f',
    truchetVariant: 'quarter_arcs',
  },
  {
    id: 'voronoi_tissue',
    label: 'Cellular Mosaic · Bioluminescence',
    mode: 'voronoi_cells',
    proteinSchemeId: 'protein_gallery_20',
    dnaSchemeId: 'dna_classic_4',
    shader: 'bioluminescent_caustics',
    svgFinish: 'none',
    canvasBg: '#080a10',
    voronoiDistribution: 'jitter_grid',
  },
  {
    id: 'wang_tiles_labyrinth',
    label: 'Wang Tile Maze · Prism',
    mode: 'wang_maze',
    proteinSchemeId: 'protein_bioluminescent',
    dnaSchemeId: 'dna_mosaic_4',
    shader: 'prism_drift',
    svgFinish: 'none',
    canvasBg: '#07090e',
  },
  {
    id: 'hex_weave_aurora',
    label: 'Hexagonal Weave · Aurora',
    mode: 'hex_weave',
    proteinSchemeId: 'protein_gallery_20',
    dnaSchemeId: 'dna_bioluminescent',
    shader: 'silk_aurora',
    svgFinish: 'soft_bloom',
    canvasBg: '#06080f',
  },
];

export function applyJukeboxScene(
  current: ArtSettings,
  scene: JukeboxScene,
  _sequenceType: SequenceType,
): ArtSettings {
  return {
    ...current,
    mode: scene.mode,
    proteinSchemeId: scene.proteinSchemeId,
    proteinResidueStyles: buildProteinStyleMapFromScheme(scene.proteinSchemeId),
    dnaSchemeId: scene.dnaSchemeId,
    dnaResidueStyles: buildDnaStyleMapFromScheme(scene.dnaSchemeId),
    canvasBg: scene.canvasBg,
    shader: scene.shader,
    svgFinish: scene.svgFinish,
    fullBleed: true,
    showArtBorder: false,
    scale: scene.scale ?? 1,
    spacing: scene.spacing ?? 1,
    density: scene.density ?? 1,
    jitter: scene.jitter ?? 0,
    glyphLabels: {
      ...current.glyphLabels,
      enabled: false,
    },
    wang: {
      variant: scene.wangVariant ?? current.wang.variant,
      terrainCap: scene.wangTerrainCap ?? current.wang.terrainCap,
      lockSymbolTiles: scene.wangLockSymbolTiles ?? true,
    },
    truchet: {
      ...current.truchet,
      variant: scene.truchetVariant ?? current.truchet.variant,
      whiteBackground: false,
    },
    chord: {
      showContacts: true,
      ringStyle: scene.chordRingStyle ?? current.chord?.ringStyle ?? 'arc',
      arcOpacity: scene.chordArcOpacity ?? 0.56,
      contactSource: current.chord?.contactSource ?? 'spatial_3d',
      distanceCutoff: current.chord?.distanceCutoff ?? 8.0,
      minSeqSep: current.chord?.minSeqSep ?? 6,
    },
    voronoi: {
      distribution: scene.voronoiDistribution ?? current.voronoi?.distribution ?? 'phyllotaxis',
      groutWidth: scene.voronoiGroutWidth ?? 2.4,
      innerFacet: scene.voronoiInnerFacet ?? true,
    },
    hilbert: {
      wallOpacity: scene.hilbertWallOpacity ?? 0.32,
      roundedCorners: scene.hilbertRoundedCorners ?? true,
      showNodes: scene.hilbertShowNodes ?? true,
    },
    celtic: {
      ribbonWidth: scene.celticRibbonWidth ?? 0.34,
      weaveShadow: true,
      showWeaveGrid: false,
    },
    glyphGrid: {
      uniformShape: scene.glyphUniformShape ?? current.glyphGrid?.uniformShape ?? true,
      shape: scene.glyphShape ?? current.glyphGrid?.shape ?? 'circle',
    },
  };
}

const REMIX_MODES: ArtMode[] = [
  'hilbert_labyrinth',
  'celtic_knot',
  'voronoi_cells',
  'chord_projection',
  'truchet_tiles',
  'wang_maze',
  'hex_weave',
  'radial_bloom',
  'ribbon_stripes',
  'glyph_grid',
];

const REMIX_TRUCHET_VARIANTS: TruchetVariant[] = [
  'quarter_arcs',
  'diagonal',
  'colored_arcs',
  'quarter_arc_strokes',
  'diagonal_maze',
];

const REMIX_DARK_GROUNDS = ['#05070d', '#070912', '#0a0b10', '#060c10', '#0c0910'];
const REMIX_DAYLIGHT_GROUNDS = ['#f6f2e8', '#efeae0', '#f9f6ee'];
const REMIX_DARK_SHADERS: ShaderMode[] = ['bioluminescent_caustics', 'silk_aurora', 'prism_drift', 'risograph_light'];
const REMIX_DAYLIGHT_SHADERS: ShaderMode[] = ['risograph_light', 'prism_drift', 'silk_aurora'];
const REMIX_DARK_FINISHES: SvgFinishMode[] = ['none', 'none', 'soft_bloom', 'chromatic_glow'];
const REMIX_DAYLIGHT_FINISHES: SvgFinishMode[] = ['none', 'none', 'riso_grain'];

const DAYLIGHT_FRIENDLY_PROTEIN_SCHEMES = new Set([
  'protein_risograph',
  'protein_mineral_ochre',
  'protein_physicochemical_7',
  'protein_reduced_5',
  'protein_reduced_3',
  'protein_gallery_20',
]);

const DAYLIGHT_FRIENDLY_DNA_SCHEMES = new Set([
  'dna_risograph',
  'dna_mosaic_4',
  'dna_classic_4',
  'dna_reduced_2',
]);

/**
 * Full-avalanche 32-bit seed mixer (Murmur3 finalizer) so consecutive seeds (N, N+1)
 * produce completely uncorrelated PRNG streams with zero clustering or trapping.
 */
function mixSeed32(seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) || 1;
}

/** Mulberry32 PRNG: fast, high-avalanche uniform [0, 1) generator. */
function nextPrng(state: { s: number }): number {
  state.s = (state.s + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state.s ^ (state.s >>> 15), 1 | state.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
}

function pickFrom<T>(arr: readonly T[], state: { s: number }): T {
  return arr[Math.floor(nextPrng(state) * arr.length) % arr.length];
}

function schemeShortLabel(schemeId: string, seqType: SequenceType): string {
  const list = seqType === 'dna' ? DNA_STYLE_SCHEMES : PROTEIN_STYLE_SCHEMES;
  const full = list.find((s) => s.id === schemeId)?.label ?? schemeId;
  return full.replace(/^(Protein|DNA):\s*/i, '');
}

/**
 * Generates a fresh, cohesive visual remix (mode, sub-variant, palette, shader, finish,
 * plate atmosphere, and geometry parameters). Uses shuffle-bag mode rotation over
 * `recentModes` so all 10 visualization methods are explored before repeating any mode.
 */
export function generateRemixScene(
  previousMode: ArtMode | null,
  sequenceType: SequenceType,
  seed: number,
  recentModes: readonly ArtMode[] = [],
  recentSchemeIds: readonly string[] = [],
): JukeboxScene {
  const rng = { s: mixSeed32(seed) };

  // Shuffle-bag selection: prefer modes not yet visited in the current round;
  // when all 10 have been visited, avoid the last 3 modes so transitions always feel fresh.
  const recentSet = new Set(recentModes);
  let modePool = REMIX_MODES.filter((m) => !recentSet.has(m) && m !== previousMode);
  if (modePool.length === 0) {
    const tailAvoid = new Set(recentModes.slice(-3));
    if (previousMode) tailAvoid.add(previousMode);
    modePool = REMIX_MODES.filter((m) => !tailAvoid.has(m));
  }
  if (modePool.length === 0) {
    modePool = previousMode ? REMIX_MODES.filter((m) => m !== previousMode) : REMIX_MODES;
  }
  const mode = pickFrom(modePool, rng);

  // Also avoid repeating the most recent color schemes back-to-back
  const recentSchemeSet = new Set(recentSchemeIds.slice(-3));
  const proteinPool = PROTEIN_STYLE_SCHEMES.filter((s) => !recentSchemeSet.has(s.id));
  const dnaPool = DNA_STYLE_SCHEMES.filter((s) => !recentSchemeSet.has(s.id));
  const proteinSchemeId = pickFrom(proteinPool.length > 0 ? proteinPool : PROTEIN_STYLE_SCHEMES, rng).id;
  const dnaSchemeId = pickFrom(dnaPool.length > 0 ? dnaPool : DNA_STYLE_SCHEMES, rng).id;

  // ~22% chance of an editorial warm daylight gallery plate when paired with print-friendly palettes
  const activeSchemeId = sequenceType === 'dna' ? dnaSchemeId : proteinSchemeId;
  const canDaylight =
    sequenceType === 'dna'
      ? DAYLIGHT_FRIENDLY_DNA_SCHEMES.has(activeSchemeId)
      : DAYLIGHT_FRIENDLY_PROTEIN_SCHEMES.has(activeSchemeId);
  const useDaylight = canDaylight && nextPrng(rng) < 0.22;

  const canvasBg = useDaylight ? pickFrom(REMIX_DAYLIGHT_GROUNDS, rng) : pickFrom(REMIX_DARK_GROUNDS, rng);
  const shader = useDaylight ? pickFrom(REMIX_DAYLIGHT_SHADERS, rng) : pickFrom(REMIX_DARK_SHADERS, rng);
  const svgFinish = useDaylight ? pickFrom(REMIX_DAYLIGHT_FINISHES, rng) : pickFrom(REMIX_DARK_FINISHES, rng);

  const truchetVariant = pickFrom(REMIX_TRUCHET_VARIANTS, rng);
  const wangVariant: WangVariant = nextPrng(rng) < 0.72 ? 'corner_sv2' : 'edge_legacy';
  const wangTerrainCap = 4 + Math.floor(nextPrng(rng) * 12);
  const wangLockSymbolTiles = nextPrng(rng) < 0.65;
  const chordRingStyle: 'arc' | 'helical' = nextPrng(rng) < 0.58 ? 'arc' : 'helical';
  const chordArcOpacity = Number((0.44 + nextPrng(rng) * 0.28).toFixed(2));
  const voronoiDistribution: 'phyllotaxis' | 'jitter_grid' = nextPrng(rng) < 0.55 ? 'phyllotaxis' : 'jitter_grid';
  const voronoiGroutWidth = Number((1.6 + nextPrng(rng) * 2.0).toFixed(1));
  const voronoiInnerFacet = nextPrng(rng) < 0.75;
  const hilbertRoundedCorners = nextPrng(rng) < 0.65;
  const hilbertWallOpacity = Number((0.14 + nextPrng(rng) * 0.42).toFixed(2));
  const hilbertShowNodes = nextPrng(rng) < 0.7;
  const celticRibbonWidth = Number((0.26 + nextPrng(rng) * 0.14).toFixed(2));
  const glyphUniformShape = nextPrng(rng) < 0.72;
  const glyphShape = pickFrom<ShapeKind>(['circle', 'hex', 'diamond', 'square', 'ring'], rng);

  const scale = Number((0.88 + nextPrng(rng) * 0.26).toFixed(2));
  const spacing = mode === 'glyph_grid' ? Number((0.95 + nextPrng(rng) * 0.28).toFixed(2)) : Number((0.85 + nextPrng(rng) * 0.32).toFixed(2));
  const density = Number((0.82 + nextPrng(rng) * 0.44).toFixed(2));
  const jitter = mode === 'voronoi_cells' ? Number((nextPrng(rng) * 0.75).toFixed(2)) : mode === 'glyph_grid' ? Number((nextPrng(rng) * 0.2).toFixed(2)) : 0;

  const variantTag =
    mode === 'truchet_tiles'
      ? ` (${truchetVariant.replace(/_/g, ' ')})`
      : mode === 'chord_projection'
        ? chordRingStyle === 'helical'
          ? ' (Helical)'
          : ' (Arc)'
        : mode === 'voronoi_cells'
          ? voronoiDistribution === 'phyllotaxis'
            ? ' (Rose)'
            : ' (Tissue)'
          : mode === 'hilbert_labyrinth' && !hilbertRoundedCorners
            ? ' (Circuit)'
            : '';

  const label = `${getModeLabel(mode)}${variantTag} · ${schemeShortLabel(activeSchemeId, sequenceType)}${useDaylight ? ' · Daylight' : ''}`;

  return {
    id: `remix-${mode}-${seed}`,
    label,
    mode,
    proteinSchemeId,
    dnaSchemeId,
    shader,
    svgFinish,
    canvasBg,
    truchetVariant,
    wangVariant,
    wangTerrainCap,
    wangLockSymbolTiles,
    chordRingStyle,
    chordArcOpacity,
    voronoiDistribution,
    voronoiGroutWidth,
    voronoiInnerFacet,
    hilbertWallOpacity,
    hilbertRoundedCorners,
    hilbertShowNodes,
    celticRibbonWidth,
    glyphUniformShape,
    glyphShape,
    scale,
    spacing,
    density,
    jitter,
  };
}

export type MoodCycleSetting = 'off' | 'per_track' | '60' | '120' | '180';

/**
 * All 12 musical styles ordered from lowest energy/tempo (0.72x) to highest energy/tempo (1.10x).
 */
export const MOOD_TEMPO_LADDER: SonificationMood[] = [
  'ambient',
  'crystalline_harp',
  'lofi_jazz',
  'minimal',
  'kalimba_zen',
  'dub_chill',
  'downtempo',
  'cosmic_arp',
  'marimba_polyrhythm',
  'deep_house',
  'synthwave',
  'pulse',
];

/**
 * Curated 12-style sonic-affinity transition graph grouping styles by tempo AND texture
 * (ethereal/drumless -> organic bridge -> warm groove -> analog/club drive).
 * Every single edge stays within <= 12 BPM (at 100 base BPM) and shares sonic DNA.
 */
export const MOOD_TRANSITION_GRAPH: Record<SonificationMood, readonly SonificationMood[]> = {
  ambient: ['crystalline_harp', 'lofi_jazz'],
  crystalline_harp: ['ambient', 'lofi_jazz', 'minimal', 'kalimba_zen'],
  lofi_jazz: ['ambient', 'crystalline_harp', 'minimal', 'kalimba_zen', 'dub_chill', 'downtempo'],
  minimal: ['crystalline_harp', 'lofi_jazz', 'kalimba_zen', 'downtempo'],
  kalimba_zen: ['crystalline_harp', 'minimal', 'lofi_jazz', 'dub_chill', 'marimba_polyrhythm'],
  dub_chill: ['lofi_jazz', 'kalimba_zen', 'downtempo', 'cosmic_arp', 'deep_house'],
  downtempo: ['lofi_jazz', 'dub_chill', 'cosmic_arp', 'marimba_polyrhythm', 'deep_house'],
  cosmic_arp: ['dub_chill', 'downtempo', 'deep_house', 'synthwave', 'pulse'],
  marimba_polyrhythm: ['kalimba_zen', 'downtempo', 'deep_house', 'pulse'],
  deep_house: ['dub_chill', 'downtempo', 'cosmic_arp', 'marimba_polyrhythm', 'synthwave', 'pulse'],
  synthwave: ['cosmic_arp', 'deep_house', 'pulse'],
  pulse: ['cosmic_arp', 'marimba_polyrhythm', 'deep_house', 'synthwave'],
};

const MOOD_ENERGY_RANK: Record<SonificationMood, number> = {
  ambient: 0,
  crystalline_harp: 1,
  lofi_jazz: 2,
  minimal: 3,
  kalimba_zen: 4,
  dub_chill: 5,
  downtempo: 6,
  cosmic_arp: 7,
  marimba_polyrhythm: 8,
  deep_house: 9,
  synthwave: 10,
  pulse: 11,
};

/**
 * Continuous DJ energy wave cycle across all 12 styles for reference ordering.
 */
export const MOOD_CYCLE_ORDER: SonificationMood[] = [
  'downtempo',
  'cosmic_arp',
  'deep_house',
  'synthwave',
  'pulse',
  'marimba_polyrhythm',
  'kalimba_zen',
  'dub_chill',
  'lofi_jazz',
  'minimal',
  'crystalline_harp',
  'ambient',
];

export interface MoodStepResult {
  mood: SonificationMood;
  direction: 1 | -1;
}

/**
 * Semi-random, musically logical mood progression on MOOD_TRANSITION_GRAPH:
 * - Strictly chooses from sonically & rhythmically compatible neighbors (never jumping
 *   from minimal/ambient/harp directly into synthwave or pulse).
 * - Biases gently along an energy wave (ramping up toward electronic peak, then cooling back
 *   down through warm groove into ethereal chill) while penalizing recently played styles
 *   so transitions feel organic, varied, and cohesive.
 */
export function pickNextMoodInWave(
  current: SonificationMood,
  direction: 1 | -1,
  shuffle: boolean,
  seedStep: number,
  recentMoods: readonly SonificationMood[] = [],
): MoodStepResult {
  const neighbors = MOOD_TRANSITION_GRAPH[current] ?? MOOD_TEMPO_LADDER.filter((m) => m !== current);
  const curRank = MOOD_ENERGY_RANK[current] ?? 4;

  let dir: 1 | -1 = direction;
  if (curRank >= 10) dir = -1;
  else if (curRank <= 1) dir = 1;

  // Score each compatible neighbor by wave direction alignment + freshness (avoiding A -> B -> A)
  const scored = neighbors.map((candidate) => {
    const candRank = MOOD_ENERGY_RANK[candidate] ?? 4;
    const rankDelta = candRank - curRank;
    const movesWithWave = rankDelta * dir > 0;

    // Strong penalty for the immediate previous mood, softer penalty for older recents
    const lastIdx = recentMoods.lastIndexOf(candidate);
    const recencyDistance = lastIdx >= 0 ? recentMoods.length - lastIdx : Infinity;
    let weight = movesWithWave ? 3.2 : 1.1;
    if (recencyDistance === 1) weight *= 0.08;
    else if (recencyDistance === 2) weight *= 0.3;
    else if (recencyDistance === 3) weight *= 0.55;
    else if (recencyDistance <= 5) weight *= 0.8;

    // Slightly flatter weights in explicit Shuffle mode for extra variety while staying strictly in-graph
    if (shuffle) {
      weight = Math.pow(weight, 0.72);
    }

    return { candidate, candRank, weight };
  });

  // Deterministic semi-random weighted draw with full-avalanche mixing (zero N vs N+1 correlation)
  const totalWeight = scored.reduce((sum, item) => sum + item.weight, 0);
  const prng = nextPrng({ s: mixSeed32(seedStep) });
  let threshold = prng * totalWeight;
  let chosen = scored[0];
  for (const item of scored) {
    threshold -= item.weight;
    if (threshold <= 0) {
      chosen = item;
      break;
    }
  }

  let nextDir: 1 | -1 = dir;
  if (chosen.candRank >= 10) nextDir = -1;
  else if (chosen.candRank <= 1) nextDir = 1;

  return {
    mood: chosen.candidate,
    direction: nextDir,
  };
}

/**
 * Convenience wrapper: picks a sonically compatible next mood.
 */
export function pickNextMood(
  current: SonificationMood,
  shuffle: boolean,
  seedStep: number,
  direction: 1 | -1 = 1,
  recentMoods: readonly SonificationMood[] = [],
): SonificationMood {
  return pickNextMoodInWave(current, direction, shuffle, seedStep, recentMoods).mood;
}

export function getTrackBaseBpm(record: SequenceRecord): number {
  return deriveSequencePalette(record.sequence, record.sequenceType).bpm;
}

/**
 * Arranges a playlist into a smooth rising-and-falling DJ tempo wave (low -> high -> low),
 * optionally pinning a specific track (e.g. currently playing) at index 0 so transitions start seamlessly.
 */
export function orderTracksByTempoWave(
  records: SequenceRecord[],
  anchorAccession?: string | null,
): SequenceRecord[] {
  if (records.length <= 2) return [...records];

  const withBpm = records.map((rec, originalIdx) => ({
    rec,
    bpm: getTrackBaseBpm(rec),
    originalIdx,
  }));

  withBpm.sort((a, b) => a.bpm - b.bpm || a.originalIdx - b.originalIdx);

  // Interleave ascending half (even indices) and descending half (odd indices) to form a smooth bell wave
  const ascending: SequenceRecord[] = [];
  const descending: SequenceRecord[] = [];
  for (let i = 0; i < withBpm.length; i += 1) {
    if (i % 2 === 0) ascending.push(withBpm[i].rec);
    else descending.push(withBpm[i].rec);
  }
  descending.reverse();
  const wave = [...ascending, ...descending];

  if (!anchorAccession) return wave;
  const anchorUpper = anchorAccession.trim().toUpperCase();
  const anchorIdx = wave.findIndex((r) => r.accession?.trim().toUpperCase() === anchorUpper);
  if (anchorIdx <= 0) return wave;

  // Rotate the cyclic wave so it starts right at the anchor track while preserving smooth neighbors all around
  return [...wave.slice(anchorIdx), ...wave.slice(0, anchorIdx)];
}

/**
 * Picks the next track index with smooth tempo continuity:
 * - Sequential mode: walks the tempo-wave playlist step-by-step (adjacent BPMs).
 * - Shuffle mode: chooses from unplayed/non-recent tracks within a tight BPM neighborhood
 *   biased along the current ramp direction so shuffle stays varied without jarring tempo jumps.
 */
export function pickNextTrackByTempo(
  playlist: SequenceRecord[],
  currentIndex: number,
  shuffle: boolean,
  seedStep: number,
  direction: 1 | -1 = 1,
  recentIndices: readonly number[] = [],
): { index: number; direction: 1 | -1 } {
  const total = playlist.length;
  if (total <= 1) return { index: 0, direction };

  if (!shuffle) {
    const nextIdx = (currentIndex + 1) % total;
    const curBpm = getTrackBaseBpm(playlist[currentIndex]);
    const nextBpm = getTrackBaseBpm(playlist[nextIdx]);
    const nextDir: 1 | -1 = nextBpm > curBpm ? 1 : nextBpm < curBpm ? -1 : direction;
    return { index: nextIdx, direction: nextDir };
  }

  const currentBpm = getTrackBaseBpm(playlist[currentIndex]);
  const recentSet = new Set<number>(recentIndices);
  recentSet.add(currentIndex);

  const candidates: Array<{ idx: number; bpm: number; delta: number }> = [];
  for (let i = 0; i < total; i += 1) {
    if (recentSet.has(i)) continue;
    const bpm = getTrackBaseBpm(playlist[i]);
    candidates.push({ idx: i, bpm, delta: bpm - currentBpm });
  }

  // If every track was recently played, allow anything except the current track
  if (candidates.length === 0) {
    for (let i = 0; i < total; i += 1) {
      if (i === currentIndex) continue;
      const bpm = getTrackBaseBpm(playlist[i]);
      candidates.push({ idx: i, bpm, delta: bpm - currentBpm });
    }
  }

  let dir: 1 | -1 = direction;
  const maxBpm = Math.max(...candidates.map((c) => c.bpm));
  const minBpm = Math.min(...candidates.map((c) => c.bpm));
  if (dir === 1 && currentBpm >= maxBpm - 1) dir = -1;
  else if (dir === -1 && currentBpm <= minBpm + 1) dir = 1;

  // Look for tracks in the preferred ramp direction within a gentle +0..+6 BPM (or -6..0 BPM) window
  let pool = candidates.filter((c) => {
    const directed = c.delta * dir;
    return directed >= -1 && directed <= 6;
  });

  // If none in current direction within 6 BPM, gently reverse wave or widen slightly to <= 6 BPM either way
  if (pool.length === 0) {
    const reversedPool = candidates.filter((c) => {
      const directed = c.delta * -dir;
      return directed >= -1 && directed <= 6;
    });
    if (reversedPool.length > 0) {
      dir = (dir * -1) as 1 | -1;
      pool = reversedPool;
    }
  }

  if (pool.length === 0) {
    // Fallback: pick among the 4 closest-BPM candidates overall
    candidates.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    pool = candidates.slice(0, Math.min(4, candidates.length));
  }

  const pick = pool[Math.abs((seedStep * 7 + 3) | 0) % pool.length];
  let nextDir: 1 | -1 = dir;
  if (pick.bpm >= maxBpm - 1) nextDir = -1;
  else if (pick.bpm <= minBpm + 1) nextDir = 1;

  return { index: pick.idx, direction: nextDir };
}

export function pickNextIndex(currentIndex: number, total: number, shuffle: boolean, seedStep: number): number {
  if (total <= 1) return 0;
  if (!shuffle) {
    return (currentIndex + 1) % total;
  }
  // Deterministic stride jump avoiding immediate repeat
  const jump = 1 + (Math.abs(seedStep * 7 + 3) % (total - 1));
  return (currentIndex + jump) % total;
}
