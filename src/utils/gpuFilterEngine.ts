/**
 * Shared Hardware WebGL2 / WebGL1 GPU Filter Pipeline
 *
 * Accelerates heavy real-time image filters (Chromatic Aberration, RGB Offset,
 * Motion Blur, Bloom, Unsharp Mask, Pixelate, Hue/Sat/Brightness) on the GPU
 * so 2K/4K adjustment sliders scrub smoothly at 60fps without blocking JS.
 * Automatically returns null if WebGL is unavailable so CPU fallbacks take over.
 */

export type GpuFilterMode =
  | 'chromatic_aberration'
  | 'rgb_offset'
  | 'motion_blur'
  | 'bloom'
  | 'pixelate'
  | 'unsharp_mask'
  | 'hsb_exposure';

export interface GpuFilterUniforms {
  modeId: number;
  p0: number;
  p1: number;
  p2: number;
  p3: number;
}

const FILTER_MODE_IDS: Record<GpuFilterMode, number> = {
  chromatic_aberration: 1,
  rgb_offset: 2,
  motion_blur: 3,
  bloom: 4,
  pixelate: 5,
  unsharp_mask: 6,
  hsb_exposure: 7,
};

/**
 * Pure uniform normalization helper (unit-testable without DOM/WebGL).
 */
export function computeGpuFilterUniforms(
  mode: GpuFilterMode,
  params: { p0?: number; p1?: number; p2?: number; p3?: number }
): GpuFilterUniforms {
  return {
    modeId: FILTER_MODE_IDS[mode],
    p0: Number.isFinite(params.p0) ? params.p0! : 0,
    p1: Number.isFinite(params.p1) ? params.p1! : 0,
    p2: Number.isFinite(params.p2) ? params.p2! : 0,
    p3: Number.isFinite(params.p3) ? params.p3! : 0,
  };
}

interface SharedGpuFilterContext {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  program: WebGLProgram;
  srcTex: WebGLTexture;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

let gpuCtx: SharedGpuFilterContext | null = null;
let gpuInitFailed = false;

const GPU_FILTER_VS = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const GPU_FILTER_FS = `
  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform vec2 u_res;
  uniform int u_mode;
  uniform vec4 u_params;

  vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
  }

  vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }

  void main() {
    vec4 src = texture2D(u_tex, v_uv);

    // 1: Chromatic Aberration (radial optical dispersion)
    if (u_mode == 1) {
      vec2 dir = v_uv - vec2(0.5);
      float strength = u_params.x * 0.04;
      vec2 shift = dir * strength;
      vec4 rSample = texture2D(u_tex, clamp(v_uv + shift, 0.0, 1.0));
      vec4 gSample = src;
      vec4 bSample = texture2D(u_tex, clamp(v_uv - shift, 0.0, 1.0));
      float a = max(gSample.a, max(rSample.a, bSample.a));
      gl_FragColor = vec4(rSample.r, gSample.g, bSample.b, a);
      return;
    }

    // 2: RGB Offset (x = rShiftUV, y = gShiftUV, z = bShiftUV)
    if (u_mode == 2) {
      vec4 rS = texture2D(u_tex, clamp(v_uv + vec2(u_params.x, 0.0), 0.0, 1.0));
      vec4 gS = texture2D(u_tex, clamp(v_uv + vec2(u_params.y, 0.0), 0.0, 1.0));
      vec4 bS = texture2D(u_tex, clamp(v_uv + vec2(u_params.z, 0.0), 0.0, 1.0));
      float a = max(src.a, max(rS.a, max(gS.a, bS.a)));
      gl_FragColor = vec4(rS.r, gS.g, bS.b, a);
      return;
    }

    // 3: Directional Motion Blur (x = distPx, y = cosA, z = sinA)
    if (u_mode == 3) {
      float distPx = u_params.x;
      vec2 stepUv = vec2(u_params.y, u_params.z) * (distPx / max(vec2(1.0), u_res));
      vec4 acc = vec4(0.0);
      float totalW = 0.0;
      for (int i = -7; i <= 7; i++) {
        float fi = float(i) / 7.0;
        float w = 1.0 - abs(fi) * 0.45;
        vec2 uv = clamp(v_uv + stepUv * fi, 0.0, 1.0);
        acc += texture2D(u_tex, uv) * w;
        totalW += w;
      }
      gl_FragColor = acc / max(0.0001, totalW);
      return;
    }

    // 4: Bloom Glow (x = intensity 0..2, y = threshold 0..1, z = radiusPx)
    if (u_mode == 4) {
      float intensity = u_params.x;
      float thresh = u_params.y;
      float rad = max(2.0, u_params.z);
      vec2 texel = rad / max(vec2(1.0), u_res);
      vec3 bloomAcc = vec3(0.0);
      float wSum = 0.0;
      for (int ix = -2; ix <= 2; ix++) {
        for (int iy = -2; iy <= 2; iy++) {
          vec2 off = vec2(float(ix), float(iy)) * texel * 0.55;
          vec4 s = texture2D(u_tex, clamp(v_uv + off, 0.0, 1.0));
          float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
          float mask = smoothstep(thresh, min(1.0, thresh + 0.25), lum) * s.a;
          float w = 1.0 / (1.0 + float(ix * ix + iy * iy) * 0.45);
          bloomAcc += s.rgb * mask * w;
          wSum += w;
        }
      }
      vec3 glow = (bloomAcc / max(0.001, wSum)) * intensity * 1.45;
      gl_FragColor = vec4(clamp(src.rgb + glow, 0.0, 1.0), src.a);
      return;
    }

    // 5: Pixelate / Mosaic (x = cellSizePx)
    if (u_mode == 5) {
      float cell = max(1.0, u_params.x);
      vec2 grid = max(vec2(1.0), floor(u_res / cell));
      vec2 qUv = (floor(v_uv * grid) + 0.5) / grid;
      gl_FragColor = texture2D(u_tex, clamp(qUv, 0.0, 1.0));
      return;
    }

    // 6: Unsharp Mask / Sharpen (x = amount 0..3, y = radiusPx, z = threshold 0..1)
    if (u_mode == 6) {
      float amount = u_params.x;
      vec2 texel = max(1.0, u_params.y) / max(vec2(1.0), u_res);
      float thresh = u_params.z;
      vec3 blur = (
        texture2D(u_tex, clamp(v_uv + vec2(-texel.x, -texel.y), 0.0, 1.0)).rgb +
        texture2D(u_tex, clamp(v_uv + vec2(0.0, -texel.y), 0.0, 1.0)).rgb * 2.0 +
        texture2D(u_tex, clamp(v_uv + vec2(texel.x, -texel.y), 0.0, 1.0)).rgb +
        texture2D(u_tex, clamp(v_uv + vec2(-texel.x, 0.0), 0.0, 1.0)).rgb * 2.0 +
        src.rgb * 4.0 +
        texture2D(u_tex, clamp(v_uv + vec2(texel.x, 0.0), 0.0, 1.0)).rgb * 2.0 +
        texture2D(u_tex, clamp(v_uv + vec2(-texel.x, texel.y), 0.0, 1.0)).rgb +
        texture2D(u_tex, clamp(v_uv + vec2(0.0, texel.y), 0.0, 1.0)).rgb * 2.0 +
        texture2D(u_tex, clamp(v_uv + vec2(texel.x, texel.y), 0.0, 1.0)).rgb
      ) / 16.0;
      vec3 diff = src.rgb - blur;
      float mag = length(diff);
      vec3 sharp = mag > thresh ? src.rgb + diff * amount : src.rgb;
      gl_FragColor = vec4(clamp(sharp, 0.0, 1.0), src.a);
      return;
    }

    // 7: HSB / Exposure (x = hueShift -0.5..0.5, y = satScale 0..2, z = brightness -1..1, w = exposureEV)
    if (u_mode == 7) {
      vec3 hsv = rgb2hsv(src.rgb);
      hsv.x = fract(hsv.x + u_params.x);
      hsv.y = clamp(hsv.y * u_params.y, 0.0, 1.0);
      vec3 rgb = hsv2rgb(hsv);
      rgb = rgb * pow(2.0, u_params.w) + vec3(u_params.z);
      gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), src.a);
      return;
    }

    gl_FragColor = src;
  }
`;

function getGpuFilterContext(): SharedGpuFilterContext | null {
  if (gpuInitFailed || typeof document === 'undefined') return null;
  if (gpuCtx && !gpuCtx.gl.isContextLost()) return gpuCtx;

  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true }) ||
      canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true })) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;

    if (!gl) {
      gpuInitFailed = true;
      return null;
    }

    const compile = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, GPU_FILTER_VS);
    const fs = compile(gl.FRAGMENT_SHADER, GPU_FILTER_FS);
    if (!vs || !fs) {
      gpuInitFailed = true;
      return null;
    }

    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gpuInitFailed = true;
      return null;
    }

    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const srcTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    gpuCtx = {
      canvas,
      gl,
      program,
      srcTex,
      uniforms: {
        u_tex: gl.getUniformLocation(program, 'u_tex'),
        u_res: gl.getUniformLocation(program, 'u_res'),
        u_mode: gl.getUniformLocation(program, 'u_mode'),
        u_params: gl.getUniformLocation(program, 'u_params'),
      },
    };
    return gpuCtx;
  } catch {
    gpuInitFailed = true;
    return null;
  }
}

export function isGpuFilterSupported(): boolean {
  return getGpuFilterContext() !== null;
}

/**
 * Runs a single-pass GPU filter on `src` and returns a freshly drawn 2D canvas,
 * or `null` if GPU acceleration is unavailable (caller seamlessly falls back to CPU).
 */
export function runGpuFilterPass(
  src: HTMLCanvasElement,
  mode: GpuFilterMode,
  params: { p0?: number; p1?: number; p2?: number; p3?: number }
): HTMLCanvasElement | null {
  const ctx = getGpuFilterContext();
  if (!ctx) return null;

  const w = src.width;
  const h = src.height;
  if (w === 0 || h === 0) return null;

  try {
    const { gl, canvas: glCanvas, program, srcTex, uniforms } = ctx;
    if (glCanvas.width !== w || glCanvas.height !== h) {
      glCanvas.width = w;
      glCanvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.uniform1i(uniforms.u_tex, 0);

    const u = computeGpuFilterUniforms(mode, params);
    gl.uniform2f(uniforms.u_res, w, h);
    gl.uniform1i(uniforms.u_mode, u.modeId);
    gl.uniform4f(uniforms.u_params, u.p0, u.p1, u.p2, u.p3);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const outCtx = out.getContext('2d', { willReadFrequently: true });
    if (!outCtx) return null;
    outCtx.drawImage(glCanvas, 0, 0);
    return out;
  } catch {
    return null;
  }
}
