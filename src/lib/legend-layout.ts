import type { ArtMode, ArtSettings, Rect, SequenceRecord, SequenceType, ShapeKind, TruchetTileType } from '../types';
import { getStyleForSequenceSymbol } from './style-map';
import { clamp, wrapWords } from './utils';
import { sequenceUnit, type MetadataFields } from './defaults';
import type { WangSymbolProfile } from '../renderers/wangMaze';

export interface LegendEntry {
  color: string;
  shape: ShapeKind;
  symbols: string[];
  label: string;
  wangStateIndex?: number;
  wangSecondaryStateIndex?: number;
  wangMaskId?: number;
  truchetTileType?: TruchetTileType;
}

export interface LegendLayout {
  boxX: number;
  boxY: number;
  boxWidth: number;
  boxHeight: number;
  padding: number;
  titleLines: string[];
  subtitleLines: string[];
  footerLines: string[];
  titleFont: number;
  subtitleFont: number;
  footerFont: number;
  titleStartY: number;
  subtitleStartY: number;
  footerStartY: number;
  symbolCols: number;
  symbolCellW: number;
  symbolCellH: number;
  symbolGridTop: number;
  symbolTitleY: number;
}

export function symbolLegendTitle(sequenceType: SequenceType, mode: ArtMode): string {
  const unitLabel = sequenceType === 'dna' ? 'DNA Symbol' : 'Amino Acid';
  switch (mode) {
    case 'glyph_grid':
      return `${unitLabel} Color & Glyph Key`;
    case 'ribbon_stripes':
      return `${unitLabel} Ribbon Color Key`;
    case 'radial_bloom':
      return `${unitLabel} Bloom Color Key`;
    case 'truchet_tiles':
      return `${unitLabel} Truchet Tile Key`;
    case 'hex_weave':
      return `${unitLabel} Hex Weave Key`;
    case 'wang_maze':
      return `${unitLabel} Wang Tile Key`;
    case 'hilbert_labyrinth':
      return `${unitLabel} Labyrinth Path Key`;
    case 'celtic_knot':
      return `${unitLabel} Knotwork Ribbon Key`;
    case 'voronoi_cells':
      return `${unitLabel} Cellular Glass Key`;
    case 'chord_projection':
      return `${unitLabel} Projection Ring Key`;
  }
}

export function buildLegendEntries(
  activeSymbols: string[],
  activeSequenceType: SequenceType,
  artSettings: ArtSettings,
  wangLegendSymbols: string[],
  wangTerrainStates: string[],
  wangSymbolProfiles: Map<string, WangSymbolProfile>,
): LegendEntry[] {
  if (artSettings.mode === 'wang_maze') {
    return wangLegendSymbols.map((symbol) => {
      const profile = wangSymbolProfiles.get(symbol) ?? {
        primaryState: 0,
        secondaryState: Math.min(1, Math.max(0, wangTerrainStates.length - 1)),
        cornerMaskId: 1,
      };
      const primaryColor =
        wangTerrainStates[profile.primaryState % Math.max(1, wangTerrainStates.length)] ?? '#4472c4';
      return {
        color: primaryColor,
        shape: 'square',
        symbols: [symbol],
        label: symbol,
        wangStateIndex: profile.primaryState,
        wangSecondaryStateIndex: profile.secondaryState,
        wangMaskId: profile.cornerMaskId,
      };
    });
  }

  const grouped: LegendEntry[] = [];
  const keyToIndex = new Map<string, number>();
  const isTruchet = artSettings.mode === 'truchet_tiles';
  const isGlyphGrid = artSettings.mode === 'glyph_grid';

  for (const symbol of activeSymbols) {
    const style = getStyleForSequenceSymbol(symbol, activeSequenceType, artSettings);
    const color = style.color;
    const colorKey = color.trim().toLowerCase();
    const tileType: TruchetTileType = isTruchet
      ? (artSettings.truchet.tileOverrides[symbol] ?? 'any')
      : 'any';

    // In Glyph Grid, preserve distinct shapes (e.g. G hex vs P ring) as distinct legend entries
    const groupKey = isTruchet
      ? `${colorKey}|${tileType}`
      : isGlyphGrid
        ? `${colorKey}|${style.shape}`
        : colorKey;

    const existingIndex = keyToIndex.get(groupKey);
    if (existingIndex === undefined) {
      keyToIndex.set(groupKey, grouped.length);
      grouped.push({
        color,
        shape: style.shape,
        symbols: [symbol],
        label: symbol,
        truchetTileType: isTruchet ? tileType : undefined,
      });
      continue;
    }

    const entry = grouped[existingIndex];
    entry.symbols.push(symbol);
    if (entry.shape !== style.shape) {
      entry.shape = 'square';
    }
  }

  return grouped.map((entry) => ({
    ...entry,
    label: entry.symbols.join('/'),
  }));
}

export function computeLegendLayout(
  container: Rect | undefined,
  record: SequenceRecord | null,
  metadata: MetadataFields,
  artSettings: ArtSettings,
  legendEntries: LegendEntry[],
): LegendLayout | null {
  const legendEnabled = artSettings.legend.enabled;
  if (!container || !record || !legendEnabled) {
    return null;
  }

  const showLegendTitle = legendEnabled;
  const showSymbolLegendInPreview = legendEnabled && artSettings.legend.showSymbolMap;
  const showTypeLengthInLegend = showLegendTitle && artSettings.legend.showTypeLength;
  const showSymbolLegendTitleInPreview = showSymbolLegendInPreview && artSettings.legend.showSymbolKeyTitle;

  const fontScale = clamp(artSettings.legend.fontScale, 0.75, 1.5);
  const paddingScale = clamp(artSettings.legend.paddingScale, 0.75, 1.5);
  const unit = clamp(Math.round(Math.min(container.width, container.height) * 0.08 * fontScale), 10, 52);
  const padding = clamp(Math.round(unit * 0.82 * paddingScale), 10, 54);
  const footerText = showTypeLengthInLegend
    ? `${record.sequenceType.toUpperCase()} · ${record.sequence.length} ${sequenceUnit(record.sequenceType)}${metadata.accession ? ` · ${metadata.accession}` : ''}`
    : '';

  const minBoxWidth = Math.min(container.width, 260);
  const longestLegendLabelLength = legendEntries.reduce((max, entry) => Math.max(max, entry.label.length), 1);
  const estimatedTextWidth = showLegendTitle
    ? Math.max(metadata.title.length, metadata.subtitle.length, footerText.length, 24) * unit * 0.6
    : Math.max(28, longestLegendLabelLength + 8) * unit * 0.52;
  const baseWidth = clamp(Math.round(estimatedTextWidth + padding * 2), minBoxWidth, container.width);
  const widthScale = clamp(artSettings.legend.widthScale, 0.55, 2.4);
  const heightScale = clamp(artSettings.legend.heightScale, 0.6, 2.6);
  const scaledWidthForWrap = clamp(
    Math.round(baseWidth * widthScale),
    Math.min(container.width, 220),
    container.width,
  );

  const textWrapChars = Math.max(12, Math.floor((scaledWidthForWrap - padding * 2) / (unit * 0.58)));

  const titleLines = showLegendTitle && metadata.title ? wrapWords(metadata.title, textWrapChars).slice(0, 3) : [];
  const subtitleLines =
    showLegendTitle && metadata.subtitle ? wrapWords(metadata.subtitle, textWrapChars).slice(0, 2) : [];
  const footerLines = showTypeLengthInLegend ? wrapWords(footerText, textWrapChars).slice(0, 2) : [];

  const baseFont = clamp(Math.round(unit * 0.78), 11, 32);
  const titleFont = clamp(Math.round(baseFont * 1.24), 13, 44);
  const subtitleFont = baseFont;
  const footerFont = baseFont;

  const lineHeight = 1.25;
  const titleHeight = titleLines.length * titleFont * lineHeight;
  const subtitleHeight = subtitleLines.length * subtitleFont * lineHeight;
  const footerHeight = footerLines.length * footerFont * lineHeight;

  const hasAnyText = titleLines.length > 0 || subtitleLines.length > 0 || footerLines.length > 0;
  const textGap = unit * 0.25;
  const subtitleGap = subtitleLines.length > 0 && titleLines.length > 0 ? textGap : 0;
  const footerGap = footerLines.length > 0 && (titleLines.length > 0 || subtitleLines.length > 0) ? textGap : 0;
  const textHeight = titleHeight + subtitleGap + subtitleHeight + footerGap + footerHeight;

  const symbolCellHeight = clamp(Math.round(unit * 1.44), 22, 62);
  const symbolCellWidth = clamp(
    Math.max(Math.round(unit * 3.1), Math.round((longestLegendLabelLength + 3) * unit * 0.42)),
    68,
    220,
  );

  const innerWidth = scaledWidthForWrap - padding * 2;
  const symbolCols = showSymbolLegendInPreview ? clamp(Math.floor(innerWidth / symbolCellWidth), 2, 10) : 0;
  const symbolRows = symbolCols > 0 ? Math.ceil(legendEntries.length / symbolCols) : 0;
  const symbolTitleHeight = showSymbolLegendTitleInPreview ? baseFont * lineHeight : 0;
  const symbolTitleGap = showSymbolLegendTitleInPreview ? textGap : 0;
  const textToSymbolGap = hasAnyText && symbolRows > 0 ? textGap * 1.5 : 0;
  const symbolMapHeight = symbolRows > 0 ? symbolTitleHeight + symbolTitleGap + symbolRows * symbolCellHeight : 0;

  const contentHeight = textHeight + textToSymbolGap + symbolMapHeight;
  const desiredHeight = Math.round(padding * 2 + contentHeight);

  const boxHeight = clamp(Math.round(desiredHeight * heightScale), Math.min(container.height, 110), container.height);
  const boxWidth = clamp(scaledWidthForWrap, Math.min(container.width, 220), container.width);

  const centeredX = container.x + (container.width - boxWidth) * 0.5;
  const centeredY = container.y + (container.height - boxHeight) * 0.5;
  const boxX = clamp(centeredX + artSettings.legend.xOffset, container.x, container.x + container.width - boxWidth);
  const boxY = clamp(centeredY + artSettings.legend.yOffset, container.y, container.y + container.height - boxHeight);

  const actualInnerWidth = boxWidth - padding * 2;
  const actualSymbolCols = symbolCols > 0 ? clamp(Math.floor(actualInnerWidth / symbolCellWidth), 2, 10) : 0;
  const actualSymbolCellWidth = actualSymbolCols > 0 ? actualInnerWidth / actualSymbolCols : 0;

  const verticalPad = (boxHeight - contentHeight) / 2;
  const contentTop = boxY + verticalPad;

  const titleStartY = titleLines.length > 0 ? contentTop + titleFont : contentTop;
  const subtitleStartY = titleStartY + titleHeight + subtitleGap;
  const footerStartY = subtitleStartY + subtitleHeight + footerGap;
  const textBottomY = contentTop + textHeight;
  const symbolGridTop = textBottomY + textToSymbolGap + symbolTitleHeight + symbolTitleGap;

  return {
    boxX,
    boxY,
    boxWidth,
    boxHeight,
    padding,
    titleLines,
    subtitleLines,
    footerLines,
    titleFont,
    subtitleFont,
    footerFont,
    titleStartY,
    subtitleStartY,
    footerStartY,
    symbolCols: actualSymbolCols,
    symbolCellW: actualSymbolCellWidth,
    symbolCellH: symbolCellHeight,
    symbolGridTop,
    symbolTitleY: textBottomY + textToSymbolGap + baseFont,
  };
}
