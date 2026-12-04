'use client';

import {
  useEffect,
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
// Pass 0 blurs that bent sample horizontally into a padded buffer.
// Pass 1 blurs vertically. Sigma follows the silhouette, so the rim
// frosts and the middle of the pill stays soft.
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec2 uBufSize;
uniform vec2 uPad;
uniform float uPass;
uniform float uA;
uniform float uB;
uniform float uC;
uniform float uD;
uniform float uFPower;
uniform float uDensity;
out vec4 outColor;

const float M_E = 2.718281828459045;
const int TAPS = 6;
const float SIGMA_NEAR = 4.2;
const float SIGMA_FAR = 8.5;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float curve(float x) {
  return 1.0 - uB * pow(uC * M_E, -uD * x - uA);
}

float sigmaFor(vec2 glassPx) {
  vec2 c = glassPx - uSize * 0.5;
  float rad = min(uSize.x, uSize.y) * 0.5;
  float d = sdRoundBox(c, uSize * 0.5, rad);
  if (d > 0.0) return SIGMA_FAR;
  float dist = clamp(-d / rad, 0.0, 4.0);
  float rim = 1.0 - smoothstep(0.0, 0.85, dist);
  return mix(SIGMA_NEAR, SIGMA_FAR, rim);
}

vec2 bendOf(vec2 glassPx) {
  if (glassPx.x < 0.0 || glassPx.y < 0.0 || glassPx.x > uSize.x || glassPx.y > uSize.y) return vec2(0.0);
  vec2 c = glassPx - uSize * 0.5;
  vec2 p = c / (uSize * 0.5);
  float rad = min(uSize.x, uSize.y) * 0.5;
  float d = sdRoundBox(c, uSize * 0.5, rad);
  if (d > 0.0) return vec2(0.0);
  float dist = clamp(-d / rad, 0.0, 4.0);
  vec2 sampleP = p * pow(max(curve(dist), 0.0), uFPower);
  return (p - sampleP) * uSize * 0.5 * uDensity;
}

vec3 sampleTex(vec2 topDown) {
  vec2 uv = vec2(topDown.x, uBufSize.y - topDown.y) / uBufSize;
  return texture(uTex, uv).rgb;
}

vec3 sampleBent(vec2 glassPx) {
  vec2 bend = bendOf(glassPx);
  vec2 at = glassPx + uPad;
  return vec3(
    sampleTex(at + bend * 1.035).r,
    sampleTex(at + bend).g,
    sampleTex(at + bend * 0.965).b
  );
}

void main() {
  bool horizontal = uPass < 0.5;
  vec2 glassPx = horizontal
    ? vec2(gl_FragCoord.x, uBufSize.y - gl_FragCoord.y) - uPad
    : vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  if (!horizontal) {
    vec2 c = glassPx - uSize * 0.5;
    float rad = min(uSize.x, uSize.y) * 0.5;
    if (sdRoundBox(c, uSize * 0.5, rad) > 0.0) {
      outColor = vec4(0.0);
      return;
    }
  }
  float sigma = max(sigmaFor(glassPx), 0.5);
  float stepPx = (2.0 * sigma) / float(TAPS);
  vec2 axis = horizontal ? vec2(stepPx, 0.0) : vec2(0.0, stepPx);
  vec2 origin = horizontal ? glassPx : glassPx + uPad;
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  for (int i = -TAPS; i <= TAPS; i++) {
    float x = float(i) * stepPx;
    float w = exp(-(x * x) / (2.0 * sigma * sigma));
    vec2 at = origin + axis * float(i);
    vec3 color = horizontal ? sampleBent(glassPx + vec2(float(i) * stepPx, 0.0)) : sampleTex(at);
    acc += color * w;
    wsum += w;
  }
  outColor = vec4(acc / max(wsum, 1e-4), 1.0);
}
`;

const GLASS_FILL = {
  light:
    'linear-gradient(180deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.34) 42%, rgba(255, 255, 255, 0.12) 78%, rgba(255, 255, 255, 0) 100%)',
  dark: 'linear-gradient(180deg, rgba(0, 0, 0, 0.5) 0%, rgba(0, 0, 0, 0.2) 42%, rgba(0, 0, 0, 0.06) 78%, rgba(0, 0, 0, 0) 100%)'
};

const GLASS_RIM = {
  light:
    'inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 0 0 1px rgba(255, 255, 255, 0.65), 0 8px 28px rgba(0, 0, 0, 0.08)',
  dark: 'inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 8px 28px rgba(0, 0, 0, 0.28)'
};

const PAD_CSS = 48;
const LENS_D = 1.8;
const LENS_DENSITY = 1.0;
const GLASS_BLUR = 8;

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

const intersects = (rect: DOMRect, left: number, top: number, right: number, bottom: number) =>
  rect.right > left && rect.left < right && rect.bottom > top && rect.top < bottom;

// A cross-origin bitmap taints the capture, and the next texture upload then throws
// and stops the frame loop, freezing whatever was under the pill.
const readableImage = (img: HTMLImageElement) => {
  try {
    return new URL(img.currentSrc || img.src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
};

// Pan tilts cards in 3D. The tilted box's bounds are larger than the card, so
// drawing into that box makes the picture inside the pill jump in size.
const flatBox = (el: HTMLElement) => {
  const rect = el.getBoundingClientRect();
  let scale = 1;
  let tilt = false;
  let node: HTMLElement | null = el;
  while (node) {
    const transform = getComputedStyle(node).transform;
    if (transform && transform !== 'none') {
      const matrix = new DOMMatrix(transform);
      if (!matrix.is2D) tilt = true;
      else {
        const next = Math.hypot(matrix.a, matrix.b);
        if (next > 0.001) scale *= next;
      }
    }
    node = node.parentElement;
  }
  if (!tilt) return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  const w = el.offsetWidth * scale;
  const h = el.offsetHeight * scale;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
};

// Cards clip their photos with a rounded overflow box. The bitmap itself is square,
// so the pill has to clip to that same box or the corners show through the glass.
const roundedClip = (el: HTMLElement, box: { w: number; h: number }) => {
  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    const radius = parseFloat(style.borderTopLeftRadius);
    const clips = style.overflowX === 'hidden' || style.overflowY === 'hidden';
    if (clips && radius > 1) {
      const clip = flatBox(node);
      if (clip.w < box.w * 1.6 && clip.h < box.h * 1.6) {
        const fit = node.offsetWidth > 0 ? clip.w / node.offsetWidth : 1;
        const r = Math.max(0, Math.min(radius * fit, clip.w / 2, clip.h / 2));
        return { ...clip, r };
      }
    }
    node = node.parentElement;
  }
  return null;
};

// The Hello face is an SVG marquee on a dark div. Canvas can only sample
// images, so the card is snapshotted a frame behind the live type.
const helloSnap: { image: HTMLImageElement | null; pending: boolean } = { image: null, pending: false };

const queueHelloSnap = (svg: SVGSVGElement) => {
  if (helloSnap.pending) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '1440');
  clone.setAttribute('height', '120');
  const font = getComputedStyle(svg).fontFamily || 'sans-serif';
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `text { fill: #fff; font-family: ${font}, sans-serif; font-weight: 700; }`;
  clone.insertBefore(style, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  const image = new Image();
  helloSnap.pending = true;
  image.onload = () => {
    helloSnap.image = image;
    helloSnap.pending = false;
  };
  image.onerror = () => {
    helloSnap.pending = false;
  };
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
};

const paintHelloCard = (ctx: CanvasRenderingContext2D, viewLeft: number, viewTop: number, viewRight: number, viewBottom: number) => {
  const card = document.querySelector('[class*="originHeroCard"]');
  if (!(card instanceof HTMLElement)) return;
  const clipHost = card.closest('[class*="infiniteCanvasItemInner"]');
  const host = clipHost instanceof HTMLElement ? clipHost : card;
  const rect = flatBox(host);
  if (rect.w < 2 || rect.h < 2 || !intersects(new DOMRect(rect.x, rect.y, rect.w, rect.h), viewLeft, viewTop, viewRight, viewBottom)) return;

  const radius = parseFloat(getComputedStyle(host).borderTopLeftRadius);
  const fit = host.offsetWidth > 0 ? rect.w / host.offsetWidth : 1;
  const r = Number.isFinite(radius) ? Math.max(0, Math.min(radius * fit, rect.w / 2, rect.h / 2)) : 16;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, r);
  ctx.clip();
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  const svg = card.querySelector('svg');
  if (svg instanceof SVGSVGElement) {
    queueHelloSnap(svg);
    if (helloSnap.image) {
      const svgRect = flatBox(svg);
      ctx.drawImage(helloSnap.image, svgRect.x, svgRect.y, svgRect.w, svgRect.h);
    }
  }

  const portrait = card.querySelector('[class*="portraitWrap"][data-in-focus="true"] img');
  if (portrait instanceof HTMLImageElement && portrait.complete && portrait.naturalWidth > 0) {
    const pose = portrait.getBoundingClientRect();
    ctx.drawImage(portrait, pose.left, pose.top, pose.width, pose.height);
  }
  ctx.restore();
};

// The color wash is fixed with a negative z-index, but it sits after the cards
// in the document. Document order would paint it over the cards inside the pill.
const paintsBehind = (el: HTMLElement) => {
  let behind = false;
  let node: HTMLElement | null = el;
  while (node && node !== document.documentElement) {
    const z = getComputedStyle(node).zIndex;
    if (z !== 'auto') {
      const n = Number(z);
      if (n < 0) behind = true;
      else if (n > 0) behind = false;
    }
    node = node.parentElement;
  }
  return behind;
};

const paintBackdrop = (
  ctx: CanvasRenderingContext2D,
  root: HTMLElement,
  originX: number,
  originY: number,
  cssW: number,
  cssH: number,
  scaleX: number,
  scaleY: number
) => {
  const viewLeft = originX;
  const viewTop = originY;
  const viewRight = originX + cssW;
  const viewBottom = originY + cssH;
  ctx.setTransform(scaleX, 0, 0, scaleY, -originX * scaleX, -originY * scaleY);
  ctx.clearRect(originX, originY, cssW, cssH);
  const bg = getComputedStyle(document.body).backgroundColor;
  ctx.fillStyle = bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#fffef0';
  ctx.fillRect(originX, originY, cssW, cssH);

  const nodes = [...document.querySelectorAll('canvas, img')].sort((a, b) => {
    const aBehind = a instanceof HTMLElement && paintsBehind(a) ? 0 : 1;
    const bBehind = b instanceof HTMLElement && paintsBehind(b) ? 0 : 1;
    return aBehind - bBehind;
  });
  nodes.forEach((node) => {
    if (!(node instanceof HTMLElement) || root.contains(node)) return;
    if (node instanceof HTMLCanvasElement && node.dataset.liquidGlassSurface != null) return;
    if (node instanceof HTMLImageElement && node.getAttribute('aria-hidden') === 'true') return;
    if (node.closest('[class*="originHeroCard"]')) return;
    const rect = node.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2 || !intersects(rect, viewLeft, viewTop, viewRight, viewBottom)) return;
    ctx.save();
    if (node instanceof HTMLCanvasElement) {
      const opacity = parseFloat(getComputedStyle(node).opacity);
      ctx.globalAlpha = Number.isFinite(opacity) ? opacity : 1;
      const box = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
      const clip = roundedClip(node, box);
      if (clip) {
        ctx.beginPath();
        ctx.roundRect(clip.x, clip.y, clip.w, clip.h, clip.r);
        ctx.clip();
      }
      ctx.drawImage(node, box.x, box.y, box.w, box.h);
    } else if (node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0 && readableImage(node)) {
      const box = flatBox(node);
      const clip = roundedClip(node, box);
      if (clip) {
        ctx.beginPath();
        ctx.roundRect(clip.x, clip.y, clip.w, clip.h, clip.r);
        ctx.clip();
      }
      ctx.drawImage(node, box.x, box.y, box.w, box.h);
    }
    ctx.restore();
  });

  paintHelloCard(ctx, viewLeft, viewTop, viewRight, viewBottom);
};

/**
 * Pill of glass. A fragment shader refracts the page and blurs it with a
 * gaussian whose radius grows toward the rim. WebGL cannot read the compositor,
 * so the page under the pill is repainted into a texture the shader samples.
 */
const LiquidGlass = (props: LiquidGlassProps) => {
  const { tone = 'light', children, className, style } = props;
  const rootRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const [bootId, setBootId] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return;
    if (gl.isContextLost()) {
      const resume = () => setBootId((id) => id + 1);
      canvas.addEventListener('webglcontextrestored', resume);
      gl.getExtension('WEBGL_lose_context')?.restoreContext();
      return () => canvas.removeEventListener('webglcontextrestored', resume);
    }
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    const backdropTex = gl.createTexture();
    const blurTex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    let capture = document.createElement('canvas');
    let captureCtx = capture.getContext('2d', { willReadFrequently: false });
    if (!backdropTex || !blurTex || !fbo || !captureCtx) return;

    const loc = {
      tex: gl.getUniformLocation(program, 'uTex'),
      size: gl.getUniformLocation(program, 'uSize'),
      buf: gl.getUniformLocation(program, 'uBufSize'),
      pad: gl.getUniformLocation(program, 'uPad'),
      pass: gl.getUniformLocation(program, 'uPass'),
      a: gl.getUniformLocation(program, 'uA'),
      b: gl.getUniformLocation(program, 'uB'),
      c: gl.getUniformLocation(program, 'uC'),
      d: gl.getUniformLocation(program, 'uD'),
      power: gl.getUniformLocation(program, 'uFPower'),
      density: gl.getUniformLocation(program, 'uDensity')
    };

    const bindLinear = (tex: WebGLTexture) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };

    gl.disable(gl.BLEND);
    gl.useProgram(program);
    gl.uniform1f(loc.a, 1.08);
    gl.uniform1f(loc.b, 2.332);
    gl.uniform1f(loc.c, 4.544);
    gl.uniform1f(loc.d, LENS_D);
    gl.uniform1f(loc.power, 1.15);
    gl.uniform1f(loc.density, LENS_DENSITY);
    gl.uniform1i(loc.tex, 0);

    let bufW = 0;
    let bufH = 0;
    let raf = 0;
    let running = true;
    let drew = false;

    const frame = () => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (gl.isContextLost()) return;
      const rect = root.getBoundingClientRect();
      const cssW = rect.width;
      const cssH = rect.height;
      if (cssW < 2 || cssH < 2 || !captureCtx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const glassW = Math.max(1, Math.round(cssW * dpr));
      const glassH = Math.max(1, Math.round(cssH * dpr));
      const scaleX = glassW / cssW;
      const scaleY = glassH / cssH;
      const padX = Math.round(PAD_CSS * scaleX);
      const padY = Math.round(PAD_CSS * scaleY);
      const nextBufW = glassW + padX * 2;
      const nextBufH = glassH + padY * 2;
      if (canvas.width !== glassW || canvas.height !== glassH) {
        canvas.width = glassW;
        canvas.height = glassH;
      }
      if (capture.width !== nextBufW || capture.height !== nextBufH) {
        capture.width = nextBufW;
        capture.height = nextBufH;
      }
      paintBackdrop(
        captureCtx,
        root,
        rect.left - padX / scaleX,
        rect.top - padY / scaleY,
        nextBufW / scaleX,
        nextBufH / scaleY,
        scaleX,
        scaleY
      );

      // Resizing the canvas resets GL state, including this flip.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.activeTexture(gl.TEXTURE0);
      bindLinear(backdropTex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, capture);
      } catch {
        capture = document.createElement('canvas');
        captureCtx = capture.getContext('2d', { willReadFrequently: false });
        return;
      }
      if (!captureCtx) return;

      if (bufW !== nextBufW || bufH !== nextBufH) {
        bindLinear(blurTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nextBufW, nextBufH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, blurTex, 0);
        bufW = nextBufW;
        bufH = nextBufH;
      }

      gl.useProgram(program);
      gl.uniform2f(loc.size, glassW, glassH);
      gl.uniform2f(loc.buf, nextBufW, nextBufH);
      gl.uniform2f(loc.pad, padX, padY);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, nextBufW, nextBufH);
      gl.uniform1f(loc.pass, 0);
      bindLinear(backdropTex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, glassW, glassH);
      gl.uniform1f(loc.pass, 1);
      bindLinear(blurTex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!drew) {
        drew = true;
        setReady(true);
      }
    };

    raf = requestAnimationFrame(frame);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteTexture(backdropTex);
      gl.deleteTexture(blurTex);
      gl.deleteFramebuffer(fbo);
    };
  }, [bootId, LENS_D, LENS_DENSITY, GLASS_BLUR]);

  const assignRoot = (node: HTMLElement | null) => {
    rootRef.current = node;
  };
  const surfaceStyle: CSSProperties = {
    borderRadius: 999,
    isolation: 'isolate',
    contain: 'layout',
    background: ready ? 'transparent' : GLASS_FILL[tone],
    boxShadow: GLASS_RIM[tone],
    WebkitBackdropFilter: ready ? 'none' : 'blur(4px) saturate(1.2)',
    backdropFilter: ready ? 'none' : 'blur(4px) saturate(1.2)',
    ...style
  };
  const layerStyle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    borderRadius: 'inherit',
    pointerEvents: 'none',
    zIndex: -1
  };
  const surface = (
    <>
      <canvas ref={canvasRef} aria-hidden data-liquid-glass-surface="" style={layerStyle} />
      {ready ? <span aria-hidden style={{ ...layerStyle, background: GLASS_FILL[tone] }} /> : null}
      {children}
    </>
  );

  if (props.as === 'button') {
    return (
      <button ref={assignRoot} {...glassRest(props)} className={className} style={surfaceStyle}>
        {surface}
      </button>
    );
  }

  return (
    <div ref={assignRoot} {...glassRest(props)} className={className} style={surfaceStyle}>
      {surface}
    </div>
  );
};

export { LiquidGlass };
