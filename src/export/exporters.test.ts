import { describe, expect, it } from 'vitest';
import { cloneForExport, serializeSvg } from './exporters';

function buildSampleSvg(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 800 600');

  const art = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  art.setAttribute('id', 'art-shape');
  svg.appendChild(art);

  const highlight = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  highlight.setAttribute('class', 'sonify-highlight');
  highlight.setAttribute('data-export-ignore', 'true');
  svg.appendChild(highlight);

  const legend = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  legend.setAttribute('data-legend', 'true');
  const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  title.textContent = 'GFP';
  legend.appendChild(title);

  const resizeHandle = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  resizeHandle.setAttribute('id', 'resize-handle');
  resizeHandle.setAttribute('data-export-ignore', 'true');
  legend.appendChild(resizeHandle);

  svg.appendChild(legend);
  return svg;
}

describe('exporters SVG sanitization', () => {
  it('strips interactive handles and sonification highlights while keeping artwork and legend', () => {
    const svg = buildSampleSvg();
    const cloned = cloneForExport(svg, true);

    expect(cloned.querySelector('#art-shape')).not.toBeNull();
    expect(cloned.querySelector('[data-legend="true"]')).not.toBeNull();
    expect(cloned.querySelector('#resize-handle')).toBeNull();
    expect(cloned.querySelector('.sonify-highlight')).toBeNull();
    expect(cloned.querySelector('[data-export-ignore="true"]')).toBeNull();
    // Original DOM must remain untouched
    expect(svg.querySelector('#resize-handle')).not.toBeNull();
  });

  it('removes legend when includeLegend is false', () => {
    const svg = buildSampleSvg();
    const xml = serializeSvg(svg, false);
    expect(xml).toContain('art-shape');
    expect(xml).not.toContain('data-legend');
    expect(xml).not.toContain('sonify-highlight');
  });
});
