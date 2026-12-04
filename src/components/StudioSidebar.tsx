import { useState, type ChangeEvent } from 'react';
import type {
  ArtMode,
  ArtSettings,
  ExportSettings,
  FastaEntry,
  ResidueStyle,
  SequenceRecord,
  SequenceType,
  ShaderMode,
  ShapeKind,
  SonificationMood,
  SvgFinishMode,
  TruchetTileType,
} from '../types';
import { GLYPH_SHAPES, PROTEIN_STYLE_SCHEMES } from '../lib/aa-map';
import type { ProteinStructure3D } from '../lib/alphafold';
import { DNA_STYLE_SCHEMES } from '../lib/dna-map';
import { FONT_FAMILY_OPTIONS } from '../lib/font-family';
import { PRINT_PRESETS } from '../lib/layout';
import { SHOWCASE_SPECIMENS } from '../lib/showcase-sequences';
import { getStyleForSequenceSymbol } from '../lib/style-map';
import {
  ART_MODE_OPTIONS,
  CUSTOM_DNA_SCHEME_ID,
  CUSTOM_PROTEIN_SCHEME_ID,
  SHADER_OPTIONS,
  SHAPE_LABELS,
  SHAPE_SYMBOLS,
  SONIFICATION_MOOD_OPTIONS,
  SVG_FINISH_OPTIONS,
  sequenceUnit,
  type MetadataFields,
} from '../lib/defaults';
import { getTileTypesForVariant, TILE_TYPE_LABELS } from '../renderers/truchetTiles';
import { ModeIcon } from './ModeIcon';

export type SidebarTab = 'sequence' | 'form' | 'palette' | 'plate' | 'export';

interface StudioSidebarProps {
  activeTab: SidebarTab;
  onChangeTab: (tab: SidebarTab) => void;
  record: SequenceRecord | null;
  activeSpecimenId: string | null;
  activeSequenceType: SequenceType;
  metadata: MetadataFields;
  onChangeMetadata: (patch: Partial<MetadataFields>) => void;
  inputMode: 'curated' | 'fasta_file' | 'fasta_text' | 'accession';
  onChangeInputMode: (mode: 'curated' | 'fasta_file' | 'fasta_text' | 'accession') => void;
  fastaText: string;
  onChangeFastaText: (text: string) => void;
  fastaEntries: FastaEntry[];
  selectedFastaIndex: number;
  onSelectFastaEntry: (index: number) => void;
  onUploadFastaFile: (event: ChangeEvent<HTMLInputElement>) => void;
  onParseFastaText: () => void;
  accessionProvider: 'uniprot' | 'ncbi_nucleotide';
  onChangeAccessionProvider: (provider: 'uniprot' | 'ncbi_nucleotide') => void;
  accessionInput: string;
  onChangeAccessionInput: (val: string) => void;
  loadingRemote: boolean;
  onFetchAccession: () => void;
  onSelectSpecimen: (specimenId: string) => void;
  artSettings: ArtSettings;
  onUpdateArtSettings: (updater: (current: ArtSettings) => ArtSettings) => void;
  onApplyStyleScheme: (schemeId: string) => void;
  onUpdateSymbolStyle: (symbol: string, patch: Partial<ResidueStyle>) => void;
  activeSymbols: string[];
  wangPaletteEntries: Array<{ id: string; label: string; color: string; driverSymbol: string | null }>;
  structure3d: ProteinStructure3D | null;
  structureStatus: 'idle' | 'loading' | 'loaded' | 'unavailable';
  onUploadPdbFile: (event: ChangeEvent<HTMLInputElement>) => void;
  onClearUploadedPdb: () => void;
  exportSettings: ExportSettings;
  onChangeExportSettings: (updater: (current: ExportSettings) => ExportSettings) => void;
  exporting: boolean;
  onExport: () => void;
  mood: SonificationMood;
  onChangeMood: (mood: SonificationMood) => void;
  inputError: string | null;
  status: string | null;
}

const FASTA_PLACEHOLDER = '>P69905 Hemoglobin subunit alpha\nMVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHFDLSHGSAQVK...';

export function StudioSidebar({
  activeTab,
  onChangeTab,
  record,
  activeSpecimenId,
  activeSequenceType,
  metadata,
  onChangeMetadata,
  inputMode,
  onChangeInputMode,
  fastaText,
  onChangeFastaText,
  fastaEntries,
  selectedFastaIndex,
  onSelectFastaEntry,
  onUploadFastaFile,
  onParseFastaText,
  accessionProvider,
  onChangeAccessionProvider,
  accessionInput,
  onChangeAccessionInput,
  loadingRemote,
  onFetchAccession,
  onSelectSpecimen,
  artSettings,
  onUpdateArtSettings,
  onApplyStyleScheme,
  onUpdateSymbolStyle,
  activeSymbols,
  wangPaletteEntries,
  structure3d,
  structureStatus,
  onUploadPdbFile,
  onClearUploadedPdb,
  exportSettings,
  onChangeExportSettings,
  exporting,
  onExport,
  mood,
  onChangeMood,
  inputError,
  status,
}: StudioSidebarProps) {
  const [symbolFilter, setSymbolFilter] = useState<'all' | 'protein' | 'dna'>('all');

  const currentSchemeId = activeSequenceType === 'dna' ? artSettings.dnaSchemeId : artSettings.proteinSchemeId;
  const customSchemeId = activeSequenceType === 'dna' ? CUSTOM_DNA_SCHEME_ID : CUSTOM_PROTEIN_SCHEME_ID;
  const currentSchemeOptions = activeSequenceType === 'dna' ? DNA_STYLE_SCHEMES : PROTEIN_STYLE_SCHEMES;

  const supportsGlyphLabels =
    artSettings.mode !== 'radial_bloom';

  const filteredSpecimens = SHOWCASE_SPECIMENS.filter((s) =>
    symbolFilter === 'all' ? true : s.sequenceType === symbolFilter,
  );

  const tabs: Array<{ id: SidebarTab; label: string }> = [
    { id: 'sequence', label: 'Sequence' },
    { id: 'form', label: 'Form' },
    { id: 'palette', label: 'Palette' },
    { id: 'plate', label: 'Plate' },
    { id: 'export', label: 'Export' },
  ];

  return (
    <aside className="studio-sidebar" aria-label="Studio controls">
      <nav className="sidebar-nav" role="tablist" aria-label="Control sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`sidebar-nav-btn${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => onChangeTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="sidebar-body">
        {activeTab === 'sequence' ? (
          <div className="control-stack">
            <div className="segment-bar">
              <button
                type="button"
                className={`segment-btn${inputMode === 'curated' ? ' active' : ''}`}
                onClick={() => onChangeInputMode('curated')}
              >
                Specimens
              </button>
              <button
                type="button"
                className={`segment-btn${inputMode === 'fasta_text' ? ' active' : ''}`}
                onClick={() => onChangeInputMode('fasta_text')}
              >
                Paste FASTA
              </button>
              <button
                type="button"
                className={`segment-btn${inputMode === 'fasta_file' ? ' active' : ''}`}
                onClick={() => onChangeInputMode('fasta_file')}
              >
                File
              </button>
              <button
                type="button"
                className={`segment-btn${inputMode === 'accession' ? ' active' : ''}`}
                onClick={() => onChangeInputMode('accession')}
              >
                Fetch ID
              </button>
            </div>

            {inputMode === 'curated' ? (
              <div className="control-group">
                <div className="group-head-row">
                  <span className="group-label">Archive Specimens</span>
                  <div className="mini-filter">
                    {(['all', 'protein', 'dna'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={symbolFilter === f ? 'active' : ''}
                        onClick={() => setSymbolFilter(f)}
                      >
                        {f === 'all' ? 'All' : f.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="specimen-list">
                  {filteredSpecimens.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`specimen-card${activeSpecimenId === item.id ? ' active' : ''}`}
                      onClick={() => onSelectSpecimen(item.id)}
                    >
                      <div className="specimen-card-top">
                        <strong>{item.displayName}</strong>
                        <span className={`specimen-badge ${item.sequenceType}`}>
                          {item.sequenceType.toUpperCase()}
                        </span>
                      </div>
                      <div className="specimen-card-meta">
                        <span>{item.organism}</span>
                        <span>·</span>
                        <span>{item.accession}</span>
                        <span>·</span>
                        <span>
                          {item.sequence.length} {sequenceUnit(item.sequenceType)}
                        </span>
                      </div>
                      <p className="specimen-card-note">{item.note}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {inputMode === 'fasta_text' ? (
              <div className="control-group">
                <span className="group-label">Paste FASTA or Raw Sequence</span>
                <textarea
                  value={fastaText}
                  onChange={(e) => onChangeFastaText(e.target.value)}
                  placeholder={FASTA_PLACEHOLDER}
                  rows={8}
                />
                <button type="button" className="btn-primary" onClick={onParseFastaText}>
                  Parse FASTA Text
                </button>
              </div>
            ) : null}

            {inputMode === 'fasta_file' ? (
              <div className="control-group">
                <span className="group-label">Upload FASTA File</span>
                <label className="file-dropzone">
                  <input type="file" accept=".fasta,.fa,.faa,.fna,.txt" onChange={onUploadFastaFile} />
                  <span>Choose .fasta, .fa, .faa, .fna, or .txt</span>
                  <small>Multi-entry FASTA with automatic DNA / protein detection.</small>
                </label>
              </div>
            ) : null}

            {inputMode === 'accession' ? (
              <div className="control-group">
                <span className="group-label">Remote Database Lookup</span>
                <label className="field">
                  <span>Provider</span>
                  <select
                    value={accessionProvider}
                    onChange={(e) => onChangeAccessionProvider(e.target.value as 'uniprot' | 'ncbi_nucleotide')}
                  >
                    <option value="uniprot">UniProtKB (Protein)</option>
                    <option value="ncbi_nucleotide">NCBI Nucleotide (DNA)</option>
                  </select>
                </label>
                <label className="field">
                  <span>Accession ID</span>
                  <input
                    value={accessionInput}
                    onChange={(e) => onChangeAccessionInput(e.target.value)}
                    placeholder={accessionProvider === 'uniprot' ? 'e.g. P69905 or P42212' : 'e.g. NM_000546.6'}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onFetchAccession();
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onFetchAccession}
                  disabled={loadingRemote}
                >
                  {loadingRemote ? 'Fetching…' : 'Fetch Sequence'}
                </button>
              </div>
            ) : null}

            {fastaEntries.length > 1 &&
            record?.source !== 'uniprot' &&
            record?.source !== 'ncbi_nucleotide' &&
            record?.source !== 'showcase' ? (
              <label className="field">
                <span>FASTA Entry</span>
                <select
                  value={selectedFastaIndex}
                  onChange={(e) => onSelectFastaEntry(Number(e.target.value))}
                >
                  {fastaEntries.map((entry, idx) => (
                    <option key={`${entry.id}-${idx}`} value={idx}>
                      {entry.id} ({entry.sequence.length} {sequenceUnit(entry.sequenceType)} ·{' '}
                      {entry.sequenceType.toUpperCase()})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'form' ? (
          <div className="control-stack">
            <div className="control-group">
              <span className="group-label">Visualization Method</span>
              <div className="mode-grid">
                {ART_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`mode-card${artSettings.mode === opt.id ? ' active' : ''}`}
                    onClick={() =>
                      onUpdateArtSettings((cur) => ({
                        ...cur,
                        mode: opt.id as ArtMode,
                      }))
                    }
                    title={opt.tagline}
                  >
                    <span className="mode-card-icon">
                      <ModeIcon mode={opt.id} />
                    </span>
                    <span className="mode-card-text">
                      <strong>{opt.label}</strong>
                      <small>{opt.tagline}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Mode-specific controls */}
            {artSettings.mode === 'hilbert_labyrinth' ? (
              <div className="control-group">
                <span className="group-label">Hilbert Labyrinth</span>
                <label className="range-field">
                  <span>
                    Maze walls <em>{Math.round((artSettings.hilbert?.wallOpacity ?? 0.35) * 100)}%</em>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={artSettings.hilbert?.wallOpacity ?? 0.35}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        hilbert: {
                          wallOpacity: Number(e.target.value),
                          roundedCorners: c.hilbert?.roundedCorners ?? true,
                          showNodes: c.hilbert?.showNodes ?? true,
                        },
                      }))
                    }
                  />
                </label>
                <div className="check-grid">
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={artSettings.hilbert?.roundedCorners ?? true}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          hilbert: {
                            wallOpacity: c.hilbert?.wallOpacity ?? 0.35,
                            roundedCorners: e.target.checked,
                            showNodes: c.hilbert?.showNodes ?? true,
                          },
                        }))
                      }
                    />
                    <span>Rounded bends</span>
                  </label>
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={artSettings.hilbert?.showNodes ?? true}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          hilbert: {
                            wallOpacity: c.hilbert?.wallOpacity ?? 0.35,
                            roundedCorners: c.hilbert?.roundedCorners ?? true,
                            showNodes: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>Junction beads</span>
                  </label>
                </div>
              </div>
            ) : null}

            {artSettings.mode === 'celtic_knot' ? (
              <div className="control-group">
                <span className="group-label">Celtic Knotwork</span>
                <label className="range-field">
                  <span>
                    Ribbon gauge <em>{Math.round((artSettings.celtic?.ribbonWidth ?? 0.34) * 100)}%</em>
                  </span>
                  <input
                    type="range"
                    min={0.18}
                    max={0.48}
                    step={0.02}
                    value={artSettings.celtic?.ribbonWidth ?? 0.34}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        celtic: {
                          ribbonWidth: Number(e.target.value),
                          weaveShadow: c.celtic?.weaveShadow ?? true,
                          showWeaveGrid: c.celtic?.showWeaveGrid ?? false,
                        },
                      }))
                    }
                  />
                </label>
                <div className="check-grid">
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={artSettings.celtic?.weaveShadow ?? true}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          celtic: {
                            ribbonWidth: c.celtic?.ribbonWidth ?? 0.34,
                            weaveShadow: e.target.checked,
                            showWeaveGrid: c.celtic?.showWeaveGrid ?? false,
                          },
                        }))
                      }
                    />
                    <span>Over-under shadow</span>
                  </label>
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={artSettings.celtic?.showWeaveGrid ?? false}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          celtic: {
                            ribbonWidth: c.celtic?.ribbonWidth ?? 0.34,
                            weaveShadow: c.celtic?.weaveShadow ?? true,
                            showWeaveGrid: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>Drafting grid</span>
                  </label>
                </div>
              </div>
            ) : null}

            {artSettings.mode === 'voronoi_cells' ? (
              <div className="control-group">
                <span className="group-label">Voronoi Stained Glass</span>
                <label className="field">
                  <span>Seed Geometry</span>
                  <select
                    value={artSettings.voronoi?.distribution ?? 'phyllotaxis'}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        voronoi: {
                          distribution: e.target.value as 'phyllotaxis' | 'jitter_grid',
                          groutWidth: c.voronoi?.groutWidth ?? 2.5,
                          innerFacet: c.voronoi?.innerFacet ?? true,
                        },
                      }))
                    }
                  >
                    <option value="phyllotaxis">Golden-Angle Phyllotaxis Rose</option>
                    <option value="jitter_grid">Edge-to-Edge Cellular Tissue</option>
                  </select>
                </label>
                <label className="range-field">
                  <span>
                    Lead grout <em>{(artSettings.voronoi?.groutWidth ?? 2.5).toFixed(1)}px</em>
                  </span>
                  <input
                    type="range"
                    min={0.8}
                    max={6}
                    step={0.2}
                    value={artSettings.voronoi?.groutWidth ?? 2.5}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        voronoi: {
                          distribution: c.voronoi?.distribution ?? 'phyllotaxis',
                          groutWidth: Number(e.target.value),
                          innerFacet: c.voronoi?.innerFacet ?? true,
                        },
                      }))
                    }
                  />
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.voronoi?.innerFacet ?? true}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        voronoi: {
                          distribution: c.voronoi?.distribution ?? 'phyllotaxis',
                          groutWidth: c.voronoi?.groutWidth ?? 2.5,
                          innerFacet: e.target.checked,
                        },
                      }))
                    }
                  />
                  <span>Cathedral inner glass bevel</span>
                </label>
              </div>
            ) : null}

            {artSettings.mode === 'chord_projection' ? (
              <div className="control-group">
                <span className="group-label">3D Contact &amp; Helix Projection</span>
                <label className="field">
                  <span>Projection Geometry</span>
                  <select
                    value={artSettings.chord?.ringStyle ?? 'arc'}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        chord: {
                          ...c.chord,
                          ringStyle: e.target.value as 'arc' | 'helical',
                          showContacts: c.chord?.showContacts ?? true,
                          arcOpacity: c.chord?.arcOpacity ?? 0.48,
                        },
                      }))
                    }
                  >
                    <option value="arc">Circular Contact-Arc Chord Ring</option>
                    <option value="helical">Helical Wheel Spiral Projection</option>
                  </select>
                </label>

                {activeSequenceType === 'protein' ? (
                  <>
                    <label className="field">
                      <span>Contact Map Source</span>
                      <select
                        value={artSettings.chord?.contactSource ?? 'spatial_3d'}
                        onChange={(e) =>
                          onUpdateArtSettings((c) => ({
                            ...c,
                            chord: {
                              ...c.chord,
                              ringStyle: c.chord?.ringStyle ?? 'arc',
                              showContacts: c.chord?.showContacts ?? true,
                              arcOpacity: c.chord?.arcOpacity ?? 0.48,
                              contactSource: e.target.value as 'spatial_3d' | 'heuristic',
                            },
                          }))
                        }
                      >
                        <option value="spatial_3d">3D Spatial Contacts (AlphaFold / PDB)</option>
                        <option value="heuristic">Sequence Heuristic (Disulfide / Salt / π)</option>
                      </select>
                    </label>

                    {(artSettings.chord?.contactSource ?? 'spatial_3d') === 'spatial_3d' ? (
                      <div className={`structure-pill ${structureStatus}`}>
                        <div className="structure-pill-info">
                          {structureStatus === 'loading' ? (
                            <span>Fetching AlphaFold 3D structure…</span>
                          ) : structure3d ? (
                            <>
                              <strong>
                                {structure3d.source === 'uploaded_pdb' ? 'PDB 3D' : 'AlphaFold 3D'} · {structure3d.modelId}
                              </strong>
                              <small>
                                {structure3d.residues.length} aa
                                {structure3d.source === 'alphafold' && structure3d.globalPlddt
                                  ? ` · pLDDT ${structure3d.globalPlddt.toFixed(1)}`
                                  : ''}
                              </small>
                            </>
                          ) : (
                            <span>No AlphaFold model — using sequence heuristic</span>
                          )}
                        </div>
                        <div className="structure-pill-actions">
                          <label className="mini-upload-btn" title="Load a custom .pdb file for 3D contacts">
                            <input type="file" accept=".pdb,.ent" onChange={onUploadPdbFile} />
                            <span>.pdb</span>
                          </label>
                          {structure3d?.source === 'uploaded_pdb' ? (
                            <button
                              type="button"
                              className="mini-clear-btn"
                              onClick={onClearUploadedPdb}
                              title="Revert to AlphaFold DB"
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {(artSettings.chord?.contactSource ?? 'spatial_3d') === 'spatial_3d' ? (
                      <>
                        <label className="range-field">
                          <span>
                            Cβ–Cβ cutoff <em>{(artSettings.chord?.distanceCutoff ?? 8.0).toFixed(1)} Å</em>
                          </span>
                          <input
                            type="range"
                            min={5}
                            max={12}
                            step={0.5}
                            value={artSettings.chord?.distanceCutoff ?? 8.0}
                            onChange={(e) =>
                              onUpdateArtSettings((c) => ({
                                ...c,
                                chord: {
                                  ...c.chord,
                                  ringStyle: c.chord?.ringStyle ?? 'arc',
                                  showContacts: c.chord?.showContacts ?? true,
                                  arcOpacity: c.chord?.arcOpacity ?? 0.48,
                                  distanceCutoff: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="range-field">
                          <span>
                            Min sequence span <em>|i−j| ≥ {artSettings.chord?.minSeqSep ?? 6}</em>
                          </span>
                          <input
                            type="range"
                            min={4}
                            max={24}
                            step={1}
                            value={artSettings.chord?.minSeqSep ?? 6}
                            onChange={(e) =>
                              onUpdateArtSettings((c) => ({
                                ...c,
                                chord: {
                                  ...c.chord,
                                  ringStyle: c.chord?.ringStyle ?? 'arc',
                                  showContacts: c.chord?.showContacts ?? true,
                                  arcOpacity: c.chord?.arcOpacity ?? 0.48,
                                  minSeqSep: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </label>
                      </>
                    ) : null}
                  </>
                ) : null}

                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.chord?.showContacts ?? true}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        chord: {
                          ...c.chord,
                          ringStyle: c.chord?.ringStyle ?? 'arc',
                          showContacts: e.target.checked,
                          arcOpacity: c.chord?.arcOpacity ?? 0.48,
                        },
                      }))
                    }
                  />
                  <span>Draw contact chords</span>
                </label>
                <label className="range-field">
                  <span>
                    Chord opacity <em>{Math.round((artSettings.chord?.arcOpacity ?? 0.48) * 100)}%</em>
                  </span>
                  <input
                    type="range"
                    min={0.15}
                    max={0.9}
                    step={0.05}
                    value={artSettings.chord?.arcOpacity ?? 0.48}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        chord: {
                          ...c.chord,
                          ringStyle: c.chord?.ringStyle ?? 'arc',
                          showContacts: c.chord?.showContacts ?? true,
                          arcOpacity: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </label>
              </div>
            ) : null}

            {artSettings.mode === 'glyph_grid' ? (
              <div className="control-group">
                <span className="group-label">Glyph Matrix</span>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={!(artSettings.glyphGrid?.uniformShape ?? true)}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        glyphGrid: {
                          uniformShape: !e.target.checked,
                          shape: c.glyphGrid?.shape ?? 'circle',
                        },
                      }))
                    }
                  />
                  <span>Vary shapes by residue</span>
                </label>
                {(artSettings.glyphGrid?.uniformShape ?? true) ? (
                  <label className="field">
                    <span>Uniform Shape</span>
                    <select
                      value={artSettings.glyphGrid?.shape ?? 'circle'}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          glyphGrid: {
                            uniformShape: true,
                            shape: e.target.value as ShapeKind,
                          },
                        }))
                      }
                    >
                      {GLYPH_SHAPES.map((shape) => (
                        <option key={shape} value={shape}>
                          {SHAPE_SYMBOLS[shape]} {SHAPE_LABELS[shape]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
            ) : null}

            {artSettings.mode === 'wang_maze' ? (
              <div className="control-group">
                <span className="group-label">Wang Tile Settings</span>
                <label className="field">
                  <span>Tile System</span>
                  <select
                    value={artSettings.wang.variant}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        wang: { ...c.wang, variant: e.target.value as ArtSettings['wang']['variant'] },
                      }))
                    }
                  >
                    <option value="corner_sv2">Corner S-V2 (Seamless Terrains)</option>
                    <option value="edge_legacy">Edge-Matched Classic</option>
                  </select>
                </label>
                <label className="range-field">
                  <span>
                    Terrain state cap <em>{artSettings.wang.terrainCap}</em>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={20}
                    step={1}
                    value={artSettings.wang.terrainCap}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        wang: { ...c.wang, terrainCap: Number(e.target.value) },
                      }))
                    }
                  />
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.wang.lockSymbolTiles}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        wang: { ...c.wang, lockSymbolTiles: e.target.checked },
                      }))
                    }
                  />
                  <span>Lock unique tile per residue</span>
                </label>
              </div>
            ) : null}

            {artSettings.mode === 'truchet_tiles' ? (
              <div className="control-group">
                <span className="group-label">Truchet Mosaic</span>
                <label className="field">
                  <span>Tile Variant</span>
                  <select
                    value={artSettings.truchet.variant}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        truchet: {
                          ...c.truchet,
                          variant: e.target.value as ArtSettings['truchet']['variant'],
                          tileOverrides: {},
                        },
                      }))
                    }
                  >
                    <option value="quarter_arcs">Quarter Arcs</option>
                    <option value="diagonal">Contrasting Triangles</option>
                    <option value="colored_arcs">Colored Arcs</option>
                    <option value="quarter_arc_strokes">Quarter Arc Strokes</option>
                    <option value="diagonal_maze">Diagonal Maze</option>
                  </select>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.truchet.whiteBackground}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        truchet: { ...c.truchet, whiteBackground: e.target.checked },
                      }))
                    }
                  />
                  <span>Light neutral tile ground</span>
                </label>
              </div>
            ) : null}

            {/* Geometry sliders */}
            <div className="control-group">
              <span className="group-label">Geometry &amp; Atmosphere</span>
              <label className="range-field">
                <span>
                  Scale <em>{artSettings.scale.toFixed(2)}</em>
                </span>
                <input
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.05}
                  value={artSettings.scale}
                  onChange={(e) => onUpdateArtSettings((c) => ({ ...c, scale: Number(e.target.value) }))}
                />
              </label>
              <label className="range-field">
                <span>
                  Spacing <em>{artSettings.spacing.toFixed(2)}</em>
                </span>
                <input
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  value={artSettings.spacing}
                  onChange={(e) => onUpdateArtSettings((c) => ({ ...c, spacing: Number(e.target.value) }))}
                />
              </label>
              <label className="range-field">
                <span>
                  Density <em>{artSettings.density.toFixed(2)}</em>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.05}
                  value={artSettings.density}
                  onChange={(e) => onUpdateArtSettings((c) => ({ ...c, density: Number(e.target.value) }))}
                />
              </label>
              {artSettings.mode === 'glyph_grid' || artSettings.mode === 'voronoi_cells' ? (
                <label className="range-field">
                  <span>
                    Organic Jitter <em>{artSettings.jitter.toFixed(2)}</em>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1.4}
                    step={0.05}
                    value={artSettings.jitter}
                    onChange={(e) => onUpdateArtSettings((c) => ({ ...c, jitter: Number(e.target.value) }))}
                  />
                </label>
              ) : null}

              <div className="two-col">
                <label className="field">
                  <span>WebGL Shader</span>
                  <select
                    value={artSettings.shader ?? 'none'}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({ ...c, shader: e.target.value as ShaderMode }))
                    }
                  >
                    {SHADER_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Print Finish FX</span>
                  <select
                    value={artSettings.svgFinish ?? 'none'}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({ ...c, svgFinish: e.target.value as SvgFinishMode }))
                    }
                  >
                    {SVG_FINISH_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {artSettings.shader && artSettings.shader !== 'none' ? (
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.shaderOverlay !== false}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({ ...c, shaderOverlay: e.target.checked }))
                    }
                  />
                  <span>Cast shader light &amp; sonic bloom over glyphs</span>
                </label>
              ) : null}

              <label className="field">
                <span>Sonification Mood</span>
                <select value={mood} onChange={(e) => onChangeMood(e.target.value as SonificationMood)}>
                  {SONIFICATION_MOOD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {supportsGlyphLabels ? (
              <div className="control-group">
                <span className="group-label">Residue Labels</span>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.glyphLabels.enabled}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        glyphLabels: { ...c.glyphLabels, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Show residue letters on artwork</span>
                </label>
                {artSettings.glyphLabels.enabled ? (
                  <div className="two-col">
                    <label className="field">
                      <span>Font</span>
                      <select
                        value={artSettings.glyphLabels.fontFamily}
                        onChange={(e) =>
                          onUpdateArtSettings((c) => ({
                            ...c,
                            glyphLabels: {
                              ...c.glyphLabels,
                              fontFamily: e.target.value as ArtSettings['glyphLabels']['fontFamily'],
                            },
                          }))
                        }
                      >
                        {FONT_FAMILY_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Color</span>
                      <input
                        type="color"
                        className="swatch-input"
                        value={artSettings.glyphLabels.color}
                        onChange={(e) =>
                          onUpdateArtSettings((c) => ({
                            ...c,
                            glyphLabels: { ...c.glyphLabels, color: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'palette' ? (
          <div className="control-stack">
            <div className="control-group">
              <span className="group-label">Color Scheme</span>
              <select
                value={currentSchemeId}
                onChange={(e) => {
                  if (e.target.value !== customSchemeId) onApplyStyleScheme(e.target.value);
                }}
              >
                {currentSchemeOptions.map((scheme) => (
                  <option key={scheme.id} value={scheme.id}>
                    {scheme.label}
                  </option>
                ))}
                {currentSchemeId === customSchemeId ? <option value={customSchemeId}>Custom Manual</option> : null}
              </select>

              <div className="field">
                <span>Plate Ground</span>
                <div className="ground-presets">
                  {[
                    { label: 'Rag', color: '#fbf9f4' },
                    { label: 'Pure', color: '#ffffff' },
                    { label: 'Obsidian', color: '#07090f' },
                    { label: 'Ink', color: '#14171c' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`ground-chip${!artSettings.transparentPlate && artSettings.canvasBg.toLowerCase() === preset.color ? ' active' : ''}`}
                      onClick={() =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          transparentPlate: false,
                          canvasBg: preset.color,
                        }))
                      }
                    >
                      <span className="ground-dot" style={{ background: preset.color }} />
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`ground-chip${artSettings.transparentPlate ? ' active' : ''}`}
                    onClick={() =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        transparentPlate: !c.transparentPlate,
                      }))
                    }
                    title="Transparent glass plate — lets WebGL shader shine directly through artwork negative space"
                  >
                    <span className="ground-dot glass" />
                    Glass
                  </button>
                  <input
                    type="color"
                    className="swatch-input compact"
                    aria-label="Custom canvas background color"
                    value={artSettings.canvasBg}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        transparentPlate: false,
                        canvasBg: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            </div>

            <div className="control-group">
              <span className="group-label">
                {artSettings.mode === 'wang_maze'
                  ? 'Wang Terrain Colors'
                  : activeSequenceType === 'dna'
                    ? 'Nucleotide Swatches'
                    : 'Amino Acid Swatches'}
              </span>

              {artSettings.mode === 'wang_maze' ? (
                <div className="symbol-grid">
                  {wangPaletteEntries.map((entry) => (
                    <div key={entry.id} className="symbol-row compact">
                      <span className="symbol-token">{entry.label}</span>
                      <input
                        type="color"
                        className="swatch-input"
                        value={entry.color}
                        disabled={!entry.driverSymbol}
                        onChange={(e) => {
                          if (entry.driverSymbol) onUpdateSymbolStyle(entry.driverSymbol, { color: e.target.value });
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="symbol-grid">
                  {activeSymbols.map((symbol) => {
                    const style = getStyleForSequenceSymbol(symbol, activeSequenceType, artSettings);
                    const truchetOptions =
                      artSettings.mode === 'truchet_tiles'
                        ? getTileTypesForVariant(artSettings.truchet.variant)
                        : null;
                    return (
                      <div key={symbol} className="symbol-row">
                        <span className="symbol-token">{symbol}</span>
                        <input
                          type="color"
                          className="swatch-input"
                          value={style.color}
                          onChange={(e) => onUpdateSymbolStyle(symbol, { color: e.target.value })}
                        />
                        {artSettings.mode === 'glyph_grid' ? (
                          <select
                            className="shape-select"
                            value={style.shape}
                            onChange={(e) => onUpdateSymbolStyle(symbol, { shape: e.target.value as ShapeKind })}
                          >
                            {GLYPH_SHAPES.map((shape) => (
                              <option key={shape} value={shape}>
                                {SHAPE_SYMBOLS[shape]} {SHAPE_LABELS[shape]}
                              </option>
                            ))}
                          </select>
                        ) : truchetOptions ? (
                          <select
                            className="shape-select"
                            value={artSettings.truchet.tileOverrides[symbol] ?? 'any'}
                            onChange={(e) =>
                              onUpdateArtSettings((c) => ({
                                ...c,
                                truchet: {
                                  ...c.truchet,
                                  tileOverrides: {
                                    ...c.truchet.tileOverrides,
                                    [symbol]: e.target.value as TruchetTileType,
                                  },
                                },
                              }))
                            }
                          >
                            {truchetOptions.map((tile) => (
                              <option key={tile} value={tile}>
                                {TILE_TYPE_LABELS[tile]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="symbol-hex">{style.color.toUpperCase()}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {activeTab === 'plate' ? (
          <div className="control-stack">
            <div className="control-group">
              <span className="group-label">Plate Framing &amp; Legend</span>
              <div className="check-grid">
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.legend.enabled}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        legend: { ...c.legend, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Show legend</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.showArtBorder}
                    onChange={(e) => onUpdateArtSettings((c) => ({ ...c, showArtBorder: e.target.checked }))}
                  />
                  <span>Plate border</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.legend.showSymbolMap}
                    disabled={!artSettings.legend.enabled}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        legend: { ...c.legend, showSymbolMap: e.target.checked },
                      }))
                    }
                  />
                  <span>Symbol key</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.legend.showTypeLength}
                    disabled={!artSettings.legend.enabled}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        legend: { ...c.legend, showTypeLength: e.target.checked },
                      }))
                    }
                  />
                  <span>Type &amp; length</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.legend.showBorder}
                    disabled={!artSettings.legend.enabled}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        legend: { ...c.legend, showBorder: e.target.checked },
                      }))
                    }
                  />
                  <span>Legend frame</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={artSettings.legend.boldText}
                    disabled={!artSettings.legend.enabled}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        legend: { ...c.legend, boldText: e.target.checked },
                      }))
                    }
                  />
                  <span>Bold type</span>
                </label>
              </div>
            </div>

            {artSettings.legend.enabled ? (
              <div className="control-group">
                <span className="group-label">Plate Typography</span>
                <label className="field">
                  <span>Title</span>
                  <input
                    value={metadata.title}
                    onChange={(e) => onChangeMetadata({ title: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Subtitle</span>
                  <input
                    value={metadata.subtitle}
                    onChange={(e) => onChangeMetadata({ subtitle: e.target.value })}
                  />
                </label>
                <div className="two-col">
                  <label className="field">
                    <span>Position</span>
                    <select
                      value={artSettings.legend.position}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          legend: {
                            ...c.legend,
                            position: e.target.value as ArtSettings['legend']['position'],
                            xOffset: 0,
                            yOffset: 0,
                          },
                        }))
                      }
                    >
                      <option value="bottom">Bottom</option>
                      <option value="top">Top</option>
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Align</span>
                    <select
                      value={artSettings.legend.textAlign}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          legend: { ...c.legend, textAlign: e.target.value as ArtSettings['legend']['textAlign'] },
                        }))
                      }
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>
                <div className="two-col">
                  <label className="field">
                    <span>Font Family</span>
                    <select
                      value={artSettings.legend.fontFamily}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          legend: { ...c.legend, fontFamily: e.target.value as ArtSettings['legend']['fontFamily'] },
                        }))
                      }
                    >
                      {FONT_FAMILY_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Ink Color</span>
                    <input
                      type="color"
                      className="swatch-input"
                      value={artSettings.legend.textColor}
                      onChange={(e) =>
                        onUpdateArtSettings((c) => ({
                          ...c,
                          legend: { ...c.legend, textColor: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className="range-field">
                  <span>
                    Type scale <em>{artSettings.legend.fontScale.toFixed(2)}×</em>
                  </span>
                  <input
                    type="range"
                    min={0.75}
                    max={1.5}
                    step={0.02}
                    value={artSettings.legend.fontScale}
                    onChange={(e) =>
                      onUpdateArtSettings((c) => ({
                        ...c,
                        legend: { ...c.legend, fontScale: Number(e.target.value) },
                      }))
                    }
                  />
                </label>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'export' ? (
          <div className="control-stack">
            <div className="control-group">
              <span className="group-label">Print Plate Specifications</span>
              <label className="field">
                <span>Paper / Poster Preset</span>
                <select
                  value={exportSettings.presetId}
                  onChange={(e) =>
                    onChangeExportSettings((cur) => ({ ...cur, presetId: e.target.value }))
                  }
                >
                  {PRINT_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} ({preset.widthIn}×{preset.heightIn} in)
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Output Format</span>
                <select
                  value={exportSettings.format}
                  onChange={(e) =>
                    onChangeExportSettings((cur) => ({
                      ...cur,
                      format: e.target.value as ExportSettings['format'],
                    }))
                  }
                >
                  <option value="svg">SVG Vector (Lossless)</option>
                  <option value="png">PNG High-Res Raster</option>
                  <option value="pdf">PDF Print Ready</option>
                </select>
              </label>

              {exportSettings.format === 'png' ? (
                <label className="field">
                  <span>PNG Resolution Scale</span>
                  <select
                    value={exportSettings.dpiScale}
                    onChange={(e) =>
                      onChangeExportSettings((cur) => ({ ...cur, dpiScale: Number(e.target.value) }))
                    }
                  >
                    <option value={1}>1× (300 DPI)</option>
                    <option value={1.5}>1.5× (450 DPI)</option>
                    <option value={2}>2× (600 DPI)</option>
                  </select>
                </label>
              ) : null}

              <button
                type="button"
                className="btn-primary export-cta"
                onClick={onExport}
                disabled={!record || exporting}
              >
                {exporting ? 'Preparing Plate…' : `Export ${exportSettings.format.toUpperCase()}`}
              </button>
              <small className="export-hint">
                Interactive handles and sonification highlights are automatically stripped from exported plates.
              </small>
            </div>
          </div>
        ) : null}
      </div>

      {inputError || status ? (
        <div className={`sidebar-footer${inputError ? ' error' : ''}`}>
          {inputError ?? status}
        </div>
      ) : null}
    </aside>
  );
}
