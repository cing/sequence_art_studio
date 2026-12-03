import type { ResidueStyle, ResidueStyleMap, ShapeKind } from '../types';
import { PROTEIN_CANONICAL_SYMBOLS } from './sequence-type';

export const AMINO_ACIDS_20 = [...PROTEIN_CANONICAL_SYMBOLS] as const;

export const PROTEIN_STYLEABLE_SYMBOLS = [...AMINO_ACIDS_20, 'X', 'U', 'O'] as const;

export const GLYPH_SHAPES: ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'hex', 'ring'];

export interface StyleSchemePreset {
  id: string;
  label: string;
  description: string;
}

export const PROTEIN_STYLE_SCHEMES: StyleSchemePreset[] = [
  {
    id: 'protein_physicochemical_7',
    label: 'Protein: Physicochemical (7 groups)',
    description: 'Classic chemistry grouping of all 20 amino acids.',
  },
  {
    id: 'protein_reduced_5',
    label: 'Protein: Reduced 5-color',
    description: 'Simplified grouping for cleaner poster-style palettes.',
  },
  {
    id: 'protein_reduced_3',
    label: 'Protein: Reduced 3-color',
    description: 'Minimal palette for bold high-contrast prints.',
  },
  {
    id: 'protein_unique_20',
    label: 'Protein: Unique 20-color',
    description: 'Distinct color for each canonical amino acid.',
  },
  {
    id: 'protein_gallery_20',
    label: 'Protein: Gallery Mosaic 20',
    description: 'Curated artistic palette with 20 harmonized but distinct colors.',
  },
  {
    id: 'protein_risograph',
    label: 'Protein: Risograph Press',
    description: 'Printmaker ink palette — vermilion, teal, sunflower, cobalt, and plum.',
  },
  {
    id: 'protein_bioluminescent',
    label: 'Protein: Bioluminescent Reef',
    description: 'Luminous cyan, coral, seafoam, and ultraviolet tones for darkroom displays.',
  },
  {
    id: 'protein_mineral_ochre',
    label: 'Protein: Mineral & Ochre',
    description: 'Natural history pigment palette — terracotta, lapis, sage, ochre, and slate.',
  },
];

export function normalizeProteinResidue(raw: string): string {
  const residue = raw.toUpperCase();
  if (residue === 'B' || residue === 'Z' || residue === 'J') {
    return 'X';
  }
  if (PROTEIN_STYLEABLE_SYMBOLS.includes(residue as (typeof PROTEIN_STYLEABLE_SYMBOLS)[number])) {
    return residue;
  }
  return 'X';
}

function fromAssignments(assignments: Record<string, { color: string; shape: ShapeKind }>): ResidueStyleMap {
  const map: ResidueStyleMap = {};

  for (const residue of PROTEIN_STYLEABLE_SYMBOLS) {
    const assignment = assignments[residue] ?? assignments.X;
    map[residue] = {
      color: assignment?.color ?? '#7d8597',
      shape: assignment?.shape ?? 'circle',
      glyph: residue,
    };
  }

  return map;
}

function physicochemicalMap(): ResidueStyleMap {
  return fromAssignments({
    // Conventional MSA-like chemistry palette:
    // acidic (D/E) red, basic (K/R/H) blue.
    A: { color: '#4daf4a', shape: 'circle' },
    V: { color: '#4daf4a', shape: 'circle' },
    L: { color: '#4daf4a', shape: 'circle' },
    I: { color: '#4daf4a', shape: 'circle' },
    M: { color: '#4daf4a', shape: 'circle' },
    F: { color: '#984ea3', shape: 'diamond' },
    W: { color: '#984ea3', shape: 'diamond' },
    Y: { color: '#984ea3', shape: 'diamond' },
    S: { color: '#45b6c9', shape: 'square' },
    T: { color: '#45b6c9', shape: 'square' },
    N: { color: '#45b6c9', shape: 'square' },
    Q: { color: '#45b6c9', shape: 'square' },
    K: { color: '#377eb8', shape: 'triangle' },
    R: { color: '#377eb8', shape: 'triangle' },
    H: { color: '#377eb8', shape: 'triangle' },
    D: { color: '#e41a1c', shape: 'hex' },
    E: { color: '#e41a1c', shape: 'hex' },
    C: { color: '#ffd92f', shape: 'ring' },
    G: { color: '#ff7f00', shape: 'hex' },
    P: { color: '#ff7f00', shape: 'ring' },
    U: { color: '#ffd92f', shape: 'ring' },
    O: { color: '#377eb8', shape: 'triangle' },
    X: { color: '#8d99ae', shape: 'circle' },
  });
}

function reducedFiveMap(): ResidueStyleMap {
  return fromAssignments({
    A: { color: '#264653', shape: 'circle' },
    V: { color: '#264653', shape: 'circle' },
    L: { color: '#264653', shape: 'circle' },
    I: { color: '#264653', shape: 'circle' },
    M: { color: '#264653', shape: 'circle' },
    F: { color: '#4d908e', shape: 'diamond' },
    W: { color: '#4d908e', shape: 'diamond' },
    Y: { color: '#4d908e', shape: 'diamond' },
    C: { color: '#4d908e', shape: 'diamond' },
    N: { color: '#43aa8b', shape: 'square' },
    Q: { color: '#43aa8b', shape: 'square' },
    S: { color: '#43aa8b', shape: 'square' },
    T: { color: '#43aa8b', shape: 'square' },
    D: { color: '#f94144', shape: 'triangle' },
    E: { color: '#f94144', shape: 'triangle' },
    K: { color: '#f94144', shape: 'triangle' },
    R: { color: '#f94144', shape: 'triangle' },
    H: { color: '#f94144', shape: 'triangle' },
    G: { color: '#f9c74f', shape: 'hex' },
    P: { color: '#f9c74f', shape: 'ring' },
    U: { color: '#4d908e', shape: 'diamond' },
    O: { color: '#f94144', shape: 'triangle' },
    X: { color: '#8d99ae', shape: 'circle' },
  });
}

function reducedThreeMap(): ResidueStyleMap {
  return fromAssignments({
    A: { color: '#264653', shape: 'circle' },
    V: { color: '#264653', shape: 'circle' },
    L: { color: '#264653', shape: 'circle' },
    I: { color: '#264653', shape: 'circle' },
    M: { color: '#264653', shape: 'circle' },
    F: { color: '#264653', shape: 'diamond' },
    W: { color: '#264653', shape: 'diamond' },
    Y: { color: '#264653', shape: 'diamond' },
    C: { color: '#264653', shape: 'diamond' },
    G: { color: '#264653', shape: 'hex' },
    P: { color: '#264653', shape: 'ring' },
    N: { color: '#2a9d8f', shape: 'square' },
    Q: { color: '#2a9d8f', shape: 'square' },
    S: { color: '#2a9d8f', shape: 'square' },
    T: { color: '#2a9d8f', shape: 'square' },
    D: { color: '#e63946', shape: 'triangle' },
    E: { color: '#e63946', shape: 'triangle' },
    K: { color: '#e63946', shape: 'triangle' },
    R: { color: '#e63946', shape: 'triangle' },
    H: { color: '#e63946', shape: 'triangle' },
    U: { color: '#264653', shape: 'diamond' },
    O: { color: '#e63946', shape: 'triangle' },
    X: { color: '#8d99ae', shape: 'circle' },
  });
}

function uniqueTwentyMap(): ResidueStyleMap {
  const colors = [
    '#1b998b', '#ef476f', '#ffd166', '#06d6a0', '#073b4c',
    '#118ab2', '#ff6f59', '#8338ec', '#ffbe0b', '#3a86ff',
    '#2a9d8f', '#e76f51', '#264653', '#f4a261', '#43aa8b',
    '#f94144', '#577590', '#90be6d', '#4d908e', '#f3722c',
  ];

  const assignments: Record<string, { color: string; shape: ShapeKind }> = {
    X: { color: '#7d8597', shape: 'circle' },
    U: { color: '#4d908e', shape: 'ring' },
    O: { color: '#ffbe0b', shape: 'hex' },
  };

  AMINO_ACIDS_20.forEach((residue, index) => {
    assignments[residue] = {
      color: colors[index % colors.length],
      shape: GLYPH_SHAPES[index % GLYPH_SHAPES.length],
    };
  });

  return fromAssignments(assignments);
}

function galleryTwentyMap(): ResidueStyleMap {
  const colors = [
    '#0b8f8a', '#2f62d5', '#f06c5a', '#f4c15d', '#6abf69',
    '#7758d1', '#3ea8a0', '#e35d8f', '#f29d4c', '#2f9bbf',
    '#cf5b4e', '#87b655', '#4766cf', '#d97d3f', '#4ca88a',
    '#a25bbf', '#4d8fd6', '#b7b34f', '#d45f72', '#3a7b5f',
  ];

  const assignments: Record<string, { color: string; shape: ShapeKind }> = {
    X: { color: '#7d8597', shape: 'circle' },
    U: { color: '#4ca88a', shape: 'ring' },
    O: { color: '#f29d4c', shape: 'hex' },
  };

  AMINO_ACIDS_20.forEach((residue, index) => {
    assignments[residue] = {
      color: colors[index % colors.length],
      shape: GLYPH_SHAPES[(index + 2) % GLYPH_SHAPES.length],
    };
  });

  return fromAssignments(assignments);
}

function risographMap(): ResidueStyleMap {
  return fromAssignments({
    A: { color: '#00838a', shape: 'circle' },
    V: { color: '#007880', shape: 'circle' },
    L: { color: '#1b6ca8', shape: 'circle' },
    I: { color: '#155d94', shape: 'circle' },
    M: { color: '#2b9389', shape: 'circle' },
    F: { color: '#6b3fa0', shape: 'diamond' },
    W: { color: '#563185', shape: 'diamond' },
    Y: { color: '#8a4fb8', shape: 'diamond' },
    S: { color: '#f2b705', shape: 'square' },
    T: { color: '#e59f16', shape: 'square' },
    N: { color: '#f2c94c', shape: 'square' },
    Q: { color: '#d98f1e', shape: 'square' },
    K: { color: '#0057a8', shape: 'triangle' },
    R: { color: '#246eb9', shape: 'triangle' },
    H: { color: '#3b82c4', shape: 'triangle' },
    D: { color: '#d93829', shape: 'hex' },
    E: { color: '#e6513e', shape: 'hex' },
    C: { color: '#f26a4b', shape: 'ring' },
    G: { color: '#f28b50', shape: 'hex' },
    P: { color: '#c44536', shape: 'ring' },
    U: { color: '#f26a4b', shape: 'ring' },
    O: { color: '#246eb9', shape: 'triangle' },
    X: { color: '#7a8288', shape: 'circle' },
  });
}

function bioluminescentMap(): ResidueStyleMap {
  return fromAssignments({
    A: { color: '#00d2b8', shape: 'circle' },
    V: { color: '#00b4d8', shape: 'circle' },
    L: { color: '#0096c7', shape: 'circle' },
    I: { color: '#18c4a8', shape: 'circle' },
    M: { color: '#2ec4b6', shape: 'circle' },
    F: { color: '#b565f7', shape: 'diamond' },
    W: { color: '#9b5de5', shape: 'diamond' },
    Y: { color: '#d67bff', shape: 'diamond' },
    S: { color: '#64dfdf', shape: 'square' },
    T: { color: '#48bfe3', shape: 'square' },
    N: { color: '#80ffdb', shape: 'square' },
    Q: { color: '#56cfe1', shape: 'square' },
    K: { color: '#4cc9f0', shape: 'triangle' },
    R: { color: '#4361ee', shape: 'triangle' },
    H: { color: '#5e60ce', shape: 'triangle' },
    D: { color: '#ff4d6d', shape: 'hex' },
    E: { color: '#ff758f', shape: 'hex' },
    C: { color: '#fee440', shape: 'ring' },
    G: { color: '#ff9f1c', shape: 'hex' },
    P: { color: '#f15bb5', shape: 'ring' },
    U: { color: '#fee440', shape: 'ring' },
    O: { color: '#4cc9f0', shape: 'triangle' },
    X: { color: '#8b95a5', shape: 'circle' },
  });
}

function mineralOchreMap(): ResidueStyleMap {
  return fromAssignments({
    A: { color: '#4a6b5d', shape: 'circle' },
    V: { color: '#3b594c', shape: 'circle' },
    L: { color: '#5c7c6d', shape: 'circle' },
    I: { color: '#2f4b3f', shape: 'circle' },
    M: { color: '#6f8f7b', shape: 'circle' },
    F: { color: '#704e6f', shape: 'diamond' },
    W: { color: '#5a3d5c', shape: 'diamond' },
    Y: { color: '#89627e', shape: 'diamond' },
    S: { color: '#d4a259', shape: 'square' },
    T: { color: '#c49147', shape: 'square' },
    N: { color: '#e0b774', shape: 'square' },
    Q: { color: '#b8833e', shape: 'square' },
    K: { color: '#2c537a', shape: 'triangle' },
    R: { color: '#3b6791', shape: 'triangle' },
    H: { color: '#4d7ba3', shape: 'triangle' },
    D: { color: '#b54632', shape: 'hex' },
    E: { color: '#c95c44', shape: 'hex' },
    C: { color: '#dfa94c', shape: 'ring' },
    G: { color: '#a6764c', shape: 'hex' },
    P: { color: '#8c5338', shape: 'ring' },
    U: { color: '#dfa94c', shape: 'ring' },
    O: { color: '#3b6791', shape: 'triangle' },
    X: { color: '#8a857e', shape: 'circle' },
  });
}

export function buildProteinStyleMapFromScheme(schemeId: string): ResidueStyleMap {
  if (schemeId === 'protein_reduced_5') {
    return reducedFiveMap();
  }
  if (schemeId === 'protein_reduced_3') {
    return reducedThreeMap();
  }
  if (schemeId === 'protein_unique_20') {
    return uniqueTwentyMap();
  }
  if (schemeId === 'protein_gallery_20') {
    return galleryTwentyMap();
  }
  if (schemeId === 'protein_risograph') {
    return risographMap();
  }
  if (schemeId === 'protein_bioluminescent') {
    return bioluminescentMap();
  }
  if (schemeId === 'protein_mineral_ochre') {
    return mineralOchreMap();
  }
  return physicochemicalMap();
}

export function getProteinResidueStyle(residue: string, styleMap: ResidueStyleMap): ResidueStyle {
  const key = normalizeProteinResidue(residue);
  return styleMap[key] ?? styleMap.X ?? { color: '#7d8597', shape: 'circle', glyph: 'X' };
}
