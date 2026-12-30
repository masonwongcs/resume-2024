'use client';

import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  useEffect,
  useRef,
  useState
} from 'react';

type GlassOwnProps = {
  tone?: 'light' | 'dark';
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Corner radius in CSS px. Omit to follow the element's own CSS border-radius (a pill by default), animated or not. */
  radius?: number;
  /** Always frosted, whatever the global clear/frosted switch says (e.g. a menu that holds text). */
  frosted?: boolean;
  /** Frosted blur radius in CSS px (default 9). Text-heavy panels want more. */
  blur?: number;
  /** Stop rendering, e.g. while something else covers the glass. Keeps the last frame. */
  paused?: boolean;
  /** Dark tone only: the minimum tint (0–1, default 0.25). Higher reads closer to black. */
  tint?: number;
};

type LiquidGlassDivProps = GlassOwnProps & {
  as?: 'div';
} & Omit<HTMLAttributes<HTMLDivElement>, keyof GlassOwnProps | 'as'>;

type LiquidGlassButtonProps = GlassOwnProps & {
  as: 'button';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof GlassOwnProps | 'as'>;

type LiquidGlassProps = LiquidGlassDivProps | LiquidGlassButtonProps;

const glassRest = <T extends GlassOwnProps & { as?: 'div' | 'button' }>(props: T) => {
  const { as, tone, children, className, style, radius, frosted, blur, paused, tint, ...rest } = props;
  return { as, tone, children, className, style, radius, frosted, blur, paused, tint, rest }.rest;
};

const VERT = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}
`;

// The pill is modelled as a slab of glass with a flat top and a rounded bezel.
// Pass 0 and 1 blur the captured backdrop (a plain separable gaussian).
// Pass 2 bends each pixel's view ray through the bezel with Snell's law, so the
// middle stays nearly undistorted and the bending is all in the rounded edge.
// The edge keeps more of the sharp backdrop than the middle does.
// Lighting is a fresnel rim plus two highlights on opposite edges.
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform sampler2D uSharp;
uniform vec2 uSize;
uniform vec2 uBufSize;
uniform vec2 uPad;
// Size of the output canvas. It can be bigger than the glass (sized in steps,
// anchored top-left), so rows are measured from its top.
uniform vec2 uCanvas;
uniform float uPass;
uniform float uSigma;
uniform int uTaps;
uniform float uFrost;
uniform float uBezel;
uniform float uRadius;
uniform float uDepth;
uniform float uDpr;
uniform float uTone;
uniform float uTint;
uniform vec2 uLight;
out vec4 outColor;

const float IOR = 1.5;
const float DISPERSION = 0.14;
const float SATURATION = 1.1;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec3 sampleAt(sampler2D tex, vec2 topDown) {
  vec2 uv = vec2(topDown.x, uBufSize.y - topDown.y) / uBufSize;
  return texture(tex, uv).rgb;
}

vec3 blur(vec2 topDown, vec2 axis) {
  float stepPx = (2.0 * uSigma) / float(uTaps);
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  for (int i = -uTaps; i <= uTaps; i++) {
    float x = float(i) * stepPx;
    float w = exp(-(x * x) / (2.0 * uSigma * uSigma));
    acc += sampleAt(uTex, topDown + axis * x) * w;
    wsum += w;
  }
  return acc / wsum;
}

void main() {
  if (uPass < 1.5) {
    vec2 topDown = vec2(gl_FragCoord.x, uBufSize.y - gl_FragCoord.y);
    outColor = vec4(blur(topDown, uPass < 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)), 1.0);
    return;
  }

  vec2 glassPx = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 c = glassPx - uSize * 0.5;
  vec2 halfSize = uSize * 0.5;
  float rad = min(min(halfSize.x, halfSize.y), uRadius);
  float d = sdRoundBox(c, halfSize, rad);
  float cover = clamp(0.5 - d, 0.0, 1.0);
  if (cover <= 0.0) {
    outColor = vec4(0.0);
    return;
  }

  // Outward direction of the silhouette, from the distance field.
  float e = 0.5;
  vec2 grad = vec2(
    sdRoundBox(c + vec2(e, 0.0), halfSize, rad) - sdRoundBox(c - vec2(e, 0.0), halfSize, rad),
    sdRoundBox(c + vec2(0.0, e), halfSize, rad) - sdRoundBox(c - vec2(0.0, e), halfSize, rad)
  );
  vec2 out2 = length(grad) > 1e-5 ? normalize(grad) : vec2(0.0, -1.0);

  // Squircle bezel: h(t) = (1 - (1 - t)^4)^(1/4), t = 0 at the rim, 1 where the top goes flat.
  float bezel = min(uBezel, rad);
  float t = clamp(-d / bezel, 0.0, 1.0);
  float s = 1.0 - t;
  float s3 = s * s * s;
  float slope = min(s3 * pow(max(1.0 - s3 * s, 1e-4), -0.75), 10.0);
  vec3 n = normalize(vec3(out2 * slope * (uDepth / bezel) * 0.65, 1.0));

  // A ray looking straight down bends at the curved top and lands on the page
  // underneath, uDepth below. On a convex bezel it is pulled toward the middle.
  vec3 r = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / IOR);
  vec2 shift = r.xy / max(-r.z, 0.25) * uDepth;
  float reach = bezel * 2.0;
  if (length(shift) > reach) shift = normalize(shift) * reach;

  vec2 at = glassPx + uPad;
  vec3 sharp = vec3(
    sampleAt(uSharp, at + shift * (1.0 + DISPERSION)).r,
    sampleAt(uSharp, at + shift).g,
    sampleAt(uSharp, at + shift * (1.0 - DISPERSION)).b
  );
  // The blur is always made at the frosted radius; frost fades between the sharp
  // page and that blur, so easing it never needs a fresh blur. Clear glass
  // doesn't read the blur at all (and the blur passes are skipped).
  vec3 soft = uFrost > 0.001 ? sampleAt(uTex, at + shift) : sharp;
  float edge = 1.0 - smoothstep(0.0, 1.0, t);
  vec3 col = mix(soft, sharp, mix(1.0, 0.15 * edge, uFrost));

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, SATURATION);
  // Vertical wash: strong white at the top, fading to a thin haze at the bottom
  // so the label stays readable over dark cards.
  float y = clamp(glassPx.y / uSize.y, 0.0, 1.0);
  float fade = pow(1.0 - y, 1.3);
  if (uTone < 0.5) {
    // Near-solid white through the top half, thinning to a light haze at the bottom.
    col = mix(col, vec3(1.0), 0.2 + 0.06 * uFrost + 0.78 * pow(1.0 - y, 0.85));
  } else {
    // The dark pill keeps a floor of tint so its white label stays readable.
    col = mix(col, vec3(0.02), uTint + (1.0 - uTint) * 0.667 * fade);
  }

  // Lighting. uLight points from the pill toward the light (it follows the pointer).
  vec2 lightDir = normalize(uLight);
  float fres = pow(1.0 - n.z, 2.0);
  float facing = dot(out2, lightDir);
  float key = pow(max(facing, 0.0), 2.0);
  float fill = pow(max(-facing, 0.0), 2.0) * 0.12;
  float light = uTone < 0.5 ? 1.0 : 0.55;
  // Faint sheen over the lit side of the bezel, plus a small glint facing the light.
  // Kept low so the ends don't glow like a halo.
  col += vec3(fres * (key + fill) * 0.3 * light);
  col += vec3(fres * pow(max(facing, 0.0), 18.0) * 0.35 * light);
  // Hairline rim: bright all round, brightest on the side facing the light.
  float line = exp(-max(-d, 0.0) / (0.6 * uDpr));
  float lit = 0.5 + 0.5 * facing;
  float rim = uTone < 0.5 ? mix(0.25, 0.8, lit * lit) : mix(0.08, 0.45, lit * lit);
  col = mix(col, vec3(1.0), line * rim);
  // Thick glass catches a second, softer reflection a few px inside the rim,
  // with a faint dark seam between the two. Both follow the light.
  float inset = -d / uDpr;
  float band = exp(-pow((inset - 6.0) / 3.0, 2.0));
  float seam = exp(-pow((inset - 2.6) / 1.2, 2.0));
  // Only on the side facing the light; a full ring reads as a fake glow.
  col = mix(col, vec3(1.0), band * pow(max(facing, 0.0), 1.5) * (uTone < 0.5 ? 0.2 : 0.1));
  col *= 1.0 - seam * (uTone < 0.5 ? 0.10 : 0.18) * (1.0 - 0.5 * lit);

  outColor = vec4(clamp(col, 0.0, 1.0) * cover, cover);
}
`;

// Shown only until the shader's first frame lands.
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

// Once the shader draws, it owns the rim; only the drop shadow stays in CSS.
const GLASS_SHADOW = {
  light: '0 6px 22px rgba(0, 0, 0, 0.10), 0 1px 3px rgba(0, 0, 0, 0.06)',
  dark: '0 6px 22px rgba(0, 0, 0, 0.30), 0 1px 3px rgba(0, 0, 0, 0.18)'
};

// Padding only has to cover the blur's reach, since refraction pulls inward.
const PAD_CSS = 24;
// Blur radius for frosted glass. Clear glass isn't blurred at all.
const FROST_SIGMA_CSS = 9;
// How fast a pill eases between clear and frosted when the toggle flips.
const FROST_EASE = 0.1;
// A live <canvas> under the pill (the drifting background) is re-captured at
// most this often when nothing else changed. It moves slowly, under a blur.
const LIVE_CANVAS_MS = 100;
// The same, under heavy frost, where changes are mostly blurred away.
const LIVE_CANVAS_FROSTED_MS = 200;
// Copying the capture into WebGL is nearly free in some browsers and takes several
// milliseconds in others (Safari), in proportion to its size. It is timed, and once
// most copies take longer than SLOW_UPLOAD_MS the glass captures at half resolution while what's
// behind it moves, and sharpens SETTLE_MS after it stops.
const SLOW_UPLOAD_MS = 1;
const UPLOAD_SAMPLES = 12;
const SETTLE_MS = 160;
const upload = { slow: false, samples: 0, over: 0 };
const timeUpload = (ms: number) => {
  if (upload.slow) return;
  if (ms > SLOW_UPLOAD_MS) upload.over += 1;
  if (++upload.samples < UPLOAD_SAMPLES) return;
  // The majority, not the average: one stall shouldn't decide it
  upload.slow = upload.over > UPLOAD_SAMPLES / 2;
  upload.samples = 0;
  upload.over = 0;
};
// Upper bound on blur taps each side; the shader uses fewer for small blurs.
const MAX_TAPS = 12;
// GPU buffers and the canvas grow and shrink in steps of this many device px,
// so a glass that changes size every frame (a bar growing into a menu) reuses
// them instead of reallocating each frame. Safari is slow to resize WebGL canvases.
const ALLOC_STEP = 128;
// Blurred rows are rounded up to this, so a growing glass re-blurs in steps.
const BLUR_ROWS_STEP = 64;
// Frames the glass must stay small before its buffers shrink back.
const SHRINK_AFTER_FRAMES = 30;
const stepUp = (n: number, step: number) => Math.ceil(n / step) * step;

/**
 * Dispatch this event on a glass element right after changing its size or shape
 * in a requestAnimationFrame callback. The glass renders immediately, so it
 * matches the element in the same frame instead of trailing it by one.
 */
const LIQUID_GLASS_SYNC = 'liquidglass:sync';
// Average frame time above which the page counts as struggling, how long that
// verdict holds (so it doesn't flip back and forth), and the gap that is ignored.
const STRAINED_FRAME_MS = 20;
const STRAINED_HOLD_MS = 4000;
const STALL_MS = 250;
// How much deeper the lens bends at full --glass-wobble.
const WOBBLE_DEPTH = 0.9;

// Shared clear/frosted switch. Pills read it every frame, so flipping it
// re-renders nothing; the toggle component subscribes to show its state.
const FROST_KEY = 'liquid-glass-frosted';
const frost = {
  on: false,
  loaded: false,
  listeners: new Set<(on: boolean) => void>()
};

const loadFrost = () => {
  if (frost.loaded || typeof window === 'undefined') return;
  frost.loaded = true;
  try {
    frost.on = window.localStorage.getItem(FROST_KEY) === '1';
  } catch {
    // Storage blocked: start clear.
  }
};

const isGlassFrosted = () => {
  loadFrost();
  return frost.on;
};

const setGlassFrosted = (on: boolean) => {
  loadFrost();
  frost.on = on;
  try {
    window.localStorage.setItem(FROST_KEY, on ? '1' : '0');
  } catch {
    // Storage blocked: the choice just won't survive a reload.
  }
  frost.listeners.forEach((listener) => listener(on));
};

const subscribeGlassFrosted = (listener: (on: boolean) => void) => {
  frost.listeners.add(listener);
  return () => {
    frost.listeners.delete(listener);
  };
};
const BEZEL_CSS = 36;
const DEPTH_CSS = 50;
// Light from the top left, in top-down page coordinates.
const LIGHT_DIR: [number, number] = [-0.55, -0.85];
// How much the pointer pulls the light away from LIGHT_DIR, and how fast it eases there.
const LIGHT_FOLLOW = 0.8;
const LIGHT_EASE = 0.12;

// One shared listener; every pill reads the last pointer position.
const pointer = { x: NaN, y: NaN, users: 0 };
const onPointerMove = (event: PointerEvent) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
};
const retainPointer = () => {
  if (pointer.users++ === 0) window.addEventListener('pointermove', onPointerMove, { passive: true });
};
const releasePointer = () => {
  if (--pointer.users === 0) window.removeEventListener('pointermove', onPointerMove);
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

const intersects = (rect: DOMRect, left: number, top: number, right: number, bottom: number) =>
  rect.right > left && rect.left < right && rect.bottom > top && rect.top < bottom;

// A cross-origin bitmap taints the capture, and the next texture upload then throws
// and stops the frame loop, freezing whatever was under the pill.
const readableImage = (img: HTMLImageElement | HTMLVideoElement) => {
  // A CORS-mode image only finishes loading if its host allowed it, so it can't taint.
  if (img.crossOrigin === 'anonymous') return true;
  try {
    return new URL(img.currentSrc || img.src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
};

// Pan tilts cards in 3D. The tilted box's bounds are larger than the card, so
// drawing into that box makes the picture inside the pill jump in size.
const flatBox = (el: HTMLElement | SVGSVGElement) => {
  const rect = el.getBoundingClientRect();
  const { scale, tilt } = chainOf(el);
  if (!tilt) return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  const w = (el instanceof HTMLElement ? el.offsetWidth : el.width.baseVal.value || rect.width) * scale;
  const h = (el instanceof HTMLElement ? el.offsetHeight : el.height.baseVal.value || rect.height) * scale;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
};

type ClipCandidate = { node: HTMLElement; radius: number };

// Every ancestor that hides overflow, rounded or not. They don't change while a
// card is mounted, so the style walk runs when the scene is rebuilt. Memoized per
// rebuild: cards share their outer ancestors, so each is inspected once.
const clipMemo = new Map<HTMLElement, ClipCandidate[]>();
const clipsFrom = (node: HTMLElement | null): ClipCandidate[] => {
  if (!node || node === document.body) return [];
  const cached = clipMemo.get(node);
  if (cached) return cached;
  const style = getComputedStyle(node);
  const clips = /hidden|clip/.test(style.overflowX) || /hidden|clip/.test(style.overflowY);
  const outer = clipsFrom(node.parentElement);
  const found = clips ? [{ node, radius: parseFloat(style.borderTopLeftRadius) || 0 }, ...outer] : outer;
  clipMemo.set(node, found);
  return found;
};
const clipCandidates = (el: HTMLElement): ClipCandidate[] => clipsFrom(el.parentElement);

// Intersects the canvas clip with each overflow box that actually cuts into the
// picture. Boxes that fully contain it (rounded corners included) are skipped.
const applyClips = (
  ctx: CanvasRenderingContext2D,
  candidates: ClipCandidate[],
  box: DOMRect,
  warp: HTMLElement | null,
  /** The picture is drawn into its on-screen bounds (see drawnBox), so its clips are too */
  squash = false
) => {
  for (const { node, radius } of candidates) {
    const turned = warp != null && warp.contains(node);
    // Overflow boxes inside a strongly turned 3D card turn with it; the picture's
    // projected corners already account for them.
    if (turned && !squash) continue;
    const outer = node.getBoundingClientRect();
    const inset = Math.min(radius, outer.width / 2, outer.height / 2);
    if (
      box.left >= outer.left + inset &&
      box.right <= outer.right - inset &&
      box.top >= outer.top + inset &&
      box.bottom <= outer.bottom - inset
    )
      continue;
    const clip = turned ? { x: outer.left, y: outer.top, w: outer.width, h: outer.height } : flatBox(node);
    const fit = node.offsetWidth > 0 ? clip.w / node.offsetWidth : 1;
    const r = Math.max(0, Math.min(radius * fit, clip.w / 2, clip.h / 2));
    ctx.beginPath();
    ctx.roundRect(clip.x, clip.y, clip.w, clip.h, r);
    ctx.clip();
  }
};

type ChainInfo = {
  opacity: number;
  brightness: number;
  /** z-index of the nearest ancestor that sets one, so stacked cards paint in order */
  z: number;
  zFound: boolean;
  /** Outermost ancestor turned far in 3D, or mirrored; flatBox can't draw those */
  warp: HTMLElement | null;
  /** Product of the 2D scales up the chain, and whether any ancestor turns in 3D (for flatBox) */
  scale: number;
  tilt: boolean;
};

const ROOT_CHAIN: ChainInfo = { opacity: 1, brightness: 1, z: 0, zFound: false, warp: null, scale: 1, tilt: false };

// Ancestor walks, memoized for one render. Cards share most of their ancestors, and
// flatBox and inspectChain read the same chain, so each element's computed style is
// read once per render instead of once per walk that passes through it. Cleared at
// the start of every render, so animated styles are always current.
const chainCache = new Map<Element, ChainInfo>();

const chainOf = (el: Element | null): ChainInfo => {
  if (!el) return ROOT_CHAIN;
  const cached = chainCache.get(el);
  if (cached) return cached;
  const parent = chainOf(el.parentElement);
  const style = getComputedStyle(el);
  let scale = parent.scale;
  let tilt = parent.tilt;
  let ownWarp = false;
  // The standalone `scale` property isn't part of `transform`
  if (style.scale && style.scale !== 'none') scale *= parseFloat(style.scale) || 1;
  const transform = style.transform;
  if (transform && transform !== 'none') {
    const m = new DOMMatrix(transform);
    if (m.is2D) {
      const next = Math.hypot(m.a, m.b);
      if (next > 0.001) scale *= next;
      if (m.a * m.d - m.b * m.c < 0) ownWarp = true;
    } else {
      tilt = true;
      // How far the X/Y axes turn out of the screen, ignoring uniform scale.
      // The hover tilt stays well under the threshold; Cover Flow's fan doesn't.
      const turnX = Math.abs(m.m11) / (Math.hypot(m.m11, m.m12, m.m13) || 1);
      const turnY = Math.abs(m.m22) / (Math.hypot(m.m21, m.m22, m.m23) || 1);
      if (turnX < 0.95 || turnY < 0.95) ownWarp = true;
    }
  }
  let info: ChainInfo;
  // The page root and body only count for the flatBox scale, as before.
  if (el === document.body || el === document.documentElement) {
    info = { ...ROOT_CHAIN, scale, tilt };
  } else {
    let opacity = parent.opacity;
    const o = parseFloat(style.opacity);
    if (Number.isFinite(o)) opacity *= o;
    let brightness = parent.brightness;
    if (style.filter && style.filter !== 'none') {
      const match = /brightness\(([\d.]+)(%?)\)/.exec(style.filter);
      if (match) brightness *= parseFloat(match[1]) / (match[2] ? 100 : 1);
    }
    // The nearest z-index wins; the outermost warped ancestor wins.
    const zOwn = style.zIndex !== 'auto';
    info = {
      opacity,
      brightness,
      z: zOwn ? Number(style.zIndex) || 0 : parent.z,
      zFound: zOwn || parent.zFound,
      warp: parent.warp ?? (ownWarp && el instanceof HTMLElement ? el : null),
      scale,
      tilt
    };
  }
  chainCache.set(el, info);
  return info;
};

const inspectChain = (el: HTMLElement): ChainInfo => chainOf(el);

// Canvas 2D can't draw with perspective, and no API returns an element's
// projected corners in every browser. Four zero-size markers pinned to the
// picture's corners can: the browser projects them like the picture itself.
type Probes = { marks: HTMLElement[]; left: number; top: number; w: number; h: number };
const probeMap = new WeakMap<HTMLElement, Probes>();

const probesFor = (img: HTMLElement): Probes | null => {
  const parent = img.parentElement;
  if (!parent) return null;
  let probes = probeMap.get(img);
  if (!probes || !probes.marks[0].isConnected) {
    if (getComputedStyle(parent).position === 'static') return null;
    const marks = [0, 1, 2, 3].map(() => {
      const mark = document.createElement('i');
      mark.setAttribute('aria-hidden', 'true');
      mark.style.cssText =
        'position:absolute;width:0;height:0;padding:0;border:0;margin:0;pointer-events:none;visibility:hidden;';
      parent.appendChild(mark);
      return mark;
    });
    probes = { marks, left: NaN, top: NaN, w: NaN, h: NaN };
    probeMap.set(img, probes);
  }
  const { offsetLeft: left, offsetTop: top, offsetWidth: w, offsetHeight: h } = img;
  if (left !== probes.left || top !== probes.top || w !== probes.w || h !== probes.h) {
    Object.assign(probes, { left, top, w, h });
    probes.marks.forEach((mark, i) => {
      mark.style.left = `${left + (i % 2) * w}px`;
      mark.style.top = `${top + (i >> 1) * h}px`;
    });
  }
  return probes;
};

// The part of the bitmap an object-fit: cover image actually shows.
const sourceRect = (img: HTMLImageElement, boxW: number, boxH: number) => {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (getComputedStyle(img).objectFit !== 'cover' || boxW <= 0 || boxH <= 0) return { sx: 0, sy: 0, sw: nw, sh: nh };
  const scale = Math.max(boxW / nw, boxH / nh);
  const sw = boxW / scale;
  const sh = boxH / scale;
  return { sx: (nw - sw) / 2, sy: (nh - sh) / 2, sw, sh };
};

const QUAD_STRIPS = 12;

// Draws the bitmap into a projected quad (tl, tr, bl, br) as thin vertical
// strips, each an affine map. Close enough to true perspective under the glass.
export const drawQuad = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  src: { sx: number; sy: number; sw: number; sh: number },
  q: Pick<DOMRect, 'left' | 'top'>[]
) => {
  const [tl, tr, bl, br] = q.map((r) => ({ x: r.left, y: r.top }));
  const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t
  });
  for (let i = 0; i < QUAD_STRIPS; i++) {
    const u0 = i / QUAD_STRIPS;
    // Overlap each strip a little so no hairline seams show between them.
    const u1 = Math.min(1, (i + 1.15) / QUAD_STRIPS);
    const top0 = lerp(tl, tr, u0);
    const top1 = lerp(tl, tr, u1);
    const bot0 = lerp(bl, br, u0);
    const bot1 = lerp(bl, br, u1);
    // Average the strip's left and right edges for its down axis.
    const down = { x: (bot0.x - top0.x + bot1.x - top1.x) / 2, y: (bot0.y - top0.y + bot1.y - top1.y) / 2 };
    ctx.save();
    ctx.transform(top1.x - top0.x, top1.y - top0.y, down.x, down.y, top0.x, top0.y);
    ctx.drawImage(img, src.sx + src.sw * u0, src.sy, src.sw * (u1 - u0), src.sh, 0, 0, 1, 1);
    ctx.restore();
  }
};

// The Hello face is DOM (light surface, greeting text, a white name pill and a
// Memoji climbing out of a portal), which canvas can't sample. It's redrawn
// from live layout: the surface, then each text run, pill and picture at the
// boxes the browser put them in. Only the greeting is drawn — the body copy is
// hidden in the grid, and the pill sits over the page header only there.
const HELLO_SURFACE = '#fff';
const HELLO_PILL = '#fff';
const HELLO_INK = '#141414';

const helloParts = (card: HTMLElement) => {
  const greeting = card.querySelector<HTMLElement>('[class*="greeting"]');
  const pill = greeting?.querySelector<HTMLElement>('[data-pill]') ?? null;
  const memoji = greeting?.querySelector<HTMLImageElement>('[class*="portalRise"] img') ?? null;
  const mask = greeting?.querySelector<HTMLElement>('[class*="portalMask"]') ?? null;
  const portal = mask?.parentElement ?? null;
  const expanded = card.className.includes('isExpanded');
  const glow = card.querySelector<HTMLCanvasElement>('canvas[data-ascii-glow]');
  return { greeting, pill, memoji, mask, portal, expanded, glow };
};

// Text runs of the greeting ("Hi, I'm" and "Mason"), with their screen boxes
const helloTextRuns = (greeting: HTMLElement) => {
  const runs: { text: string; rect: DOMRect }[] = [];
  const walker = document.createTreeWalker(greeting, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (!text) continue;
    // Hidden helpers (screen-reader text, the chevron's svg) have no glyphs
    const parent = node.parentElement;
    if (!parent || parent.closest('[aria-hidden="true"]')) continue;
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) runs.push({ text, rect });
  }
  return runs;
};

// What the Hello card contributes to a capture, as a fingerprint string; empty
// when it isn't under the pill. The Memoji rises on load and the card zooms.
const helloSignature = (viewLeft: number, viewTop: number, viewRight: number, viewBottom: number) => {
  const { card, host } = scene;
  if (!card || !host || !host.isConnected) return '';
  const r = host.getBoundingClientRect();
  if (!intersects(r, viewLeft, viewTop, viewRight, viewBottom)) return '';
  const { pill, memoji, expanded, glow } = helloParts(card);
  const p = pill?.getBoundingClientRect();
  const m = memoji?.getBoundingClientRect();
  return [
    'hello',
    q(r.left),
    q(r.top),
    q(r.width),
    q(r.height),
    expanded ? 'open' : '',
    p ? `${q(p.left)},${q(p.top)},${q(p.width)}` : '',
    m ? `${q(m.left)},${q(m.top)},${q(m.width)}` : '',
    // The ASCII glow animates — its (throttled) frame tick triggers a repaint
    glow?.dataset.tick ?? ''
  ].join(',');
};

const paintHelloCard = (
  ctx: CanvasRenderingContext2D,
  viewLeft: number,
  viewTop: number,
  viewRight: number,
  viewBottom: number
) => {
  const { card, host } = scene;
  if (!card || !host || !host.isConnected) return;
  // Cheap layout read first; the transform walk in flatBox only runs when it overlaps.
  if (!intersects(host.getBoundingClientRect(), viewLeft, viewTop, viewRight, viewBottom)) return;
  const rect = flatBox(host);
  if (rect.w < 2 || rect.h < 2) return;
  const { greeting, pill, memoji, portal, expanded, glow } = helloParts(card);
  // Open, the surface has faded away and the copy may overflow the card
  if (expanded) return;

  const radius = scene.hostRadius;
  const fit = host.offsetWidth > 0 ? rect.w / host.offsetWidth : 1;
  const r = Number.isFinite(radius) ? Math.max(0, Math.min(radius * fit, rect.w / 2, rect.h / 2)) : 16;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, r);
  ctx.clip();
  ctx.fillStyle = HELLO_SURFACE;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  // ASCII glow canvas fills the card box (AsciiGlow)
  if (glow && glow.width > 0 && glow.height > 0) {
    ctx.drawImage(glow, rect.x, rect.y, rect.w, rect.h);
  }

  if (greeting) {
    const style = getComputedStyle(greeting);
    // Layout font size × how much the canvas zoom scales the card on screen
    const fontPx = parseFloat(style.fontSize) * fit;

    if (pill) {
      const p = pill.getBoundingClientRect();
      ctx.fillStyle = HELLO_PILL;
      ctx.beginPath();
      ctx.roundRect(p.left, p.top, p.width, p.height, p.height / 2);
      ctx.fill();
    }

    // Portal hole + Memoji. Geometry mirrors OriginHeroCard.module.scss:
    // an oval (rx 0.72em, ry 0.2em) centred 0.25em above the slot's bottom;
    // the Memoji shows above the oval's centre line plus inside the oval.
    if (portal) {
      const slot = portal.getBoundingClientRect();
      const em = fontPx;
      const cx = slot.left + slot.width / 2;
      const cy = slot.bottom - 0.25 * em;
      const rx = 0.72 * em;
      const ry = 0.2 * em;

      // Bright front lip, then the dark hole
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 0.025 * em, rx + 0.01 * em, ry + 0.01 * em, 0, 0, Math.PI * 2);
      ctx.fill();
      const hole = ctx.createRadialGradient(cx, cy + ry * 0.4, 0, cx, cy + ry * 0.4, rx);
      hole.addColorStop(0, '#050506');
      hole.addColorStop(0.55, '#15141a');
      hole.addColorStop(1, '#34313d');
      ctx.fillStyle = hole;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      if (memoji && memoji.complete && memoji.naturalWidth > 0) {
        const pose = memoji.getBoundingClientRect();
        ctx.save();
        ctx.beginPath();
        ctx.rect(slot.left - em, slot.bottom - 3 * em, slot.width + 2 * em, 3 * em - 0.25 * em);
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(memoji, pose.left, pose.top, pose.width, pose.height);
        ctx.restore();
      }
    }

    ctx.fillStyle = HELLO_INK;
    ctx.font = `${style.fontWeight || 500} ${fontPx}px ${style.fontFamily || 'sans-serif'}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-0.02 * fontPx}px`;
    }
    helloTextRuns(greeting).forEach(({ text, rect: t }) => {
      ctx.fillText(text, t.left, t.top + t.height / 2);
    });
  }
  ctx.restore();
};

// The color wash is fixed with a negative z-index, but it sits after the cards
// in the document. Document order would paint it over the cards inside the pill.
// The outermost ancestor with a non-zero z-index decides. Memoized per rebuild.
const behindMemo = new Map<HTMLElement, boolean | null>();
const stackSide = (node: HTMLElement | null): boolean | null => {
  if (!node || node === document.documentElement) return null;
  const cached = behindMemo.get(node);
  if (cached !== undefined) return cached;
  const outer = stackSide(node.parentElement);
  let side = outer;
  if (side === null) {
    const z = getComputedStyle(node).zIndex;
    const n = z === 'auto' ? 0 : Number(z);
    side = n < 0 ? true : n > 0 ? false : null;
  }
  behindMemo.set(node, side);
  return side;
};
const paintsBehind = (el: HTMLElement) => stackSide(el) ?? false;

// Splits on commas that aren't inside parentheses.
const splitTop = (value: string) => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
};

type LinearSpec = {
  /** Degrees (CSS: 0 = to top, clockwise), or a corner like [1, -1] for "to right top" */
  angle: number | [number, number];
  stops: { color: string; at: number | null }[];
};

const linearCache = new Map<string, LinearSpec | null>();

// Parses one computed linear-gradient() layer. Only %-positioned (or unpositioned)
// stops are kept; anything else returns null and the layer is skipped.
const parseLinear = (layer: string): LinearSpec | null => {
  if (linearCache.has(layer)) return linearCache.get(layer)!;
  let spec: LinearSpec | null = null;
  const match = /^linear-gradient\((.*)\)$/.exec(layer);
  if (match) {
    const args = splitTop(match[1]);
    let angle: LinearSpec['angle'] = 180;
    const head = args[0];
    const deg = /^(-?[\d.]+)(deg|turn|rad)$/.exec(head);
    if (deg) {
      const n = parseFloat(deg[1]);
      angle = deg[2] === 'turn' ? n * 360 : deg[2] === 'rad' ? (n * 180) / Math.PI : n;
      args.shift();
    } else if (head.startsWith('to ')) {
      const words = head.slice(3).split(/\s+/);
      const sx = words.includes('right') ? 1 : words.includes('left') ? -1 : 0;
      const sy = words.includes('bottom') ? 1 : words.includes('top') ? -1 : 0;
      angle = sx && sy ? [sx, sy] : sx ? (sx > 0 ? 90 : 270) : sy > 0 ? 180 : 0;
      args.shift();
    }
    const stops: LinearSpec['stops'] = [];
    let ok = true;
    for (const arg of args) {
      const pos = /\s(-?[\d.]+)%$/.exec(arg);
      const color = pos ? arg.slice(0, pos.index).trim() : arg;
      if (!pos && /\d(px|em|rem)$/.test(arg)) ok = false;
      stops.push({ color, at: pos ? parseFloat(pos[1]) / 100 : null });
    }
    if (ok && stops.length >= 2) {
      if (stops[0].at == null) stops[0].at = 0;
      if (stops[stops.length - 1].at == null) stops[stops.length - 1].at = 1;
      // Unpositioned stops spread evenly between their positioned neighbours.
      for (let i = 1; i < stops.length - 1; i++) {
        if (stops[i].at != null) continue;
        let j = i;
        while (stops[j].at == null) j++;
        const from = stops[i - 1].at!;
        const to = stops[j].at!;
        for (let k = i; k < j; k++) stops[k].at = from + ((to - from) * (k - i + 1)) / (j - i + 1);
      }
      spec = { angle, stops };
    }
  }
  linearCache.set(layer, spec);
  return spec;
};

const makeLinear = (ctx: CanvasRenderingContext2D, spec: LinearSpec, x: number, y: number, w: number, h: number) => {
  let dx: number;
  let dy: number;
  if (Array.isArray(spec.angle)) {
    // Corner keywords: the line is perpendicular to the other diagonal.
    const [sx, sy] = spec.angle;
    const n = Math.hypot(w, h) || 1;
    dx = (sx * h) / n;
    dy = (sy * w) / n;
  } else {
    const rad = (spec.angle * Math.PI) / 180;
    dx = Math.sin(rad);
    dy = -Math.cos(rad);
  }
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const gradient = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  for (const stop of spec.stops) {
    try {
      gradient.addColorStop(Math.max(0, Math.min(1, stop.at ?? 0)), stop.color);
    } catch {
      return null;
    }
  }
  return gradient;
};

type BoxStyle = {
  color: string | null;
  layers: LinearSpec[];
  /** Top left, top right, bottom right, bottom left */
  radii: number[];
};

// Custom cards (music, etc.) are built from CSS backgrounds, not images.
const boxStyleOf = (el: HTMLElement): BoxStyle | null => {
  const style = getComputedStyle(el);
  const bg = style.backgroundColor;
  const color = bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg) ? bg : null;
  const image = style.backgroundImage;
  const layers =
    image && image !== 'none' && !image.includes('url(')
      ? splitTop(image)
          .map(parseLinear)
          .filter((spec): spec is LinearSpec => spec != null)
          .reverse()
      : [];
  if (!color && layers.length === 0) return null;
  const radii = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius
  ].map((value) => parseFloat(value) || 0);
  return { color, layers, radii };
};

// Live tiles that are plain HTML (the flip clock, the marquee window) mark their
// root with this, and their boxes and text are redrawn from layout.
const LIVE_DOM = '[data-glass-dom]';
// Live tiles that are an inline SVG (Lottie).
const LIVE_VECTOR = '[class*="infiniteCanvasItemLottie"]';
// How often video and Lottie under the glass count as a new picture.
const LIVE_FPS = 30;
// The same where copying the capture is slow (see upload): the tile itself still
// plays at full rate, only its picture in the glass steps.
const LIVE_FPS_SLOW = 12;

const hasOwnText = (el: HTMLElement) =>
  [...el.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.nodeValue?.trim());

// A flap turning about its hinge is flat art squashed toward it, so its on-screen
// bounds are the right box to draw into. Anything else keeps its untilted box.
const drawnBox = (el: HTMLElement, rect: DOMRect, warp: HTMLElement | null) =>
  warp ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height } : flatBox(el);

type TextLine = { text: string; left: number; middle: number };
const textLines = new WeakMap<HTMLElement, { key: string; lines: TextLine[] }>();

// Where the browser broke an element's text into lines, in the element's own
// untransformed pixels. Only measured again when the text or its size changes.
const linesOf = (el: HTMLElement, font: string): TextLine[] => {
  const text = el.textContent ?? '';
  const key = `${el.offsetWidth}|${font}|${text}`;
  const cached = textLines.get(el);
  if (cached?.key === key) return cached.lines;
  const box = el.getBoundingClientRect();
  const lines: TextLine[] = [];
  if (box.width <= 0 || box.height <= 0) return lines;
  const range = document.createRange();
  let lastTop = NaN;
  el.childNodes.forEach((child) => {
    if (child.nodeType !== Node.TEXT_NODE) return;
    for (const word of (child.nodeValue ?? '').matchAll(/\S+/g)) {
      range.setStart(child, word.index);
      range.setEnd(child, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      const line = lines[lines.length - 1];
      if (line && Math.abs(r.top - lastTop) < r.height / 2) {
        line.text += ` ${word[0]}`;
        continue;
      }
      lastTop = r.top;
      lines.push({
        text: word[0],
        left: ((r.left - box.left) / box.width) * el.offsetWidth,
        middle: ((r.top + r.height / 2 - box.top) / box.height) * el.offsetHeight
      });
    }
  });
  textLines.set(el, { key, lines });
  return lines;
};

type Box = { x: number; y: number; w: number; h: number };

const drawText = (ctx: CanvasRenderingContext2D, el: HTMLElement, box: Box) => {
  if (el.offsetWidth <= 0 || el.offsetHeight <= 0) return;
  const style = getComputedStyle(el);
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const lines = linesOf(el, font);
  ctx.translate(box.x, box.y);
  ctx.scale(box.w / el.offsetWidth, box.h / el.offsetHeight);
  ctx.font = font;
  ctx.fillStyle = style.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  for (const { text, left, middle } of lines) {
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText(text);
    ctx.fillText(text, left, middle + (up - down) / 2);
  }
};

const pathCache = new WeakMap<SVGPathElement, { d: string; path: Path2D }>();

// Redraws a Lottie's SVG from its paths. Covers what these animations use: solid
// fills and strokes, transforms and opacity, clipped to the artboard.
const drawVector = (ctx: CanvasRenderingContext2D, host: HTMLElement, box: Box) => {
  const svg = host.querySelector('svg');
  if (!svg || host.offsetWidth <= 0 || host.offsetHeight <= 0) return;
  ctx.translate(box.x, box.y);
  ctx.scale(box.w / host.offsetWidth, box.h / host.offsetHeight);
  const art = svg.viewBox.baseVal;
  if (art && art.width > 0 && art.height > 0) {
    // preserveAspectRatio="xMidYMid meet"
    const fit = Math.min(host.offsetWidth / art.width, host.offsetHeight / art.height);
    const w = art.width * fit;
    const h = art.height * fit;
    ctx.beginPath();
    ctx.rect((host.offsetWidth - w) / 2, (host.offsetHeight - h) / 2, w, h);
    ctx.clip();
  }
  const alpha = ctx.globalAlpha;
  svg.querySelectorAll('path').forEach((el) => {
    if (el.closest('defs, clipPath, mask')) return;
    let opacity = alpha;
    for (let up: Element | null = el; up && up !== svg; up = up.parentElement) {
      if ((up as SVGElement).style.display === 'none') return;
      opacity *= parseFloat(up.getAttribute('opacity') ?? '1');
    }
    const d = el.getAttribute('d');
    const matrix = el.getCTM();
    if (!d || !matrix || opacity <= 0.01) return;
    let cached = pathCache.get(el);
    if (cached?.d !== d) pathCache.set(el, (cached = { d, path: new Path2D(d) }));
    ctx.save();
    ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
    const fill = el.getAttribute('fill');
    const fillOpacity = parseFloat(el.getAttribute('fill-opacity') ?? '1');
    if (fill && fill !== 'none' && fillOpacity > 0) {
      ctx.globalAlpha = opacity * fillOpacity;
      ctx.fillStyle = fill;
      ctx.fill(cached.path, el.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero');
    }
    const stroke = el.getAttribute('stroke');
    if (stroke && stroke !== 'none') {
      ctx.globalAlpha = opacity * parseFloat(el.getAttribute('stroke-opacity') ?? '1');
      ctx.strokeStyle = stroke;
      ctx.lineWidth = parseFloat(el.getAttribute('stroke-width') ?? '1');
      ctx.lineCap = (el.getAttribute('stroke-linecap') ?? 'butt') as CanvasLineCap;
      ctx.lineJoin = (el.getAttribute('stroke-linejoin') ?? 'miter') as CanvasLineJoin;
      ctx.stroke(cached.path);
    }
    ctx.restore();
  });
};

type SceneEntry = {
  node: HTMLElement;
  /** The canvas tile it sits in, if any: one rect per tile rules out everything inside it */
  tile: HTMLElement | null;
  clips: ClipCandidate[];
  behind: boolean;
  box?: BoxStyle;
  /** Part of a live HTML tile (LIVE_DOM) */
  dom: boolean;
  /** Has text of its own to draw */
  text: boolean;
  /** Holds a Lottie SVG */
  vector: boolean;
};

// Everything the capture needs that only changes when the DOM does. Every glass
// shares it, and it is rebuilt on mutation (or once a second as a safety net)
// instead of re-walking computed styles for every image on every frame.
const scene: {
  entries: SceneEntry[];
  bg: string;
  card: HTMLElement | null;
  host: HTMLElement | null;
  hostRadius: number;
  dirty: boolean;
  builtAt: number;
  observer: MutationObserver | null;
  users: number;
} = {
  entries: [],
  bg: '#fffef0',
  card: null,
  host: null,
  hostRadius: NaN,
  dirty: true,
  builtAt: -Infinity,
  observer: null,
  users: 0
};

const SCENE_TTL_MS = 1000;
/** Panning mounts tiles in bursts, well off-screen: one rebuild covers a burst */
const SCENE_MIN_GAP_MS = 120;

type NodeStyle = { box?: BoxStyle | null; clips?: ClipCandidate[]; behind?: boolean };
/**
 * Computed-style reads per element, kept between full rebuilds. Panning mounts a few
 * tiles at a time; the ones already there haven't changed, so only new ones are read.
 */
let nodeStyles = new WeakMap<HTMLElement, NodeStyle>();
let fullBuildAt = -Infinity;

// Only tiles at rest are remembered: one that is opening or closing restyles as it goes.
const nodeStyleOf = (el: HTMLElement): NodeStyle => {
  const cached = nodeStyles.get(el);
  if (cached) return cached;
  const fresh: NodeStyle = {};
  if (el.closest<HTMLElement>('[data-focus]')?.dataset.focus === 'idle') nodeStyles.set(el, fresh);
  return fresh;
};
const cachedBoxStyle = (el: HTMLElement): BoxStyle | null => {
  const known = nodeStyleOf(el);
  if (known.box === undefined) known.box = boxStyleOf(el);
  return known.box;
};

const rebuildScene = () => {
  const now = performance.now();
  // Any tile off its resting state means styles are in motion: read everything again.
  if (now - fullBuildAt > SCENE_TTL_MS || document.querySelector('[data-focus]:not([data-focus="idle"])')) {
    nodeStyles = new WeakMap();
    fullBuildAt = now;
  }
  clipMemo.clear();
  behindMemo.clear();
  const behind: SceneEntry[] = [];
  const front: SceneEntry[] = [];
  const nodes: HTMLElement[] = [];
  document.querySelectorAll(`canvas, img, video, ${LIVE_VECTOR}`).forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    if (node instanceof HTMLCanvasElement && node.dataset.liquidGlassSurface != null) return;
    if (node instanceof HTMLImageElement && node.getAttribute('aria-hidden') === 'true') return;
    if (node.closest('[class*="originHeroCard"]')) return;
    nodes.push(node);
  });
  const boxes = new Map<HTMLElement, BoxStyle>();
  document.querySelectorAll('[class*="infiniteCanvasItemCustom"]').forEach((host) => {
    if (!(host instanceof HTMLElement) || host.querySelector('[class*="originHeroCard"]')) return;
    [host, ...host.querySelectorAll<HTMLElement>('*')].forEach((el) => {
      if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement || el instanceof SVGElement) return;
      const box = cachedBoxStyle(el);
      if (box) boxes.set(el, box);
    });
  });
  const texts = new Set<HTMLElement>();
  document.querySelectorAll<HTMLElement>(LIVE_DOM).forEach((host) => {
    [host, ...host.querySelectorAll<HTMLElement>('*')].forEach((el) => {
      const box = cachedBoxStyle(el);
      if (box) boxes.set(el, box);
      if (hasOwnText(el)) texts.add(el);
    });
  });
  nodes.push(...new Set([...boxes.keys(), ...texts]));
  // Backgrounds and pictures interleave, so paint them in document order.
  nodes.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  nodes.forEach((node) => {
    const known = nodeStyleOf(node);
    const isBehind = (known.behind ??= paintsBehind(node));
    (isBehind ? behind : front).push({
      node,
      tile: node.closest<HTMLElement>('[data-focus]'),
      clips: (known.clips ??= clipCandidates(node)),
      behind: isBehind,
      box: boxes.get(node),
      dom: node.closest(LIVE_DOM) != null,
      text: texts.has(node),
      vector: node.matches(LIVE_VECTOR)
    });
  });
  scene.entries = behind.concat(front);

  const bg = getComputedStyle(document.body).backgroundColor;
  scene.bg = bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#fffef0';

  const card = document.querySelector('[class*="originHeroCard"]');
  scene.card = card instanceof HTMLElement ? card : null;
  const clipHost = scene.card?.closest('[class*="infiniteCanvasItemInner"]');
  scene.host = clipHost instanceof HTMLElement ? clipHost : scene.card;
  scene.hostRadius = scene.host ? parseFloat(getComputedStyle(scene.host).borderTopLeftRadius) : NaN;

  // Let the memos' elements go once the scene holds what it needs.
  clipMemo.clear();
  behindMemo.clear();
  scene.dirty = false;
  scene.builtAt = performance.now();
};

const retainScene = () => {
  scene.users += 1;
  if (scene.observer) return;
  scene.observer = new MutationObserver(() => {
    scene.dirty = true;
  });
  scene.observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'aria-hidden']
  });
  scene.dirty = true;
};

const releaseScene = () => {
  scene.users = Math.max(0, scene.users - 1);
  if (scene.users > 0 || !scene.observer) return;
  scene.observer.disconnect();
  scene.observer = null;
  scene.builtAt = -Infinity;
  fullBuildAt = -Infinity;
  scene.entries = [];
  scene.card = null;
  scene.host = null;
};

const ensureScene = () => {
  const now = performance.now();
  if (now - fullBuildAt > SCENE_TTL_MS || (scene.dirty && now - scene.builtAt > SCENE_MIN_GAP_MS)) rebuildScene();
};

// Quarter-pixel rounding for fingerprints: sub-pixel jitter shouldn't force a redraw.
const q = (n: number) => Math.round(n * 4);

type VisibleItem = { entry: SceneEntry; rect: DOMRect; chain: ChainInfo; order: number; quad: DOMRect[] | null };

type Backdrop = {
  view: { left: number; top: number; width: number; height: number };
  items: VisibleItem[];
  /** Changes whenever the painted result would; equal strings mean the last capture still holds */
  signature: string;
  /** A live <canvas> is under the pill; its pixels can change without anything moving */
  live: boolean;
  /** The Hello marquee's part of the fingerprint ('' when it isn't under the glass). It scrolls constantly. */
  hello: string;
};

// Tiles move every frame while the canvas pans, but only a few are ever near the
// glass. Content can spill past its tile (hover lift, drag curve, parallax), so a
// tile counts as near within TILE_SPILL of its own size. A tile that is opening or
// closing can have content anywhere, so it is never ruled out.
const TILE_SPILL = 0.5;
const tileNear = (tile: HTMLElement, left: number, top: number, right: number, bottom: number) => {
  if (tile.dataset.focus !== 'idle') return true;
  if (tile.dataset.offscreen !== undefined) return false;
  const rect = tile.getBoundingClientRect();
  const spillX = rect.width * TILE_SPILL;
  const spillY = rect.height * TILE_SPILL;
  return intersects(rect, left - spillX, top - spillY, right + spillX, bottom + spillY);
};

// The cheap half of a capture: what overlaps the pill, in paint order, plus a
// fingerprint of everything that affects the picture. No pixels are touched.
const collectBackdrop = (
  root: HTMLElement,
  left: number,
  top: number,
  width: number,
  height: number,
  /** The part of the view the glass actually covers right now; the view itself can be bigger. */
  glass: { left: number; top: number; right: number; bottom: number }
): Backdrop => {
  const right = left + width;
  const bottom = top + height;
  ensureScene();
  // Paint order: the page's own z-index (Cover Flow stacks its covers that
  // way), document order otherwise.
  const items: VisibleItem[] = [];
  const near = new Map<HTMLElement, boolean>();
  scene.entries.forEach((entry, order) => {
    const { node, tile } = entry;
    if (tile) {
      let isNear = near.get(tile);
      if (isNear === undefined) near.set(tile, (isNear = tileNear(tile, left, top, right, bottom)));
      if (!isNear) return;
    }
    if (!node.isConnected || root.contains(node)) return;
    const rect = node.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2 || !intersects(rect, left, top, right, bottom)) return;
    if (node instanceof HTMLImageElement && !(node.complete && node.naturalWidth > 0 && readableImage(node))) return;
    if (node instanceof HTMLVideoElement && !(node.readyState >= 2 && node.videoWidth > 0 && readableImage(node))) return;
    const chain = inspectChain(node);
    if (chain.opacity <= 0.01) return;
    // A background on a strongly turned 3D face would need its projected shape; skip it.
    if (entry.box && chain.warp && !entry.dom) return;
    let quad: DOMRect[] | null = null;
    if (node instanceof HTMLImageElement && chain.warp) {
      const probes = probesFor(node);
      if (!probes) return;
      quad = probes.marks.map((mark) => mark.getBoundingClientRect());
    }
    items.push({ entry, rect, chain, order, quad });
  });
  items.sort((a, b) => Number(b.entry.behind) - Number(a.entry.behind) || a.chain.z - b.chain.z || a.order - b.order);

  const liveFps = upload.slow ? LIVE_FPS_SLOW : LIVE_FPS;
  let live = false;
  const parts: (string | number)[] = [scene.bg, q(left), q(top), q(width), q(height)];
  for (const { entry, rect, chain, order, quad } of items) {
    const { node } = entry;
    if (node instanceof HTMLCanvasElement) live = true;
    parts.push(
      order,
      q(rect.left),
      q(rect.top),
      q(rect.width),
      q(rect.height),
      Math.round(chain.opacity * 1000),
      Math.round(chain.brightness * 1000),
      chain.z
    );
    if (node instanceof HTMLImageElement) parts.push(node.currentSrc || node.src);
    if (node instanceof HTMLVideoElement) parts.push(Math.floor(node.currentTime * liveFps));
    if (entry.vector) parts.push(Math.floor((performance.now() / 1000) * liveFps));
    if (entry.text) parts.push(node.textContent ?? '');
    if (quad) for (const corner of quad) parts.push(q(corner.left), q(corner.top));
  }
  return {
    view: { left, top, width, height },
    items,
    signature: parts.join('|'),
    live,
    // The marquee only matters while it's under the glass, not just inside the view.
    hello: helloSignature(glass.left, glass.top, glass.right, glass.bottom)
  };
};

// The expensive half: repaints the backdrop into the 2D capture.
const paintBackdrop = (ctx: CanvasRenderingContext2D, backdrop: Backdrop, scaleX: number, scaleY: number) => {
  const { left, top, width, height } = backdrop.view;
  ctx.setTransform(scaleX, 0, 0, scaleY, -left * scaleX, -top * scaleY);
  ctx.clearRect(left, top, width, height);
  ctx.fillStyle = scene.bg;
  ctx.fillRect(left, top, width, height);

  const canFilter = 'filter' in ctx;
  backdrop.items.forEach(({ entry: { node, clips, box, dom, text, vector }, rect, chain, quad }) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, chain.opacity));
    if (canFilter && Math.abs(chain.brightness - 1) > 0.01) ctx.filter = `brightness(${chain.brightness})`;
    applyClips(ctx, clips, rect, chain.warp, dom);
    if (box) {
      const flat = dom ? drawnBox(node, rect, chain.warp) : flatBox(node);
      const fit = node.offsetWidth > 0 ? flat.w / node.offsetWidth : 1;
      ctx.beginPath();
      const radii = box.radii.map((radius) => Math.max(0, Math.min(radius * fit, flat.w / 2, flat.h / 2)));
      ctx.roundRect(flat.x, flat.y, flat.w, flat.h, radii);
      if (box.color) {
        ctx.fillStyle = box.color;
        ctx.fill();
      }
      for (const layer of box.layers) {
        const gradient = makeLinear(ctx, layer, flat.x, flat.y, flat.w, flat.h);
        if (!gradient) continue;
        ctx.fillStyle = gradient;
        ctx.fill();
      }
      if (text) drawText(ctx, node, flat);
    } else if (text) {
      drawText(ctx, node, drawnBox(node, rect, chain.warp));
    } else if (vector) {
      drawVector(ctx, node, flatBox(node));
    } else if (node instanceof HTMLVideoElement) {
      // object-fit: contain, the default for video
      const flat = flatBox(node);
      const fit = Math.min(flat.w / node.videoWidth, flat.h / node.videoHeight);
      const w = node.videoWidth * fit;
      const h = node.videoHeight * fit;
      ctx.drawImage(node, flat.x + (flat.w - w) / 2, flat.y + (flat.h - h) / 2, w, h);
    } else if (node instanceof HTMLCanvasElement) {
      ctx.drawImage(node, rect.left, rect.top, rect.width, rect.height);
    } else if (node instanceof HTMLImageElement && quad) {
      const probes = probeMap.get(node);
      if (probes) drawQuad(ctx, node, sourceRect(node, probes.w, probes.h), quad);
    } else if (node instanceof HTMLImageElement) {
      const flat = flatBox(node);
      const { sx, sy, sw, sh } = sourceRect(node, node.offsetWidth, node.offsetHeight);
      ctx.drawImage(node, sx, sy, sw, sh, flat.x, flat.y, flat.w, flat.h);
    }
    ctx.restore();
  });

  paintHelloCard(ctx, left, top, left + width, top + height);
};

/**
 * Pill of glass. A fragment shader blurs the page, bends it through a curved
 * bezel with Snell's law, and lights the rim. WebGL cannot read the compositor,
 * so the page under the pill is repainted into a texture the shader samples.
 */
const LiquidGlass = (props: LiquidGlassProps) => {
  const { tone = 'light', children, className, style, radius, frosted = false, blur, paused = false, tint = 0.25 } = props;
  // Read by the frame loop every frame, so changing them doesn't restart WebGL.
  const radiusRef = useRef(radius);
  const frostedRef = useRef(frosted);
  const pausedRef = useRef(paused);
  const blurRef = useRef(blur);
  const tintRef = useRef(tint);
  tintRef.current = tint;
  radiusRef.current = radius;
  frostedRef.current = frosted;
  pausedRef.current = paused;
  blurRef.current = blur;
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
    const blurA = gl.createTexture();
    const blurB = gl.createTexture();
    const fboA = gl.createFramebuffer();
    const fboB = gl.createFramebuffer();
    let capture = document.createElement('canvas');
    let captureCtx = capture.getContext('2d', { willReadFrequently: false });
    if (!backdropTex || !blurA || !blurB || !fboA || !fboB || !captureCtx) return;

    const loc = {
      tex: gl.getUniformLocation(program, 'uTex'),
      sharp: gl.getUniformLocation(program, 'uSharp'),
      size: gl.getUniformLocation(program, 'uSize'),
      buf: gl.getUniformLocation(program, 'uBufSize'),
      pad: gl.getUniformLocation(program, 'uPad'),
      canvas: gl.getUniformLocation(program, 'uCanvas'),
      pass: gl.getUniformLocation(program, 'uPass'),
      sigma: gl.getUniformLocation(program, 'uSigma'),
      taps: gl.getUniformLocation(program, 'uTaps'),
      frost: gl.getUniformLocation(program, 'uFrost'),
      bezel: gl.getUniformLocation(program, 'uBezel'),
      radius: gl.getUniformLocation(program, 'uRadius'),
      depth: gl.getUniformLocation(program, 'uDepth'),
      dpr: gl.getUniformLocation(program, 'uDpr'),
      tone: gl.getUniformLocation(program, 'uTone'),
      tint: gl.getUniformLocation(program, 'uTint'),
      light: gl.getUniformLocation(program, 'uLight')
    };

    const bindLinear = (unit: number, tex: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };

    const allocTarget = (tex: WebGLTexture, fbo: WebGLFramebuffer, w: number, h: number) => {
      bindLinear(0, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    };

    gl.disable(gl.BLEND);
    gl.useProgram(program);
    gl.uniform1i(loc.tex, 0);
    gl.uniform1i(loc.sharp, 1);
    gl.uniform1f(loc.tone, tone === 'dark' ? 1 : 0);
    gl.uniform2f(loc.light, LIGHT_DIR[0], LIGHT_DIR[1]);
    const followPointer = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lightX = LIGHT_DIR[0];
    let lightY = LIGHT_DIR[1];
    // Starts at the saved setting so a reload doesn't animate in from clear.
    const wantsFrost = () => frostedRef.current || isGlassFrosted();
    let frostAmount = wantsFrost() ? 1 : 0;

    // Allocated sizes (device px): padded buffers, and the output canvas.
    let bufW = 0;
    let bufH = 0;
    let smallFrames = 0;
    let lastEaseAt = 0;
    // What was last captured, uploaded and blurred, so unchanged frames skip the work.
    let lastContent = '';
    let lastMoveAt = 0;
    let lastSignature = '';
    let lastLiveAt = 0;
    let lastCaptureAt = 0;
    let captureVersion = 0;
    let lastBlurKey = '';
    let lastDrawKey = '';
    let raf = 0;
    let running = true;
    let drew = false;

    const render = () => {
      if (!running || gl.isContextLost()) return;
      chainCache.clear();
      const rect = root.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2 || !captureCtx) return;
      // Hidden header slides off the top; the recenter pill can sit below the fold.
      if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= window.innerHeight || rect.left >= window.innerWidth)
        return;
      if (pausedRef.current) return;
      const computed = getComputedStyle(root);
      // Undo the element's own `scale` (a squash while it moves): the glass is sized
      // by its unsquashed box and the canvas squashes along with the element.
      const [ownSx = 1, ownSy = ownSx] = (root.style.scale || '1').split(/\s+/).map(Number);
      const sx = Number.isFinite(ownSx) && ownSx > 0 ? ownSx : 1;
      const sy = Number.isFinite(ownSy) && ownSy > 0 ? ownSy : 1;
      const [originX = 0, originY = 0] = computed.transformOrigin.split(' ').map(parseFloat);
      const cssW = rect.width / sx;
      const cssH = rect.height / sy;
      const boxLeft = rect.left - originX * (1 - sx);
      const boxTop = rect.top - originY * (1 - sy);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const glassW = Math.max(1, Math.round(cssW * dpr));
      const glassH = Math.max(1, Math.round(cssH * dpr));
      const scaleX = glassW / cssW;
      const scaleY = glassH / cssH;
      // Padding must cover the blur's reach (2 sigma) past the glass edge.
      const frostSigma = blurRef.current ?? FROST_SIGMA_CSS;
      const padCss = Math.max(PAD_CSS, Math.ceil(2 * frostSigma) + 4);
      const padX = Math.round(padCss * scaleX);
      const padY = Math.round(padCss * scaleY);
      const needW = glassW + padX * 2;
      const needH = glassH + padY * 2;

      // Grow at once; shrink only after the glass has stayed small for a while,
      // so the end of a close animation doesn't reallocate mid-motion.
      const tooSmall = needW > bufW || needH > bufH || canvas.width < glassW || canvas.height < glassH;
      const tooBig = needW < bufW / 2 || needH < bufH / 2;
      smallFrames = tooBig ? smallFrames + 1 : 0;
      if (tooSmall || smallFrames > SHRINK_AFTER_FRAMES) {
        // Growing glass (a bar opening into a menu) gets headroom, so it
        // reallocates a couple of times rather than at every step.
        const maxW = window.innerWidth * dpr + padX * 2;
        const maxH = window.innerHeight * dpr + padY * 2;
        const roomW = tooSmall && bufW ? Math.min(maxW, needW * 2.2) : needW;
        const roomH = tooSmall && bufH ? Math.min(maxH, needH * 2.2) : needH;
        bufW = stepUp(Math.max(needW, roomW), ALLOC_STEP);
        bufH = stepUp(Math.max(needH, roomH), ALLOC_STEP);
        allocTarget(blurA, fboA, bufW, bufH);
        allocTarget(blurB, fboB, bufW, bufH);
        smallFrames = 0;
        lastBlurKey = '';
        lastSignature = '';
        // The canvas only needs to cover the glass itself.
        canvas.width = bufW - padX * 2;
        canvas.height = bufH - padY * 2;
        canvas.style.width = `${canvas.width / dpr}px`;
        canvas.style.height = `${canvas.height / dpr}px`;
        canvas.style.right = 'auto';
        canvas.style.bottom = 'auto';
        // A bigger-than-glass canvas must not be clipped to the element's corners;
        // the shader draws the rounded shape itself.
        canvas.style.borderRadius = '0';
        lastDrawKey = '';
      }

      // Clear glass needs a full-resolution capture for its sharp rim. Always-frosted
      // glass is mostly blur, so half resolution looks the same at a quarter of the
      // repaint and upload cost (it matters for big panels). The shader samples by
      // normalized UV, so the smaller texture needs no other change.
      // Forced-frost glass (the bar opening into the menu) goes half-res from its
      // first frame: it is moving and frosting then, and its capture area is large.
      // It stays half-res while something drives the frost (a menu closing), and
      // only goes back to full resolution once the glass is at rest.
      const frostDriven = root.style.getPropertyValue('--glass-frost') !== '';
      // Capture the whole allocated area, not just the glass: while the glass
      // grows inside it, the capture stays valid and isn't repainted every frame.
      const padCssX = padX / scaleX;
      const padCssY = padY / scaleY;
      const backdrop = collectBackdrop(root, boxLeft - padCssX, boxTop - padCssY, bufW / scaleX, bufH / scaleY, {
        left: boxLeft - padCssX,
        top: boxTop - padCssY,
        right: boxLeft + cssW + padCssX,
        bottom: boxTop + cssH + padCssY
      });
      const now = performance.now();
      const content = `${backdrop.signature}|${backdrop.hello}`;
      if (content !== lastContent) {
        lastContent = content;
        lastMoveAt = now;
      }
      const moving = upload.slow && now - lastMoveAt < SETTLE_MS;
      const captureScale = frostedRef.current || frostDriven || frostAmount > 0.5 || moving ? 0.5 : 1;
      const capW = Math.max(1, Math.round(bufW * captureScale));
      const capH = Math.max(1, Math.round(bufH * captureScale));
      // Under heavy frost, a scrolling marquee or a live canvas can't be told apart
      // from a slightly stale copy, so both refresh on a slower clock. Clear glass
      // tracks the marquee every frame.
      const frostedNow = frostAmount > 0.5;
      const liveNow = backdrop.live || (frostedNow && backdrop.hello !== '');
      const signature = `${capW}x${capH}|${bufW}x${bufH}|${padX},${padY}|${backdrop.signature}|${frostedNow ? (backdrop.hello ? 'hello' : '') : backdrop.hello}`;
      const liveEvery = frostedNow || upload.slow ? LIVE_CANVAS_FROSTED_MS : LIVE_CANVAS_MS;
      // While the glass itself is moving (wobble set by whatever animates it) or
      // held open as a frosted panel, changes behind it (a spinning vinyl, a
      // scrolling marquee) can't be seen in detail, so they refresh on the slow
      // clock too. Structural changes (new buffers, new size) still apply at once.
      const wobbleNow = parseFloat(root.style.getPropertyValue('--glass-wobble')) || 0;
      const calm = wobbleNow > 0 || frostedRef.current;
      const structural =
        lastSignature === '' || !lastSignature.startsWith(`${capW}x${capH}|${bufW}x${bufH}|${padX},${padY}|`);
      const changed = signature !== lastSignature;
      const recapture =
        structural ||
        (changed && (!calm || now - lastCaptureAt >= LIVE_CANVAS_FROSTED_MS)) ||
        (liveNow && now - lastLiveAt >= liveEvery);
      if (recapture) {
        if (capture.width !== capW || capture.height !== capH) {
          capture.width = capW;
          capture.height = capH;
        }
        paintBackdrop(captureCtx, backdrop, scaleX * captureScale, scaleY * captureScale);
        // Resizing the canvas resets GL state, including this flip.
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        // The capture is opaque, so this changes no pixels; it lets the browser copy
        // them as they are instead of dividing the alpha back out first.
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        const uploadStart = performance.now();
        bindLinear(0, backdropTex);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, capture);
          if (captureScale === 1) timeUpload(performance.now() - uploadStart);
        } catch {
          capture = document.createElement('canvas');
          captureCtx = capture.getContext('2d', { willReadFrequently: false });
          lastSignature = '';
          return;
        }
        if (!captureCtx) return;
        lastSignature = signature;
        if (liveNow) lastLiveAt = now;
        lastCaptureAt = now;
        captureVersion++;
      }

      // Eases advance once per frame, even when a sync render runs twice in one.
      const ease = now - lastEaseAt > 8;
      if (ease) lastEaseAt = now;
      // Whatever animates the element can set the frost directly (0..1) through
      // --glass-frost, to keep it in step with its own motion; otherwise it eases.
      const frostVar = root.style.getPropertyValue('--glass-frost');
      if (frostVar) frostAmount = Math.min(1, Math.max(0, parseFloat(frostVar) || 0));
      else if (ease) frostAmount += ((wantsFrost() ? 1 : 0) - frostAmount) * FROST_EASE;
      if (Math.abs(frostAmount - Math.round(frostAmount)) < 0.002) frostAmount = Math.round(frostAmount);
      // Blur only matters while there's any frost, and always at the full frosted radius.
      const needsBlur = frostAmount > 0 || wantsFrost();
      const sigmaCss = frostSigma;
      const sigmaPx = sigmaCss * dpr;
      // Enough taps to keep samples about a pixel apart, and no more.
      const taps = Math.max(3, Math.min(MAX_TAPS, Math.ceil((2 * sigmaPx) / 1.25)));

      // Ease the light toward the pointer, keeping some of the top-left bias.
      let targetX = LIGHT_DIR[0];
      let targetY = LIGHT_DIR[1];
      if (followPointer && Number.isFinite(pointer.x)) {
        const dx = pointer.x - (boxLeft + cssW / 2);
        const dy = pointer.y - (boxTop + cssH / 2);
        const len = Math.hypot(dx, dy);
        if (len > 1) {
          targetX = LIGHT_DIR[0] * (1 - LIGHT_FOLLOW) + (dx / len) * LIGHT_FOLLOW;
          targetY = LIGHT_DIR[1] * (1 - LIGHT_FOLLOW) + (dy / len) * LIGHT_FOLLOW;
        }
      }
      if (ease) {
        lightX += (targetX - lightX) * LIGHT_EASE;
        lightY += (targetY - lightY) * LIGHT_EASE;
      }
      if (Math.hypot(lightX, lightY) < 0.05) lightY -= 0.1;

      // The blur only depends on the capture and its radius; the final pass also
      // on the light and frost. Skip whatever hasn't changed since last frame.
      // Blur the glass's rows rounded up, so a growing glass re-blurs in steps.
      const blurRows = Math.min(bufH - padY * 2, stepUp(glassH, BLUR_ROWS_STEP));
      const blurKey = `${captureVersion}|${bufW}x${bufH}|${padX},${padY}|${glassW}|${blurRows}|${sigmaPx.toFixed(3)}|${taps}`;
      // Follows a CSS border-radius transition, so a pill can ease into a rounded panel.
      const cornerCss = radiusRef.current ?? (parseFloat(computed.borderTopLeftRadius) || 1e6);
      // Set by whatever is moving the glass (0..1): a fast-moving slab bends light harder.
      const wobble = Math.min(1, Math.max(0, parseFloat(root.style.getPropertyValue('--glass-wobble')) || 0));
      const drawKey = `${blurKey}|${glassW}x${glassH}|${frostAmount.toFixed(4)}|${lightX.toFixed(3)},${lightY.toFixed(3)}|${cornerCss.toFixed(2)}|${wobble.toFixed(3)}`;
      if (drawKey === lastDrawKey) return;
      const reblur = needsBlur && blurKey !== lastBlurKey;

      gl.useProgram(program);
      gl.uniform2f(loc.size, glassW, glassH);
      gl.uniform2f(loc.buf, bufW, bufH);
      gl.uniform2f(loc.pad, padX, padY);
      gl.uniform2f(loc.canvas, canvas.width, canvas.height);
      gl.uniform1f(loc.sigma, sigmaPx);
      gl.uniform1i(loc.taps, taps);
      gl.uniform1f(loc.frost, frostAmount);
      gl.uniform1f(loc.bezel, BEZEL_CSS * dpr);
      gl.uniform1f(loc.radius, cornerCss * dpr);
      gl.uniform1f(loc.depth, DEPTH_CSS * (1 + WOBBLE_DEPTH * wobble) * dpr);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform1f(loc.tint, tintRef.current);
      gl.uniform2f(loc.light, lightX, lightY);

      // The final pass only reads the blur inside the pill (refraction pulls
      // inward), so the vertical pass covers just the pill and the horizontal
      // pass adds the rows the vertical blur reaches.
      if (reblur) {
        const reach = Math.min(padY, Math.ceil(2 * sigmaPx) + 2);
        // GL rows count from the bottom; the glass sits padY below the buffer's top.
        const rowsBottom = bufH - padY - blurRows;
        gl.viewport(0, 0, bufW, bufH);
        gl.enable(gl.SCISSOR_TEST);

        gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
        gl.scissor(padX - 2, Math.max(0, rowsBottom - reach), glassW + 4, blurRows + reach * 2);
        gl.uniform1f(loc.pass, 0);
        bindLinear(0, backdropTex);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
        gl.scissor(padX - 2, Math.max(0, rowsBottom - 2), glassW + 4, blurRows + 4);
        gl.uniform1f(loc.pass, 1);
        bindLinear(0, blurA);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.disable(gl.SCISSOR_TEST);
        lastBlurKey = blurKey;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(loc.pass, 2);
      bindLinear(0, blurB);
      bindLinear(1, backdropTex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      lastDrawKey = drawKey;

      if (!drew) {
        drew = true;
        setReady(true);
      }
    };

    // When the page can't hold its frame rate, the glass refreshes every other frame
    // and leaves the time to whatever is moving. Anything that animates the glass
    // itself asks for its own renders (LIQUID_GLASS_SYNC), so those stay in step.
    let lastFrameAt = 0;
    let frameMs = 1000 / 60;
    let strainedUntil = 0;
    let skipped = false;
    const frame = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const gap = now - lastFrameAt;
      lastFrameAt = now;
      // A long gap is a background tab or a one-off stall, not a slow page.
      if (gap > 0 && gap < STALL_MS) frameMs += (gap - frameMs) * 0.1;
      if (frameMs > STRAINED_FRAME_MS) strainedUntil = now + STRAINED_HOLD_MS;
      skipped = now < strainedUntil && !skipped;
      if (!skipped) render();
    };

    retainScene();
    retainPointer();
    // Whatever animates the element can ask for a render right after it moves it,
    // so the glass never lags a frame behind (see LIQUID_GLASS_SYNC).
    root.addEventListener(LIQUID_GLASS_SYNC, render);
    raf = requestAnimationFrame(frame);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      root.removeEventListener(LIQUID_GLASS_SYNC, render);
      releaseScene();
      releasePointer();
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteTexture(backdropTex);
      gl.deleteTexture(blurA);
      gl.deleteTexture(blurB);
      gl.deleteFramebuffer(fboA);
      gl.deleteFramebuffer(fboB);
    };
  }, [bootId, tone]);

  const assignRoot = (node: HTMLElement | null) => {
    rootRef.current = node;
  };
  const surfaceStyle: CSSProperties = {
    borderRadius: radius ?? 999,
    isolation: 'isolate',
    contain: 'layout',
    background: ready ? 'transparent' : GLASS_FILL[tone],
    boxShadow: ready ? GLASS_SHADOW[tone] : GLASS_RIM[tone],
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

export { LIQUID_GLASS_SYNC, LiquidGlass, isGlassFrosted, setGlassFrosted, subscribeGlassFrosted };
