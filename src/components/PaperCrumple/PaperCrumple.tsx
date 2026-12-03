'use client';

import styles from './PaperCrumple.module.scss';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import * as THREE from 'three';

export type PaperCrumpleState = 'flat' | 'holding' | 'crumpled' | 'creased';
/** `stay` keeps a sheet crumpled once it passes the lock, instead of unfolding on release. */
export type PaperCrumpleRelease = 'stay' | 'restore' | 'creased';

export interface PaperCrumpleReleaseInfo {
  /** Pointer position in viewport coordinates. */
  clientX: number;
  clientY: number;
  /** Pointer velocity in px/s. Positive x is right, positive y is down. */
  velocityX: number;
  velocityY: number;
  /** 0 is flat, 1 is fully crumpled. */
  crumple: number;
  /** Center of the visible sheet, in viewport coordinates. */
  paperX: number;
  paperY: number;
  /** Live sheet pixels, so a toss can continue from the same frame. */
  sheetLeft?: number;
  sheetTop?: number;
  sheetWidth?: number;
  sheetHeight?: number;
  sheetImage?: string;
}

export interface PaperCrumpleProps {
  src: string;
  alt?: string;
  backSrc?: string;
  width?: number;
  height?: number;
  sceneHeight?: number;
  imageFit?: 'cover' | 'contain';
  releaseBehavior?: PaperCrumpleRelease;
  crumpleAmount?: number;
  crumpleDuration?: number;
  releaseDuration?: number;
  foldCount?: number;
  foldSharpness?: number;
  wrinkleDepth?: number;
  creaseStrength?: number;
  paperColor?: string;
  roughness?: number;
  paperTexture?: number;
  lightIntensity?: number;
  lightAngle?: number;
  shadow?: boolean;
  shadowOpacity?: number;
  draggable?: boolean;
  dragRotation?: number;
  dragRadius?: number;
  returnToOrigin?: boolean;
  rotation?: number;
  seed?: number;
  detail?: number;
  /** Caps device pixel ratio. Lower values keep the sheet cheaper while the page is scrolling. */
  pixelRatio?: number;
  /** Fit the sheet inside the component instead of drawing it at width × height pixels. */
  scaleToFit?: boolean;
  /** Resting pixel width. The root can be larger than this so the sheet can travel. */
  restWidth?: number;
  disabled?: boolean;
  resetKey?: number | string;
  onStateChange?: (state: PaperCrumpleState) => void;
  /** Short press. While this is set, crumple waits for a drag or a brief hold so a click can activate. */
  onActivate?: () => void;
  /**
   * Fires when a pointer lets go of a crumpled sheet.
   * Return true to take the sheet (it hides) instead of letting it settle.
   */
  onRelease?: (info: PaperCrumpleReleaseInfo) => boolean | void;
  /** Fires while the sheet is held, so a target can react before the toss. */
  onHold?: (info: PaperCrumpleReleaseInfo) => void;
  onError?: (error: Error) => void;
  className?: string;
  style?: CSSProperties;
}

type Spring = { value: number; target: number; velocity: number };
const spring = (value = 0): Spring => ({ value, target: value, velocity: 0 });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

const paperPathCache = new Map<string, ReturnType<typeof createPaperPath>>();
const PAPER_PATH_CACHE_LIMIT = 8;

function sheetPixelScale(
  viewportWidth: number,
  viewportHeight: number,
  paperWidth: number,
  paperHeight: number,
  fit: boolean,
  restWidth = 0
) {
  if (restWidth > 0) {
    const maxW = Math.max(1, viewportWidth - 24);
    const maxH = Math.max(1, viewportHeight - 24);
    return Math.min(restWidth, maxW, (maxH * paperWidth) / paperHeight);
  }
  if (!fit) {
    return (
      paperWidth *
      Math.min(1, Math.max(1, viewportWidth - 48) / paperWidth, Math.max(1, viewportHeight - 48) / paperHeight)
    );
  }
  return Math.min(Math.max(1, viewportWidth), (Math.max(1, viewportHeight) * paperWidth) / paperHeight);
}

function advance(s: Spring, dt: number, duration: number, instant: boolean) {
  if (instant || duration <= 0) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  const omega = 8 / Math.max(0.06, duration);
  const offset = s.value - s.target;
  const term = s.velocity + omega * offset;
  const decay = Math.exp(-omega * dt);
  s.value = s.target + (offset + term * dt) * decay;
  s.velocity = (s.velocity - omega * term * dt) * decay;
  if (Math.abs(s.value - s.target) < 0.0001 && Math.abs(s.velocity) < 0.001) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  return true;
}

function randomSource(seed: number) {
  let value = seed | 0;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let n = Math.imul(value ^ (value >>> 15), 1 | value);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

function createPaperPath(
  rest: Float32Array,
  triangles: number[],
  shortSide: number,
  density: number,
  sharpness: number,
  depth: number,
  seed: number
) {
  const count = rest.length / 3;
  const points = Float64Array.from(rest);
  const previous = Float64Array.from(rest);
  const before = Float64Array.from(rest);
  const edges: number[] = [];
  const hinges: number[] = [];
  const adjacency = new Map<number, { a: number; b: number; opposite: number }>();
  const random = randomSource(seed);
  const guides = Array.from({ length: density }, () => {
    const angle = random() * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle), phase: random() * Math.PI * 2, weight: random() * 0.6 + 0.4 };
  });
  for (let t = 0; t < triangles.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[t + k],
        b = triangles[t + ((k + 1) % 3)],
        opposite = triangles[t + ((k + 2) % 3)];
      const key = Math.min(a, b) * count + Math.max(a, b);
      const other = adjacency.get(key);
      if (!other) {
        adjacency.set(key, { a, b, opposite });
        const length = Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1]);
        edges.push(a * 3, b * 3, length);
      } else {
        const c = other.opposite * 3,
          d = opposite * 3;
        const length = Math.hypot(rest[c] - rest[d], rest[c + 1] - rest[d + 1]);
        const mx = (rest[c] + rest[d]) * 0.5,
          my = (rest[c + 1] + rest[d + 1]) * 0.5;
        let weakness = 0;
        for (const guide of guides) {
          const distance = Math.abs(Math.sin(((mx * guide.x + my * guide.y) / shortSide) * 4 + guide.phase));
          weakness = Math.max(weakness, Math.exp(-distance * distance * 80) * guide.weight);
        }
        hinges.push(c, d, length, 0.12 + (1 - weakness) * 0.75);
      }
    }
  }
  const spacing = Math.sqrt((shortSide * shortSide) / count);
  const thickness = shortSide * 0.008;
  const samples: Float32Array[] = [rest.slice()];
  const frameCount = 64;
  const stepsPerFrame = 3;
  const totalSteps = frameCount * stepsPerFrame;
  let initialRadius = 0;
  for (let i = 0; i < rest.length; i += 3)
    initialRadius = Math.max(initialRadius, Math.hypot(rest[i] / 0.94, rest[i + 1] / 1.02));
  initialRadius *= 1.02;

  function constrain(list: number[], stride: number, stiffness: number, reverse: boolean) {
    for (let n = 0; n < list.length; n += stride) {
      const edge = reverse ? list.length - stride - n : n;
      const a = list[edge],
        b = list[edge + 1];
      const dx = points[b] - points[a],
        dy = points[b + 1] - points[a + 1],
        dz = points[b + 2] - points[a + 2];
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (length < 0.000001) continue;
      const weight = stride === 4 ? list[edge + 3] : 1;
      const amount = (1 - list[edge + 2] / length) * 0.5 * stiffness * weight;
      points[a] += dx * amount;
      points[b] -= dx * amount;
      points[a + 1] += dy * amount;
      points[b + 1] -= dy * amount;
      points[a + 2] += dz * amount;
      points[b + 2] -= dz * amount;
    }
  }

  function separateLayers() {
    const margin = thickness * 2;
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t] * 3,
        b = triangles[t + 1] * 3,
        c = triangles[t + 2] * 3;
      const ax = points[a],
        ay = points[a + 1],
        az = points[a + 2];
      const bx = points[b] - ax,
        by = points[b + 1] - ay,
        bz = points[b + 2] - az;
      const cx = points[c] - ax,
        cy = points[c + 1] - ay,
        cz = points[c + 2] - az;
      let nx = by * cz - bz * cy,
        ny = bz * cx - bx * cz,
        nz = bx * cy - by * cx;
      const length = Math.hypot(nx, ny, nz);
      if (length < 0.0000001) continue;
      nx /= length;
      ny /= length;
      nz /= length;
      const minX = Math.min(ax, points[b], points[c]) - margin;
      const maxX = Math.max(ax, points[b], points[c]) + margin;
      const minY = Math.min(ay, points[b + 1], points[c + 1]) - margin;
      const maxY = Math.max(ay, points[b + 1], points[c + 1]) + margin;
      const minZ = Math.min(az, points[b + 2], points[c + 2]) - margin;
      const maxZ = Math.max(az, points[b + 2], points[c + 2]) + margin;
      const bb = bx * bx + by * by + bz * bz,
        cc = cx * cx + cy * cy + cz * cz;
      const bc = bx * cx + by * cy + bz * cz;
      const determinant = bb * cc - bc * bc;
      if (determinant < 0.0000000001) continue;
      for (let p = 0; p < points.length; p += 3) {
        if (p === a || p === b || p === c) continue;
        if (
          points[p] < minX ||
          points[p] > maxX ||
          points[p + 1] < minY ||
          points[p + 1] > maxY ||
          points[p + 2] < minZ ||
          points[p + 2] > maxZ
        )
          continue;
        const rx = rest[p] - (rest[a] + rest[b] + rest[c]) / 3;
        const ry = rest[p + 1] - (rest[a + 1] + rest[b + 1] + rest[c + 1]) / 3;
        if (rx * rx + ry * ry < spacing * spacing * 6) continue;
        const dx = points[p] - ax,
          dy = points[p + 1] - ay,
          dz = points[p + 2] - az;
        const distance = dx * nx + dy * ny + dz * nz;
        const previousDistance =
          (before[p] - before[a]) * nx + (before[p + 1] - before[a + 1]) * ny + (before[p + 2] - before[a + 2]) * nz;
        const side = previousDistance >= 0 ? 1 : -1;
        if (distance * side >= thickness || Math.abs(distance) > margin) continue;
        const pb = dx * bx + dy * by + dz * bz,
          pc = dx * cx + dy * cy + dz * cz;
        const u = (cc * pb - bc * pc) / determinant;
        const v = (bb * pc - bc * pb) / determinant;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const w = 1 - u - v;
        const correction = (thickness * side - distance) / (1 + w * w + u * u + v * v);
        for (let axis = 0; axis < 3; axis++) {
          const normal = axis === 0 ? nx : axis === 1 ? ny : nz;
          const movement = normal * correction;
          points[p + axis] += movement;
          points[a + axis] -= movement * w;
          points[b + axis] -= movement * u;
          points[c + axis] -= movement * v;
        }
      }
    }
  }

  for (let step = 1; step <= totalSteps; step++) {
    const progress = step / totalSteps;
    const compression = progress * progress * (3 - 2 * progress);
    const radius = initialRadius * (1 - compression) + shortSide * (0.19 - depth * 0.025) * compression;
    before.set(points);
    for (let i = 0; i < points.length; i += 3) {
      const x = rest[i] / shortSide,
        y = rest[i + 1] / shortSide;
      let buckle = 0;
      for (const guide of guides) buckle += Math.sin((x * guide.x + y * guide.y) * 5 + guide.phase) * guide.weight;
      for (let axis = 0; axis < 3; axis++) {
        const velocity = (points[i + axis] - previous[i + axis]) * 0.55;
        previous[i + axis] = points[i + axis];
        points[i + axis] += clamp(velocity, -spacing * 0.15, spacing * 0.15);
      }
      points[i + 2] += (buckle / density) * shortSide * 0.0007 * Math.sin(progress * Math.PI);
    }
    for (let pass = 0; pass < 18; pass++) {
      constrain(hinges, 4, 0.45 * (1 - sharpness * 0.4), pass % 2 === 0);
      for (let i = 0; i < points.length; i += 3) {
        const x = points[i] / 0.94,
          y = points[i + 1] / 1.02,
          z = points[i + 2] / 0.86;
        const distance = Math.hypot(x, y, z);
        if (distance > radius) {
          const push = (1 - radius / distance) * 0.55;
          points[i] -= points[i] * push;
          points[i + 1] -= points[i + 1] * push;
          points[i + 2] -= points[i + 2] * push;
        }
      }
      constrain(edges, 3, 1, pass % 2 !== 0);
      if (pass === 8 || pass === 17) separateLayers();
    }
    for (let h = 0; h < hinges.length; h += 4) {
      const a = hinges[h],
        b = hinges[h + 1];
      const length = Math.hypot(points[a] - points[b], points[a + 1] - points[b + 1], points[a + 2] - points[b + 2]);
      if (length < hinges[h + 2] * 0.86) hinges[h + 2] += (length - hinges[h + 2]) * 0.12;
    }
    if (step % stepsPerFrame === 0) samples.push(Float32Array.from(points));
  }
  const folded = Float64Array.from(points);
  for (let step = 1; step <= 80; step++) {
    const t = step / 80;
    const unfold = t * t * (3 - 2 * t);
    for (let pass = 0; pass < 12; pass++) {
      for (let i = 0; i < points.length; i++) {
        const target = folded[i] + (rest[i] - folded[i]) * unfold;
        points[i] += (target - points[i]) * (i % 3 === 2 ? 0.04 : 0.22);
      }
      constrain(hinges, 4, 0.7, pass % 2 === 0);
      constrain(edges, 3, 1, pass % 2 !== 0);
    }
  }
  const creased = Float32Array.from(points);
  return { samples, creased };
}

const PaperCrumple = ({
  src,
  alt = 'Crumplable image',
  backSrc = '',
  width = 320,
  height = 400,
  sceneHeight = 560,
  imageFit = 'cover',
  releaseBehavior = 'restore',
  crumpleAmount = 0.85,
  crumpleDuration = 0.55,
  releaseDuration = 0.4,
  foldCount = 6,
  foldSharpness = 0.6,
  wrinkleDepth = 0.65,
  creaseStrength = 0.18,
  paperColor = '#f4f0e8',
  roughness = 0.92,
  paperTexture = 0.08,
  lightIntensity = 1.8,
  lightAngle = -35,
  shadow = true,
  shadowOpacity = 0.08,
  draggable = true,
  dragRotation = 10,
  dragRadius = 180,
  returnToOrigin = true,
  rotation = 0,
  seed = 7,
  detail = 64,
  pixelRatio = 2,
  scaleToFit = false,
  restWidth = 0,
  disabled = false,
  resetKey = 0,
  onStateChange,
  onActivate,
  onRelease,
  onHold,
  onError,
  className = '',
  style
}: PaperCrumpleProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const resizeRef = useRef<(() => void) | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const options = useRef({
    releaseBehavior,
    crumpleAmount,
    crumpleDuration,
    releaseDuration,
    creaseStrength,
    draggable,
    dragRotation,
    dragRadius,
    returnToOrigin,
    disabled,
    pixelRatio,
    restWidth,
    onStateChange,
    onActivate,
    onRelease,
    onHold,
    onError
  });
  options.current = {
    releaseBehavior,
    crumpleAmount,
    crumpleDuration,
    releaseDuration,
    creaseStrength,
    draggable,
    dragRotation,
    dragRadius,
    returnToOrigin,
    disabled,
    pixelRatio,
    restWidth,
    onStateChange,
    onActivate,
    onRelease,
    onHold,
    onError
  };

  useEffect(() => {
    const root = rootRef.current,
      canvas = canvasRef.current,
      hit = hitRef.current;
    if (!root || !canvas || !hit) return;
    setStatus('loading');
    hit.disabled = true;
    hit.dataset.held = 'false';
    hit.setAttribute('aria-pressed', 'false');
    const initialRect = root.getBoundingClientRect();
    const initialWidth = Math.max(1, finite(width, 320));
    const initialHeight = Math.max(1, finite(height, 400));
    const initialScale =
      sheetPixelScale(initialRect.width, initialRect.height, initialWidth, initialHeight, scaleToFit, restWidth) /
      initialWidth;
    root.style.setProperty('--pc-image-width', `${initialWidth * initialScale}px`);
    root.style.setProperty('--pc-image-height', `${initialHeight * initialScale}px`);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'low-power'
      });
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
    } catch (error) {
      setStatus('error');
      options.current.onError?.(error instanceof Error ? error : new Error('WebGL is unavailable.'));
      return;
    }

    const paperWidth = Math.max(1, finite(width, 320));
    const paperHeight = Math.max(1, finite(height, 400));
    const aspect = paperHeight / paperWidth;
    const shortSide = Math.min(1, aspect);
    const resolution = Math.round(clamp(finite(detail, 64) / 4, 8, 24));
    const columns = Math.max(8, Math.round(resolution / Math.max(1, aspect)));
    const rows = Math.max(8, Math.round(resolution * Math.min(1, aspect)));
    const rng = randomSource(finite(seed, 7));
    const sharpness = clamp(finite(foldSharpness, 0.6), 0, 1);
    const foldTotal = Math.round(clamp(finite(foldCount, 6), 3, 16));
    const depth = clamp(finite(wrinkleDepth, 0.65), 0, 2);
    const count = (columns + 1) * (rows + 1);
    const original = new Float32Array(count * 3);
    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const indices: number[] = [];
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= columns; col++) {
        const index = row * (columns + 1) + col;
        const u = (col + (col > 0 && col < columns ? (rng() - 0.5) * 0.5 : 0)) / columns;
        const v = (row + (row > 0 && row < rows ? (rng() - 0.5) * 0.5 : 0)) / rows;
        const x = u - 0.5,
          y = (v - 0.5) * aspect;
        original[index * 3] = x;
        original[index * 3 + 1] = y;
        uvs[index * 2] = u;
        uvs[index * 2 + 1] = v;
        if (col < columns && row < rows) {
          const a = index,
            b = index + 1,
            c = index + columns + 1,
            d = c + 1;
          if (rng() > 0.5) indices.push(a, b, d, a, d, c);
          else indices.push(a, b, c, b, d, c);
        }
      }
    }
    const pathKey = JSON.stringify([paperWidth, paperHeight, resolution, foldTotal, sharpness, depth, seed]);
    const cachedPath = paperPathCache.get(pathKey);
    const paperPath =
      cachedPath ?? createPaperPath(original, indices, shortSide, foldTotal, sharpness, depth, finite(seed, 7));
    if (!cachedPath) {
      paperPathCache.set(pathKey, paperPath);
      if (paperPathCache.size > PAPER_PATH_CACHE_LIMIT) {
        const oldest = paperPathCache.keys().next().value;
        if (oldest) paperPathCache.delete(oldest);
      }
    }
    const renderPositions = new Float32Array(indices.length * 3);
    const renderNormals = new Float32Array(indices.length * 3);
    const renderUvs = new Float32Array(indices.length * 2);
    const faceNormals = new Float32Array(indices.length);
    const incidentFaces: number[][] = Array.from({ length: count }, () => []);
    for (let i = 0; i < indices.length; i++) {
      renderUvs[i * 2] = uvs[indices[i] * 2];
      renderUvs[i * 2 + 1] = uvs[indices[i] * 2 + 1];
      incidentFaces[indices[i]].push(Math.floor(i / 3) * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(renderPositions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', new THREE.BufferAttribute(renderNormals, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv', new THREE.BufferAttribute(renderUvs, 2));
    const grainData = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < grainData.length; i += 4) {
      const value = 100 + Math.floor(rng() * 155);
      grainData[i] = grainData[i + 1] = grainData[i + 2] = value;
      grainData[i + 3] = 255;
    }
    const grain = new THREE.DataTexture(grainData, 128, 128);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(5, 5 * aspect);
    grain.magFilter = THREE.LinearFilter;
    grain.minFilter = THREE.LinearFilter;
    grain.needsUpdate = true;
    const materialOptions = {
      roughness: clamp(finite(roughness, 0.92), 0, 1),
      metalness: 0,
      bumpMap: grain,
      bumpScale: clamp(finite(paperTexture, 0.08), 0, 1) * 0.32,
      alphaTest: 0.35,
      alphaToCoverage: false,
      flatShading: false
    };
    const frontMaterial = new THREE.MeshStandardMaterial({ ...materialOptions, side: THREE.FrontSide });
    const backMaterial = new THREE.MeshStandardMaterial({
      ...materialOptions,
      side: THREE.BackSide,
      color: backSrc ? '#ffffff' : paperColor
    });
    const lighting = { value: 0 };
    for (const material of [frontMaterial, backMaterial]) {
      material.onBeforeCompile = shader => {
        shader.uniforms.paperLighting = lighting;
        shader.fragmentShader = 'uniform float paperLighting;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          #ifdef USE_MAP
            if (vMapUv.x < 0.0 || vMapUv.x > 1.0 || vMapUv.y < 0.0 || vMapUv.y > 1.0) discard;
            ${material === backMaterial && !backSrc ? 'diffuseColor.rgb = diffuse;' : ''}
          #endif
        `
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          outgoingLight = mix(diffuseColor.rgb, outgoingLight, paperLighting);
          #include <opaque_fragment>
        `
        );
      };
      material.customProgramCacheKey = () => `paper-${material === backMaterial && !backSrc ? 'stock' : 'print'}`;
    }
    const depthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      alphaTest: 0.04,
      side: THREE.DoubleSide
    });
    depthMaterial.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        #ifdef USE_MAP
          if (vMapUv.x < 0.0 || vMapUv.x > 1.0 || vMapUv.y < 0.0 || vMapUv.y > 1.0) discard;
        #endif
      `
      );
    };
    const sheet = new THREE.Group();
    const front = new THREE.Mesh(geometry, frontMaterial);
    const back = new THREE.Mesh(geometry, backMaterial);
    front.castShadow = shadow;
    front.receiveShadow = shadow;
    back.receiveShadow = shadow;
    front.customDepthMaterial = depthMaterial;
    sheet.add(front, back);
    const scene = new THREE.Scene();
    scene.add(sheet);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 10000);
    const ambient = new THREE.HemisphereLight(0xffffff, 0xa4a0b0, 1.35);
    scene.add(ambient);
    const light = new THREE.DirectionalLight(0xfffaf0, Math.max(0, finite(lightIntensity, 1.8)));
    light.castShadow = shadow;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -0.0002;
    light.shadow.normalBias = 0.6;
    light.shadow.radius = 3;
    scene.add(light, light.target);
    const floorGeometry = new THREE.PlaneGeometry(1, 1);
    const floorMaterial = new THREE.ShadowMaterial({
      opacity: clamp(finite(shadowOpacity, 0.08), 0, 1),
      depthWrite: false
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.receiveShadow = true;
    floor.visible = shadow;
    scene.add(floor);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = shadow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const amount = spring(),
      memory = spring(),
      posX = spring(),
      posY = spring(),
      tiltX = spring(),
      tiltY = spring();
    const springs = [amount, memory, posX, posY, tiltX, tiltY];
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const anchor = new THREE.Vector3(),
      world = new THREE.Vector3(),
      corner = new THREE.Vector3();
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3();
    const weights = new THREE.Vector3(1, 0, 0);
    let gripIndices = [Math.floor(count / 2), 0, 0];
    let viewportWidth = 1,
      viewportHeight = 1,
      scale = paperWidth;
    let pointerX = 0,
      pointerY = 0,
      clientX = 0,
      clientY = 0,
      lastX = 0,
      lastY = 0,
      lastMove = 0;
    let speedX = 0,
      speedY = 0,
      glideX = 0,
      glideY = 0,
      flightScale = 1,
      flightFromX = 0,
      flightFromY = 0;
    let grounded = false;
    let held = false,
      keyboard = false,
      pointerId: number | null = null;
    let peak = 0,
      shapeLocked = false,
      disposed = false,
      ready = false,
      inView = true,
      contextLost = false;
    let frame = 0,
      lastTime = 0,
      state: PaperCrumpleState = 'flat';
    const textures = new Set<THREE.Texture>();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = media.matches;
    let previousAmount = -1,
      previousMemory = -1;
    const baseRotation = THREE.MathUtils.degToRad(finite(rotation, 0));

    function publish(next: PaperCrumpleState) {
      if (next === state) return;
      state = next;
      options.current.onStateChange?.(next);
    }

    function deform() {
      if (amount.value === previousAmount && memory.value === previousMemory) return;
      previousAmount = amount.value;
      previousMemory = memory.value;
      const fold = clamp(amount.value, 0, 1);
      const frame = fold * (paperPath.samples.length - 1);
      const lower = Math.floor(frame);
      const upper = Math.min(lower + 1, paperPath.samples.length - 1);
      const mix = frame - lower;
      const from = paperPath.samples[lower];
      const to = paperPath.samples[upper];
      for (let i = 0; i < positions.length; i++) {
        positions[i] = from[i] + (to[i] - from[i]) * mix;
        positions[i] += (paperPath.creased[i] - original[i]) * memory.value * (1 - fold);
      }
      for (let face = 0; face < indices.length; face += 3) {
        const a = indices[face] * 3,
          b = indices[face + 1] * 3,
          c = indices[face + 2] * 3;
        const bx = positions[b] - positions[a],
          by = positions[b + 1] - positions[a + 1],
          bz = positions[b + 2] - positions[a + 2];
        const cx = positions[c] - positions[a],
          cy = positions[c + 1] - positions[a + 1],
          cz = positions[c + 2] - positions[a + 2];
        const nx = by * cz - bz * cy,
          ny = bz * cx - bx * cz,
          nz = bx * cy - by * cx;
        const length = Math.hypot(nx, ny, nz) || 1;
        faceNormals[face] = nx / length;
        faceNormals[face + 1] = ny / length;
        faceNormals[face + 2] = nz / length;
      }
      for (let i = 0; i < indices.length; i++) {
        const source = indices[i] * 3;
        const face = Math.floor(i / 3) * 3;
        let nx = 0,
          ny = 0,
          nz = 0;
        for (const neighbor of incidentFaces[indices[i]]) {
          const dot =
            faceNormals[face] * faceNormals[neighbor] +
            faceNormals[face + 1] * faceNormals[neighbor + 1] +
            faceNormals[face + 2] * faceNormals[neighbor + 2];
          const weight = THREE.MathUtils.smoothstep(dot, 0.88 - (1 - sharpness) * 0.18, 0.98);
          nx += faceNormals[neighbor] * weight;
          ny += faceNormals[neighbor + 1] * weight;
          nz += faceNormals[neighbor + 2] * weight;
        }
        const length = Math.hypot(nx, ny, nz) || 1;
        renderPositions[i * 3] = positions[source];
        renderPositions[i * 3 + 1] = positions[source + 1];
        renderPositions[i * 3 + 2] = positions[source + 2];
        renderNormals[i * 3] = nx / length;
        renderNormals[i * 3 + 1] = ny / length;
        renderNormals[i * 3 + 2] = nz / length;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.normal.needsUpdate = true;
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      lighting.value = THREE.MathUtils.smoothstep(fold + memory.value, 0, 0.4);
    }

    function placeHitTarget() {
      const bounds = geometry.boundingBox;
      if (!bounds) return;
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (let i = 0; i < 8; i++) {
        corner.set(
          i & 1 ? bounds.max.x : bounds.min.x,
          i & 2 ? bounds.max.y : bounds.min.y,
          i & 4 ? bounds.max.z : bounds.min.z
        );
        corner.applyMatrix4(sheet.matrixWorld).project(camera);
        const x = ((corner.x + 1) * viewportWidth) / 2,
          y = ((1 - corner.y) * viewportHeight) / 2;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      hit!.style.transform = `translate3d(${minX}px, ${minY}px, 0)`;
      hit!.style.width = `${Math.max(24, maxX - minX)}px`;
      hit!.style.height = `${Math.max(24, maxY - minY)}px`;
    }

    function setPointer(x: number, y: number) {
      pointer.set((x / viewportWidth) * 2 - 1, 1 - (y / viewportHeight) * 2);
      raycaster.setFromCamera(pointer, camera);
    }

    function render(time: number) {
      frame = 0;
      if (disposed || !ready || contextLost || !inView || document.hidden) return;
      const dt = lastTime ? Math.min(0.04, (time - lastTime) / 1000) : 1 / 60;
      lastTime = time;
      const opts = options.current;
      let moving = false;
      const duration = held ? finite(opts.crumpleDuration, 0.55) : finite(opts.releaseDuration, 0.4);
      for (const s of springs)
        moving = advance(s, dt, s === amount || s === memory ? duration : 0.42, reduceMotion || keyboard) || moving;
      peak = Math.max(peak, amount.value);
      if (opts.releaseBehavior === 'stay' && peak >= 0.22) shapeLocked = true;
      deform();
      sheet.rotation.set(tiltX.value, tiltY.value, baseRotation);
      if (root!.dataset.tossed === 'true') held = false;
      if (held && !keyboard && opts.draggable) {
        glideX = glideY = 0;
        const attribute = geometry.attributes.position;
        anchor.set(0, 0, 0);
        for (let i = 0; i < 3; i++) {
          a.fromBufferAttribute(attribute, gripIndices[i]);
          anchor.addScaledVector(a, weights.getComponent(i));
        }
        anchor.multiplyScalar(scale).applyEuler(sheet.rotation);
        plane.constant = -anchor.z;
        setPointer(pointerX, pointerY);
        if (raycaster.ray.intersectPlane(plane, world)) {
          posX.value = posX.target = world.x - anchor.x;
          posY.value = posY.target = world.y - anchor.y;
          posX.velocity = posY.velocity = 0;
        }
      } else if (glideX || glideY) {
        const bounds = geometry.boundingBox;
        const spanX = bounds ? bounds.max.x - bounds.min.x : 1;
        const spanY = bounds ? bounds.max.y - bounds.min.y : aspect;
        const halfWidth =
          ((Math.abs(Math.cos(baseRotation)) * spanX + Math.abs(Math.sin(baseRotation)) * spanY) * scale) / 2;
        const halfHeight =
          ((Math.abs(Math.sin(baseRotation)) * spanX + Math.abs(Math.cos(baseRotation)) * spanY) * scale) / 2;
        const limitX = Math.min(
          Math.max(0, finite(opts.dragRadius, 180)),
          Math.max(0, viewportWidth / 2 - halfWidth - 16)
        );
        const limitY = Math.min(
          Math.max(0, finite(opts.dragRadius, 180)),
          Math.max(0, viewportHeight / 2 - halfHeight - 16)
        );
        if (!grounded) glideY -= 2600 * dt;
        glideX *= Math.exp(-1.6 * dt);
        const unclampedX = posX.value + glideX * dt;
        const unclampedY = posY.value + glideY * dt;
        const nextX = clamp(unclampedX, -limitX, limitX);
        const nextY = clamp(unclampedY, -limitY, limitY);
        if (nextX !== unclampedX) glideX = 0;
        if (nextY !== unclampedY) {
          glideY = 0;
          if (unclampedY < nextY) grounded = true;
        }
        posX.value = nextX;
        posY.value = nextY;
        const rise = Math.max(0, posY.value - flightFromY);
        flightScale = clamp(1 - rise / 820, 0.84, 1);
        if (Math.hypot(glideX, glideY) < 48) {
          glideX = glideY = 0;
          flightScale = 1;
        }
        posX.target = posX.value;
        posY.target = posY.value;
        posX.velocity = posY.velocity = 0;
        moving = true;
      }
      sheet.scale.setScalar(scale * flightScale);
      sheet.position.set(posX.value, posY.value, 0);
      sheet.updateMatrixWorld(true);
      const shadowBounds = geometry.boundingBox;
      if (shadowBounds) {
        let backZ = Infinity;
        for (let i = 0; i < 8; i++) {
          corner.set(
            i & 1 ? shadowBounds.max.x : shadowBounds.min.x,
            i & 2 ? shadowBounds.max.y : shadowBounds.min.y,
            i & 4 ? shadowBounds.max.z : shadowBounds.min.z
          );
          corner.applyMatrix4(sheet.matrixWorld);
          backZ = Math.min(backZ, corner.z);
        }
        floor.position.z = backZ - scale * shortSide * 0.08;
      }
      draw();
      placeHitTarget();
      if (moving) wake();
    }

    function wake() {
      if (!frame && !disposed && ready && inView && !document.hidden && !contextLost)
        frame = requestAnimationFrame(render);
    }

    function resize() {
      const rect = root!.getBoundingClientRect();
      viewportWidth = Math.max(1, rect.width);
      viewportHeight = Math.max(1, rect.height);
      scale = sheetPixelScale(
        viewportWidth,
        viewportHeight,
        paperWidth,
        paperHeight,
        scaleToFit,
        options.current.restWidth
      );
      sheet.scale.setScalar(scale * flightScale);
      camera.aspect = viewportWidth / viewportHeight;
      camera.position.z = viewportHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.max(1, finite(options.current.pixelRatio, 2))));
      renderer.setSize(viewportWidth, viewportHeight, false);
      const reach = Math.max(viewportWidth, viewportHeight);
      const angle = THREE.MathUtils.degToRad(finite(lightAngle, -35));
      light.position.set(Math.sin(angle) * reach, Math.cos(angle) * reach, reach * 4);
      light.shadow.camera.left = light.shadow.camera.bottom = -reach;
      light.shadow.camera.right = light.shadow.camera.top = reach;
      light.shadow.camera.near = 1;
      light.shadow.camera.far = reach * 6;
      light.shadow.camera.updateProjectionMatrix();
      floor.position.z = -scale * shortSide * 0.12;
      floor.scale.set(viewportWidth * 4, viewportHeight * 4, 1);
      root!.style.setProperty('--pc-image-width', `${scale}px`);
      root!.style.setProperty('--pc-image-height', `${scale * aspect}px`);
      root!.dataset.sized = 'true';
      if (!held) {
        const limitX = Math.max(0, (viewportWidth - scale) / 2 - 16);
        const limitY = Math.max(0, (viewportHeight - scale * aspect) / 2 - 16);
        posX.value = posX.target = clamp(posX.value, -limitX, limitX);
        posY.value = posY.target = clamp(posY.value, -limitY, limitY);
      }
      wake();
      draw();
    }

    function draw() {
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
    }

    function captureSheet(region: DOMRect | null) {
      draw();
      const gl = renderer.getContext();
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      if (!width || !height) return '';
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const copy = document.createElement('canvas');
      copy.width = width;
      copy.height = height;
      const context = copy.getContext('2d');
      if (!context) return '';
      const image = context.createImageData(width, height);
      const stride = width * 4;
      for (let y = 0; y < height; y++) {
        const source = (height - 1 - y) * stride;
        const row = pixels.subarray(source, source + stride);
        for (let x = 0; x < stride; x += 4) {
          const alpha = row[x + 3];
          if (alpha && alpha < 255) {
            const scale = 255 / alpha;
            row[x] = Math.min(255, row[x] * scale);
            row[x + 1] = Math.min(255, row[x + 1] * scale);
            row[x + 2] = Math.min(255, row[x + 2] * scale);
          }
        }
        image.data.set(row, y * stride);
      }
      context.putImageData(image, 0, 0);
      const view = canvas!.getBoundingClientRect();
      if (!region || region.width < 2 || region.height < 2 || view.width < 2 || view.height < 2) {
        return copy.toDataURL('image/png');
      }
      const ratioX = width / view.width;
      const ratioY = height / view.height;
      const x = Math.max(0, Math.min(width - 1, Math.round((region.left - view.left) * ratioX)));
      const y = Math.max(0, Math.min(height - 1, Math.round((region.top - view.top) * ratioY)));
      const cropWidth = Math.max(1, Math.min(width - x, Math.round(region.width * ratioX)));
      const cropHeight = Math.max(1, Math.min(height - y, Math.round(region.height * ratioY)));
      const crop = document.createElement('canvas');
      crop.width = cropWidth;
      crop.height = cropHeight;
      const cropContext = crop.getContext('2d');
      if (!cropContext) return copy.toDataURL('image/png');
      cropContext.drawImage(copy, x, y, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
      return crop.toDataURL('image/png');
    }

    function paperScreenRect() {
      const paper = hit!.getBoundingClientRect();
      const view = canvas!.getBoundingClientRect();
      if (paper.width < 2 || paper.height < 2) return null;
      const pad = 16;
      const left = Math.max(view.left, paper.left - pad);
      const top = Math.max(view.top, paper.top - pad);
      const right = Math.min(view.right, paper.right + pad);
      const bottom = Math.min(view.bottom, paper.bottom + pad);
      return new DOMRect(left, top, Math.max(1, right - left), Math.max(1, bottom - top));
    }

    function gestureInfo(fresh: boolean) {
      const bounds = hit!.getBoundingClientRect();
      return {
        clientX: clientX,
        clientY: clientY,
        velocityX: fresh ? clamp(speedX, -4000, 4000) : 0,
        velocityY: fresh ? clamp(speedY, -4000, 4000) : 0,
        crumple: amount.value,
        paperX: bounds.left + bounds.width / 2,
        paperY: bounds.top + bounds.height / 2
      };
    }

    function finish(instant = false) {
      if (!held) return;
      const opts = options.current;
      held = false;
      hit!.setAttribute('aria-pressed', 'false');
      hit!.dataset.held = 'false';
      const captured = pointerId;
      pointerId = null;
      if (captured !== null && hit!.hasPointerCapture(captured)) hit!.releasePointerCapture(captured);
      const freshThrow = !instant && !keyboard && performance.now() - lastMove < 140;
      if (instant || keyboard) {
        opts.onHold?.({ ...gestureInfo(false), crumple: 0 });
      } else if (opts.onRelease) {
        const sheetRect = paperScreenRect() ?? canvas!.getBoundingClientRect();
        let sheetImage = '';
        try {
          sheetImage = captureSheet(sheetRect);
        } catch {
          sheetImage = '';
        }
        const taken =
          opts.onRelease({
            ...gestureInfo(freshThrow),
            sheetLeft: sheetRect.left,
            sheetTop: sheetRect.top,
            sheetWidth: sheetRect.width,
            sheetHeight: sheetRect.height,
            sheetImage
          }) === true;
        if (taken) {
          glideX = glideY = 0;
          root!.dataset.tossed = 'true';
          hit!.disabled = true;
          publish('crumpled');
          wake();
          return;
        }
      }
      if (opts.releaseBehavior === 'stay' && Math.max(peak, amount.value) >= 0.22) shapeLocked = true;
      if (shapeLocked) {
        amount.target = Math.max(amount.value, clamp(finite(opts.crumpleAmount, 0.85), 0, 1));
        amount.velocity = 0;
      } else if (opts.releaseBehavior !== 'stay') {
        amount.target = 0;
        memory.target =
          opts.releaseBehavior === 'creased'
            ? Math.max(memory.value, peak * clamp(finite(opts.creaseStrength, 0.18), 0, 1))
            : 0;
      } else {
        amount.target = 0;
        memory.target = 0;
      }
      tiltX.target = tiltY.target = 0;
      const throwing = shapeLocked && freshThrow && !reduceMotion && Math.hypot(speedX, speedY) >= 360;
      if (throwing) {
        const cap = 4200;
        glideX = speedX * 0.62;
        glideY = -speedY * 0.62 + 980;
        flightFromX = posX.value;
        flightFromY = posY.value;
        flightScale = 1;
        grounded = false;
        const mag = Math.hypot(glideX, glideY) || 1;
        if (mag > cap) {
          glideX = (glideX / mag) * cap;
          glideY = (glideY / mag) * cap;
        }
        posX.target = posX.value;
        posY.target = posY.value;
        posX.velocity = posY.velocity = 0;
      } else if (opts.returnToOrigin && !shapeLocked) {
        glideX = glideY = 0;
        posX.target = posY.target = 0;
      } else {
        glideX = glideY = 0;
        const bounds = geometry.boundingBox;
        const spanX = shapeLocked && bounds ? bounds.max.x - bounds.min.x : 1;
        const spanY = shapeLocked && bounds ? bounds.max.y - bounds.min.y : aspect;
        const halfWidth =
          ((Math.abs(Math.cos(baseRotation)) * spanX + Math.abs(Math.sin(baseRotation)) * spanY) * scale) / 2;
        const halfHeight =
          ((Math.abs(Math.sin(baseRotation)) * spanX + Math.abs(Math.cos(baseRotation)) * spanY) * scale) / 2;
        const limitX = Math.min(
          Math.max(0, finite(opts.dragRadius, 180)),
          Math.max(0, viewportWidth / 2 - halfWidth - 16)
        );
        const limitY = Math.min(
          Math.max(0, finite(opts.dragRadius, 180)),
          Math.max(0, viewportHeight / 2 - halfHeight - 16)
        );
        const coast = !instant && !reduceMotion && !keyboard && performance.now() - lastMove < 90 ? 0.06 : 0;
        posX.target = clamp(posX.value + speedX * coast, -limitX, limitX);
        posY.target = clamp(posY.value - speedY * coast, -limitY, limitY);
      }
      if (instant || keyboard || reduceMotion) for (const s of springs) advance(s, 0, 0, true);
      keyboard = false;
      publish(shapeLocked ? 'crumpled' : memory.target > 0.001 ? 'creased' : 'flat');
      wake();
    }

    function reset() {
      const locked = shapeLocked && options.current.releaseBehavior === 'stay';
      finish(true);
      if (locked) {
        wake();
        return;
      }
      glideX = glideY = 0;
      for (const s of springs) s.target = s.value = s.velocity = 0;
      peak = 0;
      shapeLocked = false;
      publish('flat');
      wake();
    }
    resetRef.current = reset;
    resizeRef.current = resize;
    cancelRef.current = () => finish(true);

    function start() {
      held = true;
      glideX = glideY = 0;
      flightScale = 1;
      grounded = false;
      peak = amount.value;
      amount.target = clamp(finite(options.current.crumpleAmount, 0.85), 0, 1);
      hit!.setAttribute('aria-pressed', 'true');
      hit!.dataset.held = 'true';
      publish('holding');
      wake();
    }

    let engaged = false;
    let engageTimer = 0;
    let originClientX = 0;
    let originClientY = 0;

    function clearEngageTimer() {
      if (!engageTimer) return;
      window.clearTimeout(engageTimer);
      engageTimer = 0;
    }

    function engage() {
      if (engaged || held || reduceMotion) return;
      engaged = true;
      clearEngageTimer();
      start();
    }

    function releasePointer() {
      const captured = pointerId;
      pointerId = null;
      if (captured !== null && hit!.hasPointerCapture(captured)) hit!.releasePointerCapture(captured);
    }

    function pointerDown(event: PointerEvent) {
      if (!ready || options.current.disabled || held || root!.dataset.tossed === 'true') return;
      if (event.button !== 0 || !event.isPrimary) return;
      const rect = root!.getBoundingClientRect();
      clientX = event.clientX;
      clientY = event.clientY;
      pointerX = lastX = event.clientX - rect.left;
      pointerY = lastY = event.clientY - rect.top;
      setPointer(pointerX, pointerY);
      sheet.updateMatrixWorld(true);
      const intersection = raycaster.intersectObjects([front, back], false)[0];
      if (!intersection?.face) return;
      event.preventDefault();
      hit!.dataset.pointer = 'true';
      hit!.focus({ preventScroll: true });
      const { face } = intersection;
      gripIndices = [face.a, face.b, face.c];
      const attribute = geometry.attributes.position;
      a.fromBufferAttribute(attribute, face.a);
      b.fromBufferAttribute(attribute, face.b);
      c.fromBufferAttribute(attribute, face.c);
      THREE.Triangle.getBarycoord(sheet.worldToLocal(intersection.point.clone()), a, b, c, weights);
      keyboard = false;
      pointerId = event.pointerId;
      speedX = speedY = 0;
      lastMove = performance.now();
      hit!.setPointerCapture(event.pointerId);
      engaged = false;
      clearEngageTimer();
      if (options.current.onActivate) {
        if (reduceMotion) return;
        originClientX = event.clientX;
        originClientY = event.clientY;
        engageTimer = window.setTimeout(() => {
          engageTimer = 0;
          if (pointerId === event.pointerId) engage();
        }, 280);
        return;
      }
      start();
    }

    function pointerMove(event: PointerEvent) {
      if (event.pointerId === pointerId && options.current.onActivate && !engaged) {
        const dist = Math.hypot(event.clientX - originClientX, event.clientY - originClientY);
        if (dist > 8) engage();
      }
      if (!held || event.pointerId !== pointerId || !options.current.draggable) return;
      const rect = root!.getBoundingClientRect();
      const now = performance.now();
      clientX = event.clientX;
      clientY = event.clientY;
      const x = event.clientX - rect.left,
        y = event.clientY - rect.top;
      const dt = Math.max(0.008, (now - lastMove) / 1000);
      speedX = (x - lastX) / dt;
      speedY = (y - lastY) / dt;
      lastX = x;
      lastY = y;
      lastMove = now;
      pointerX = clamp(x, 12, viewportWidth - 12);
      pointerY = clamp(y, 12, viewportHeight - 12);
      const maxTilt = reduceMotion
        ? 0
        : THREE.MathUtils.degToRad(clamp(finite(options.current.dragRotation, 10), 0, 60));
      tiltX.target = clamp(speedY / 1800, -1, 1) * maxTilt;
      tiltY.target = clamp(speedX / 1800, -1, 1) * maxTilt;
      options.current.onHold?.(gestureInfo(true));
      wake();
    }

    function pointerUp(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      clearEngageTimer();
      const shouldActivate = Boolean(options.current.onActivate) && !engaged && !held;
      if (held) finish();
      else releasePointer();
      if (shouldActivate) options.current.onActivate?.();
    }
    function pointerCancel(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      clearEngageTimer();
      engaged = false;
      if (held) finish(true);
      else releasePointer();
    }
    function cancel() {
      finish(true);
    }
    function blur() {
      hit!.dataset.pointer = 'false';
      cancel();
    }
    function keyDown(event: KeyboardEvent) {
      if (options.current.disabled || !ready) return;
      hit!.dataset.pointer = 'false';
      if (event.key === 'Escape') {
        event.preventDefault();
        reset();
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        if (options.current.onActivate) {
          event.preventDefault();
          if (event.key === 'Enter' && !event.repeat) options.current.onActivate();
          return;
        }
        event.preventDefault();
        if (event.repeat || held) return;
        keyboard = true;
        start();
        advance(amount, 0, 0, true);
        peak = Math.max(peak, amount.value);
      } else if (
        held &&
        keyboard &&
        options.current.draggable &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
      ) {
        event.preventDefault();
        const step = event.shiftKey ? 30 : 12;
        const limit = Math.max(0, finite(options.current.dragRadius, 180));
        posX.target = clamp(
          posX.target + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
          -Math.min(limit, viewportWidth / 3),
          Math.min(limit, viewportWidth / 3)
        );
        posY.target = clamp(
          posY.target + (event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0),
          -Math.min(limit, viewportHeight / 3),
          Math.min(limit, viewportHeight / 3)
        );
        wake();
      }
    }
    function keyUp(event: KeyboardEvent) {
      if (options.current.onActivate && event.key === ' ') {
        event.preventDefault();
        options.current.onActivate();
        return;
      }
      if (keyboard && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        finish(true);
      }
    }
    function visibility() {
      lastTime = 0;
      if (document.hidden) cancel();
      else wake();
    }
    function motionChange() {
      reduceMotion = media.matches;
      if (reduceMotion) tiltX.target = tiltY.target = 0;
      wake();
    }
    function loseContext(event: Event) {
      event.preventDefault();
      contextLost = true;
      cancel();
      hit!.disabled = true;
      setStatus('error');
      options.current.onError?.(new Error('The WebGL context was lost.'));
    }
    function restoreContext() {
      contextLost = false;
      if (ready) {
        setStatus('ready');
        hit!.disabled = options.current.disabled;
        wake();
      }
    }

    function swallowClick(event: MouseEvent) {
      if (!options.current.onActivate) return;
      event.preventDefault();
      event.stopPropagation();
    }

    hit.addEventListener('pointerdown', pointerDown);
    hit.addEventListener('click', swallowClick);
    hit.addEventListener('pointermove', pointerMove);
    hit.addEventListener('pointerup', pointerUp);
    hit.addEventListener('pointercancel', pointerCancel);
    hit.addEventListener('lostpointercapture', pointerUp);
    hit.addEventListener('keydown', keyDown);
    hit.addEventListener('keyup', keyUp);
    hit.addEventListener('blur', blur);
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', visibility);
    media.addEventListener('change', motionChange);
    canvas.addEventListener('webglcontextlost', loseContext);
    canvas.addEventListener('webglcontextrestored', restoreContext);
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    const intersectionObserver = new IntersectionObserver(entries => {
      inView = entries[0].isIntersecting;
      lastTime = 0;
      if (!inView) cancel();
      else wake();
    });
    intersectionObserver.observe(root);
    deform();
    resize();

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    function load(url: string): Promise<THREE.Texture> {
      return new Promise((resolve, reject) => {
        loader.load(
          url,
          texture => {
            if (disposed) {
              texture.dispose();
              resolve(texture);
              return;
            }
            textures.add(texture);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            const image = texture.image as HTMLImageElement;
            const imageAspect = image.width / image.height;
            const targetAspect = paperWidth / paperHeight;
            let rx = 1,
              ry = 1;
            if (imageFit === 'cover') {
              if (imageAspect > targetAspect) rx = targetAspect / imageAspect;
              else ry = imageAspect / targetAspect;
            } else {
              if (imageAspect > targetAspect) ry = imageAspect / targetAspect;
              else rx = targetAspect / imageAspect;
            }
            texture.repeat.set(rx, ry);
            texture.offset.set((1 - rx) / 2, (1 - ry) / 2);
            resolve(texture);
          },
          undefined,
          () => reject(new Error(`Unable to load paper image: ${url}. Remote images must allow CORS.`))
        );
      });
    }
    if (src) {
      Promise.all([load(src), backSrc ? load(backSrc) : Promise.resolve(null)])
        .then(([frontTexture, backTexture]) => {
          if (disposed) return;
          if (backTexture) {
            backTexture.repeat.x *= -1;
            backTexture.offset.x = 1 - backTexture.offset.x;
          }
          frontMaterial.map = frontTexture;
          backMaterial.map = backTexture || frontTexture;
          depthMaterial.map = frontTexture;
          frontMaterial.needsUpdate = backMaterial.needsUpdate = depthMaterial.needsUpdate = true;
          ready = true;
          setStatus('ready');
          hit.disabled = options.current.disabled;
          wake();
        })
        .catch(error => {
          if (disposed) return;
          setStatus('error');
          options.current.onError?.(error);
        });
    } else {
      setStatus('error');
      options.current.onError?.(new Error('PaperCrumple requires an image src.'));
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      if (pointerId !== null && hit.hasPointerCapture(pointerId)) hit.releasePointerCapture(pointerId);
      resetRef.current = cancelRef.current = resizeRef.current = null;
      observer.disconnect();
      intersectionObserver.disconnect();
      clearEngageTimer();
      hit.removeEventListener('click', swallowClick);
      hit.removeEventListener('pointerdown', pointerDown);
      hit.removeEventListener('pointermove', pointerMove);
      hit.removeEventListener('pointerup', pointerUp);
      hit.removeEventListener('pointercancel', pointerCancel);
      hit.removeEventListener('lostpointercapture', pointerUp);
      hit.removeEventListener('keydown', keyDown);
      hit.removeEventListener('keyup', keyUp);
      hit.removeEventListener('blur', blur);
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', visibility);
      media.removeEventListener('change', motionChange);
      canvas.removeEventListener('webglcontextlost', loseContext);
      canvas.removeEventListener('webglcontextrestored', restoreContext);
      geometry.dispose();
      floorGeometry.dispose();
      frontMaterial.dispose();
      backMaterial.dispose();
      depthMaterial.dispose();
      floorMaterial.dispose();
      grain.dispose();
      textures.forEach(texture => texture.dispose());
      light.shadow.dispose();
      renderer.dispose();
    };
  }, [
    src,
    backSrc,
    width,
    height,
    imageFit,
    foldCount,
    foldSharpness,
    wrinkleDepth,
    paperColor,
    roughness,
    paperTexture,
    lightIntensity,
    lightAngle,
    shadow,
    shadowOpacity,
    scaleToFit,
    rotation,
    seed,
    detail
  ]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const next = sheetPixelScale(rect.width, rect.height, width, height, scaleToFit, restWidth);
    root.style.setProperty('--pc-image-width', `${next}px`);
    root.style.setProperty('--pc-image-height', `${(next * height) / Math.max(1, width)}px`);
    root.dataset.sized = 'true';
  }, [width, height, scaleToFit, restWidth]);
  useEffect(() => {
    resizeRef.current?.();
  }, [restWidth]);
  useEffect(() => {
    resetRef.current?.();
  }, [resetKey]);
  useEffect(() => {
    if (disabled) cancelRef.current?.();
  }, [disabled]);

  const shadowFilter = shadow
    ? `drop-shadow(0 6px 10px rgb(0 0 0 / ${clamp(finite(shadowOpacity, 0.08), 0, 1)}))`
    : undefined;
  const restingSize =
    restWidth > 0
      ? {
          ['--pc-image-width' as string]: `${restWidth}px`,
          ['--pc-image-height' as string]: `${(restWidth * height) / Math.max(1, width)}px`
        }
      : undefined;

  const label = onActivate
    ? `${alt}. Hold and drag to crumple.`
    : releaseBehavior === 'stay'
      ? `${alt}. Hold to crumple. Once crumpled, drag and release to throw it.`
      : `${alt}. Hold to crumple and drag. Keyboard: hold Space or Enter, arrow keys to move, Escape to reset.`;

  return (
    <div
      ref={rootRef}
      className={`${styles.root} ${className}`}
      style={{ height: sceneHeight, ...restingSize, ...style }}
      data-status={status}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-hidden="true"
        style={{ filter: shadowFilter }}
      />
      {status !== 'ready' && (
        <img
          className={styles.fallback}
          src={src || undefined}
          alt={alt}
          draggable={false}
          style={{
            objectFit: imageFit,
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            filter: shadowFilter
          }}
        />
      )}
      <button
        ref={hitRef}
        type="button"
        data-paper-hit=""
        className={styles.hit}
        disabled={disabled || status !== 'ready'}
        aria-label={label}
        aria-pressed="false"
      />
      <span className="sr-only" role="status">
        {status === 'loading'
          ? 'Loading interactive paper.'
          : status === 'error'
            ? 'Interactive paper unavailable. Showing the original image.'
            : ''}
      </span>
    </div>
  );
};

export default PaperCrumple;
