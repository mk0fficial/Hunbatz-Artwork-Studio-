import {
  generateDepthAnythingV2,
  processDepthLightenDarken,
  processDepthContrast,
  processDepthAutoLevels,
  processDepthInvert,
  processDepthSeed,
  processDepthNoise,
  DepthAnythingV2Options,
  DepthNoiseOptions,
} from './depthAnythingV2';
import {
  generateDepthAnythingV3,
  processDepthBlur,
  DepthAnythingV3Options,
} from './depthAnythingV3';

export type RelightLightType = 'point' | 'directional' | 'spot' | 'rim';

export type RelightEnvMapPreset =
  | 'studio_softbox'
  | 'golden_hour'
  | 'cyberpunk_neon'
  | 'obsidian_temple'
  | 'overcast_day'
  | 'none';

export type RelightViewMode = 'lit' | 'unlit' | 'depth' | 'normals' | 'lighting_only' | 'shadows';

export interface RelightLightSource {
  id: string;
  name: string;
  type?: RelightLightType; // Defaults to 'point' (or 'rim' when z < 0)
  x: number; // Normalized 0.0 to 1.0 across canvas width
  y: number; // Normalized 0.0 to 1.0 across canvas height
  z: number; // Distance (-0.6 = behind/rim light, 0.05..1.0 = front Close/Far)
  targetX?: number; // Spot light aim target X (0..1)
  targetY?: number; // Spot light aim target Y (0..1)
  coneAngle?: number; // Spot light cone angle in degrees (15..120)
  coneSoftness?: number; // Spot light penumbra softness (0..1)
  color: string; // Hex color e.g. "#3b82f6"
  power: number; // Intensity 0.0 to 2.5
  radius: number; // Falloff radius normalized 0.05 to 1.5
  diffusion: number; // Softness / light wrap 0.0 to 1.0
  specular: number; // 3D highlight shine 0.0 to 1.0
}

export interface RelightSettings {
  ambientColor: string;
  ambientPower: number; // 0.0 (pitch black) to 1.0
  originalLighting: number; // 0.0 to 1.0
  surfaceRelief: number; // 0.1 to 3.0 (3D bump height strength)
  surfaceSmoothness: number; // 1 to 10 (Normal bevel smoothing)
  autoPuff: number; // 0.0 to 1.0 (Automatic silhouette pillow inflation)
  ignoreInkLines: boolean; // Prevents black comic ink lines from becoming trenches
  respectSubjectAlpha: boolean; // Clips lighting to foreground subject
  // PBR Material Response
  roughness?: number; // 0.06 (mirror) to 1.0 (matte chalk)
  metallic?: number; // 0.0 (dielectric) to 1.0 (conductor metal)
  subsurface?: number; // 0.0 to 1.0 (skin/jade light wrap scattering)
  aoStrength?: number; // 0.0 to 1.0 (Screen-space crevice occlusion)
  rimBoost?: number; // 0.0 to 1.5 (Fresnel silhouette edge highlight)
  // Ray-Marched Cast Shadows
  shadowsEnabled?: boolean;
  shadowStrength?: number; // 0.0 to 1.0
  shadowSoftness?: number; // 0.0 to 1.0
  shadowBias?: number; // 0.01 to 0.2
  // Procedural Studio Environment Map (IBL)
  envMapPreset?: RelightEnvMapPreset;
  envIntensity?: number; // 0.0 to 1.5
  envRotation?: number; // 0 to 360 degrees
  editSubMode: 'lighting' | 'depth_sculpt';
  viewMode: RelightViewMode;
  sculptTargetDepth: number; // 0.0 (Far) to 1.0 (Close)
  sculptSmoothMode: boolean; // True = Smooth/Blur existing depth
  sculptSoftness: number; // 0.0 (Hard edge) to 1.0 (Soft airbrush gradient)
  sculptStrength: number; // 0.05 to 1.0 (Flow / Opacity)
  activeLightId: string;
  lights: RelightLightSource[];
  depthDataUrl?: string;
  depthSeed?: number;
  depthNoiseIntensity?: number;
  depthNoiseType?: 'micro_grit' | 'perlin' | 'chisel';
  depthMode?: 'v3_small_neural' | 'v3_safetensors' | 'v2_neural_fast' | 'v2_onnx_ai';
}

export interface RelightEnvPresetMeta {
  id: RelightEnvMapPreset;
  label: string;
  description: string;
  gradient: string;
  shaderId: number;
}

export const RELIGHT_ENV_PRESETS: RelightEnvPresetMeta[] = [
  {
    id: 'studio_softbox',
    label: 'Studio Softbox',
    description: 'Crisp overhead softbox with neutral cool fill',
    gradient: 'linear-gradient(135deg, #f8fafc 0%, #64748b 55%, #0f172a 100%)',
    shaderId: 1,
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    description: 'Warm amber sunset bounce & twilight zenith',
    gradient: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 48%, #312e81 100%)',
    shaderId: 2,
  },
  {
    id: 'cyberpunk_neon',
    label: 'Neon Arcade',
    description: 'Cyan & magenta split specular reflections',
    gradient: 'linear-gradient(135deg, #06b6d4 0%, #7c3aed 50%, #ec4899 100%)',
    shaderId: 3,
  },
  {
    id: 'obsidian_temple',
    label: 'Obsidian Temple',
    description: 'Mayan jade glow with carved gold torch bounce',
    gradient: 'linear-gradient(135deg, #5fd3ad 0%, #b89058 52%, #0c1210 100%)',
    shaderId: 4,
  },
  {
    id: 'overcast_day',
    label: 'Overcast Sky',
    description: 'Even diffused daylight dome for soft clay shading',
    gradient: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 55%, #475569 100%)',
    shaderId: 5,
  },
  {
    id: 'none',
    label: 'Dark Stage',
    description: 'No environment reflection (direct lights only)',
    gradient: 'linear-gradient(135deg, #1f2937 0%, #090d0c 100%)',
    shaderId: 0,
  },
];

export interface RelightPreset {
  id: string;
  name: string;
  ambientColor: string;
  ambientPower: number;
  originalLighting: number;
  roughness?: number;
  metallic?: number;
  subsurface?: number;
  aoStrength?: number;
  rimBoost?: number;
  shadowsEnabled?: boolean;
  shadowStrength?: number;
  envMapPreset?: RelightEnvMapPreset;
  envIntensity?: number;
  lights: Omit<RelightLightSource, 'id'>[];
}

export const RELIGHT_STUDIO_PRESETS: RelightPreset[] = [
  {
    id: 'cyberpunk_dual',
    name: 'Cyberpunk Dual',
    ambientColor: '#0f172a',
    ambientPower: 0.12,
    originalLighting: 0.14,
    roughness: 0.28,
    metallic: 0.22,
    subsurface: 0.12,
    aoStrength: 0.42,
    rimBoost: 0.55,
    shadowsEnabled: true,
    shadowStrength: 0.68,
    envMapPreset: 'cyberpunk_neon',
    envIntensity: 0.42,
    lights: [
      {
        name: 'Cyan Key',
        type: 'point',
        x: 0.22,
        y: 0.35,
        z: 0.26,
        color: '#00f2fe',
        power: 1.45,
        radius: 0.68,
        diffusion: 0.42,
        specular: 0.55,
      },
      {
        name: 'Magenta Rim',
        type: 'rim',
        x: 0.8,
        y: 0.4,
        z: -0.22,
        color: '#ff0844',
        power: 1.55,
        radius: 0.72,
        diffusion: 0.45,
        specular: 0.5,
      },
    ],
  },
  {
    id: 'comic_energy_orb',
    name: 'Energy Core',
    ambientColor: '#090d16',
    ambientPower: 0.08,
    originalLighting: 0.1,
    roughness: 0.32,
    metallic: 0.18,
    subsurface: 0.22,
    aoStrength: 0.45,
    rimBoost: 0.45,
    shadowsEnabled: true,
    shadowStrength: 0.72,
    envMapPreset: 'studio_softbox',
    envIntensity: 0.25,
    lights: [
      {
        name: 'Plasma Orb',
        type: 'point',
        x: 0.48,
        y: 0.48,
        z: 0.14,
        color: '#60a5fa',
        power: 1.75,
        radius: 0.52,
        diffusion: 0.35,
        specular: 0.65,
      },
      {
        name: 'Amber Backlight',
        type: 'rim',
        x: 0.75,
        y: 0.25,
        z: -0.22,
        color: '#f59e0b',
        power: 1.2,
        radius: 0.65,
        diffusion: 0.5,
        specular: 0.35,
      },
    ],
  },
  {
    id: 'golden_hour_rim',
    name: 'Golden Sun & Rim',
    ambientColor: '#2e1a12',
    ambientPower: 0.18,
    originalLighting: 0.22,
    roughness: 0.42,
    metallic: 0.06,
    subsurface: 0.32,
    aoStrength: 0.38,
    rimBoost: 0.65,
    shadowsEnabled: true,
    shadowStrength: 0.65,
    envMapPreset: 'golden_hour',
    envIntensity: 0.48,
    lights: [
      {
        name: 'Sunset Sun',
        type: 'directional',
        x: 0.85,
        y: 0.2,
        z: 0.32,
        color: '#fbbf24',
        power: 1.55,
        radius: 0.95,
        diffusion: 0.52,
        specular: 0.5,
      },
      {
        name: 'Sky Fill',
        type: 'point',
        x: 0.22,
        y: 0.62,
        z: 0.38,
        color: '#38bdf8',
        power: 0.7,
        radius: 0.75,
        diffusion: 0.7,
        specular: 0.2,
      },
    ],
  },
  {
    id: 'dramatic_noir',
    name: 'Noir Spotlight',
    ambientColor: '#020408',
    ambientPower: 0.03,
    originalLighting: 0.06,
    roughness: 0.36,
    metallic: 0.12,
    subsurface: 0.06,
    aoStrength: 0.55,
    rimBoost: 0.3,
    shadowsEnabled: true,
    shadowStrength: 0.85,
    envMapPreset: 'none',
    envIntensity: 0.08,
    lights: [
      {
        name: 'Stage Spot',
        type: 'spot',
        x: 0.3,
        y: 0.18,
        z: 0.22,
        targetX: 0.52,
        targetY: 0.54,
        coneAngle: 52,
        coneSoftness: 0.42,
        color: '#f8fafc',
        power: 1.85,
        radius: 0.82,
        diffusion: 0.22,
        specular: 0.55,
      },
    ],
  },
  {
    id: 'emerald_temple',
    name: 'Mayan Jade',
    ambientColor: '#071712',
    ambientPower: 0.12,
    originalLighting: 0.15,
    roughness: 0.34,
    metallic: 0.25,
    subsurface: 0.28,
    aoStrength: 0.44,
    rimBoost: 0.5,
    shadowsEnabled: true,
    shadowStrength: 0.68,
    envMapPreset: 'obsidian_temple',
    envIntensity: 0.44,
    lights: [
      {
        name: 'Jade Relic',
        type: 'point',
        x: 0.3,
        y: 0.35,
        z: 0.22,
        color: '#5fd3ad',
        power: 1.5,
        radius: 0.65,
        diffusion: 0.4,
        specular: 0.55,
      },
      {
        name: 'Gold Torch',
        type: 'point',
        x: 0.72,
        y: 0.65,
        z: 0.28,
        color: '#e6c699',
        power: 1.2,
        radius: 0.68,
        diffusion: 0.5,
        specular: 0.38,
      },
    ],
  },
  {
    id: 'campfire_under',
    name: 'Campfire Glow',
    ambientColor: '#0c0a1d',
    ambientPower: 0.1,
    originalLighting: 0.12,
    roughness: 0.48,
    metallic: 0.05,
    subsurface: 0.35,
    aoStrength: 0.48,
    rimBoost: 0.4,
    shadowsEnabled: true,
    shadowStrength: 0.72,
    envMapPreset: 'golden_hour',
    envIntensity: 0.22,
    lights: [
      {
        name: 'Ember Up-Light',
        type: 'point',
        x: 0.5,
        y: 0.82,
        z: 0.18,
        color: '#ff5722',
        power: 1.75,
        radius: 0.68,
        diffusion: 0.45,
        specular: 0.38,
      },
      {
        name: 'Moon Rim',
        type: 'rim',
        x: 0.5,
        y: 0.12,
        z: -0.2,
        color: '#60a5fa',
        power: 0.95,
        radius: 0.85,
        diffusion: 0.65,
        specular: 0.25,
      },
    ],
  },
];

export function createDefaultRelightSettings(): RelightSettings {
  return {
    ambientColor: '#1e293b',
    ambientPower: 0.16,
    originalLighting: 0.16,
    surfaceRelief: 1.2,
    surfaceSmoothness: 3,
    autoPuff: 0.65,
    ignoreInkLines: true,
    respectSubjectAlpha: true,
    roughness: 0.42,
    metallic: 0.08,
    subsurface: 0.16,
    aoStrength: 0.38,
    rimBoost: 0.38,
    shadowsEnabled: true,
    shadowStrength: 0.65,
    shadowSoftness: 0.45,
    shadowBias: 0.04,
    envMapPreset: 'studio_softbox',
    envIntensity: 0.34,
    envRotation: 0,
    editSubMode: 'lighting',
    viewMode: 'lit',
    sculptTargetDepth: 0.85,
    sculptSmoothMode: false,
    sculptSoftness: 0.75,
    sculptStrength: 0.35,
    activeLightId: 'light_1',
    depthSeed: 42,
    depthNoiseIntensity: 0.15,
    depthNoiseType: 'micro_grit',
    depthMode: 'v3_small_neural',
    lights: [
      {
        id: 'light_1',
        name: 'Key Light',
        type: 'point',
        x: 0.36,
        y: 0.34,
        z: 0.24,
        targetX: 0.5,
        targetY: 0.5,
        coneAngle: 55,
        coneSoftness: 0.4,
        color: '#5fd3ad',
        power: 1.45,
        radius: 0.65,
        diffusion: 0.4,
        specular: 0.45,
      },
      {
        id: 'light_2',
        name: 'Gold Rim',
        type: 'rim',
        x: 0.76,
        y: 0.3,
        z: -0.22,
        targetX: 0.5,
        targetY: 0.5,
        coneAngle: 55,
        coneSoftness: 0.4,
        color: '#f59e0b',
        power: 1.25,
        radius: 0.68,
        diffusion: 0.45,
        specular: 0.35,
      },
    ],
  };
}

/**
 * Normalizes legacy or partial RelightSettings into a complete, clamped PBR configuration.
 * Pure & DOM-free so both the GPU renderer and unit tests use identical defaults.
 */
export function normalizeRelightSettings(raw?: Partial<RelightSettings> | Record<string, any>): RelightSettings {
  const defaults = createDefaultRelightSettings();
  const merged: RelightSettings = {
    ...defaults,
    ...(raw || {}),
  };

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

  merged.roughness = clamp(merged.roughness ?? defaults.roughness!, 0.06, 1.0);
  merged.metallic = clamp(merged.metallic ?? defaults.metallic!, 0.0, 1.0);
  merged.subsurface = clamp(merged.subsurface ?? defaults.subsurface!, 0.0, 1.0);
  merged.aoStrength = clamp(merged.aoStrength ?? defaults.aoStrength!, 0.0, 1.0);
  merged.rimBoost = clamp(merged.rimBoost ?? defaults.rimBoost!, 0.0, 1.5);
  merged.shadowsEnabled = merged.shadowsEnabled !== false;
  merged.shadowStrength = clamp(merged.shadowStrength ?? defaults.shadowStrength!, 0.0, 1.0);
  merged.shadowSoftness = clamp(merged.shadowSoftness ?? defaults.shadowSoftness!, 0.0, 1.0);
  merged.shadowBias = clamp(merged.shadowBias ?? defaults.shadowBias!, 0.01, 0.2);
  merged.envMapPreset = RELIGHT_ENV_PRESETS.some((p) => p.id === merged.envMapPreset)
    ? merged.envMapPreset!
    : defaults.envMapPreset!;
  merged.envIntensity = clamp(merged.envIntensity ?? defaults.envIntensity!, 0.0, 1.5);
  merged.envRotation = ((merged.envRotation ?? 0) % 360 + 360) % 360;

  const rawLights = Array.isArray(merged.lights) && merged.lights.length > 0 ? merged.lights : defaults.lights;
  merged.lights = rawLights.slice(0, 6).map((l, idx) => {
    const inferredType: RelightLightType =
      l.type === 'point' || l.type === 'directional' || l.type === 'spot' || l.type === 'rim'
        ? l.type
        : (l.z ?? 0.2) < 0
        ? 'rim'
        : 'point';
    return {
      ...l,
      id: l.id || `light_${idx + 1}`,
      name: l.name || `Light ${idx + 1}`,
      type: inferredType,
      targetX: clamp(l.targetX ?? 0.5, 0, 1),
      targetY: clamp(l.targetY ?? 0.5, 0, 1),
      coneAngle: clamp(l.coneAngle ?? 55, 15, 120),
      coneSoftness: clamp(l.coneSoftness ?? 0.4, 0, 1),
    };
  });

  if (!merged.lights.some((l) => l.id === merged.activeLightId)) {
    merged.activeLightId = merged.lights[0]?.id || 'light_1';
  }

  return merged;
}

// ─── Persistent Depth Canvases, Undo/Redo Stacks, and Smart Render Cache ─────────
const layerDepthCanvasCache = new Map<string, HTMLCanvasElement>();
const layerDepthRevisionMap = new Map<string, number>();
const layerDepthUndoStack = new Map<string, ImageData[]>();
const layerDepthRedoStack = new Map<string, ImageData[]>();

interface CachedRelightOutput {
  signature: string;
  canvas: HTMLCanvasElement;
}
const relightOutputCache = new Map<string, CachedRelightOutput>();
let relightInteractiveFastMode = false;

export function setRelightInteractiveFastMode(active: boolean) {
  relightInteractiveFastMode = active;
}

export function bumpRelightDepthRevision(layerId: string) {
  layerDepthRevisionMap.set(layerId, (layerDepthRevisionMap.get(layerId) || 0) + 1);
}

export function getRelightDepthRevision(layerId: string): number {
  return layerDepthRevisionMap.get(layerId) || 0;
}

export function pushRelightDepthHistory(layerId: string): void {
  const canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const undoList = layerDepthUndoStack.get(layerId) || [];
  undoList.push(snap);
  if (undoList.length > 20) undoList.shift();
  layerDepthUndoStack.set(layerId, undoList);
  layerDepthRedoStack.set(layerId, []);
}

export function canUndoRelightDepth(layerId: string): boolean {
  return (layerDepthUndoStack.get(layerId)?.length || 0) > 0;
}

export function canRedoRelightDepth(layerId: string): boolean {
  return (layerDepthRedoStack.get(layerId)?.length || 0) > 0;
}

export function undoRelightDepth(layerId: string): boolean {
  const canvas = layerDepthCanvasCache.get(layerId);
  const undoList = layerDepthUndoStack.get(layerId);
  if (!canvas || !undoList || undoList.length === 0) return false;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  const currentSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const redoList = layerDepthRedoStack.get(layerId) || [];
  redoList.push(currentSnap);
  layerDepthRedoStack.set(layerId, redoList);

  const prevSnap = undoList.pop()!;
  ctx.putImageData(prevSnap, 0, 0);
  bumpRelightDepthRevision(layerId);
  return true;
}

export function redoRelightDepth(layerId: string): boolean {
  const canvas = layerDepthCanvasCache.get(layerId);
  const redoList = layerDepthRedoStack.get(layerId);
  if (!canvas || !redoList || redoList.length === 0) return false;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  const currentSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const undoList = layerDepthUndoStack.get(layerId) || [];
  undoList.push(currentSnap);
  layerDepthUndoStack.set(layerId, undoList);

  const nextSnap = redoList.pop()!;
  ctx.putImageData(nextSnap, 0, 0);
  bumpRelightDepthRevision(layerId);
  return true;
}

/**
 * Resets the depth map canvas for a relight layer back to initial neutral / auto-generated state.
 * Clears undo/redo history and render cache.
 */
export function resetRelightDepthCanvas(
  layerId: string,
  width: number,
  height: number,
  sourceCanvas?: HTMLCanvasElement,
  autoPuff = 0.65,
  ignoreInkLines = true
): HTMLCanvasElement {
  let depthCanvas = layerDepthCanvasCache.get(layerId);
  if (!depthCanvas || depthCanvas.width !== width || depthCanvas.height !== height) {
    depthCanvas = document.createElement('canvas');
    depthCanvas.width = width;
    depthCanvas.height = height;
    layerDepthCanvasCache.set(layerId, depthCanvas);
  }

  const dCtx = depthCanvas.getContext('2d', { willReadFrequently: true })!;
  dCtx.fillStyle = '#808080';
  dCtx.fillRect(0, 0, width, height);

  if (sourceCanvas) {
    autoGenerateDepthMapFromSource(sourceCanvas, depthCanvas, autoPuff, ignoreInkLines);
  }

  layerDepthUndoStack.delete(layerId);
  layerDepthRedoStack.delete(layerId);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return depthCanvas;
}

/**
 * Procedurally randomizes / perturbs the depth map surface with organic volume and relief variations.
 */
export function randomizeRelightDepth(
  layerId: string,
  width: number,
  height: number,
  sourceCanvas?: HTMLCanvasElement,
  seed?: number
): HTMLCanvasElement {
  pushRelightDepthHistory(layerId);
  const depthCanvas = getOrCreateRelightDepthCanvas(layerId, width, height, sourceCanvas);
  const ctx = depthCanvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, width, height);

  const finalSeed = seed !== undefined ? seed : Math.floor(Math.random() * 1000000);
  processDepthSeed(imgData.data, width, height, finalSeed);

  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return depthCanvas;
}

export function applyRelightDepthLighten(layerId: string, amount = 25, fallbackCanvas?: HTMLCanvasElement): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthLightenDarken(imgData.data, amount);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export function applyRelightDepthDarken(layerId: string, amount = 25, fallbackCanvas?: HTMLCanvasElement): string | null {
  return applyRelightDepthLighten(layerId, -amount, fallbackCanvas);
}

export function applyRelightDepthContrast(layerId: string, factor = 1.35, fallbackCanvas?: HTMLCanvasElement): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthContrast(imgData.data, factor);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export function applyRelightDepthAutoLevels(layerId: string, fallbackCanvas?: HTMLCanvasElement): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthAutoLevels(imgData.data);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export function applyRelightDepthInvert(layerId: string, fallbackCanvas?: HTMLCanvasElement): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthInvert(imgData.data);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export function applyRelightDepthSeed(layerId: string, seed: number, fallbackCanvas?: HTMLCanvasElement): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthSeed(imgData.data, canvas.width, canvas.height, seed);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export function applyRelightDepthNoise(
  layerId: string,
  options?: DepthNoiseOptions,
  fallbackCanvas?: HTMLCanvasElement
): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthNoise(imgData.data, canvas.width, canvas.height, options);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export async function generateRelightDepthAnythingV2(
  layerId: string,
  sourceCanvas: HTMLCanvasElement,
  options?: DepthAnythingV2Options
): Promise<string | null> {
  const depthCanvas = getOrCreateRelightDepthCanvas(layerId, sourceCanvas.width, sourceCanvas.height, sourceCanvas);
  pushRelightDepthHistory(layerId);
  await generateDepthAnythingV2(sourceCanvas, depthCanvas, options);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return depthCanvas.toDataURL();
}

export async function generateRelightDepthAnythingV3(
  layerId: string,
  sourceCanvas: HTMLCanvasElement,
  options?: DepthAnythingV3Options
): Promise<string | null> {
  const depthCanvas = getOrCreateRelightDepthCanvas(layerId, sourceCanvas.width, sourceCanvas.height, sourceCanvas);
  pushRelightDepthHistory(layerId);
  await generateDepthAnythingV3(sourceCanvas, depthCanvas, options);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return depthCanvas.toDataURL();
}

export function applyRelightDepthBlur(
  layerId: string,
  radius = 3,
  fallbackCanvas?: HTMLCanvasElement
): string | null {
  let canvas = layerDepthCanvasCache.get(layerId);
  if (!canvas && fallbackCanvas) {
    canvas = getOrCreateRelightDepthCanvas(layerId, fallbackCanvas.width, fallbackCanvas.height, fallbackCanvas);
  }
  if (!canvas) return null;
  pushRelightDepthHistory(layerId);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processDepthBlur(imgData.data, canvas.width, canvas.height, radius);
  ctx.putImageData(imgData, 0, 0);
  relightOutputCache.delete(layerId);
  bumpRelightDepthRevision(layerId);
  return canvas.toDataURL();
}

export function getOrCreateRelightDepthCanvas(
  layerId: string,
  width: number,
  height: number,
  sourceCanvas?: HTMLCanvasElement,
  settings?: Partial<RelightSettings>
): HTMLCanvasElement {
  let depthCanvas = layerDepthCanvasCache.get(layerId);
  if (!depthCanvas || depthCanvas.width !== width || depthCanvas.height !== height) {
    depthCanvas = document.createElement('canvas');
    depthCanvas.width = width;
    depthCanvas.height = height;
    const dCtx = depthCanvas.getContext('2d', { willReadFrequently: true })!;
    dCtx.fillStyle = '#808080';
    dCtx.fillRect(0, 0, width, height);
    layerDepthCanvasCache.set(layerId, depthCanvas);
    bumpRelightDepthRevision(layerId);

    if (settings?.depthDataUrl) {
      const img = new Image();
      img.onload = () => {
        dCtx.drawImage(img, 0, 0, width, height);
        bumpRelightDepthRevision(layerId);
      };
      img.src = settings.depthDataUrl;
    } else if (sourceCanvas) {
      autoGenerateDepthMapFromSource(
        sourceCanvas,
        depthCanvas,
        settings?.autoPuff ?? 0.70,
        settings?.ignoreInkLines ?? true
      );
      bumpRelightDepthRevision(layerId);
    }
  }
  return depthCanvas;
}

export function autoGenerateDepthMapFromSource(
  sourceCanvas: HTMLCanvasElement,
  targetDepthCanvas: HTMLCanvasElement,
  autoPuff = 0.70,
  ignoreInkLines = true
): void {
  generateDepthAnythingV3(sourceCanvas, targetDepthCanvas, {
    autoPuff,
    ignoreInkLines,
    mode: 'v3_small_neural',
  });
}

function boxBlurFloat(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  if (radius <= 0) return new Float32Array(src);
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const diam = radius * 2 + 1;

  for (let y = 0; y < h; y++) {
    let sum = 0;
    const row = y * w;
    for (let rx = -radius; rx <= radius; rx++) {
      sum += src[row + Math.min(w - 1, Math.max(0, rx))];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / diam;
      const left = Math.max(0, x - radius);
      const right = Math.min(w - 1, x + radius + 1);
      sum += src[row + right] - src[row + left];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let ry = -radius; ry <= radius; ry++) {
      sum += tmp[Math.min(h - 1, Math.max(0, ry)) * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum / diam;
      const top = Math.max(0, y - radius);
      const bot = Math.min(h - 1, y + radius + 1);
      sum += tmp[bot * w + x] - tmp[top * w + x];
    }
  }
  return dst;
}

export function paintRelightDepthStrokeSegment(
  layerId: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  settings: RelightSettings,
  canvasWidth: number,
  canvasHeight: number,
  pressure = 0.8,
  brushOpacity = 1.0
): void {
  const depthCanvas = getOrCreateRelightDepthCanvas(
    layerId,
    canvasWidth,
    canvasHeight,
    undefined,
    settings
  );
  const ctx = depthCanvas.getContext('2d', { willReadFrequently: true })!;
  const r = Math.max(2, radius);
  const softness = Math.max(0, Math.min(1, settings.sculptSoftness ?? 0.75));
  const flow = Math.max(0.02, Math.min(1, (settings.sculptStrength ?? 0.35) * brushOpacity * (0.5 + pressure * 0.5)));

  const dist = Math.hypot(x1 - x0, y1 - y0);
  const stepDist = Math.max(1.5, r * 0.16);
  const steps = Math.max(1, Math.ceil(dist / stepDist));

  if (settings.sculptSmoothMode) {
    const pad = Math.ceil(r * 1.5 + 8);
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
    const maxX = Math.min(canvasWidth, Math.ceil(Math.max(x0, x1) + pad));
    const maxY = Math.min(canvasHeight, Math.ceil(Math.max(y0, y1) + pad));
    const bw = maxX - minX;
    const bh = maxY - minY;
    if (bw <= 2 || bh <= 2) return;

    const patch = document.createElement('canvas');
    patch.width = bw;
    patch.height = bh;
    const pCtx = patch.getContext('2d', { willReadFrequently: true })!;
    pCtx.drawImage(depthCanvas, minX, minY, bw, bh, 0, 0, bw, bh);
    const pImg = pCtx.getImageData(0, 0, bw, bh);
    processDepthBlur(pImg.data, bw, bh, Math.max(1, Math.round(r * 0.28)));
    pCtx.putImageData(pImg, 0, 0);

    ctx.save();
    ctx.beginPath();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = r * 2;
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.clip();
    ctx.globalAlpha = Math.min(0.9, flow * 1.5);
    ctx.drawImage(patch, minX, minY);
    ctx.restore();
    bumpRelightDepthRevision(layerId);
    return;
  }

  const targetGray = Math.round(Math.max(0, Math.min(1, settings.sculptTargetDepth ?? 0.85)) * 255);
  const colorRgb = `${targetGray}, ${targetGray}, ${targetGray}`;
  const dabAlpha = Math.min(0.65, flow * 0.28);

  ctx.save();
  for (let s = 0; s <= steps; s++) {
    const t = steps === 1 ? 1 : s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;

    if (softness <= 0.05) {
      ctx.fillStyle = `rgba(${colorRgb}, ${dabAlpha})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const innerR = r * Math.max(0, 1 - softness);
      const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, r);
      grad.addColorStop(0, `rgba(${colorRgb}, ${dabAlpha})`);
      grad.addColorStop(0.55, `rgba(${colorRgb}, ${dabAlpha * 0.55})`);
      grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  bumpRelightDepthRevision(layerId);
}

export function paintRelightDepthDab(
  layerId: string,
  x: number,
  y: number,
  radius: number,
  settings: RelightSettings,
  canvasWidth: number,
  canvasHeight: number
): void {
  paintRelightDepthStrokeSegment(
    layerId,
    x,
    y,
    x + 0.1,
    y + 0.1,
    radius,
    settings,
    canvasWidth,
    canvasHeight
  );
}

function hexToRgbNormalized(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16) || 0xffffff;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

// ─── WebGL GPU Hardware Relight Shader Pipeline (4K 60FPS) ──────────────────────

interface WebGLRelightContext {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  program: WebGLProgram;
  srcTex: WebGLTexture;
  depthTex: WebGLTexture;
  uniforms: Record<string, WebGLUniformLocation | null>;
  lastDepthLayerId: string;
  lastDepthRev: number;
  lastDepthW: number;
  lastDepthH: number;
}

let glRelightCtx: WebGLRelightContext | null = null;
let glRelightInitFailed = false;

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision highp float;
  varying vec2 v_uv;

  uniform sampler2D u_srcTex;
  uniform sampler2D u_depthTex;
  uniform vec2 u_res;
  uniform float u_step;
  uniform float u_relief;
  uniform vec3 u_ambient;
  uniform float u_origMix;
  uniform int u_viewMode; // 0=lit, 1=normals, 2=lighting_only, 3=shadows
  uniform int u_respectAlpha;
  uniform int u_numLights;

  uniform vec4 u_pbrA;      // x=roughness, y=metallic, z=subsurface, w=aoStrength
  uniform vec4 u_pbrB;      // x=rimBoost, y=shadowStrength, z=shadowSoftness, w=shadowBias
  uniform vec4 u_envParams; // x=envPresetId, y=envIntensity, z=envRotRad, w=shadowsEnabled

  uniform vec4 u_lightPos[6];    // xyz=posPx, w=typeId (0=point,1=dir,2=spot,3=rim)
  uniform vec3 u_lightColor[6];
  uniform vec4 u_lightParams[6]; // x=radPx, y=wrap, z=spec, w=coneCos
  uniform vec4 u_lightSpot[6];   // xy=targetPx, z=coneSoftness, w=unused

  const float PI = 3.14159265359;

  vec3 sampleStudioEnv(vec3 dir, float presetId, float rotRad) {
    if (presetId < 0.5) return vec3(0.0);
    float c = cos(rotRad);
    float s = sin(rotRad);
    vec3 d = normalize(vec3(dir.x * c - dir.y * s, dir.x * s + dir.y * c, dir.z));
    float up = clamp(-d.y * 0.5 + 0.5, 0.0, 1.0);
    float side = clamp(d.x * 0.5 + 0.5, 0.0, 1.0);

    // 1: Studio Softbox
    if (presetId < 1.5) {
      vec3 base = mix(vec3(0.07, 0.09, 0.12), vec3(0.75, 0.80, 0.88), pow(up, 1.35));
      float boxKey = smoothstep(0.55, 0.92, dot(d, normalize(vec3(-0.35, -0.75, 0.55))));
      float fillKey = smoothstep(0.4, 0.88, dot(d, normalize(vec3(0.75, 0.1, 0.65))));
      return base + vec3(0.95, 0.98, 1.0) * boxKey * 0.85 + vec3(0.35, 0.52, 0.78) * fillKey * 0.35;
    }
    // 2: Golden Hour
    if (presetId < 2.5) {
      vec3 sky = mix(vec3(0.98, 0.45, 0.14), vec3(0.18, 0.22, 0.52), pow(up, 0.85));
      float sun = smoothstep(0.62, 0.97, dot(d, normalize(vec3(0.68, -0.32, 0.66))));
      return sky * 0.72 + vec3(1.0, 0.82, 0.42) * sun * 1.1;
    }
    // 3: Cyberpunk Neon
    if (presetId < 3.5) {
      vec3 split = mix(vec3(0.05, 0.85, 0.98), vec3(0.96, 0.14, 0.58), side);
      vec3 dark = vec3(0.05, 0.04, 0.14);
      return mix(dark, split, 0.38 + 0.62 * up);
    }
    // 4: Obsidian Temple (Mayan Jade & Carved Gold)
    if (presetId < 4.5) {
      vec3 jade = vec3(0.24, 0.78, 0.62);
      vec3 gold = vec3(0.88, 0.68, 0.38);
      vec3 obsidian = vec3(0.04, 0.06, 0.05);
      return mix(obsidian, mix(jade, gold, side), 0.32 + 0.68 * up);
    }
    // 5: Overcast Day
    return mix(vec3(0.28, 0.31, 0.36), vec3(0.84, 0.88, 0.93), up);
  }

  float computeSSAO(vec2 uv, float zC, vec2 texel) {
    float occ = 0.0;
    vec2 r1 = texel * 2.5;
    vec2 r2 = texel * 6.0;
    float d0 = texture2D(u_depthTex, clamp(uv + vec2(r1.x, 0.0), 0.0, 1.0)).r - zC;
    float d1 = texture2D(u_depthTex, clamp(uv - vec2(r1.x, 0.0), 0.0, 1.0)).r - zC;
    float d2 = texture2D(u_depthTex, clamp(uv + vec2(0.0, r1.y), 0.0, 1.0)).r - zC;
    float d3 = texture2D(u_depthTex, clamp(uv - vec2(0.0, r1.y), 0.0, 1.0)).r - zC;
    float d4 = texture2D(u_depthTex, clamp(uv + vec2(r2.x, r2.y), 0.0, 1.0)).r - zC;
    float d5 = texture2D(u_depthTex, clamp(uv + vec2(-r2.x, r2.y), 0.0, 1.0)).r - zC;
    float d6 = texture2D(u_depthTex, clamp(uv + vec2(r2.x, -r2.y), 0.0, 1.0)).r - zC;
    float d7 = texture2D(u_depthTex, clamp(uv + vec2(-r2.x, -r2.y), 0.0, 1.0)).r - zC;

    occ += smoothstep(0.012, 0.14, d0) * (1.0 - smoothstep(0.28, 0.65, d0));
    occ += smoothstep(0.012, 0.14, d1) * (1.0 - smoothstep(0.28, 0.65, d1));
    occ += smoothstep(0.012, 0.14, d2) * (1.0 - smoothstep(0.28, 0.65, d2));
    occ += smoothstep(0.012, 0.14, d3) * (1.0 - smoothstep(0.28, 0.65, d3));
    occ += smoothstep(0.018, 0.2, d4) * (1.0 - smoothstep(0.35, 0.75, d4)) * 0.75;
    occ += smoothstep(0.018, 0.2, d5) * (1.0 - smoothstep(0.35, 0.75, d5)) * 0.75;
    occ += smoothstep(0.018, 0.2, d6) * (1.0 - smoothstep(0.35, 0.75, d6)) * 0.75;
    occ += smoothstep(0.018, 0.2, d7) * (1.0 - smoothstep(0.35, 0.75, d7)) * 0.75;

    return clamp(1.0 - (occ / 7.0) * u_pbrA.w * 2.1, 0.18, 1.0);
  }

  float traceHeightShadow(vec2 startUv, float startZ, vec2 dirUv, float targetZ, float bias, float softness) {
    float maxLen = min(0.26, length(dirUv));
    if (maxLen < 0.004) return 1.0;
    vec2 stepVec = normalize(dirUv) * (maxLen / 12.0);
    float zSlope = clamp((targetZ - startZ), 0.02, 1.6);
    float shadowVis = 1.0;
    float softK = mix(18.0, 4.5, softness);

    for (int s = 1; s <= 12; s++) {
      float t = float(s) / 12.0;
      vec2 pUv = startUv + stepVec * float(s);
      if (pUv.x < 0.0 || pUv.x > 1.0 || pUv.y < 0.0 || pUv.y > 1.0) break;
      float rayZ = startZ + zSlope * t * 0.62;
      float h = texture2D(u_depthTex, pUv).r;
      float diff = h - (rayZ + bias);
      if (diff > 0.0) {
        float penumbra = clamp(1.0 - diff * softK / max(0.25, t + 0.15), 0.0, 1.0);
        shadowVis = min(shadowVis, penumbra);
      }
    }
    return shadowVis;
  }

  void main() {
    vec4 src = texture2D(u_srcTex, v_uv);
    if (u_respectAlpha == 1 && src.a < 0.02) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec2 texel = u_step / max(vec2(1.0), u_res);
    float zC = texture2D(u_depthTex, v_uv).r;
    float zL = texture2D(u_depthTex, clamp(v_uv - vec2(texel.x, 0.0), 0.0, 1.0)).r;
    float zR = texture2D(u_depthTex, clamp(v_uv + vec2(texel.x, 0.0), 0.0, 1.0)).r;
    float zU = texture2D(u_depthTex, clamp(v_uv - vec2(0.0, texel.y), 0.0, 1.0)).r;
    float zD = texture2D(u_depthTex, clamp(v_uv + vec2(0.0, texel.y), 0.0, 1.0)).r;

    vec3 N = normalize(vec3(-(zR - zL) * u_relief, -(zD - zU) * u_relief, 1.0));

    if (u_viewMode == 1) {
      gl_FragColor = vec4(N.x * 0.5 + 0.5, -N.y * 0.5 + 0.5, N.z, src.a);
      return;
    }

    float roughness = clamp(u_pbrA.x, 0.06, 1.0);
    float metallic = clamp(u_pbrA.y, 0.0, 1.0);
    float sssAmount = clamp(u_pbrA.z, 0.0, 1.0);
    float ao = computeSSAO(v_uv, zC, texel);

    float lum = dot(src.rgb, vec3(0.299, 0.587, 0.114));
    float delit = 1.0 / max(0.35, sqrt(max(0.001, lum)));
    float mixFactor = 1.0 - u_origMix + u_origMix * delit;
    vec3 albedo = min(vec3(1.15), src.rgb * mixFactor);

    vec3 V = vec3(0.0, 0.0, 1.0);
    float NdotV = max(dot(N, V), 0.001);
    vec3 F0 = mix(vec3(0.04), albedo, metallic);

    // Environment Map IBL (Diffuse Irradiance + Specular Reflection)
    vec3 envDiff = vec3(0.0);
    vec3 envSpec = vec3(0.0);
    if (u_envParams.x > 0.5 && u_envParams.y > 0.001) {
      vec3 R = reflect(-V, N);
      vec3 envIrr = sampleStudioEnv(N, u_envParams.x, u_envParams.z);
      vec3 envRefl = mix(sampleStudioEnv(R, u_envParams.x, u_envParams.z), envIrr, roughness * roughness);
      vec3 Fenv = F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(1.0 - NdotV, 5.0);
      envDiff = envIrr * (1.0 - metallic) * u_envParams.y * 0.65 * ao;
      envSpec = envRefl * Fenv * u_envParams.y * (1.1 - roughness * 0.55) * ao;
    }

    vec3 totalDiffuse = (u_ambient * ao) + envDiff + src.rgb * u_origMix;
    vec3 totalSpec = envSpec;

    float diag = length(u_res);
    vec2 fragPx = v_uv * u_res;
    float surfaceZ = (zC - 0.5) * diag * 0.22;
    float a = roughness * roughness;
    float a2 = max(0.0015, a * a);
    float kG = ((roughness + 1.0) * (roughness + 1.0)) * 0.125;

    float shadowMaskAcc = 0.0;
    float shadowMaskWeight = 0.0;

    for (int i = 0; i < 6; i++) {
      if (i >= u_numLights) break;

      vec4 lPos = u_lightPos[i];
      float lightType = lPos.w;
      vec3 lCol = u_lightColor[i];
      float radPx = u_lightParams[i].x;
      float wrap = u_lightParams[i].y;
      float specStrength = u_lightParams[i].z;
      float coneCos = u_lightParams[i].w;

      vec3 L;
      float atten = 1.0;
      vec2 shadowDirUv = vec2(0.0);
      float lightTargetZ = 1.0;

      if (lightType > 0.5 && lightType < 1.5) {
        // Directional Sun Light
        vec2 sunVec = lPos.xy - (u_res * 0.5);
        float sunZ = max(diag * 0.18, abs(lPos.z));
        L = normalize(vec3(sunVec, sunZ));
        atten = 1.0;
        shadowDirUv = normalize(sunVec + vec2(0.0001)) * 0.24;
        lightTargetZ = clamp(0.65 + (lPos.z / max(1.0, diag * 0.35)), 0.35, 1.4);
      } else {
        // Point (0), Spot (2), or Rim (3)
        vec2 d2 = lPos.xy - fragPx;
        float dist2D = length(d2);
        if (dist2D > radPx * 1.4) continue;

        float dz = lPos.z - surfaceZ;
        L = normalize(vec3(d2, dz));

        float normDist = min(1.0, dist2D / max(1.0, radPx));
        atten = (1.0 - normDist) * (1.0 - normDist * 0.62);

        if (lightType > 1.5 && lightType < 2.5) {
          // Spot Light Cone
          vec2 spotDir = u_lightSpot[i].xy - lPos.xy;
          float spotLen = length(spotDir);
          if (spotLen > 2.0) {
            vec2 aim = spotDir / spotLen;
            vec2 toFrag = (fragPx - lPos.xy) / max(1.0, dist2D);
            float align = dot(aim, toFrag);
            float softSpan = max(0.04, u_lightSpot[i].z * 0.45);
            float spotFactor = smoothstep(coneCos - softSpan, coneCos + softSpan * 0.25, align);
            atten *= spotFactor;
          }
        }

        shadowDirUv = (lPos.xy / max(vec2(1.0), u_res)) - v_uv;
        lightTargetZ = clamp(0.55 + (lPos.z / max(1.0, diag * 0.35)), 0.2, 1.35);
      }

      if (atten <= 0.001) continue;

      // Cast Shadow Ray March (skip for Rim Backlight)
      float shadowFactor = 1.0;
      bool isRim = (lightType > 2.5) || (lPos.z < 0.0);
      if (!isRim && u_envParams.w > 0.5 && u_pbrB.y > 0.01) {
        float vis = traceHeightShadow(v_uv, zC, shadowDirUv, lightTargetZ, u_pbrB.w, u_pbrB.z);
        shadowFactor = mix(1.0, vis, u_pbrB.y);
        shadowMaskAcc += shadowFactor * atten;
        shadowMaskWeight += atten;
      }

      if (isRim) {
        float fresnelRim = pow(1.0 - NdotV, 2.2);
        float edgeTilt = 1.0 - max(0.0, N.z);
        float rimAlign = max(0.0, dot(N.xy, L.xy));
        float rimEnergy = min(1.6, (edgeTilt * 1.45 + fresnelRim * 0.95 + rimAlign * 0.55) * (0.75 + u_pbrB.x * 0.75));
        totalSpec += lCol * (rimEnergy * atten * (0.55 + specStrength * 0.45));
        totalDiffuse += lCol * (rimEnergy * atten * 0.35 * (1.0 + wrap * 0.4));
      } else {
        float nDotL = dot(N, L);
        float nDotLClamped = max(0.0, nDotL);
        float wrappedDiff = max(0.0, (nDotL + wrap) / (1.0 + wrap));

        // Subsurface scattering wrap around grazing terminator
        float sssWrap = sssAmount * max(0.0, 1.0 - abs(nDotL)) * 0.48 * (1.0 - metallic);

        // Cook-Torrance GGX Specular BRDF
        vec3 H = normalize(L + V);
        float NdotH = max(dot(N, H), 0.0);
        float HdotV = max(dot(H, V), 0.0);

        float denomD = (NdotH * NdotH * (a2 - 1.0) + 1.0);
        float D = a2 / max(0.0005, PI * denomD * denomD);
        float G = (NdotV / (NdotV * (1.0 - kG) + kG)) * (max(nDotLClamped, 0.001) / (max(nDotLClamped, 0.001) * (1.0 - kG) + kG));
        vec3 F = F0 + (vec3(1.0) - F0) * pow(1.0 - HdotV, 5.0);

        vec3 specBRDF = min(vec3(3.5), (D * G * F) / max(0.01, 4.0 * NdotV * max(nDotLClamped, 0.05)));
        vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);

        float fresnelSilhouette = pow(1.0 - NdotV, 3.0) * u_pbrB.x * 0.28 * wrappedDiff;

        totalDiffuse += lCol * (kD * wrappedDiff * shadowFactor + vec3(sssWrap) * mix(vec3(1.0), vec3(1.0, 0.62, 0.45), 0.5)) * atten;
        totalSpec += lCol * (specBRDF * nDotLClamped * (0.35 + specStrength * 1.15) + vec3(fresnelSilhouette)) * atten * shadowFactor;
      }
    }

    if (u_viewMode == 3) {
      float combinedShadow = shadowMaskWeight > 0.001 ? (shadowMaskAcc / shadowMaskWeight) : 1.0;
      float sVal = clamp(combinedShadow * ao, 0.0, 1.0);
      gl_FragColor = vec4(vec3(sVal), src.a);
      return;
    }

    if (u_viewMode == 2) {
      vec3 clay = totalDiffuse * 0.78 + totalSpec * 0.72;
      vec3 mapped = clay / (vec3(1.0) + clay * 0.25);
      gl_FragColor = vec4(clamp(mapped, 0.0, 1.0), src.a);
      return;
    }

    vec3 hdr = albedo * totalDiffuse + totalSpec;
    // Gentle Filmic highlight compression prevents clipped neon plateaus
    vec3 finalRgb = hdr / (vec3(1.0) + max(vec3(0.0), hdr - vec3(0.85)) * 0.35);
    gl_FragColor = vec4(clamp(finalRgb, 0.0, 1.0), src.a);
  }
`;

function getWebGLRelightContext(): WebGLRelightContext | null {
  if (glRelightInitFailed || typeof document === 'undefined') return null;
  if (glRelightCtx && !glRelightCtx.gl.isContextLost()) return glRelightCtx;

  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true }) ||
      canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true })) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;

    if (!gl) {
      glRelightInitFailed = true;
      return null;
    }

    const compileShader = (type: number, src: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('Relight shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      glRelightInitFailed = true;
      return null;
    }

    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      glRelightInitFailed = true;
      return null;
    }

    gl.useProgram(program);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const createTex = () => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    };

    const srcTex = createTex();
    const depthTex = createTex();

    const uniformNames = [
      'u_srcTex',
      'u_depthTex',
      'u_res',
      'u_step',
      'u_relief',
      'u_ambient',
      'u_origMix',
      'u_viewMode',
      'u_respectAlpha',
      'u_numLights',
      'u_pbrA',
      'u_pbrB',
      'u_envParams',
    ];
    for (let i = 0; i < 6; i++) {
      uniformNames.push(
        `u_lightPos[${i}]`,
        `u_lightColor[${i}]`,
        `u_lightParams[${i}]`,
        `u_lightSpot[${i}]`
      );
    }

    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of uniformNames) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }

    glRelightCtx = {
      canvas,
      gl,
      program,
      srcTex,
      depthTex,
      uniforms,
      lastDepthLayerId: '',
      lastDepthRev: -1,
      lastDepthW: 0,
      lastDepthH: 0,
    };
    return glRelightCtx;
  } catch {
    glRelightInitFailed = true;
    return null;
  }
}

// Reusable CPU fallback buffers
let workSrcCanvas: HTMLCanvasElement | null = null;
let workDepthCanvas: HTMLCanvasElement | null = null;
let workOutCanvas: HTMLCanvasElement | null = null;

function lightTypeToId(type?: RelightLightType, z?: number): number {
  if (type === 'directional') return 1;
  if (type === 'spot') return 2;
  if (type === 'rim') return 3;
  if ((z ?? 0.2) < 0) return 3;
  return 0;
}

/**
 * WebGL2 GPU-Accelerated 2.5D Deferred PBR Relighting Renderer
 * Renders Cook-Torrance GGX PBR, Ray-Marched Cast Shadows, SSAO & Studio IBL in real-time.
 */
export function renderRelightAdjustmentLayer(
  sourceCanvas: HTMLCanvasElement,
  layerId: string,
  rawSettings: Record<string, any>
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w === 0 || h === 0) return sourceCanvas;

  const settings = normalizeRelightSettings(rawSettings);
  const depthCanvas = getOrCreateRelightDepthCanvas(layerId, w, h, sourceCanvas, settings);

  if (settings.viewMode === 'unlit') {
    return sourceCanvas;
  }
  if (settings.viewMode === 'depth') {
    return depthCanvas;
  }

  const depthRev = getRelightDepthRevision(layerId);

  const sig = JSON.stringify({
    w,
    h,
    depthRev,
    fast: relightInteractiveFastMode ? 1 : 0,
    vm: settings.viewMode,
    ac: settings.ambientColor,
    ap: settings.ambientPower,
    ol: settings.originalLighting,
    sr: settings.surfaceRelief,
    ss: settings.surfaceSmoothness,
    ra: settings.respectSubjectAlpha,
    rg: settings.roughness,
    mt: settings.metallic,
    sb: settings.subsurface,
    ao: settings.aoStrength,
    rb: settings.rimBoost,
    se: settings.shadowsEnabled,
    sh: settings.shadowStrength,
    sf: settings.shadowSoftness,
    bi: settings.shadowBias,
    ep: settings.envMapPreset,
    ei: settings.envIntensity,
    er: settings.envRotation,
    lights: settings.lights,
  });

  const cached = relightOutputCache.get(layerId);
  if (cached && cached.signature === sig && cached.canvas.width === w && cached.canvas.height === h) {
    return cached.canvas;
  }

  const glCtx = getWebGLRelightContext();
  if (glCtx && !glCtx.gl.isContextLost()) {
    const { gl, canvas: glCanvas, program, srcTex, depthTex, uniforms } = glCtx;

    const gpuScale = relightInteractiveFastMode && Math.max(w, h) > 1600 ? 0.75 : 1.0;
    const gw = Math.max(16, Math.round(w * gpuScale));
    const gh = Math.max(16, Math.round(h * gpuScale));

    if (glCanvas.width !== gw || glCanvas.height !== gh) {
      glCanvas.width = gw;
      glCanvas.height = gh;
    }

    gl.viewport(0, 0, gw, gh);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    gl.uniform1i(uniforms['u_srcTex'], 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    if (
      glCtx.lastDepthLayerId !== layerId ||
      glCtx.lastDepthRev !== depthRev ||
      glCtx.lastDepthW !== depthCanvas.width ||
      glCtx.lastDepthH !== depthCanvas.height
    ) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, depthCanvas);
      glCtx.lastDepthLayerId = layerId;
      glCtx.lastDepthRev = depthRev;
      glCtx.lastDepthW = depthCanvas.width;
      glCtx.lastDepthH = depthCanvas.height;
    }
    gl.uniform1i(uniforms['u_depthTex'], 1);

    const [ambR, ambG, ambB] = hexToRgbNormalized(settings.ambientColor || '#1e293b');
    const ambPower = settings.ambientPower ?? 0.16;
    const diag = Math.hypot(gw, gh);
    const viewModeId =
      settings.viewMode === 'normals'
        ? 1
        : settings.viewMode === 'lighting_only'
        ? 2
        : settings.viewMode === 'shadows'
        ? 3
        : 0;
    const envMeta = RELIGHT_ENV_PRESETS.find((e) => e.id === settings.envMapPreset) || RELIGHT_ENV_PRESETS[0];

    gl.uniform2f(uniforms['u_res'], gw, gh);
    gl.uniform1f(uniforms['u_step'], Math.max(1, (settings.surfaceSmoothness || 3) * gpuScale));
    gl.uniform1f(uniforms['u_relief'], (settings.surfaceRelief ?? 1.2) * 4.5);
    gl.uniform3f(uniforms['u_ambient'], ambR * ambPower, ambG * ambPower, ambB * ambPower);
    gl.uniform1f(uniforms['u_origMix'], settings.originalLighting ?? 0.16);
    gl.uniform1i(uniforms['u_viewMode'], viewModeId);
    gl.uniform1i(uniforms['u_respectAlpha'], settings.respectSubjectAlpha !== false ? 1 : 0);

    gl.uniform4f(
      uniforms['u_pbrA'],
      settings.roughness ?? 0.42,
      settings.metallic ?? 0.08,
      settings.subsurface ?? 0.16,
      settings.aoStrength ?? 0.38
    );
    gl.uniform4f(
      uniforms['u_pbrB'],
      settings.rimBoost ?? 0.38,
      settings.shadowStrength ?? 0.65,
      settings.shadowSoftness ?? 0.45,
      settings.shadowBias ?? 0.04
    );
    gl.uniform4f(
      uniforms['u_envParams'],
      envMeta.shaderId,
      settings.envIntensity ?? 0.34,
      ((settings.envRotation ?? 0) * Math.PI) / 180,
      settings.shadowsEnabled !== false ? 1.0 : 0.0
    );

    const lights = (settings.lights || []).slice(0, 6);
    gl.uniform1i(uniforms['u_numLights'], lights.length);

    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const [lr, lg, lb] = hexToRgbNormalized(l.color);
      const tId = lightTypeToId(l.type, l.z);
      const coneRad = (((l.coneAngle ?? 55) * 0.5) * Math.PI) / 180;
      gl.uniform4f(uniforms[`u_lightPos[${i}]`], l.x * gw, l.y * gh, l.z * diag * 0.35, tId);
      gl.uniform3f(uniforms[`u_lightColor[${i}]`], lr * l.power, lg * l.power, lb * l.power);
      gl.uniform4f(
        uniforms[`u_lightParams[${i}]`],
        Math.max(12, l.radius * diag * 0.68),
        Math.max(0, Math.min(1, l.diffusion ?? 0.4)),
        l.specular ?? 0.35,
        Math.cos(coneRad)
      );
      gl.uniform4f(
        uniforms[`u_lightSpot[${i}]`],
        (l.targetX ?? 0.5) * gw,
        (l.targetY ?? 0.5) * gh,
        l.coneSoftness ?? 0.4,
        0.0
      );
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    let finalCanvas = cached?.canvas;
    if (!finalCanvas || finalCanvas.width !== w || finalCanvas.height !== h) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = w;
      finalCanvas.height = h;
    }
    const fCtx = finalCanvas.getContext('2d', { willReadFrequently: true })!;
    fCtx.clearRect(0, 0, w, h);
    fCtx.drawImage(glCanvas, 0, 0, w, h);

    relightOutputCache.set(layerId, {
      signature: sig,
      canvas: finalCanvas,
    });

    return finalCanvas;
  }

  // 2. Fallback Proxy CPU Path (if WebGL is unavailable)
  const scaleFactor = relightInteractiveFastMode
    ? Math.min(1, 512 / Math.max(w, h))
    : Math.min(1, 960 / Math.max(w, h));
  const pw = Math.max(16, Math.round(w * scaleFactor));
  const ph = Math.max(16, Math.round(h * scaleFactor));

  if (!workSrcCanvas || workSrcCanvas.width !== pw || workSrcCanvas.height !== ph) {
    workSrcCanvas = document.createElement('canvas');
    workSrcCanvas.width = pw;
    workSrcCanvas.height = ph;
  }
  if (!workDepthCanvas || workDepthCanvas.width !== pw || workDepthCanvas.height !== ph) {
    workDepthCanvas = document.createElement('canvas');
    workDepthCanvas.width = pw;
    workDepthCanvas.height = ph;
  }
  if (!workOutCanvas || workOutCanvas.width !== pw || workOutCanvas.height !== ph) {
    workOutCanvas = document.createElement('canvas');
    workOutCanvas.width = pw;
    workOutCanvas.height = ph;
  }

  const sCtx = workSrcCanvas.getContext('2d', { willReadFrequently: true })!;
  const dCtx = workDepthCanvas.getContext('2d', { willReadFrequently: true })!;
  const pOutCtx = workOutCanvas.getContext('2d', { willReadFrequently: true })!;

  sCtx.clearRect(0, 0, pw, ph);
  sCtx.drawImage(sourceCanvas, 0, 0, pw, ph);

  dCtx.clearRect(0, 0, pw, ph);
  dCtx.drawImage(depthCanvas, 0, 0, pw, ph);

  const srcImg = sCtx.getImageData(0, 0, pw, ph);
  const depthImg = dCtx.getImageData(0, 0, pw, ph);
  const outImg = pOutCtx.createImageData(pw, ph);

  const src = srcImg.data;
  const dData = depthImg.data;
  const dst = outImg.data;

  const step = Math.max(1, Math.min(5, Math.round((settings.surfaceSmoothness || 3) * scaleFactor)));
  const relief = (settings.surfaceRelief ?? 1.15) * 4.5;

  const [ambR, ambG, ambB] = hexToRgbNormalized(settings.ambientColor || '#ffffff');
  const ambPower = settings.ambientPower ?? 0.15;
  const origMix = settings.originalLighting ?? 0.15;
  const diag = Math.sqrt(pw * pw + ph * ph);

  const parsedLights = (settings.lights || []).map((l) => {
    const [lr, lg, lb] = hexToRgbNormalized(l.color);
    const radPx = Math.max(12, l.radius * diag * 0.65);
    const maxDistPx = radPx * 1.35;
    return {
      lx: l.x * pw,
      ly: l.y * ph,
      lz: l.z * diag * 0.35,
      lr: lr * l.power,
      lg: lg * l.power,
      lb: lb * l.power,
      radPx,
      maxDistSq: maxDistPx * maxDistPx,
      wrap: Math.max(0, Math.min(1, l.diffusion ?? 0.4)),
      spec: l.specular ?? 0.3,
      isBacklight: l.z < 0,
    };
  });

  const viewNormals = settings.viewMode === 'normals';
  const respectAlpha = settings.respectSubjectAlpha !== false;
  const numLights = parsedLights.length;

  for (let y = 0; y < ph; y++) {
    const yUp = Math.max(0, y - step) * pw;
    const yDown = Math.min(ph - 1, y + step) * pw;
    const yRow = y * pw;

    for (let x = 0; x < pw; x++) {
      const pIdx = (yRow + x) * 4;
      const alpha = src[pIdx + 3];

      if (respectAlpha && alpha < 5) {
        dst[pIdx + 3] = 0;
        continue;
      }

      const xLeft = Math.max(0, x - step);
      const xRight = Math.min(pw - 1, x + step);

      const zCenter = dData[pIdx] * 0.0039215686;
      const zL = dData[(yRow + xLeft) * 4] * 0.0039215686;
      const zR = dData[(yRow + xRight) * 4] * 0.0039215686;
      const zU = dData[(yUp + x) * 4] * 0.0039215686;
      const zD = dData[(yDown + x) * 4] * 0.0039215686;

      let nx = -(zR - zL) * relief;
      let ny = -(zD - zU) * relief;
      let nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      if (viewNormals) {
        dst[pIdx] = (nx * 0.5 + 0.5) * 255;
        dst[pIdx + 1] = (-ny * 0.5 + 0.5) * 255;
        dst[pIdx + 2] = nz * 255;
        dst[pIdx + 3] = alpha;
        continue;
      }

      const sr = src[pIdx] * 0.0039215686;
      const sg = src[pIdx + 1] * 0.0039215686;
      const sb = src[pIdx + 2] * 0.0039215686;

      const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
      const delitFactor = 1.0 / Math.max(0.35, Math.sqrt(lum));
      const mixFactor = 1 - origMix + origMix * delitFactor;
      const albR = Math.min(1.15, sr * mixFactor);
      const albG = Math.min(1.15, sg * mixFactor);
      const albB = Math.min(1.15, sb * mixFactor);

      let totalLightR = ambR * ambPower + sr * origMix;
      let totalLightG = ambG * ambPower + sg * origMix;
      let totalLightB = ambB * ambPower + sb * origMix;

      let totalSpecR = 0;
      let totalSpecG = 0;
      let totalSpecB = 0;

      const surfaceZ = (zCenter - 0.5) * diag * 0.22;

      for (let li = 0; li < numLights; li++) {
        const L = parsedLights[li];
        const dx = L.lx - x;
        const dy = L.ly - y;
        const dist2DSq = dx * dx + dy * dy;
        if (dist2DSq > L.maxDistSq) continue;

        const dz = L.lz - surfaceZ;
        const dist2D = Math.sqrt(dist2DSq);
        const invDist3D = 1.0 / (Math.sqrt(dist2DSq + dz * dz) + 0.0001);
        const lvx = dx * invDist3D;
        const lvy = dy * invDist3D;
        const lvz = dz * invDist3D;

        const normDist = Math.min(1, dist2D / L.radPx);
        const atten = (1 - normDist) * (1 - normDist * 0.65);

        let diffuse = 0;
        if (L.isBacklight) {
          const edgeTilt = 1.0 - Math.max(0, nz);
          const rimAlign = Math.max(0, nx * lvx + ny * lvy);
          diffuse = Math.min(1, (edgeTilt * 1.6 + rimAlign * 0.65) * (1 + L.wrap * 0.5));
        } else {
          const nDotL = nx * lvx + ny * lvy + nz * lvz;
          diffuse = Math.max(0, (nDotL + L.wrap) / (1 + L.wrap));
        }

        const contrib = diffuse * atten;
        totalLightR += L.lr * contrib;
        totalLightG += L.lg * contrib;
        totalLightB += L.lb * contrib;

        if (L.spec > 0.01 && diffuse > 0) {
          const hz = lvz + 1.0;
          const invHLen = 1.0 / (Math.sqrt(lvx * lvx + lvy * lvy + hz * hz) + 0.0001);
          const nDotH = Math.max(0, (nx * lvx + ny * lvy + nz * hz) * invHLen);
          const s2 = nDotH * nDotH;
          const s4 = s2 * s2;
          const s16 = s4 * s4;
          const specTerm = s16 * L.spec * atten * 0.65;
          totalSpecR += L.lr * specTerm;
          totalSpecG += L.lg * specTerm;
          totalSpecB += L.lb * specTerm;
        }
      }

      if (settings.viewMode === 'shadows') {
        const shade = Math.min(255, Math.max(30, Math.round((totalLightR + totalLightG + totalLightB) * 0.33 * 255)));
        dst[pIdx] = shade;
        dst[pIdx + 1] = shade;
        dst[pIdx + 2] = shade;
        dst[pIdx + 3] = alpha;
      } else if (settings.viewMode === 'lighting_only') {
        dst[pIdx] = Math.min(255, (totalLightR + totalSpecR) * 255);
        dst[pIdx + 1] = Math.min(255, (totalLightG + totalSpecG) * 255);
        dst[pIdx + 2] = Math.min(255, (totalLightB + totalSpecB) * 255);
        dst[pIdx + 3] = alpha;
      } else {
        dst[pIdx] = Math.min(255, (albR * totalLightR + totalSpecR) * 255);
        dst[pIdx + 1] = Math.min(255, (albG * totalLightG + totalSpecG) * 255);
        dst[pIdx + 2] = Math.min(255, (albB * totalLightB + totalSpecB) * 255);
        dst[pIdx + 3] = alpha;
      }
    }
  }

  pOutCtx.putImageData(outImg, 0, 0);

  let finalCanvas = cached?.canvas;
  if (!finalCanvas || finalCanvas.width !== w || finalCanvas.height !== h) {
    finalCanvas = document.createElement('canvas');
    finalCanvas.width = w;
    finalCanvas.height = h;
  }
  const fCtx = finalCanvas.getContext('2d', { willReadFrequently: true })!;
  fCtx.save();
  fCtx.clearRect(0, 0, w, h);
  fCtx.imageSmoothingEnabled = true;
  fCtx.imageSmoothingQuality = 'high';
  fCtx.drawImage(workOutCanvas, 0, 0, w, h);
  fCtx.restore();

  relightOutputCache.set(layerId, {
    signature: sig,
    canvas: finalCanvas,
  });

  return finalCanvas;
}