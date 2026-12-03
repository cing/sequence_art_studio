# Sequence Art Studio

A React + TypeScript + Vite web app (**Molecular Printmaking Atelier**) that transforms protein and DNA sequences into deterministic, museum-grade SVG artwork, reactive WebGL atmospheres, and an unattended multi-layer generative **Jukebox TV** mode.

## Features

### Sequence Input & Archive Specimens
- **12 built-in curated specimens** (Green Fluorescent Protein, Hemoglobin α, Myoglobin, Cytochrome c, TP53 DNA, Insulin, Lysozyme, Ubiquitin, Dragline Spider Silk, GFP DNA, Rhodopsin, Histone H3.1) ready on launch
- FASTA file upload & pasted FASTA text (multi-entry with automatic DNA-first vs protein detection)
- Direct accession lookups via **UniProtKB** (protein) and **NCBI Nucleotide** (DNA), with shareable `?uniprot=` / `?ncbi=` URLs

### 10 Deterministic Visualization Methods
- **Hilbert Labyrinth** — locality-preserving space-filling Hilbert curve continuous corridor maze with spanning-tree walls
- **Celtic Knotwork** — seamless edge-matched over-under interlaced ribbon tapestry
- **Voronoi Glass** — exact clipped cellular Voronoi stained-glass tessellation (golden-angle phyllotaxis rose or cellular tissue grid)
- **Contact Chords** — biochemical interaction chord ring (disulfide bridges, electrostatic salt bridges, aromatic π-stacking, Watson-Crick base-pair stems) & helical wheel spiral projection
- **Wang Tiles** — corner-matched (S-V2) & edge-matched deterministic tile maze
- **Truchet Mosaic** — quarter arcs, contrasting triangles, colored arcs, and diagonal maze
- **Hex Weave** — interlocking hexagonal honeycomb
- **Radial Bloom** — concentric chromatic wedge spiral
- **Ribbon Bands** — continuous flowing color tapestry
- **Glyph Matrix** — archival specimen symbol matrix

### Shaders, Finishes & Palettes
- **WebGL Reactive Shader Layer** (`Bioluminescent Caustics`, `Silk Aurora`, `Prism Interference`, `Atelier Paper Light`) driven by each sequence's dominant color palette and live audio energy
- **SVG Print Finish Filters** (`Soft Bloom`, `Risograph Grain`, `Embossed Relief`, `Chromatic Halo`)
- **8 Protein schemes** & **6 DNA schemes** (including *Risograph Press*, *Bioluminescent Reef*, and *Mineral & Ochre*) with full per-residue color, shape, and tile overrides
- **Archival Paper** (light) and **Darkroom Bioluminescence** (dark) atelier themes

### Generative Sonification & Jukebox Party TV Mode
Pure Web Audio API synthesis (zero audio samples or external dependencies):
- **4-layer generative soundtrack**: lush detuned ambient pad chords, warm analog sub-bass, stereo-panned melodic voices (Rhodes, FM glass bell, filtered pluck), and Euclidean synthesized percussion routed through algorithmic stereo reverb, tempo-synced feedback echo, and mastering compression
- **Sequence-derived musicality**: scale (Lydian, Dorian, Mixolydian, Hirajoshi, Major/Minor Pentatonic, Ionian/Aeolian), root note, BPM, swing, and drum density derived deterministically from each sequence
- **4 musical moods**: *Downtempo Groove*, *Ambient Drift*, *Pulse Electronic*, and *Minimal Plucked*
- **Unattended Jukebox TV Mode** (shortcut `J`): full-bleed darkroom exhibition screen without legends, sidebars, or distractions — automatically morphing visual styles, palettes, and WebGL shaders while cycling unattended through protein & DNA specimens, with an auto-hiding gallery plaque and idle-hiding control dock

### Print-Ready Export
- Canvas presets: A4, Letter, and Square posters (12×12 / 18×18 in)
- Lossless **SVG**, DPI-scaled **PNG**, and lazy-loaded vector **PDF** export
- Interactive legend handles and live sonification highlights are automatically stripped from exported files

## Quick Start

```bash
npm install
npm run dev
```

## Validation

```bash
npm run test:run   # Run Vitest unit & determinism test suite
npm run build      # TypeScript strict check + Vite production build
```
