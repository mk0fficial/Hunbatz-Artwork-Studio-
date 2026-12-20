import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateCanvasBytes,
  trimHistoryStack,
  getHistoryMemoryStats,
  HistoryEntry,
} from '../src/utils/historyEngine';
import { computeGpuFilterUniforms, GpuFilterMode } from '../src/utils/gpuFilterEngine';
import {
  createDefaultRelightSettings,
  normalizeRelightSettings,
  RELIGHT_ENV_PRESETS,
  RELIGHT_STUDIO_PRESETS,
} from '../src/utils/relightEngine';
import { filterStudioCommands, StudioCommand } from '../src/utils/commandRegistry';

test('Delta History Engine: estimates RGBA canvas bytes accurately', () => {
  assert.equal(estimateCanvasBytes({ width: 1024, height: 1024 }), 1024 * 1024 * 4);
  assert.equal(estimateCanvasBytes({ width: 0, height: 500 }), 0);
  assert.equal(estimateCanvasBytes({ width: -10, height: 20 }), 0);
});

test('Delta History Engine: tracks pixel delta counts and trims to RAM budget with safety floor', () => {
  const fakeCanvas = { width: 1024, height: 1024 } as unknown as HTMLCanvasElement;
  const fourMB = 4 * 1024 * 1024;
  const stack: HistoryEntry[] = Array.from({ length: 10 }, (_, idx) => ({
    kind: 'pixel_delta' as const,
    layerId: `layer_${idx}`,
    isMask: false,
    canvasSnapshot: fakeCanvas,
    activeLayerId: `layer_${idx}`,
    byteSize: fourMB,
  }));

  assert.deepEqual(getHistoryMemoryStats(stack), {
    entries: 10,
    pixelDeltas: 10,
    structural: 0,
    totalMB: 40,
  });

  // Enforce a 16 MB RAM budget -> should evict down to 4 entries (16 MB)
  trimHistoryStack(stack, 30, 16);
  assert.equal(stack.length, 4);
  assert.equal(getHistoryMemoryStats(stack).totalMB, 16);

  // Enforce tiny 2 MB RAM budget -> should retain minimum safety floor of 3 entries
  trimHistoryStack(stack, 30, 2);
  assert.equal(stack.length, 3);

  // Enforce maxEntries cap strictly
  trimHistoryStack(stack, 2, 100);
  assert.equal(stack.length, 2);
});

test('GPU WebGL2 Filter Engine: normalizes uniforms across all 7 modes and guards NaN/Infinity', () => {
  const modes: GpuFilterMode[] = [
    'chromatic_aberration',
    'rgb_offset',
    'motion_blur',
    'bloom',
    'pixelate',
    'unsharp_mask',
    'hsb_exposure',
  ];
  modes.forEach((mode, idx) => {
    const u = computeGpuFilterUniforms(mode, {
      p0: 0.75,
      p1: Number.NaN,
      p2: Number.POSITIVE_INFINITY,
      p3: -0.25,
    });
    assert.equal(u.modeId, idx + 1);
    assert.equal(u.p0, 0.75);
    assert.equal(u.p1, 0);
    assert.equal(u.p2, 0);
    assert.equal(u.p3, -0.25);
  });
});

test('3D Relight PBR & Shadows Engine: creates valid default PBR + ray-marched shadow + IBL settings', () => {
  const defaults = createDefaultRelightSettings();
  assert.ok((defaults.roughness ?? 0) > 0 && (defaults.roughness ?? 2) <= 1);
  assert.ok((defaults.metallic ?? -1) >= 0 && (defaults.metallic ?? 2) <= 1);
  assert.equal(defaults.shadowsEnabled, true);
  assert.ok((defaults.shadowStrength ?? 0) > 0);
  assert.equal(defaults.envMapPreset, 'studio_softbox');
  assert.ok(defaults.lights.length >= 2);
  assert.equal(defaults.lights[0].type, 'point');
  assert.equal(RELIGHT_ENV_PRESETS.length, 6);
  assert.ok(RELIGHT_STUDIO_PRESETS.length >= 4);
});

test('3D Relight PBR & Shadows Engine: upgrades legacy 2-light configs and clamps up to 6 lights', () => {
  const legacy = {
    ambientPower: 0.25,
    surfaceRelief: 1.6,
    lights: [
      { id: 'legacy-1', x: 0.3, y: 0.2, z: 0.5, color: '#ffaa55', intensity: 1.5, radius: 1.1 },
      { id: 'legacy-2', x: 0.8, y: 0.6, z: 0.4, color: '#4488ff', intensity: 1.0, radius: 1.0, type: 'spot' as const },
    ],
  };

  const normalized = normalizeRelightSettings(legacy);
  assert.equal(normalized.ambientPower, 0.25);
  assert.ok((normalized.roughness ?? 0) > 0.05);
  assert.equal(normalized.shadowsEnabled, true);
  assert.equal(normalized.lights.length, 2);
  assert.equal(normalized.lights[0].type, 'point');
  assert.equal(normalized.lights[1].type, 'spot');
  assert.equal(normalized.lights[1].targetX, 0.5);
  assert.ok((normalized.lights[1].coneAngle ?? 0) > 0);

  // Clamp > 6 lights down to GPU max 6
  const tenLights = Array.from({ length: 10 }, (_, i) => ({
    id: `l-${i}`,
    x: 0.5,
    y: 0.5,
    z: 0.5,
    color: '#ffffff',
    intensity: 1,
    radius: 1,
  }));
  assert.equal(normalizeRelightSettings({ lights: tenLights }).lights.length, 6);
});

test('Universal Command Palette: ranks prefix/exact matches and supports multi-token keyword search', () => {
  const sampleCommands: StudioCommand[] = [
    {
      id: 'mode-relight',
      title: '3D Relight Studio',
      subtitle: 'Switch workspace to PBR 3D relighting mode',
      category: '3D Relight',
      keywords: ['pbr', 'shadows', 'depth', 'lighting'],
      action: () => {},
    },
    {
      id: 'filter-bloom',
      title: 'Bloom Glow',
      subtitle: 'GPU optical highlight glow',
      category: 'Adjustments & Filters',
      keywords: ['glow', 'glare', 'gpu'],
      action: () => {},
    },
    {
      id: 'layer-new',
      title: 'New Paint Layer',
      subtitle: 'Add a clean raster layer',
      category: 'Layers',
      keywords: ['add', 'raster', 'canvas'],
      action: () => {},
    },
  ];

  assert.equal(filterStudioCommands(sampleCommands, '').length, 3);
  const bloomRes = filterStudioCommands(sampleCommands, 'bloom');
  assert.equal(bloomRes[0].id, 'filter-bloom');

  const pbrRes = filterStudioCommands(sampleCommands, 'pbr shadows');
  assert.equal(pbrRes.length, 1);
  assert.equal(pbrRes[0].id, 'mode-relight');

  const noMatch = filterStudioCommands(sampleCommands, 'zzzznonexistent');
  assert.equal(noMatch.length, 0);
});
