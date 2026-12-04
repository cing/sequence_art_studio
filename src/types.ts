export type SequenceType = 'protein' | 'dna';

export type SequenceInputSource = 'fasta_file' | 'fasta_text' | 'uniprot' | 'ncbi_nucleotide' | 'showcase';

export interface SequenceRecord {
  sequence: string;
  sequenceType: SequenceType;
  accession?: string;
  proteinName?: string;
  geneName?: string;
  displayName?: string;
  organism?: string;
  description?: string;
  source: SequenceInputSource;
  fastaHeader?: string;
}

export type ArtMode =
  | 'glyph_grid'
  | 'ribbon_stripes'
  | 'radial_bloom'
  | 'wang_maze'
  | 'truchet_tiles'
  | 'hex_weave'
  | 'hilbert_labyrinth'
  | 'celtic_knot'
  | 'voronoi_cells'
  | 'chord_projection';

export type ShapeKind = 'circle' | 'square' | 'triangle' | 'diamond' | 'hex' | 'ring';

export type FontFamilyId =
  | 'fraunces'
  | 'space_grotesk'
  | 'ibm_plex_sans'
  | 'ibm_plex_mono'
  | 'georgia'
  | 'helvetica';

export type WangVariant = 'corner_sv2' | 'edge_legacy';
export type TruchetVariant = 'diagonal' | 'quarter_arcs' | 'quarter_arc_strokes' | 'colored_arcs' | 'diagonal_maze';
export type TruchetTileType =
  | 'any'
  | 'diag_tl'
  | 'diag_tr'
  | 'diag_bl'
  | 'diag_br'
  | 'arc_a'
  | 'arc_b'
  | 'rot_0'
  | 'rot_90'
  | 'rot_180'
  | 'rot_270'
  | 'line_a'
  | 'line_b';

export type ShaderMode = 'none' | 'bioluminescent_caustics' | 'silk_aurora' | 'prism_drift' | 'risograph_light';
export type SvgFinishMode = 'none' | 'soft_bloom' | 'riso_grain' | 'paper_relief' | 'chromatic_glow';
export type SonificationMood =
  | 'downtempo'
  | 'ambient'
  | 'pulse'
  | 'minimal'
  | 'lofi_jazz'
  | 'synthwave'
  | 'marimba_polyrhythm'
  | 'crystalline_harp'
  | 'kalimba_zen'
  | 'dub_chill'
  | 'cosmic_arp'
  | 'deep_house';

export interface ResidueStyle {
  color: string;
  shape: ShapeKind;
  glyph: string;
}

export type ResidueStyleMap = Record<string, ResidueStyle>;

export interface LegendSettings {
  enabled: boolean;
  position: 'top' | 'bottom' | 'left' | 'right';
  showSymbolMap: boolean;
  showTypeLength: boolean;
  showSymbolKeyTitle: boolean;
  showBorder: boolean;
  fontScale: number;
  paddingScale: number;
  textAlign: 'left' | 'center' | 'right';
  boldText: boolean;
  textColor: string;
  fontFamily: FontFamilyId;
  xOffset: number;
  yOffset: number;
  widthScale: number;
  heightScale: number;
}

export interface GlyphLabelSettings {
  enabled: boolean;
  color: string;
  sizeScale: number;
  fontFamily: FontFamilyId;
}

export interface HilbertSettings {
  wallOpacity: number;
  roundedCorners: boolean;
  showNodes: boolean;
}

export interface CelticSettings {
  ribbonWidth: number;
  weaveShadow: boolean;
  showWeaveGrid: boolean;
}

export interface VoronoiSettings {
  distribution: 'phyllotaxis' | 'jitter_grid';
  groutWidth: number;
  innerFacet: boolean;
}

export interface ChordSettings {
  showContacts: boolean;
  ringStyle: 'arc' | 'helical';
  arcOpacity: number;
  contactSource?: 'spatial_3d' | 'heuristic';
  distanceCutoff?: number;
  minSeqSep?: number;
}

export interface GlyphGridSettings {
  uniformShape: boolean;
  shape: ShapeKind;
}

export interface ArtSettings {
  mode: ArtMode;
  proteinSchemeId: string;
  proteinResidueStyles: ResidueStyleMap;
  dnaSchemeId: string;
  dnaResidueStyles: ResidueStyleMap;
  wang: {
    variant: WangVariant;
    terrainCap: number;
    lockSymbolTiles: boolean;
  };
  truchet: {
    variant: TruchetVariant;
    tileOverrides: Record<string, TruchetTileType>;
    whiteBackground: boolean;
  };
  hilbert?: HilbertSettings;
  celtic?: CelticSettings;
  voronoi?: VoronoiSettings;
  chord?: ChordSettings;
  glyphGrid?: GlyphGridSettings;
  shader?: ShaderMode;
  shaderOverlay?: boolean;
  transparentPlate?: boolean;
  fullBleed?: boolean;
  svgFinish?: SvgFinishMode;
  showArtBorder: boolean;
  scale: number;
  spacing: number;
  density: number;
  jitter: number;
  canvasBg: string;
  glyphLabels: GlyphLabelSettings;
  legend: LegendSettings;
}

export interface ExportSettings {
  format: 'svg' | 'png' | 'pdf';
  presetId: string;
  dpiScale: number;
  includeLegend: boolean;
}

export interface FastaEntry {
  id: string;
  description: string;
  header: string;
  sequence: string;
  sequenceType: SequenceType;
}

export interface ParsedFasta {
  entries: FastaEntry[];
}

export interface UniProtRecord {
  accession: string;
  proteinName?: string;
  geneName?: string;
  organism?: string;
  sequence: string;
}

export interface NcbiNucleotideRecord {
  accession: string;
  title?: string;
  organism?: string;
  sequence: string;
}

export interface ShowcaseSpecimen {
  id: string;
  accession: string;
  displayName: string;
  geneName?: string;
  organism: string;
  sequenceType: SequenceType;
  note: string;
  recommendedMode: ArtMode;
  recommendedSchemeId: string;
  sequence: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PrintPreset {
  id: string;
  label: string;
  widthIn: number;
  heightIn: number;
}

export interface LayoutResult {
  widthPx: number;
  heightPx: number;
  artRect: Rect;
  legendRect?: Rect;
}

// Compatibility aliases retained during refactor.
export type ProteinInputSource = SequenceInputSource;
export type ProteinRecord = SequenceRecord;
