import React, { useState, useEffect } from 'react';
import { Layer } from '../types/canvas';
import {
  Lightbulb,
  RotateCcw,
  Sparkles,
  Check,
  X,
  Plus,
  Trash2,
  Sun,
  Moon,
  Contrast,
  Zap,
  Wand2,
  Droplets,
  Dices,
  Undo2,
  Redo2,
  Brush as BrushIcon,
  Sliders,
  Layers,
  Globe,
  Flashlight,
  CircleDot,
  Sparkle,
} from 'lucide-react';
import { MayanCornerBrackets } from './MayanDecorations';
import {
  createDefaultRelightSettings,
  normalizeRelightSettings,
  RELIGHT_STUDIO_PRESETS,
  RELIGHT_ENV_PRESETS,
  RelightSettings,
  RelightLightSource,
  RelightLightType,
  RelightViewMode,
  undoRelightDepth,
  redoRelightDepth,
  canUndoRelightDepth,
  canRedoRelightDepth,
  getOrCreateRelightDepthCanvas,
  resetRelightDepthCanvas,
  applyRelightDepthLighten,
  applyRelightDepthDarken,
  applyRelightDepthContrast,
  applyRelightDepthAutoLevels,
  applyRelightDepthInvert,
  applyRelightDepthSeed,
  applyRelightDepthNoise,
  applyRelightDepthBlur,
  generateRelightDepthAnythingV2,
  generateRelightDepthAnythingV3,
} from '../utils/relightEngine';

interface RelightStudioPanelProps {
  layer: Layer;
  onUpdateSettings: (settings: Record<string, any>) => void;
  onRasterize?: () => void;
  onReset?: () => void;
  onClose?: () => void;
}

type StudioTab = 'lights' | 'material' | 'depth' | 'presets';

const LIGHT_TYPE_OPTIONS: { id: RelightLightType; label: string; icon: React.ReactNode }[] = [
  { id: 'point', label: 'Point', icon: <CircleDot size={12} /> },
  { id: 'directional', label: 'Sun', icon: <Sun size={12} /> },
  { id: 'spot', label: 'Spot', icon: <Flashlight size={12} /> },
  { id: 'rim', label: 'Rim', icon: <Sparkle size={12} /> },
];

const VIEW_MODES: { id: RelightViewMode; label: string }[] = [
  { id: 'lit', label: '3D Relit' },
  { id: 'lighting_only', label: 'Lighting' },
  { id: 'shadows', label: 'Shadows' },
  { id: 'normals', label: 'Normals' },
  { id: 'depth', label: 'Depth' },
  { id: 'unlit', label: 'Original' },
];

export const RelightStudioPanel: React.FC<RelightStudioPanelProps> = ({
  layer,
  onUpdateSettings,
  onRasterize,
  onClose,
}) => {
  const rawSettings = layer.adjustmentConfig?.settings || {};
  const cfg = normalizeRelightSettings(rawSettings);

  const [studioTab, setStudioTab] = useState<StudioTab>(
    cfg.editSubMode === 'depth_sculpt' ? 'depth' : 'lights'
  );
  const [isGeneratingDepth, setIsGeneratingDepth] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [noiseAmount, setNoiseAmount] = useState<number>(15);
  const [noiseKind, setNoiseKind] = useState<'micro_grit' | 'perlin' | 'chisel'>('micro_grit');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        if (e.key === 'Escape' && onClose) {
          e.preventDefault();
          onClose();
        }
        return;
      }
      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2400);
  };

  const updateRelight = (patch: Partial<RelightSettings> & Record<string, any>) => {
    onUpdateSettings({
      ...cfg,
      ...patch,
      layerId: layer.id,
    });
  };

  const lights = cfg.lights;
  const activeLight = lights.find((l) => l.id === cfg.activeLightId) || lights[0];

  const updateActiveLight = (patch: Partial<RelightLightSource>) => {
    if (!activeLight) return;
    updateRelight({
      lights: lights.map((l) => (l.id === activeLight.id ? { ...l, ...patch } : l)),
    });
  };

  const handleAddLight = () => {
    if (lights.length >= 6) return;
    const palette = ['#38bdf8', '#f59e0b', '#ec4899', '#5fd3ad', '#a855f7', '#fb7185'];
    const idx = lights.length;
    const newLight: RelightLightSource = {
      id: `light_${Date.now()}`,
      name: `Light ${idx + 1}`,
      type: 'point',
      x: 0.28 + ((idx * 0.14) % 0.5),
      y: 0.28 + ((idx * 0.12) % 0.45),
      z: 0.24,
      targetX: 0.5,
      targetY: 0.5,
      coneAngle: 55,
      coneSoftness: 0.4,
      color: palette[idx % palette.length],
      power: 1.3,
      radius: 0.62,
      diffusion: 0.42,
      specular: 0.4,
    };
    updateRelight({
      lights: [...lights, newLight],
      activeLightId: newLight.id,
      editSubMode: 'lighting',
    });
  };

  const handleRemoveLight = (id: string) => {
    if (lights.length <= 1) return;
    const remaining = lights.filter((l) => l.id !== id);
    updateRelight({
      lights: remaining,
      activeLightId: remaining[0].id,
    });
  };

  const handleRunDepthModel = async (mode: 'v3_small_neural' | 'v3_safetensors' | 'v2_neural_fast') => {
    setIsGeneratingDepth(true);
    try {
      let url: string | null = null;
      if (mode === 'v2_neural_fast') {
        url = await generateRelightDepthAnythingV2(layer.id, layer.canvas, {
          autoPuff: cfg.autoPuff,
          ignoreInkLines: cfg.ignoreInkLines,
          mode: 'v2_neural_fast',
        });
      } else {
        url = await generateRelightDepthAnythingV3(layer.id, layer.canvas, {
          autoPuff: cfg.autoPuff,
          ignoreInkLines: cfg.ignoreInkLines,
          mode,
        });
      }
      if (url) {
        updateRelight({
          depthMode: mode,
          depthDataUrl: url,
          regenerateBaseDepthSignal: Date.now(),
        });
        showToast(
          mode === 'v3_safetensors'
            ? 'Depth Anything V3 Local Weights Ready'
            : mode === 'v3_small_neural'
            ? 'Depth Anything V3-Small Computed'
            : 'Depth Anything V2 Fast Computed'
        );
      }
    } finally {
      setIsGeneratingDepth(false);
    }
  };

  const targetDepthPct = Math.round((cfg.sculptTargetDepth ?? 0.85) * 100);
  const gray255 = Math.round((cfg.sculptTargetDepth ?? 0.85) * 255);

  return (
    <div
      className="fixed z-40 inset-x-2 bottom-2 max-h-[54vh] lg:inset-x-auto lg:right-4 lg:top-16 lg:bottom-auto lg:w-[396px] lg:max-h-[calc(100vh-5rem)] mayan-panel p-3 text-[#e6c699] flex flex-col gap-2.5 select-none shadow-[0_18px_52px_rgba(0,0,0,0.92)] animate-in fade-in duration-150"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <MayanCornerBrackets size={14} color="#b89058" />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2c3532] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg mayan-well border border-[#5fd3ad]/40 flex items-center justify-center shrink-0">
            <Lightbulb size={14} className="text-[#5fd3ad]" />
          </div>
          <div className="min-w-0">
            <div className="font-mayan font-bold text-[11px] sm:text-xs text-[#f2fbf7] tracking-wider whitespace-nowrap">
              3D RELIGHT STUDIO
            </div>
            <div className="text-[9px] font-mono text-[#5fd3ad]/80 uppercase tracking-wider whitespace-nowrap">
              PBR · Cast Shadows · IBL
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => {
              resetRelightDepthCanvas(layer.id, layer.canvas.width, layer.canvas.height);
              onUpdateSettings({
                ...createDefaultRelightSettings(),
                layerId: layer.id,
                regenerateBaseDepthSignal: Date.now(),
              });
              showToast('Reset Relight Studio');
            }}
            title="Reset Relight Settings"
            className="p-1.5 rounded-lg mayan-btn-stone text-[#b89058] hover:text-white cursor-pointer"
          >
            <RotateCcw size={13} />
          </button>
          {onRasterize && (
            <button
              onClick={onRasterize}
              title="Bake lighting into pixel layer"
              className="mayan-btn-cta flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
            >
              <Sparkles size={12} />
              <span className="hidden sm:inline">Bake</span>
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              title="Done (Esc)"
              className="mayan-btn-jade flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
            >
              <Check size={12} />
              <span>Done</span>
            </button>
          )}
        </div>
      </div>

      {/* View Mode Strip */}
      <div className="grid grid-cols-6 gap-1 pb-0.5 shrink-0">
        {VIEW_MODES.map((vm) => (
          <button
            key={vm.id}
            onClick={() => updateRelight({ viewMode: vm.id })}
            className={`px-1 py-1 rounded-md text-[10px] font-semibold text-center truncate transition cursor-pointer ${
              cfg.viewMode === vm.id
                ? 'bg-[#164435] text-[#5fd3ad] border border-[#5fd3ad]/60 shadow-sm'
                : 'mayan-btn-stone text-[#e6c699]/75 hover:text-white'
            }`}
          >
            {vm.label}
          </button>
        ))}
      </div>

      {/* 4 Primary Studio Tabs */}
      <div className="grid grid-cols-4 gap-1 bg-[#0b0e0d] p-1 rounded-xl border border-[#23352e] shrink-0">
        {(
          [
            { id: 'lights', label: 'Lights', icon: <Lightbulb size={12} /> },
            { id: 'material', label: 'PBR / IBL', icon: <Globe size={12} /> },
            { id: 'depth', label: 'Depth', icon: <Layers size={12} /> },
            { id: 'presets', label: 'Presets', icon: <Sliders size={12} /> },
          ] as { id: StudioTab; label: string; icon: React.ReactNode }[]
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setStudioTab(tab.id);
              if (tab.id === 'depth') {
                updateRelight({ editSubMode: 'depth_sculpt' });
              } else if (cfg.editSubMode === 'depth_sculpt') {
                updateRelight({ editSubMode: 'lighting' });
              }
            }}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
              studioTab === tab.id
                ? 'bg-[#164435] text-[#5fd3ad] border border-[#5fd3ad]/50 shadow'
                : 'text-[#e6c699]/70 hover:text-white hover:bg-white/5'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="px-2.5 py-1 rounded-lg bg-[#164435]/90 border border-[#5fd3ad]/50 text-[#a7f3d0] text-[10px] font-mono text-center shrink-0">
          {statusMsg}
        </div>
      )}

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto pr-0.5 flex flex-col gap-2.5 min-h-0">
        {/* ─── TAB 1: LIGHTS & CAST SHADOWS ─── */}
        {studioTab === 'lights' && (
          <>
            {/* Light Selector Strip */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {lights.map((l) => {
                const isActive = l.id === activeLight?.id;
                return (
                  <button
                    key={l.id}
                    onClick={() => updateRelight({ activeLightId: l.id, editSubMode: 'lighting' })}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold transition cursor-pointer ${
                      isActive
                        ? 'bg-[#172822] text-white border border-[#5fd3ad] shadow'
                        : 'mayan-btn-stone text-[#e6c699]/80 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/50 shrink-0"
                      style={{ backgroundColor: l.color, boxShadow: `0 0 6px ${l.color}` }}
                    />
                    <span className="truncate max-w-[78px]">{l.name}</span>
                    <span className="text-[8px] font-mono uppercase opacity-65">
                      {l.type === 'directional' ? 'SUN' : l.type === 'spot' ? 'SPT' : l.type === 'rim' ? 'RIM' : 'PT'}
                    </span>
                  </button>
                );
              })}

              {lights.length < 6 && (
                <button
                  onClick={handleAddLight}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg mayan-btn-jade text-[10px] font-bold text-white cursor-pointer"
                  title="Add 3D Light (Up to 6)"
                >
                  <Plus size={12} />
                  <span>Add</span>
                </button>
              )}
            </div>

            {/* Active Light Card */}
            {activeLight && (
              <div className="flex flex-col gap-2.5 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="color"
                      value={activeLight.color}
                      onChange={(e) => updateActiveLight({ color: e.target.value })}
                      className="w-7 h-7 rounded-md cursor-pointer bg-transparent border border-[#b89058]/60 shrink-0"
                      title="Light Color"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#f2fbf7] truncate">{activeLight.name}</div>
                      <div className="text-[9px] font-mono text-[#5fd3ad]/80 uppercase">
                        {activeLight.color} · Drag orb on canvas
                      </div>
                    </div>
                  </div>
                  {lights.length > 1 && (
                    <button
                      onClick={() => handleRemoveLight(activeLight.id)}
                      className="p-1.5 rounded-lg mayan-btn-stone text-red-300 hover:border-red-400 cursor-pointer"
                      title="Delete Light"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>

                {/* Light Type Selector */}
                <div className="grid grid-cols-4 gap-1 bg-[#080a09] p-1 rounded-lg border border-white/5">
                  {LIGHT_TYPE_OPTIONS.map((opt) => {
                    const active = (activeLight.type || 'point') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          const zPatch =
                            opt.id === 'rim'
                              ? { z: -0.22 }
                              : activeLight.z < 0
                              ? { z: 0.25 }
                              : {};
                          updateActiveLight({ type: opt.id, ...zPatch });
                        }}
                        className={`flex items-center justify-center gap-1 py-1 rounded text-[10px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#164435] text-[#5fd3ad] border border-[#5fd3ad]/50'
                            : 'text-[#e6c699]/70 hover:text-white'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Core Light Sliders */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/70">
                      <span>Power</span>
                      <span className="font-mono text-[#5fd3ad]">{Math.round(activeLight.power * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={250}
                      value={Math.round(activeLight.power * 100)}
                      onChange={(e) => updateActiveLight({ power: Number(e.target.value) / 100 })}
                      className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/70">
                      <span>Elevation Z</span>
                      <span className="font-mono text-[#5fd3ad]">{activeLight.z.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={-50}
                      max={100}
                      value={Math.round(activeLight.z * 100)}
                      onChange={(e) => updateActiveLight({ z: Number(e.target.value) / 100 })}
                      className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                    />
                  </div>

                  {activeLight.type !== 'directional' && (
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px] text-white/70">
                        <span>Falloff Radius</span>
                        <span className="font-mono text-[#5fd3ad]">{Math.round(activeLight.radius * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={150}
                        value={Math.round(activeLight.radius * 100)}
                        onChange={(e) => updateActiveLight({ radius: Number(e.target.value) / 100 })}
                        className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                      />
                    </div>
                  )}

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/70">
                      <span>Diffusion Wrap</span>
                      <span className="font-mono text-[#5fd3ad]">
                        {Math.round((activeLight.diffusion ?? 0.4) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((activeLight.diffusion ?? 0.4) * 100)}
                      onChange={(e) => updateActiveLight({ diffusion: Number(e.target.value) / 100 })}
                      className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/70">
                      <span>Specular Gain</span>
                      <span className="font-mono text-[#5fd3ad]">
                        {Math.round((activeLight.specular ?? 0.35) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((activeLight.specular ?? 0.35) * 100)}
                      onChange={(e) => updateActiveLight({ specular: Number(e.target.value) / 100 })}
                      className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                    />
                  </div>

                  {activeLight.type === 'spot' && (
                    <>
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] text-amber-200/80">
                          <span>Spot Cone</span>
                          <span className="font-mono text-amber-300">{Math.round(activeLight.coneAngle ?? 55)}°</span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={120}
                          value={Math.round(activeLight.coneAngle ?? 55)}
                          onChange={(e) => updateActiveLight({ coneAngle: Number(e.target.value) })}
                          className="w-full h-1.5 accent-amber-400 cursor-pointer"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] text-amber-200/80">
                          <span>Cone Softness</span>
                          <span className="font-mono text-amber-300">
                            {Math.round((activeLight.coneSoftness ?? 0.4) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round((activeLight.coneSoftness ?? 0.4) * 100)}
                          onChange={(e) => updateActiveLight({ coneSoftness: Number(e.target.value) / 100 })}
                          className="w-full h-1.5 accent-amber-400 cursor-pointer"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Real-Time Ray-Marched Cast Shadows Section */}
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#f2fbf7]">Ray-Marched Cast Shadows</span>
                <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-semibold">
                  <input
                    type="checkbox"
                    checked={cfg.shadowsEnabled !== false}
                    onChange={(e) => updateRelight({ shadowsEnabled: e.target.checked })}
                    className="accent-[#5fd3ad] cursor-pointer"
                  />
                  <span className={cfg.shadowsEnabled !== false ? 'text-[#5fd3ad]' : 'text-white/50'}>
                    {cfg.shadowsEnabled !== false ? 'Enabled' : 'Off'}
                  </span>
                </label>
              </div>

              {cfg.shadowsEnabled !== false && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/70">
                      <span>Shadow Density</span>
                      <span className="font-mono text-[#5fd3ad]">
                        {Math.round((cfg.shadowStrength ?? 0.65) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((cfg.shadowStrength ?? 0.65) * 100)}
                      onChange={(e) => updateRelight({ shadowStrength: Number(e.target.value) / 100 })}
                      className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/70">
                      <span>Penumbra Softness</span>
                      <span className="font-mono text-[#5fd3ad]">
                        {Math.round((cfg.shadowSoftness ?? 0.45) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((cfg.shadowSoftness ?? 0.45) * 100)}
                      onChange={(e) => updateRelight({ shadowSoftness: Number(e.target.value) / 100 })}
                      className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ─── TAB 2: PBR MATERIAL & STUDIO IBL ENVIRONMENT ─── */}
        {studioTab === 'material' && (
          <>
            <div className="flex flex-col gap-2.5 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="text-[11px] font-bold text-[#f2fbf7]">PBR Surface Response (GGX)</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Roughness</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round((cfg.roughness ?? 0.42) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={100}
                    value={Math.round((cfg.roughness ?? 0.42) * 100)}
                    onChange={(e) => updateRelight({ roughness: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Metallic</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round((cfg.metallic ?? 0.08) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((cfg.metallic ?? 0.08) * 100)}
                    onChange={(e) => updateRelight({ metallic: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Subsurface (SSS)</span>
                    <span className="font-mono text-amber-300">{Math.round((cfg.subsurface ?? 0.16) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((cfg.subsurface ?? 0.16) * 100)}
                    onChange={(e) => updateRelight({ subsurface: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-amber-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Crevice AO (SSAO)</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round((cfg.aoStrength ?? 0.38) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((cfg.aoStrength ?? 0.38) * 100)}
                    onChange={(e) => updateRelight({ aoStrength: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Rim Boost</span>
                    <span className="font-mono text-cyan-300">{Math.round((cfg.rimBoost ?? 0.38) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round((cfg.rimBoost ?? 0.38) * 100)}
                    onChange={(e) => updateRelight({ rimBoost: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>3D Relief Height</span>
                    <span className="font-mono text-[#5fd3ad]">{(cfg.surfaceRelief ?? 1.2).toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={300}
                    value={Math.round((cfg.surfaceRelief ?? 1.2) * 100)}
                    onChange={(e) => updateRelight({ surfaceRelief: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Studio Environment Map (IBL) */}
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#f2fbf7]">Studio Environment Map (IBL)</span>
                <span className="text-[9px] font-mono text-[#5fd3ad]">
                  {RELIGHT_ENV_PRESETS.find((e) => e.id === cfg.envMapPreset)?.label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {RELIGHT_ENV_PRESETS.map((env) => {
                  const selected = cfg.envMapPreset === env.id;
                  return (
                    <button
                      key={env.id}
                      onClick={() => updateRelight({ envMapPreset: env.id })}
                      className={`flex flex-col gap-1 p-1.5 rounded-lg border text-left transition cursor-pointer ${
                        selected
                          ? 'border-[#5fd3ad] bg-[#164435]/50 shadow'
                          : 'border-[#2c3532] bg-[#080b0a] hover:border-[#b89058]/60'
                      }`}
                      title={env.description}
                    >
                      <div
                        className="w-full h-4 rounded-sm border border-white/15"
                        style={{ background: env.gradient }}
                      />
                      <span className="text-[9px] font-semibold text-[#f2fbf7] truncate">{env.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>IBL Intensity</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round((cfg.envIntensity ?? 0.34) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round((cfg.envIntensity ?? 0.34) * 100)}
                    onChange={(e) => updateRelight({ envIntensity: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Env Rotation</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round(cfg.envRotation ?? 0)}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={Math.round(cfg.envRotation ?? 0)}
                    onChange={(e) => updateRelight({ envRotation: Number(e.target.value) })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Ambient & Original Mix */}
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={cfg.ambientColor}
                    onChange={(e) => updateRelight({ ambientColor: e.target.value })}
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border border-white/25"
                    title="Ambient Fill Color"
                  />
                  <span className="text-[10px] font-semibold text-white/80">Ambient Fill</span>
                </div>
                <label className="flex items-center gap-1.5 text-[10px] text-white/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfg.respectSubjectAlpha !== false}
                    onChange={(e) => updateRelight({ respectSubjectAlpha: e.target.checked })}
                    className="accent-[#5fd3ad]"
                  />
                  <span>Clip to Subject Alpha</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Ambient Power</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round(cfg.ambientPower * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(cfg.ambientPower * 100)}
                    onChange={(e) => updateRelight({ ambientPower: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Original Light Mix</span>
                    <span className="font-mono text-[#5fd3ad]">{Math.round(cfg.originalLighting * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(cfg.originalLighting * 100)}
                    onChange={(e) => updateRelight({ originalLighting: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-[#5fd3ad] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* ─── TAB 3: DEPTH ANYTHING V3 & DIRECT DEPTH SCULPT ─── */}
        {studioTab === 'depth' && (
          <>
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#f2fbf7]">Depth Anything V3 Generator</span>
                <span className="text-[9px] font-mono text-[#5fd3ad]">
                  {isGeneratingDepth ? 'COMPUTING...' : cfg.depthMode || 'v3_small_neural'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  disabled={isGeneratingDepth}
                  onClick={() => handleRunDepthModel('v3_small_neural')}
                  className="px-2 py-1.5 rounded-lg mayan-btn-jade text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  DA3 Small
                </button>
                <button
                  disabled={isGeneratingDepth}
                  onClick={() => handleRunDepthModel('v3_safetensors')}
                  className="px-2 py-1.5 rounded-lg mayan-btn-stone text-[#5fd3ad] text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  Local Weights
                </button>
                <button
                  disabled={isGeneratingDepth}
                  onClick={() => handleRunDepthModel('v2_neural_fast')}
                  className="px-2 py-1.5 rounded-lg mayan-btn-stone text-[#e6c699] text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  DA2 Fast
                </button>
              </div>
            </div>

            {/* Quick Depth Map Adjustments */}
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="text-[11px] font-bold text-[#f2fbf7]">Depth Map Tone & Relief</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => {
                    const url = applyRelightDepthLighten(layer.id, 24, layer.canvas);
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast('Depth Lightened (+24)');
                    }
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Sun size={11} className="text-amber-300" />
                  <span>Lighten</span>
                </button>
                <button
                  onClick={() => {
                    const url = applyRelightDepthDarken(layer.id, 24, layer.canvas);
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast('Depth Darkened (-24)');
                    }
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Moon size={11} className="text-blue-300" />
                  <span>Darken</span>
                </button>
                <button
                  onClick={() => {
                    const url = applyRelightDepthContrast(layer.id, 1.35, layer.canvas);
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast('Depth Contrast +35%');
                    }
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Contrast size={11} className="text-[#5fd3ad]" />
                  <span>Contrast</span>
                </button>
                <button
                  onClick={() => {
                    const url = applyRelightDepthAutoLevels(layer.id, layer.canvas);
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast('Auto-Levels Normalized');
                    }
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Wand2 size={11} className="text-teal-300" />
                  <span>Auto-Level</span>
                </button>
                <button
                  onClick={() => {
                    const url = applyRelightDepthInvert(layer.id, layer.canvas);
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast('Depth Inverted');
                    }
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Zap size={11} className="text-purple-300" />
                  <span>Invert</span>
                </button>
                <button
                  onClick={() => {
                    const url = applyRelightDepthBlur(layer.id, 4, layer.canvas);
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast('Depth Bevel Smoothed');
                    }
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Droplets size={11} className="text-cyan-300" />
                  <span>Smooth</span>
                </button>
              </div>

              {/* Seed & Noise */}
              <div className="flex items-center gap-1.5 pt-1 border-t border-white/5 flex-wrap">
                <button
                  onClick={() => {
                    const nextSeed = Math.floor(Math.random() * 9999);
                    const url = applyRelightDepthSeed(layer.id, nextSeed, layer.canvas);
                    if (url) {
                      updateRelight({ depthSeed: nextSeed, depthDataUrl: url });
                      showToast(`Depth Seed #${nextSeed}`);
                    }
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg mayan-btn-stone text-[10px] font-semibold cursor-pointer"
                >
                  <Dices size={11} className="text-amber-300" />
                  <span>Randomize</span>
                </button>
                <select
                  value={noiseKind}
                  onChange={(e) => setNoiseKind(e.target.value as any)}
                  className="bg-[#080a09] text-[10px] text-white border border-[#2c3532] rounded px-1.5 py-1 cursor-pointer"
                >
                  <option value="micro_grit">Micro-Grit</option>
                  <option value="perlin">Organic Perlin</option>
                  <option value="chisel">Chisel Stone</option>
                </select>
                <input
                  type="range"
                  min={2}
                  max={50}
                  value={noiseAmount}
                  onChange={(e) => setNoiseAmount(Number(e.target.value))}
                  className="w-16 h-1.5 accent-cyan-400 cursor-pointer"
                />
                <button
                  onClick={() => {
                    const url = applyRelightDepthNoise(
                      layer.id,
                      { type: noiseKind, intensity: noiseAmount / 100 },
                      layer.canvas
                    );
                    if (url) {
                      updateRelight({ depthDataUrl: url });
                      showToast(`Applied ${noiseKind} (${noiseAmount}%)`);
                    }
                  }}
                  className="px-2 py-1 rounded-lg mayan-btn-jade text-white text-[10px] font-bold cursor-pointer"
                >
                  Noise
                </button>
              </div>
            </div>

            {/* Direct Canvas Depth Sculptor */}
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <BrushIcon size={12} className="text-amber-400" />
                  <span className="text-[11px] font-bold text-[#f2fbf7]">Canvas Depth Brush</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    disabled={!canUndoRelightDepth(layer.id)}
                    onClick={() => {
                      if (undoRelightDepth(layer.id)) {
                        const dc = getOrCreateRelightDepthCanvas(layer.id, layer.canvas.width, layer.canvas.height);
                        updateRelight({ depthDataUrl: dc.toDataURL() });
                      }
                    }}
                    className="p-1 rounded mayan-btn-stone disabled:opacity-30 cursor-pointer"
                    title="Undo Depth Stroke"
                  >
                    <Undo2 size={11} />
                  </button>
                  <button
                    disabled={!canRedoRelightDepth(layer.id)}
                    onClick={() => {
                      if (redoRelightDepth(layer.id)) {
                        const dc = getOrCreateRelightDepthCanvas(layer.id, layer.canvas.width, layer.canvas.height);
                        updateRelight({ depthDataUrl: dc.toDataURL() });
                      }
                    }}
                    className="p-1 rounded mayan-btn-stone disabled:opacity-30 cursor-pointer"
                    title="Redo Depth Stroke"
                  >
                    <Redo2 size={11} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => updateRelight({ sculptSmoothMode: false, editSubMode: 'depth_sculpt' })}
                  className={`py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    !cfg.sculptSmoothMode
                      ? 'bg-amber-500 text-black'
                      : 'mayan-btn-stone text-[#e6c699]/80'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/40"
                    style={{ backgroundColor: `rgb(${gray255}, ${gray255}, ${gray255})` }}
                  />
                  <span>Paint Height</span>
                </button>
                <button
                  onClick={() => updateRelight({ sculptSmoothMode: true, editSubMode: 'depth_sculpt' })}
                  className={`py-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                    cfg.sculptSmoothMode
                      ? 'bg-amber-500 text-black'
                      : 'mayan-btn-stone text-[#e6c699]/80'
                  }`}
                >
                  Smooth Blend
                </button>
              </div>

              {!cfg.sculptSmoothMode && (
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Height (Far ↔ Close)</span>
                    <span className="font-mono text-amber-300">{targetDepthPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={targetDepthPct}
                    onChange={(e) =>
                      updateRelight({
                        sculptTargetDepth: Number(e.target.value) / 100,
                        sculptSmoothMode: false,
                        editSubMode: 'depth_sculpt',
                      })
                    }
                    className="w-full h-2 rounded-lg cursor-pointer"
                    style={{
                      background: 'linear-gradient(to right, #000000 0%, #808080 50%, #ffffff 100%)',
                    }}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Softness</span>
                    <span className="font-mono text-amber-300">{Math.round((cfg.sculptSoftness ?? 0.75) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((cfg.sculptSoftness ?? 0.75) * 100)}
                    onChange={(e) => updateRelight({ sculptSoftness: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-amber-400 cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-white/70">
                    <span>Flow</span>
                    <span className="font-mono text-amber-300">{Math.round((cfg.sculptStrength ?? 0.35) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={Math.round((cfg.sculptStrength ?? 0.35) * 100)}
                    onChange={(e) => updateRelight({ sculptStrength: Number(e.target.value) / 100 })}
                    className="w-full h-1.5 accent-amber-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* ─── TAB 4: STUDIO LIGHTING PRESETS ─── */}
        {studioTab === 'presets' && (
          <div className="grid grid-cols-2 gap-2">
            {RELIGHT_STUDIO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => {
                  const mappedLights = preset.lights.map((l, idx) => ({
                    ...l,
                    id: `light_${idx + 1}_${Date.now()}`,
                  }));
                  updateRelight({
                    ambientColor: preset.ambientColor,
                    ambientPower: preset.ambientPower,
                    originalLighting: preset.originalLighting,
                    roughness: preset.roughness ?? cfg.roughness,
                    metallic: preset.metallic ?? cfg.metallic,
                    subsurface: preset.subsurface ?? cfg.subsurface,
                    aoStrength: preset.aoStrength ?? cfg.aoStrength,
                    rimBoost: preset.rimBoost ?? cfg.rimBoost,
                    shadowsEnabled: preset.shadowsEnabled ?? true,
                    shadowStrength: preset.shadowStrength ?? cfg.shadowStrength,
                    envMapPreset: preset.envMapPreset ?? cfg.envMapPreset,
                    envIntensity: preset.envIntensity ?? cfg.envIntensity,
                    lights: mappedLights,
                    activeLightId: mappedLights[0]?.id || 'light_1',
                    editSubMode: 'lighting',
                  });
                  showToast(`Loaded ${preset.name}`);
                }}
                className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#0c100f] border border-[#2c3532] hover:border-[#5fd3ad] text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#f2fbf7] truncate">{preset.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {preset.lights.map((l, idx) => (
                      <span
                        key={idx}
                        className="w-2.5 h-2.5 rounded-full border border-white/40"
                        style={{ backgroundColor: l.color, boxShadow: `0 0 6px ${l.color}` }}
                      />
                    ))}
                  </div>
                </div>
                <div className="text-[9px] font-mono text-[#e6c699]/70 flex items-center justify-between">
                  <span>{preset.lights.length} light{preset.lights.length > 1 ? 's' : ''}</span>
                  <span className="text-[#5fd3ad]/80">
                    {RELIGHT_ENV_PRESETS.find((e) => e.id === preset.envMapPreset)?.label || 'Studio'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
