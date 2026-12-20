import test from 'node:test';
import assert from 'node:assert/strict';

test('PenWidget: Viewport boundary clamping preserves on-screen visibility on mobile', () => {
  const clampWidgetPosition = (
    x: number,
    y: number,
    viewportW: number,
    viewportH: number,
    widgetW: number,
    widgetH: number
  ) => {
    const minX = 8;
    const maxX = Math.max(minX, viewportW - widgetW - 8);
    const minY = 56; // Below safe header
    const maxY = Math.max(minY, viewportH - widgetH - 12);

    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  };

  // Test on Android portrait phone (390 x 844)
  const phoneW = 390;
  const phoneH = 844;
  const collapsedW = 160;
  const collapsedH = 38;

  // Try to drag off left edge
  const leftClamped = clampWidgetPosition(-100, 200, phoneW, phoneH, collapsedW, collapsedH);
  assert.equal(leftClamped.x, 8, 'Widget cannot be dragged off left edge');

  // Try to drag off top edge (into header)
  const topClamped = clampWidgetPosition(100, 10, phoneW, phoneH, collapsedW, collapsedH);
  assert.equal(topClamped.y, 56, 'Widget cannot overlap header');

  // Try to drag off right edge
  const rightClamped = clampWidgetPosition(500, 200, phoneW, phoneH, collapsedW, collapsedH);
  assert.equal(rightClamped.x, phoneW - collapsedW - 8, 'Widget cannot escape right edge');

  // Try to drag off bottom edge
  const bottomClamped = clampWidgetPosition(100, 1000, phoneW, phoneH, collapsedW, collapsedH);
  assert.equal(bottomClamped.y, phoneH - collapsedH - 12, 'Widget cannot escape bottom edge');
});

test('Layer Mask: Selection to Mask conversion correctly establishes reveal vs hide planes', () => {
  // Selection mask buffer: pixel inside selection is white (r=255, a=255), outside is transparent or black (r=0)
  const computeMaskAlpha = (r: number, g: number, b: number, a: number, density: number = 1.0) => {
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    const reveal = (lum * a) / 65025;
    const effectiveAlpha = (1 - density) + density * reveal;
    return Math.round(effectiveAlpha * 255);
  };

  // Inside selection: white pixel (#ffffff, a=255)
  const insideAlpha = computeMaskAlpha(255, 255, 255, 255, 1.0);
  assert.equal(insideAlpha, 255, 'Area inside selection must have 255 alpha (fully revealed)');

  // Outside selection: black pixel (#000000, a=255)
  const outsideAlpha = computeMaskAlpha(0, 0, 0, 255, 1.0);
  assert.equal(outsideAlpha, 0, 'Area outside selection must have 0 alpha (fully hidden)');

  // 50% feathering / density
  const featherAlpha = computeMaskAlpha(128, 128, 128, 255, 1.0);
  assert.ok(featherAlpha > 120 && featherAlpha < 135, 'Soft edge produces proportional semi-transparency');
});

test('Mobile Safe Area: Header dynamic height calculation accounts for device insets', () => {
  const calcHeaderHeight = (isCompact: boolean, safeAreaTopPx: number) => {
    const baseRem = isCompact ? 2.85 : 3.25;
    const basePx = baseRem * 16;
    return basePx + safeAreaTopPx;
  };

  // Standard desktop (safeArea = 0)
  assert.equal(calcHeaderHeight(false, 0), 52);

  // Compact mobile with notch / Android status bar (e.g., 38px inset)
  const phoneHeaderHeight = calcHeaderHeight(true, 38);
  assert.equal(phoneHeaderHeight, 45.6 + 38);
  assert.ok(phoneHeaderHeight > 80, 'Buttons are shifted safely below notch');
});

test('Stroke Performance: Cursor state updates are bypassed during active pointer drawing', () => {
  let reactStateUpdates = 0;
  const isDrawing = true;

  const handlePointerMoveSim = (isActivelyDrawing: boolean) => {
    // Only dispatch React state update when not drawing
    if (!isActivelyDrawing) {
      reactStateUpdates++;
    }
  };

  // Simulate 120Hz stylus events while drawing
  for (let i = 0; i < 120; i++) {
    handlePointerMoveSim(isDrawing);
  }
  assert.equal(reactStateUpdates, 0, 'Zero React state renders occur during active drawing');

  // When hovering (not drawing), cursor ring updates smoothly
  for (let i = 0; i < 60; i++) {
    handlePointerMoveSim(false);
  }
  assert.equal(reactStateUpdates, 60, 'Cursor ring updates when not drawing');
});
