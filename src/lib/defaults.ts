import type {
  ArtMode,
  ArtSettings,
  ExportSettings,
  FastaEntry,
  SequenceInputSource,
  SequenceRecord,
  SequenceType,
  ShaderMode,
  ShapeKind,
  SonificationMood,
  SvgFinishMode,
} from '../types';
import { PROTEIN_STYLE_SCHEMES, buildProteinStyleMapFromScheme } from './aa-map';
import { DNA_STYLE_SCHEMES, buildDnaStyleMapFromScheme } from './dna-map';
import { PRINT_PRESETS } from './layout';

export interface MetadataFields {
  title: string;
  subtitle: string;
  accession: string;
}

export interface ArtModeOption {
  id: ArtMode;
  label: string;
  tagline: string;
  category: 'Labyrinth & Weave' | 'Tiling & Mosaic' | 'Projection';
}

export const ART_MODE_OPTIONS: ArtModeOption[] = [
  {
    id: 'hilbert_labyrinth',
    label: 'Hilbert Labyrinth',
    tagline: 'Locality-preserving space-filling maze',
    category: 'Labyrinth & Weave',
  },
  {
    id: 'celtic_knot',
    label: 'Celtic Knotwork',
    tagline: 'Seamless over-under interlaced ribbons',
    category: 'Labyrinth & Weave',
  },
  {
    id: 'voronoi_cells',
    label: 'Voronoi Glass',
    tagline: 'Cellular stained-glass tessellation',
    category: 'Tiling & Mosaic',
  },
  {
    id: 'chord_projection',
    label: 'Contact Chords',
    tagline: 'Biochemical interaction & helix wheel',
    category: 'Projection',
  },
  {
    id: 'wang_maze',
    label: 'Wang Tiles',
    tagline: 'Corner-matched deterministic terrain',
    category: 'Labyrinth & Weave',
  },
  {
    id: 'truchet_tiles',
    label: 'Truchet Mosaic',
    tagline: 'Seamless arcs & contrasting triangles',
    category: 'Tiling & Mosaic',
  },
  {
    id: 'hex_weave',
    label: 'Hex Weave',
    tagline: 'Interlocking hexagonal honeycomb',
    category: 'Tiling & Mosaic',
  },
  {
    id: 'radial_bloom',
    label: 'Radial Bloom',
    tagline: 'Concentric chromatic wedge spiral',
    category: 'Projection',
  },
  {
    id: 'ribbon_stripes',
    label: 'Ribbon Bands',
    tagline: 'Continuous flowing color tapestry',
    category: 'Projection',
  },
  {
    id: 'glyph_grid',
    label: 'Glyph Matrix',
    tagline: 'Archival specimen symbol matrix',
    category: 'Tiling & Mosaic',
  },
];

export const SHADER_OPTIONS: Array<{ id: ShaderMode; label: string }> = [
  { id: 'none', label: 'Off (Pure Print)' },
  { id: 'risograph_light', label: 'Atelier Paper Light' },
  { id: 'bioluminescent_caustics', label: 'Bioluminescent Caustics' },
  { id: 'silk_aurora', label: 'Silk Aurora' },
  { id: 'prism_drift', label: 'Prism Interference' },
];

export const SVG_FINISH_OPTIONS: Array<{ id: SvgFinishMode; label: string }> = [
  { id: 'none', label: 'Clean Vector' },
  { id: 'soft_bloom', label: 'Soft Bloom' },
  { id: 'riso_grain', label: 'Risograph Grain' },
  { id: 'paper_relief', label: 'Embossed Relief' },
  { id: 'chromatic_glow', label: 'Chromatic Halo' },
];

export const SONIFICATION_MOOD_OPTIONS: Array<{ id: SonificationMood; label: string }> = [
  { id: 'ambient', label: 'Ambient Drift' },
  { id: 'crystalline_harp', label: 'Crystalline Harp' },
  { id: 'lofi_jazz', label: 'Lo-Fi Jazz Keys' },
  { id: 'minimal', label: 'Minimal Plucked' },
  { id: 'kalimba_zen', label: 'Kalimba Zen' },
  { id: 'dub_chill', label: 'Dub Chill' },
  { id: 'downtempo', label: 'Downtempo Groove' },
  { id: 'cosmic_arp', label: 'Cosmic Arpeggio' },
  { id: 'marimba_polyrhythm', label: 'Marimba Polyrhythm' },
  { id: 'deep_house', label: 'Deep House' },
  { id: 'synthwave', label: 'Neon Synthwave' },
  { id: 'pulse', label: 'Pulse Electronic' },
];

export const DEFAULT_PROTEIN_SCHEME_ID = 'protein_risograph';
export const DEFAULT_DNA_SCHEME_ID = 'dna_risograph';
export const CUSTOM_PROTEIN_SCHEME_ID = 'protein_custom_manual';
export const CUSTOM_DNA_SCHEME_ID = 'dna_custom_manual';

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  circle: 'Circle',
  square: 'Square',
  triangle: 'Triangle',
  diamond: 'Diamond',
  hex: 'Hex',
  ring: 'Ring',
};

export const SHAPE_SYMBOLS: Record<ShapeKind, string> = {
  circle: '●',
  square: '■',
  triangle: '▲',
  diamond: '◆',
  hex: '⬢',
  ring: '◌',
};

export function createDefaultArtSettings(): ArtSettings {
  const proteinId = PROTEIN_STYLE_SCHEMES.some((s) => s.id === DEFAULT_PROTEIN_SCHEME_ID)
    ? DEFAULT_PROTEIN_SCHEME_ID
    : PROTEIN_STYLE_SCHEMES[0].id;
  const dnaId = DNA_STYLE_SCHEMES.some((s) => s.id === DEFAULT_DNA_SCHEME_ID)
    ? DEFAULT_DNA_SCHEME_ID
    : DNA_STYLE_SCHEMES[0].id;

  return {
    mode: 'hilbert_labyrinth',
    proteinSchemeId: proteinId,
    proteinResidueStyles: buildProteinStyleMapFromScheme(proteinId),
    dnaSchemeId: dnaId,
    dnaResidueStyles: buildDnaStyleMapFromScheme(dnaId),
    wang: {
      variant: 'corner_sv2',
      terrainCap: 20,
      lockSymbolTiles: true,
    },
    truchet: {
      variant: 'quarter_arcs',
      tileOverrides: {},
      whiteBackground: false,
    },
    hilbert: {
      wallOpacity: 0.35,
      roundedCorners: true,
      showNodes: true,
    },
    celtic: {
      ribbonWidth: 0.34,
      weaveShadow: true,
      showWeaveGrid: false,
    },
    voronoi: {
      distribution: 'phyllotaxis',
      groutWidth: 2.5,
      innerFacet: true,
    },
    chord: {
      showContacts: true,
      ringStyle: 'arc',
      arcOpacity: 0.48,
      contactSource: 'spatial_3d',
      distanceCutoff: 8.0,
      minSeqSep: 6,
    },
    glyphGrid: {
      uniformShape: true,
      shape: 'circle',
    },
    shader: 'risograph_light',
    shaderOverlay: true,
    transparentPlate: false,
    svgFinish: 'none',
    showArtBorder: true,
    canvasBg: '#fbf9f4',
    scale: 1,
    spacing: 1,
    density: 1,
    jitter: 0,
    glyphLabels: {
      enabled: false,
      color: '#171614',
      sizeScale: 1,
      fontFamily: 'ibm_plex_mono',
    },
    legend: {
      enabled: true,
      position: 'bottom',
      showSymbolMap: true,
      showTypeLength: true,
      showSymbolKeyTitle: true,
      showBorder: true,
      fontScale: 1,
      paddingScale: 1,
      textAlign: 'left',
      boldText: false,
      textColor: '#171614',
      fontFamily: 'fraunces',
      xOffset: 0,
      yOffset: 0,
      widthScale: 1,
      heightScale: 1,
    },
  };
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  format: 'svg',
  presetId: PRINT_PRESETS[0].id,
  dpiScale: 1,
  includeLegend: true,
};

export function sequenceUnit(sequenceType: SequenceType): 'aa' | 'nt' {
  return sequenceType === 'dna' ? 'nt' : 'aa';
}

export function deriveMetadata(record: SequenceRecord): MetadataFields {
  const title =
    record.displayName ||
    record.proteinName ||
    record.geneName ||
    record.fastaHeader ||
    record.accession ||
    'Untitled sequence';
  const subtitleParts = [record.geneName, record.organism, record.accession].filter(Boolean);
  return {
    title,
    subtitle: subtitleParts.join(' · '),
    accession: record.accession ?? '',
  };
}

export function fromFastaEntry(entry: FastaEntry, source: SequenceInputSource): SequenceRecord {
  return {
    sequence: entry.sequence,
    sequenceType: entry.sequenceType,
    displayName: entry.id,
    fastaHeader: entry.header,
    source,
  };
}

export function toFileName(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '') || 'sequence-art'
  );
}

export function getModeLabel(mode: ArtMode): string {
  return ART_MODE_OPTIONS.find((item) => item.id === mode)?.label ?? mode;
}
