import type {
  ArtMode,
  ArtSettings,
  SequenceType,
  ShaderMode,
  SonificationMood,
  SvgFinishMode,
  TruchetVariant,
  WangVariant,
} from '../types';
import { PROTEIN_STYLE_SCHEMES, buildProteinStyleMapFromScheme } from '../lib/aa-map';
import { DNA_STYLE_SCHEMES, buildDnaStyleMapFromScheme } from '../lib/dna-map';
import { getModeLabel } from '../lib/defaults';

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

function nextPrng(state: { s: number }): number {
  state.s = (Math.imul(state.s, 1664525) + 1013904223) >>> 0;
  return state.s / 0x100000000;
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
 * plate atmosphere, and geometry parameters) while avoiding immediate mode repetition.
 */
export function generateRemixScene(
  previousMode: ArtMode | null,
  sequenceType: SequenceType,
  seed: number,
): JukeboxScene {
  const rng = { s: (seed ^ 0x9e3779b9) >>> 0 || 1 };

  const modePool = previousMode ? REMIX_MODES.filter((m) => m !== previousMode) : REMIX_MODES;
  const mode = pickFrom(modePool, rng);

  const proteinSchemeId = pickFrom(PROTEIN_STYLE_SCHEMES, rng).id;
  const dnaSchemeId = pickFrom(DNA_STYLE_SCHEMES, rng).id;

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

  const scale = Number((0.88 + nextPrng(rng) * 0.26).toFixed(2));
  const spacing = Number((0.85 + nextPrng(rng) * 0.32).toFixed(2));
  const density = Number((0.82 + nextPrng(rng) * 0.44).toFixed(2));
  const jitter = mode === 'glyph_grid' || mode === 'voronoi_cells' ? Number((nextPrng(rng) * 0.75).toFixed(2)) : 0;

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
    scale,
    spacing,
    density,
    jitter,
  };
}

export type MoodCycleSetting = 'off' | 'per_track' | '60' | '120' | '180';

export const MOOD_CYCLE_ORDER: SonificationMood[] = [
  'downtempo',
  'lofi_jazz',
  'ambient',
  'synthwave',
  'marimba_polyrhythm',
  'crystalline_harp',
  'pulse',
  'minimal',
];

export function pickNextMood(
  current: SonificationMood,
  shuffle: boolean,
  seedStep: number,
): SonificationMood {
  const idx = Math.max(0, MOOD_CYCLE_ORDER.indexOf(current));
  const nextIdx = pickNextIndex(idx, MOOD_CYCLE_ORDER.length, shuffle, seedStep);
  return MOOD_CYCLE_ORDER[nextIdx];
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
