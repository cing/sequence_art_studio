import { useEffect, useRef, type MutableRefObject } from 'react';
import type { ShaderMode } from '../types';
import { hexToNormalizedRgb } from '../lib/color-utils';

export interface ActiveShaderPoint {
  nx: number; // 0..1 left->right
  ny: number; // 0..1 top->bottom
  energy: number; // 0..1 pulse strength
}

interface ShaderBackdropProps {
  mode: ShaderMode;
  colors: [string, string, string, string];
  darkMode: boolean;
  layer?: 'backdrop' | 'overlay';
  beatEnergyRef?: MutableRefObject<number>;
  melodyEnergyRef?: MutableRefObject<number>;
  activePointRef?: MutableRefObject<ActiveShaderPoint>;
  className?: string;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;

varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform int u_mode;
uniform int u_overlay;
uniform float u_dark;
uniform float u_beat;
uniform float u_melody;
uniform vec3 u_focus;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = u_time;
  float pulse = 1.0 + u_beat * 0.32 + u_melody * 0.22;

  // Normalized distance from the currently struck residue/glyph (note: WebGL uv.y is bottom-up)
  vec2 focusUv = vec2(u_focus.x, 1.0 - u_focus.y);
  float focusDist = length((uv - focusUv) * vec2(aspect, 1.0));
  float focusGlow = exp(-focusDist * 5.2) * u_focus.z;
  float focusWave = sin(focusDist * 26.0 - t * 6.5) * 0.5 + 0.5;
  float focusRing = exp(-abs(focusDist - (0.04 + (1.0 - u_focus.z) * 0.22)) * 22.0) * u_focus.z;

  // OVERLAY PASS: translucent GPU light field, caustic sheen & localized sonic bloom directly over glyphs
  if (u_overlay == 1) {
    vec3 sheen = vec3(0.0);
    float alpha = 0.0;

    if (u_mode == 1) {
      // Bioluminescent caustic shimmer gliding across glyphs
      vec2 q = p * 3.2;
      float w1 = sin(q.x * 2.6 + t * 0.65 + cos(q.y * 2.4 - t * 0.45));
      float w2 = cos(q.y * 3.1 - t * 0.52 + sin(q.x * 2.5 + t * 0.35));
      float caustic = pow(clamp(1.0 - abs(w1 + w2) * 0.45, 0.0, 1.0), 3.4);
      vec3 tint = mix(mix(u_c0, u_c2, 0.5 + 0.5 * w1), u_c1, 0.35);
      sheen = tint * caustic * (0.28 + u_melody * 0.35 + u_beat * 0.25);
      alpha = clamp(caustic * 0.32 * pulse, 0.0, 0.55);
    } else if (u_mode == 2) {
      // Iridescent silk aurora veil across artwork
      vec2 q = p * 2.1;
      float f1 = fbm(q + vec2(t * 0.16, -t * 0.11));
      float f2 = fbm(q + vec2(f1 * 1.6 - t * 0.14, f1 * 1.3 + t * 0.12));
      float band = smoothstep(0.42, 0.85, f2);
      vec3 aurora = mix(mix(u_c0, u_c1, f1), mix(u_c2, u_c3, f2), 0.5);
      sheen = aurora * band * (0.26 + u_melody * 0.3);
      alpha = clamp(band * 0.28 * pulse, 0.0, 0.48);
    } else if (u_mode == 3) {
      // Chromatic prism sweep across tiles
      float sweep = 0.5 + 0.5 * sin((p.x * 3.6 + p.y * 2.2) - t * 0.95);
      float ridge = pow(sweep, 4.0);
      vec3 prism = mix(u_c0, u_c2, 0.5 + 0.5 * sin(p.y * 4.0 + t * 0.4));
      sheen = prism * ridge * (0.28 + u_beat * 0.35);
      alpha = clamp(ridge * 0.28 * pulse, 0.0, 0.46);
    } else if (u_mode == 4) {
      // Tactile archival gallery light & subtle risograph paper grain over print
      float spot = smoothstep(1.05, 0.05, length(p * vec2(0.9, 1.0)));
      float grain = (hash21(floor(gl_FragCoord.xy * 0.85) + floor(t * 5.0) * 0.17) - 0.5) * 0.16;
      sheen = mix(u_c0, vec3(1.0, 0.98, 0.94), 0.72) * (spot * 0.14 + max(0.0, grain));
      alpha = clamp((spot * 0.12 + abs(grain) * 0.25) * pulse, 0.0, 0.32);
    }

    // Localized sonic light bloom & harmonic ripple radiating from the exact struck glyph
    vec3 sonicColor = mix(mix(u_c0, u_c2, focusWave), vec3(1.0, 0.97, 0.92), 0.52);
    float sonicStrength = focusGlow * (0.58 + u_melody * 0.42) + focusRing * 0.52;
    sheen += sonicColor * sonicStrength;
    alpha = clamp(alpha + sonicStrength * 0.72, 0.0, 0.82);

    // Softly feather overlay edges so it blends seamlessly with zero rectangular seam in Jukebox TV
    float edgeX = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x);
    float edgeY = smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.92, uv.y);
    float edgeFeather = edgeX * edgeY;

    // Slightly softer on light paper plates so ink stays high-contrast
    float themeGain = mix(0.62, 1.0, u_dark) * edgeFeather;
    gl_FragColor = vec4(clamp(sheen * themeGain, 0.0, 1.0), alpha * themeGain);
    return;
  }

  // BACKDROP PASS: full-bleed reactive atmosphere behind the SVG artwork
  vec3 baseBg = mix(vec3(0.955, 0.94, 0.91), vec3(0.032, 0.04, 0.062), u_dark);
  vec3 col = baseBg;

  if (u_mode == 1) {
    vec2 q = p * 2.6;
    float w1 = sin(q.x * 2.3 + t * 0.45 + cos(q.y * 2.1 - t * 0.35));
    float w2 = cos(q.y * 2.9 - t * 0.38 + sin(q.x * 2.4 + t * 0.28));
    float n = fbm(q + vec2(w1, w2) * 0.55);
    float caustic = pow(clamp(1.0 - abs(w1 + w2) * 0.42, 0.0, 1.0), 3.0);
    vec3 tint = mix(mix(u_c0, u_c1, n), mix(u_c2, u_c3, smoothstep(0.2, 0.8, uv.x)), 0.5);
    float strength = mix(0.22, 0.58, u_dark) * pulse;
    col = mix(baseBg, tint, clamp(n * 0.36 * strength + caustic * 0.55 * strength, 0.0, 0.88));
  } else if (u_mode == 2) {
    vec2 q = p * 1.9;
    float f1 = fbm(q + vec2(t * 0.14, -t * 0.09));
    float f2 = fbm(q + vec2(f1 * 1.8 - t * 0.12, f1 * 1.4 + t * 0.11));
    float ribbon = smoothstep(0.22, 0.82, f2);
    vec3 gradA = mix(u_c0, u_c1, f1);
    vec3 gradB = mix(u_c2, u_c3, f2);
    vec3 aurora = mix(gradA, gradB, smoothstep(-0.6, 0.6, p.x + f1 * 0.5));
    float strength = mix(0.24, 0.66, u_dark) * pulse;
    col = mix(baseBg, aurora, clamp(ribbon * strength, 0.0, 0.9));
  } else if (u_mode == 3) {
    float dist = length(p);
    float ang = atan(p.y, p.x);
    float ring = sin(dist * 9.0 - t * 0.85 + sin(ang * 3.0 + t * 0.25) * 0.8);
    float wave = 0.5 + 0.5 * ring;
    float sheen = smoothstep(0.9, 0.05, dist);
    vec3 prism = mix(mix(u_c0, u_c2, wave), mix(u_c1, u_c3, 0.5 + 0.5 * cos(ang * 2.0 - t * 0.2)), 0.5);
    float strength = mix(0.18, 0.5, u_dark) * pulse;
    col = mix(baseBg, prism, clamp(sheen * (0.35 + 0.45 * wave) * strength, 0.0, 0.82));
  } else if (u_mode == 4) {
    float spot = smoothstep(1.15, 0.0, length(p * vec2(0.85, 1.05)));
    float grain = (hash21(floor(gl_FragCoord.xy * 0.75) + floor(t * 6.0) * 0.13) - 0.5) * 0.045;
    vec3 wash = mix(u_c0, u_c1, smoothstep(-0.5, 0.5, p.x + p.y * 0.4));
    float strength = mix(0.11, 0.28, u_dark) * pulse;
    col = mix(baseBg, wash, spot * strength) + grain;
  }

  // Subtle ambient backlight bloom behind the currently played glyph
  vec3 focusTint = mix(u_c0, u_c2, focusWave);
  col = mix(col, mix(focusTint, vec3(1.0), 0.25), clamp(focusGlow * mix(0.12, 0.36, u_dark), 0.0, 0.5));

  float vig = smoothstep(1.15, 0.32, length(p));
  col *= mix(0.84, 1.0, vig);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function modeToInt(mode: ShaderMode): number {
  switch (mode) {
    case 'bioluminescent_caustics':
      return 1;
    case 'silk_aurora':
      return 2;
    case 'prism_drift':
      return 3;
    case 'risograph_light':
      return 4;
    default:
      return 0;
  }
}

export function ShaderBackdrop({
  mode,
  colors,
  darkMode,
  layer = 'backdrop',
  beatEnergyRef,
  melodyEnergyRef,
  activePointRef,
  className,
}: ShaderBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ mode, colors, darkMode, layer, beatEnergyRef, melodyEnergyRef, activePointRef });
  propsRef.current = { mode, colors, darkMode, layer, beatEnergyRef, melodyEnergyRef, activePointRef };

  useEffect(() => {
    if (mode === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isOverlay = layer === 'overlay';
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', {
        alpha: isOverlay,
        premultipliedAlpha: false,
        antialias: false,
        powerPreference: 'low-power',
      });
    } catch {
      gl = null;
    }
    if (!gl) return;

    const compile = (type: number, source: string): WebGLShader | null => {
      if (!gl) return null;
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMode = gl.getUniformLocation(program, 'u_mode');
    const uOverlay = gl.getUniformLocation(program, 'u_overlay');
    const uDark = gl.getUniformLocation(program, 'u_dark');
    const uBeat = gl.getUniformLocation(program, 'u_beat');
    const uMelody = gl.getUniformLocation(program, 'u_melody');
    const uFocus = gl.getUniformLocation(program, 'u_focus');
    const uC0 = gl.getUniformLocation(program, 'u_c0');
    const uC1 = gl.getUniformLocation(program, 'u_c1');
    const uC2 = gl.getUniformLocation(program, 'u_c2');
    const uC3 = gl.getUniformLocation(program, 'u_c3');

    const resize = () => {
      if (!canvas || !gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    let rafId = 0;
    const startTime = performance.now();
    let smoothBeat = 0;
    let smoothMelody = 0;
    let smoothFocusX = 0.5;
    let smoothFocusY = 0.5;
    let smoothFocusEnergy = 0;

    const frame = (now: number) => {
      if (!gl) return;
      resize();
      const {
        mode: curMode,
        colors: curColors,
        darkMode: curDark,
        layer: curLayer,
        beatEnergyRef: bRef,
        melodyEnergyRef: mRef,
        activePointRef: pRef,
      } = propsRef.current;

      const targetBeat = bRef?.current ?? 0;
      const targetMelody = mRef?.current ?? 0;
      smoothBeat += (targetBeat - smoothBeat) * 0.22;
      smoothMelody += (targetMelody - smoothMelody) * 0.18;

      // Only the backdrop pass decays shared energy refs so overlay & backdrop stay in sync
      if (curLayer === 'backdrop') {
        if (bRef) bRef.current *= 0.88;
        if (mRef) mRef.current *= 0.91;
        if (pRef) pRef.current.energy *= 0.92;
      }

      const focus = pRef?.current;
      if (focus) {
        smoothFocusX += (focus.nx - smoothFocusX) * 0.32;
        smoothFocusY += (focus.ny - smoothFocusY) * 0.32;
        smoothFocusEnergy += (focus.energy - smoothFocusEnergy) * 0.28;
      } else {
        smoothFocusEnergy *= 0.9;
      }

      const c0 = hexToNormalizedRgb(curColors[0]);
      const c1 = hexToNormalizedRgb(curColors[1]);
      const c2 = hexToNormalizedRgb(curColors[2]);
      const c3 = hexToNormalizedRgb(curColors[3]);

      if (curLayer === 'overlay') {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - startTime) * 0.001);
      gl.uniform1i(uMode, modeToInt(curMode));
      gl.uniform1i(uOverlay, curLayer === 'overlay' ? 1 : 0);
      gl.uniform1f(uDark, curDark ? 1 : 0);
      gl.uniform1f(uBeat, smoothBeat);
      gl.uniform1f(uMelody, smoothMelody);
      gl.uniform3f(uFocus, smoothFocusX, smoothFocusY, smoothFocusEnergy);
      gl.uniform3f(uC0, c0[0], c0[1], c0[2]);
      gl.uniform3f(uC1, c1[0], c1[1], c1[2]);
      gl.uniform3f(uC2, c2[0], c2[1], c2[2]);
      gl.uniform3f(uC3, c3[0], c3[1], c3[2]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      gl?.deleteBuffer(buffer);
      gl?.deleteProgram(program);
      gl?.deleteShader(vs);
      gl?.deleteShader(fs);
    };
  }, [mode, layer]);

  if (mode === 'none') return null;

  return <canvas ref={canvasRef} className={className ?? 'shader-backdrop'} aria-hidden="true" />;
}
