'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode
} from 'react';

type GlassOwnProps = {
  tone?: 'light' | 'dark';
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

type LiquidGlassDivProps = GlassOwnProps & {
  as?: 'div';
} & Omit<HTMLAttributes<HTMLDivElement>, keyof GlassOwnProps | 'as'>;

type LiquidGlassButtonProps = GlassOwnProps & {
  as: 'button';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof GlassOwnProps | 'as'>;

type LiquidGlassProps = LiquidGlassDivProps | LiquidGlassButtonProps;

const glassRest = <T extends GlassOwnProps & { as?: 'div' | 'button' }>(props: T) => {
  const { as, tone, children, className, style, ...rest } = props;
  return { as, tone, children, className, style, rest }.rest;
};

const VERT = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}
`;

// Refraction from OverShifted/LiquidGlass:
// f(x) = 1 - b * (c*e)^(-d*x - a), sample = p * f(distance)^power.
// Their shape is a superellipse. This pill uses the same curve on its own
// silhouette, baked into a map so Chrome can run it on the live page.
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uA;
uniform float uB;
uniform float uC;
uniform float uD;
uniform float uFPower;
uniform float uDensity;
uniform float uMaxOffset;
out vec4 outColor;

const float M_E = 2.718281828459045;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float curve(float x) {
  return 1.0 - uB * pow(uC * M_E, -uD * x - uA);
}

void main() {
  vec2 c = gl_FragCoord.xy - uSize * 0.5;
  vec2 p = c / (uSize * 0.5);
  float rad = min(uSize.x, uSize.y) * 0.5;
  float d = sdRoundBox(c, uSize * 0.5, rad);
  vec2 offset = vec2(0.0);
  if (d <= 0.0) {
    float dist = clamp(-d / rad, 0.0, 4.0);
    vec2 sampleP = p * pow(max(curve(dist), 0.0), uFPower);
    // sampleP sits closer to the center. Using p - sampleP spreads the
    // backdrop outward instead of magnifying it.
    offset = (p - sampleP) * uSize * 0.5 * uDensity;
    // SVG +y is down; this coordinate is up.
    offset.y = -offset.y;
  }
  vec2 enc = clamp(offset / uMaxOffset, vec2(-1.0), vec2(1.0)) * 0.5 + 0.5;
  outColor = vec4(enc, 0.5, 1.0);
}
`;

const MAX_OFFSET = 180;

// Same pill size bakes the same field. Header and buttons share one map per size.
const lensCache = new Map<string, string>();

const chromium = () => {
  if (typeof navigator === 'undefined') return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands;
  if (brands?.length) return brands.some((brand) => brand.brand === 'Chromium');
  return /Chrome|Chromium/.test(navigator.userAgent);
};

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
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

const lensMap = (width: number, height: number) => {
  const glCanvas = document.createElement('canvas');
  glCanvas.width = width;
  glCanvas.height = height;
  const gl = glCanvas.getContext('webgl2', { premultipliedAlpha: false });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program, 'uSize'), width, height);
  // d is how fast the bend dies with depth. Lower d keeps the dense bend through more of the pill.
  gl.uniform1f(gl.getUniformLocation(program, 'uA'), 1.08);
  gl.uniform1f(gl.getUniformLocation(program, 'uB'), 2.332);
  gl.uniform1f(gl.getUniformLocation(program, 'uC'), 4.544);
  gl.uniform1f(gl.getUniformLocation(program, 'uD'), 1.5);
  gl.uniform1f(gl.getUniformLocation(program, 'uFPower'), 1.15);
  gl.uniform1f(gl.getUniformLocation(program, 'uDensity'), 2.15);
  gl.uniform1f(gl.getUniformLocation(program, 'uMaxOffset'), MAX_OFFSET);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  const ctx = image.getContext('2d');
  if (!ctx) return null;
  const frame = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const src = (height - 1 - y) * width * 4;
    frame.data.set(pixels.subarray(src, src + width * 4), y * width * 4);
  }
  ctx.putImageData(frame, 0, 0);
  gl.deleteProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return image.toDataURL('image/png');
};

/**
 * Pill of glass. A shader bakes the lens once per size; Chrome runs that field
 * on the live page. Elsewhere it stays a frosted pill with the same rim light.
 */
const GLASS_FILL = {
  light:
    'linear-gradient(180deg, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.58) 36%, rgba(255, 255, 255, 0.16) 72%, rgba(255, 255, 255, 0) 100%)',
  dark: 'linear-gradient(180deg, rgba(0, 0, 0, 0.82) 0%, rgba(0, 0, 0, 0.55) 36%, rgba(0, 0, 0, 0.18) 72%, rgba(0, 0, 0, 0) 100%)'
};

const GLASS_RIM = {
  light:
    'inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 0 0 1px rgba(255, 255, 255, 0.65), 0 8px 28px rgba(0, 0, 0, 0.08)',
  dark: 'inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 8px 28px rgba(0, 0, 0, 0.28)'
};

const LiquidGlass = (props: LiquidGlassProps) => {
  const { tone = 'light', children, className, style } = props;
  const rootRef = useRef<HTMLElement | null>(null);
  const mapRef = useRef<SVGFEImageElement>(null);
  const rawId = useId().replace(/:/g, '');
  const filterId = `liquid-glass-${rawId}`;
  const [box, setBox] = useState({ width: 0, height: 0, radius: 0 });
  const [mapUrl, setMapUrl] = useState<string | null>(null);
  const [displace, setDisplace] = useState(false);

  useEffect(() => {
    setDisplace(chromium());
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const rect = root.getBoundingClientRect();
      const radius = Math.min(parseFloat(getComputedStyle(root).borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2);
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      setBox((prev) =>
        prev.width === width && prev.height === height && prev.radius === radius ? prev : { width, height, radius }
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!displace || box.width < 2 || box.height < 2) return;
    const key = `${box.width}x${box.height}`;
    const cached = lensCache.get(key);
    if (cached) {
      setMapUrl(cached);
      return;
    }
    // Shader compile, readPixels, and the PNG encode block the main thread (~30ms cold).
    // The frost fill is already on screen; bake once the mount commit has painted.
    let cancelled = false;
    let idle = 0;
    let usedTimeout = false;
    const bake = () => {
      if (cancelled) return;
      const url = lensMap(box.width, box.height);
      if (!url || cancelled) return;
      lensCache.set(key, url);
      setMapUrl(url);
    };
    if (typeof requestIdleCallback === 'function') {
      idle = requestIdleCallback(bake, { timeout: 500 });
    } else {
      usedTimeout = true;
      idle = window.setTimeout(bake, 48);
    }
    return () => {
      cancelled = true;
      if (!idle) return;
      if (usedTimeout) window.clearTimeout(idle);
      else cancelIdleCallback(idle);
    };
  }, [displace, box.width, box.height]);

  useEffect(() => {
    if (mapUrl) mapRef.current?.setAttribute('href', mapUrl);
  }, [mapUrl]);

  const scale = MAX_OFFSET * 2;
  const pad = 96;
  const frost = 'blur(4px) saturate(1.2)';
  const lens = mapUrl ? `url(#${filterId}) blur(8px) saturate(1.02)` : frost;
  const assignRoot = (node: HTMLElement | null) => {
    rootRef.current = node;
  };
  const surfaceStyle: CSSProperties = {
    borderRadius: 999,
    isolation: 'isolate',
    background: GLASS_FILL[tone],
    boxShadow: GLASS_RIM[tone],
    WebkitBackdropFilter: displace ? lens : frost,
    backdropFilter: displace ? lens : frost,
    ...style
  };
  const lensNode =
    displace && box.width > 0 ? (
      <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
        <filter
          id={filterId}
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          x={-pad}
          y={-pad}
          width={box.width + pad * 2}
          height={box.height + pad * 2}
          colorInterpolationFilters="sRGB"
        >
          <feImage
            ref={mapRef}
            href={mapUrl ?? undefined}
            x="0"
            y="0"
            width={box.width}
            height={box.height}
            preserveAspectRatio="none"
            result="map"
          />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" result="neutral" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={scale * 1.12} xChannelSelector="R" yChannelSelector="G" result="warpHi" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={scale * 0.88} xChannelSelector="R" yChannelSelector="G" result="warpLo" />
          <feColorMatrix in="warpHi" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feColorMatrix in="neutral" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
          <feColorMatrix in="warpLo" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" />
        </filter>
      </svg>
    ) : null;

  if (props.as === 'button') {
    return (
      <button ref={assignRoot} {...glassRest(props)} className={className} style={surfaceStyle}>
        {lensNode}
        {children}
      </button>
    );
  }

  return (
    <div ref={assignRoot} {...glassRest(props)} className={className} style={surfaceStyle}>
      {lensNode}
      {children}
    </div>
  );
};

export { LiquidGlass };
