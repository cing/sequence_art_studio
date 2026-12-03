import type { ReactNode } from 'react';
import type { SvgFinishMode } from '../types';

export function getSvgFilterId(finish: SvgFinishMode | undefined, uid: string): string | undefined {
  if (!finish || finish === 'none') return undefined;
  return `${uid}-fx-${finish}`;
}

export function renderSvgFinishDefs(finish: SvgFinishMode | undefined, uid: string): ReactNode {
  if (!finish || finish === 'none') return null;

  const filterId = getSvgFilterId(finish, uid);
  if (!filterId) return null;

  if (finish === 'soft_bloom') {
    return (
      <defs>
        <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
          <feColorMatrix
            in="blur"
            type="matrix"
            values="1.2 0 0 0 0  0 1.2 0 0 0  0 0 1.2 0 0  0 0 0 0.55 0"
            result="glow"
          />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
    );
  }

  if (finish === 'riso_grain') {
    return (
      <defs>
        <filter id={filterId} x="-2%" y="-2%" width="104%" height="104%">
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" seed="7" result="noise" />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 0.1  0 0 0 0 0.09  0 0 0 0 0.08  0 0 0 0.14 0"
            result="grain"
          />
          <feComposite in="grain" in2="SourceGraphic" operator="atop" result="textured" />
          <feBlend in="SourceGraphic" in2="textured" mode="multiply" />
        </filter>
      </defs>
    );
  }

  if (finish === 'paper_relief') {
    return (
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="2.5" result="blur" />
          <feSpecularLighting
            in="blur"
            surfaceScale="2.2"
            specularConstant="0.45"
            specularExponent="18"
            lightingColor="#fff8ec"
            result="spec"
          >
            <fePointLight x="-400" y="-600" z="500" />
          </feSpecularLighting>
          <feComposite in="spec" in2="SourceAlpha" operator="in" result="specMask" />
          <feComposite in="SourceGraphic" in2="specMask" operator="arithmetic" k1="0" k2="1" k3="0.65" k4="0" />
        </filter>
      </defs>
    );
  }

  // chromatic_glow
  return (
    <defs>
      <filter id={filterId} x="-12%" y="-12%" width="124%" height="124%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="11" result="outerGlow" />
        <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="innerGlow" />
        <feMerge>
          <feMergeNode in="outerGlow" />
          <feMergeNode in="innerGlow" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
}
