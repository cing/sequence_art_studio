import type { ArtMode } from '../types';

export function ModeIcon({ mode }: { mode: ArtMode }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (mode) {
    case 'hilbert_labyrinth':
      return (
        <svg {...common}>
          <path d="M4 20V14H9V20H15V14H20V20M4 10V4H9V10H15V4H20V10M9 10V14M15 10V14" />
        </svg>
      );
    case 'celtic_knot':
      return (
        <svg {...common}>
          <path d="M12 3V21" opacity="0.45" />
          <path d="M3 12H21" />
          <path d="M4 8A4 4 0 0 0 8 4M16 4A4 4 0 0 0 20 8M20 16A4 4 0 0 0 16 20M8 20A4 4 0 0 0 4 16" />
        </svg>
      );
    case 'voronoi_cells':
      return (
        <svg {...common}>
          <polygon points="12,3 20,7 19,17 12,21 5,17 4,7" />
          <path d="M12 3L11 11L4 7M11 11L20 7M11 11L15 16L19 17M15 16L12 21M11 11L5 17" />
        </svg>
      );
    case 'chord_projection':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M5 7Q12 12 19 7M5 17Q12 12 19 17M7 4Q12 12 17 20" opacity="0.7" />
        </svg>
      );
    case 'wang_maze':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="1.5" />
          <path d="M3 3L12 12L21 3M3 21L12 12L21 21" />
          <path d="M12 3V21" opacity="0.45" />
        </svg>
      );
    case 'truchet_tiles':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="1.5" opacity="0.3" />
          <path d="M3 12A9 9 0 0 0 12 3M21 12A9 9 0 0 0 12 21" />
          <path d="M12 3A9 9 0 0 0 21 12M12 21A9 9 0 0 0 3 12" opacity="0.4" />
        </svg>
      );
    case 'hex_weave':
      return (
        <svg {...common}>
          <polygon points="12,3 19,7 19,15 12,19 5,15 5,7" />
          <polygon points="12,7 15.5,9 15.5,13 12,15 8.5,13 8.5,9" opacity="0.55" />
        </svg>
      );
    case 'radial_bloom':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="7" strokeDasharray="3 2" />
          <path d="M12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9L7 7M17 17L19.1 19.1M19.1 4.9L17 7M7 17L4.9 19.1" />
        </svg>
      );
    case 'ribbon_stripes':
      return (
        <svg {...common}>
          <path d="M3 7C7 4 17 10 21 7" />
          <path d="M3 12C7 9 17 15 21 12" />
          <path d="M3 17C7 14 17 20 21 17" />
        </svg>
      );
    case 'glyph_grid':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="2.3" />
          <rect x="14.5" y="4.7" width="4.6" height="4.6" />
          <polygon points="7,14.5 9.6,19 4.4,19" />
          <polygon points="17,14.3 19.6,17 17,19.7 14.4,17" />
        </svg>
      );
  }
}
