import { Layer } from '../types/canvas';

/**
 * Memory-Smart Delta History Engine
 *
 * Instead of cloning every layer canvas in the document on every brush stroke
 * (which allocates N * W * H * 4 bytes per stroke), pixel-level edits store
 * a targeted single-layer delta snapshot. Structural operations (layer add,
 * delete, reorder, merge, resize) store a full structural snapshot.
 */

export interface PixelDeltaHistoryEntry {
  kind: 'pixel_delta';
  layerId: string;
  isMask: boolean;
  canvasSnapshot: HTMLCanvasElement;
  activeLayerId: string;
  byteSize: number;
}

export interface StructuralHistoryEntry {
  kind: 'structural';
  layersSnapshot: Layer[];
  activeLayerId: string;
  byteSize: number;
}

export type HistoryEntry = PixelDeltaHistoryEntry | StructuralHistoryEntry;

export function cloneCanvasBitmap(src: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = src.width;
  copy.height = src.height;
  const ctx = copy.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0);
  }
  return copy;
}

export function estimateCanvasBytes(canvas: { width: number; height: number }): number {
  return Math.max(0, canvas.width) * Math.max(0, canvas.height) * 4;
}

export function estimateLayerBytes(layer: Layer): number {
  let bytes = estimateCanvasBytes(layer.canvas);
  if (layer.mask?.canvas) {
    bytes += estimateCanvasBytes(layer.mask.canvas);
  }
  if (layer.smartLayers) {
    for (const sub of layer.smartLayers) {
      bytes += estimateLayerBytes(sub);
    }
  }
  return bytes;
}

/**
 * Creates a lightweight single-layer pixel delta entry for painting / masking strokes.
 */
export function createPixelDeltaEntry(
  layers: Layer[],
  layerId: string,
  activeLayerId: string,
  isMask = false
): PixelDeltaHistoryEntry | null {
  const target = layers.find((l) => l.id === layerId);
  if (!target) return null;

  const sourceCanvas = isMask && target.mask?.canvas ? target.mask.canvas : target.canvas;
  if (!sourceCanvas) return null;

  const snapshot = cloneCanvasBitmap(sourceCanvas);
  return {
    kind: 'pixel_delta',
    layerId,
    isMask: Boolean(isMask && target.mask?.canvas),
    canvasSnapshot: snapshot,
    activeLayerId,
    byteSize: estimateCanvasBytes(snapshot),
  };
}

/**
 * Creates a structural snapshot entry for layer reordering, additions, deletions, or merges.
 */
export function createStructuralEntry(
  layers: Layer[],
  activeLayerId: string,
  cloneLayerFn: (layer: Layer) => Layer
): StructuralHistoryEntry {
  const cloned = layers.map(cloneLayerFn);
  const byteSize = cloned.reduce((acc, l) => acc + estimateLayerBytes(l), 0);
  return {
    kind: 'structural',
    layersSnapshot: cloned,
    activeLayerId,
    byteSize,
  };
}

/**
 * Trims a history stack based on both maximum entry count and a soft RAM budget (MB).
 */
export function trimHistoryStack(
  stack: HistoryEntry[],
  maxEntries: number,
  maxMegabytes: number
): void {
  const maxBytes = maxMegabytes * 1024 * 1024;
  while (stack.length > maxEntries) {
    stack.shift();
  }
  let totalBytes = stack.reduce((sum, entry) => sum + entry.byteSize, 0);
  while (stack.length > 3 && totalBytes > maxBytes) {
    const evicted = stack.shift();
    if (evicted) totalBytes -= evicted.byteSize;
  }
}

export function getHistoryMemoryStats(stack: HistoryEntry[]): {
  entries: number;
  pixelDeltas: number;
  structural: number;
  totalMB: number;
} {
  let pixelDeltas = 0;
  let structural = 0;
  let totalBytes = 0;
  for (const e of stack) {
    if (e.kind === 'pixel_delta') pixelDeltas++;
    else structural++;
    totalBytes += e.byteSize;
  }
  return {
    entries: stack.length,
    pixelDeltas,
    structural,
    totalMB: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
  };
}

/**
 * Applies a history entry (used symmetrically for both Undo and Redo) and returns
 * the inverse entry to push onto the opposite stack + the updated layer array.
 */
export function applyHistoryTransition(
  currentLayers: Layer[],
  currentActiveLayerId: string,
  entry: HistoryEntry,
  cloneLayerFn: (layer: Layer) => Layer
): {
  nextLayers: Layer[];
  nextActiveLayerId: string;
  inverseEntry: HistoryEntry;
} {
  if (entry.kind === 'pixel_delta') {
    const targetIdx = currentLayers.findIndex((l) => l.id === entry.layerId);
    if (targetIdx !== -1) {
      const targetLayer = currentLayers[targetIdx];
      const targetCanvas =
        entry.isMask && targetLayer.mask?.canvas ? targetLayer.mask.canvas : targetLayer.canvas;

      // Capture current bitmap before overwriting so redo/undo can restore cleanly
      const inverseSnapshot = cloneCanvasBitmap(targetCanvas);
      const inverseEntry: PixelDeltaHistoryEntry = {
        kind: 'pixel_delta',
        layerId: entry.layerId,
        isMask: entry.isMask,
        canvasSnapshot: inverseSnapshot,
        activeLayerId: currentActiveLayerId,
        byteSize: estimateCanvasBytes(inverseSnapshot),
      };

      const targetCtx = targetCanvas.getContext('2d', { willReadFrequently: true });
      if (targetCtx) {
        if (
          targetCanvas.width !== entry.canvasSnapshot.width ||
          targetCanvas.height !== entry.canvasSnapshot.height
        ) {
          targetCanvas.width = entry.canvasSnapshot.width;
          targetCanvas.height = entry.canvasSnapshot.height;
        }
        targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
        targetCtx.drawImage(entry.canvasSnapshot, 0, 0);
      }

      // Shallow-clone layer array & touched layer so React state updates cleanly
      const nextLayers = [...currentLayers];
      nextLayers[targetIdx] = { ...targetLayer };

      return {
        nextLayers,
        nextActiveLayerId: entry.activeLayerId,
        inverseEntry,
      };
    }
  }

  // Structural fallback (or if target layer no longer exists)
  const inverseEntry = createStructuralEntry(currentLayers, currentActiveLayerId, cloneLayerFn);
  const restoredLayers =
    entry.kind === 'structural'
      ? entry.layersSnapshot.map(cloneLayerFn)
      : currentLayers.map(cloneLayerFn);

  return {
    nextLayers: restoredLayers,
    nextActiveLayerId: entry.activeLayerId,
    inverseEntry,
  };
}
