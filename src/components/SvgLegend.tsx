import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ArtMode, ArtSettings, SequenceRecord, ShapeKind, TruchetTileType } from '../types';
import { resolveFontFamily } from '../lib/font-family';
import { symbolLegendTitle, type LegendEntry, type LegendLayout } from '../lib/legend-layout';
import { getWangCornerMaskPolygons } from '../renderers/wangMaze';

interface SvgLegendProps {
  legendLayout: LegendLayout;
  legendEntries: LegendEntry[];
  record: SequenceRecord;
  artSettings: ArtSettings;
  wangTerrainStates: string[];
  layoutWidthPx: number;
  darkMode: boolean;
  onStartDrag: (event: ReactPointerEvent<SVGGraphicsElement>, mode: 'move' | 'resize') => void;
  onMoveDrag: (event: ReactPointerEvent<SVGGraphicsElement>) => void;
  onEndDrag: (event: ReactPointerEvent<SVGGraphicsElement>) => void;
}

function polygonPoints(x: number, y: number, radius: number, edges: number, offset = 0): string {
  const points: string[] = [];
  for (let i = 0; i < edges; i += 1) {
    const angle = offset + (Math.PI * 2 * i) / edges;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    points.push(`${px.toFixed(2)},${py.toFixed(2)}`);
  }
  return points.join(' ');
}

function renderShapeGlyph(shape: ShapeKind, x: number, y: number, size: number, color: string): JSX.Element {
  const stroke = 'rgba(8, 15, 20, 0.18)';
  const sw = Math.max(0.7, size * 0.08);
  if (shape === 'circle') return <circle cx={x} cy={y} r={size * 0.45} fill={color} stroke={stroke} strokeWidth={sw} />;
  if (shape === 'square') {
    return <rect x={x - size * 0.45} y={y - size * 0.45} width={size * 0.9} height={size * 0.9} fill={color} stroke={stroke} strokeWidth={sw} />;
  }
  if (shape === 'triangle') return <polygon points={polygonPoints(x, y, size * 0.52, 3, -Math.PI / 2)} fill={color} stroke={stroke} strokeWidth={sw} />;
  if (shape === 'diamond') return <polygon points={polygonPoints(x, y, size * 0.5, 4, Math.PI / 4)} fill={color} stroke={stroke} strokeWidth={sw} />;
  if (shape === 'hex') return <polygon points={polygonPoints(x, y, size * 0.5, 6, Math.PI / 6)} fill={color} stroke={stroke} strokeWidth={sw} />;
  return <circle cx={x} cy={y} r={size * 0.4} fill="none" stroke={color} strokeWidth={Math.max(1.1, size * 0.2)} />;
}

function renderLegendModeSymbol(
  mode: ArtMode,
  shape: ShapeKind,
  x: number,
  y: number,
  size: number,
  color: string,
  wangOptions?: { variant: ArtSettings['wang']['variant']; secondaryColor?: string; maskId?: number },
  truchetOptions?: { variant: ArtSettings['truchet']['variant']; tileType: TruchetTileType },
): JSX.Element {
  const stroke = 'rgba(8, 15, 20, 0.16)';
  const tileSize = size * 0.9;
  const left = x - tileSize * 0.5;
  const top = y - tileSize * 0.5;
  const right = left + tileSize;
  const bottom = top + tileSize;

  if (mode === 'glyph_grid') return renderShapeGlyph(shape, x, y, size, color);

  if (mode === 'ribbon_stripes') {
    return (
      <rect
        x={x - tileSize * 0.5}
        y={y - tileSize * 0.26}
        width={tileSize}
        height={tileSize * 0.52}
        rx={tileSize * 0.22}
        fill={color}
        stroke={stroke}
        strokeWidth={Math.max(0.6, size * 0.06)}
      />
    );
  }

  if (mode === 'radial_bloom') {
    const rOuter = tileSize * 0.55;
    const rInner = tileSize * 0.16;
    const a0 = -Math.PI * 0.36;
    const a1 = Math.PI * 0.36;
    const d = [
      `M ${(x + Math.cos(a0) * rOuter).toFixed(2)} ${(y + Math.sin(a0) * rOuter).toFixed(2)}`,
      `A ${rOuter.toFixed(2)} ${rOuter.toFixed(2)} 0 0 1 ${(x + Math.cos(a1) * rOuter).toFixed(2)} ${(y + Math.sin(a1) * rOuter).toFixed(2)}`,
      `L ${(x + Math.cos(a1) * rInner).toFixed(2)} ${(y + Math.sin(a1) * rInner).toFixed(2)}`,
      `A ${rInner.toFixed(2)} ${rInner.toFixed(2)} 0 0 0 ${(x + Math.cos(a0) * rInner).toFixed(2)} ${(y + Math.sin(a0) * rInner).toFixed(2)}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={color} stroke={stroke} strokeWidth={Math.max(0.6, size * 0.06)} />;
  }

  if (mode === 'hex_weave' || mode === 'voronoi_cells') {
    return (
      <polygon
        points={polygonPoints(x, y, tileSize * 0.52, mode === 'voronoi_cells' ? 5 : 6, Math.PI / 6)}
        fill={color}
        stroke={stroke}
        strokeWidth={Math.max(0.6, size * 0.06)}
      />
    );
  }

  if (mode === 'hilbert_labyrinth') {
    const r = tileSize * 0.24;
    const d = `M ${left.toFixed(1)} ${bottom.toFixed(1)} L ${left.toFixed(1)} ${top.toFixed(1)} L ${right.toFixed(1)} ${top.toFixed(1)} L ${right.toFixed(1)} ${bottom.toFixed(1)}`;
    return (
      <g>
        <path d={d} fill="none" stroke={color} strokeWidth={Math.max(2, r * 1.1)} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }

  if (mode === 'celtic_knot') {
    const sw = Math.max(2, tileSize * 0.28);
    return (
      <g>
        <line x1={left} y1={y} x2={right} y2={y} stroke={color} strokeWidth={sw} opacity={0.55} />
        <line x1={x} y1={top} x2={x} y2={bottom} stroke={color} strokeWidth={sw} />
      </g>
    );
  }

  if (mode === 'chord_projection') {
    return (
      <g>
        <circle cx={x} cy={y} r={tileSize * 0.44} fill="none" stroke={color} strokeWidth={Math.max(2, tileSize * 0.2)} />
        <path
          d={`M ${(x - tileSize * 0.28).toFixed(1)} ${(y - tileSize * 0.2).toFixed(1)} Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + tileSize * 0.28).toFixed(1)} ${(y + tileSize * 0.2).toFixed(1)}`}
          fill="none"
          stroke={color}
          strokeWidth={Math.max(1, tileSize * 0.1)}
        />
      </g>
    );
  }

  if (mode === 'truchet_tiles') {
    const variant = truchetOptions?.variant ?? 'diagonal';
    const tileType = truchetOptions?.tileType ?? 'any';
    const half = tileSize * 0.5;
    const sw = Math.max(1.2, tileSize * 0.14);

    if (variant === 'quarter_arcs' || variant === 'quarter_arc_strokes' || variant === 'colored_arcs') {
      const arcFill = variant === 'quarter_arc_strokes' ? 'none' : color;
      const arcStroke = variant === 'quarter_arc_strokes' ? color : stroke;
      const d =
        tileType === 'arc_b'
          ? `M ${right} ${top} L ${right} ${top + half} A ${half} ${half} 0 0 1 ${left + half} ${top} Z M ${left} ${bottom} L ${left} ${top + half} A ${half} ${half} 0 0 1 ${left + half} ${bottom} Z`
          : `M ${left} ${top} L ${left + half} ${top} A ${half} ${half} 0 0 1 ${left} ${top + half} Z M ${right} ${bottom} L ${left + half} ${bottom} A ${half} ${half} 0 0 1 ${right} ${top + half} Z`;
      return (
        <g>
          <rect x={left} y={top} width={tileSize} height={tileSize} fill="rgba(128,128,128,0.12)" stroke={stroke} strokeWidth={0.6} />
          <path d={d} fill={arcFill} stroke={arcStroke} strokeWidth={variant === 'quarter_arc_strokes' ? sw : 0.6} />
        </g>
      );
    }

    const triPts = `${left},${top} ${right},${top} ${left},${bottom}`;
    return (
      <g>
        <rect x={left} y={top} width={tileSize} height={tileSize} fill="rgba(128,128,128,0.12)" stroke={stroke} strokeWidth={0.6} />
        <polygon points={triPts} fill={color} />
      </g>
    );
  }

  // wang_maze
  const secondary = wangOptions?.secondaryColor ?? '#ffffff';
  const maskId = wangOptions?.maskId ?? 6;
  const polys = getWangCornerMaskPolygons(maskId);
  return (
    <g>
      <rect x={left} y={top} width={tileSize} height={tileSize} fill={color} stroke={stroke} strokeWidth={0.6} />
      {polys.map((poly, i) => (
        <polygon
          key={`w-leg-${i}`}
          points={poly
            .map(([ux, uy]) => `${(left + ux * tileSize).toFixed(2)},${(top + uy * tileSize).toFixed(2)}`)
            .join(' ')}
          fill={secondary}
        />
      ))}
    </g>
  );
}

export function SvgLegend({
  legendLayout,
  legendEntries,
  record,
  artSettings,
  wangTerrainStates,
  layoutWidthPx,
  darkMode,
  onStartDrag,
  onMoveDrag,
  onEndDrag,
}: SvgLegendProps) {
  const legendFontCss = resolveFontFamily(artSettings.legend.fontFamily);
  const legendTextColor = artSettings.legend.textColor;
  const legendTextAnchor: 'start' | 'middle' | 'end' =
    artSettings.legend.textAlign === 'center'
      ? 'middle'
      : artSettings.legend.textAlign === 'right'
        ? 'end'
        : 'start';

  const legendTextX =
    legendTextAnchor === 'middle'
      ? legendLayout.boxX + legendLayout.boxWidth * 0.5
      : legendTextAnchor === 'end'
        ? legendLayout.boxX + legendLayout.boxWidth - legendLayout.padding
        : legendLayout.boxX + legendLayout.padding;

  const showTypeLength = artSettings.legend.showTypeLength;
  const showSymbolTitle = artSettings.legend.showSymbolMap && artSettings.legend.showSymbolKeyTitle;

  return (
    <g data-legend="true">
      <rect
        x={legendLayout.boxX}
        y={legendLayout.boxY}
        width={legendLayout.boxWidth}
        height={legendLayout.boxHeight}
        fill={artSettings.canvasBg}
        stroke={
          artSettings.legend.showBorder
            ? darkMode
              ? 'rgba(235, 232, 224, 0.16)'
              : 'rgba(23, 22, 20, 0.18)'
            : 'transparent'
        }
        strokeWidth={artSettings.legend.showBorder ? Math.max(1, Math.round(layoutWidthPx * 0.00085)) : 0}
        rx={Math.max(4, Math.round(layoutWidthPx * 0.003))}
      />

      <text
        x={legendTextX}
        y={legendLayout.titleStartY}
        fill={legendTextColor}
        textAnchor={legendTextAnchor}
        fontFamily={legendFontCss}
        fontWeight={artSettings.legend.boldText ? 700 : 600}
        fontSize={legendLayout.titleFont}
      >
        {legendLayout.titleLines.map((line, index) => (
          <tspan x={legendTextX} dy={index === 0 ? 0 : '1.25em'} key={`title-line-${line}-${index}`}>
            {line}
          </tspan>
        ))}
      </text>

      {legendLayout.subtitleLines.length > 0 ? (
        <text
          x={legendTextX}
          y={legendLayout.subtitleStartY}
          fill={legendTextColor}
          opacity={0.78}
          textAnchor={legendTextAnchor}
          fontFamily={legendFontCss}
          fontWeight={artSettings.legend.boldText ? 600 : 400}
          fontSize={legendLayout.subtitleFont}
        >
          {legendLayout.subtitleLines.map((line, index) => (
            <tspan x={legendTextX} dy={index === 0 ? 0 : '1.25em'} key={`subtitle-line-${line}-${index}`}>
              {line}
            </tspan>
          ))}
        </text>
      ) : null}

      {showTypeLength && legendLayout.footerLines.length > 0 ? (
        <text
          x={legendTextX}
          y={legendLayout.footerStartY}
          fill={legendTextColor}
          opacity={0.72}
          textAnchor={legendTextAnchor}
          fontFamily="'IBM Plex Mono', monospace"
          fontWeight={artSettings.legend.boldText ? 600 : 400}
          fontSize={Math.round(legendLayout.footerFont * 0.88)}
        >
          {legendLayout.footerLines.map((line, index) => (
            <tspan x={legendTextX} dy={index === 0 ? 0 : '1.25em'} key={`footer-line-${line}-${index}`}>
              {line}
            </tspan>
          ))}
        </text>
      ) : null}

      {legendLayout.symbolCols > 0 ? (
        <>
          {showSymbolTitle ? (
            <text
              x={legendLayout.boxX + legendLayout.padding}
              y={legendLayout.symbolTitleY}
              fill={legendTextColor}
              opacity={0.75}
              fontFamily="'IBM Plex Mono', monospace"
              fontWeight={artSettings.legend.boldText ? 600 : 500}
              fontSize={Math.round(legendLayout.subtitleFont * 0.84)}
            >
              {symbolLegendTitle(record.sequenceType, artSettings.mode)}
            </text>
          ) : null}

          {legendEntries.map((entry, index) => {
            const row = Math.floor(index / legendLayout.symbolCols);
            const col = index % legendLayout.symbolCols;
            const cellX = legendLayout.boxX + legendLayout.padding + col * legendLayout.symbolCellW;
            const cellY = legendLayout.symbolGridTop + row * legendLayout.symbolCellH;
            const shapeSize = Math.min(legendLayout.symbolCellH * 0.74, legendLayout.symbolCellW * 0.34);
            const symbolFont = Math.max(8, Math.round(legendLayout.footerFont * 0.86));

            return (
              <g key={`legend-symbol-${entry.label}-${index}`}>
                {renderLegendModeSymbol(
                  artSettings.mode,
                  entry.shape,
                  cellX + shapeSize * 0.62,
                  cellY + legendLayout.symbolCellH * 0.5,
                  shapeSize,
                  entry.color,
                  artSettings.mode === 'wang_maze'
                    ? {
                        variant: artSettings.wang.variant,
                        secondaryColor:
                          wangTerrainStates[
                            (entry.wangSecondaryStateIndex ?? (entry.wangStateIndex ?? 0) + 1) %
                              Math.max(1, wangTerrainStates.length)
                          ] ?? '#ffffff',
                        maskId: entry.wangMaskId ?? 6,
                      }
                    : undefined,
                  artSettings.mode === 'truchet_tiles'
                    ? {
                        variant: artSettings.truchet.variant,
                        tileType: entry.truchetTileType ?? 'any',
                      }
                    : undefined,
                )}
                <text
                  x={cellX + shapeSize * 1.36}
                  y={cellY + legendLayout.symbolCellH * 0.52}
                  dominantBaseline="central"
                  fill={legendTextColor}
                  fontFamily="'IBM Plex Mono', monospace"
                  fontSize={symbolFont}
                >
                  {entry.label}
                </text>
              </g>
            );
          })}
        </>
      ) : null}

      {/* Interactive move & resize handles — explicitly excluded from SVG/PNG/PDF exports */}
      <rect
        data-export-ignore="true"
        x={legendLayout.boxX}
        y={legendLayout.boxY}
        width={legendLayout.boxWidth}
        height={legendLayout.boxHeight}
        fill="transparent"
        stroke="transparent"
        cursor="move"
        onPointerDown={(event) => onStartDrag(event, 'move')}
        onPointerMove={onMoveDrag}
        onPointerUp={onEndDrag}
        onPointerCancel={onEndDrag}
      />
      <rect
        data-export-ignore="true"
        x={legendLayout.boxX + legendLayout.boxWidth - 18}
        y={legendLayout.boxY + legendLayout.boxHeight - 18}
        width={14}
        height={14}
        rx={2}
        fill={darkMode ? 'rgba(244, 240, 232, 0.35)' : 'rgba(23, 22, 20, 0.28)'}
        cursor="nwse-resize"
        onPointerDown={(event) => onStartDrag(event, 'resize')}
        onPointerMove={onMoveDrag}
        onPointerUp={onEndDrag}
        onPointerCancel={onEndDrag}
      />
    </g>
  );
}
