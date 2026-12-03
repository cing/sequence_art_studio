import type {
  ArtMode,
  ArtSettings,
  SequenceType,
  ShaderMode,
  SonificationMood,
  SvgFinishMode,
  TruchetVariant,
} from '../types';
import { buildProteinStyleMapFromScheme } from '../lib/aa-map';
import { buildDnaStyleMapFromScheme } from '../lib/dna-map';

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
  chordRingStyle?: 'arc' | 'helical';
  voronoiDistribution?: 'phyllotaxis' | 'jitter_grid';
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
    glyphLabels: {
      ...current.glyphLabels,
      enabled: false,
    },
    truchet: {
      ...current.truchet,
      variant: scene.truchetVariant ?? current.truchet.variant,
      whiteBackground: false,
    },
    chord: {
      showContacts: true,
      ringStyle: scene.chordRingStyle ?? current.chord?.ringStyle ?? 'arc',
      arcOpacity: 0.56,
    },
    voronoi: {
      distribution: scene.voronoiDistribution ?? current.voronoi?.distribution ?? 'phyllotaxis',
      groutWidth: 2.4,
      innerFacet: true,
    },
    hilbert: {
      wallOpacity: 0.32,
      roundedCorners: true,
      showNodes: true,
    },
    celtic: {
      ribbonWidth: 0.34,
      weaveShadow: true,
      showWeaveGrid: false,
    },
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
