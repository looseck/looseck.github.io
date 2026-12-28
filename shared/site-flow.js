/* ==========================================================================
   Site backdrop — flowing neon current field (pure WebGL, no dependencies)
   --------------------------------------------------------------------------
   A single full-screen fragment shader draws slow topographic neon streams
   over the blue-black backdrop. It is intentionally subtle, runs at 60fps
   everywhere (including game routes), pauses only on hidden tabs, renders at
   a reduced internal resolution on phones, and respects prefers-reduced-motion.
   If WebGL is unavailable the CSS orbs still provide a lightweight drifting
   fallback.
   ========================================================================== */

const VERTEX_SOURCE = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SOURCE = `
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform float uIntensity;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(0.16666666666, 0.33333333333);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 3; i++) {
    value += amplitude * snoise(p);
    p = p * 2.02 + vec3(11.7, 5.3, 1.9);
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.xy;
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution.xy) / uResolution.y;
  float aspect = uResolution.x / uResolution.y;
  vec2 ptr = (uPointer - 0.5) * vec2(aspect, 1.0);

  float t = uTime;
  float dp = length(p - ptr);

  vec2 warp = vec2(
    sin(p.y * 2.3 + t * 0.16 + p.x * 0.6),
    cos(p.x * 2.0 - t * 0.13 + p.y * 0.7)
  );
  vec3 q = vec3((p + warp * 0.1) * vec2(1.28, 1.72) + vec2(0.0, t * 0.018), t * 0.055);
  float n = fbm(q);

  // A soft local ripple follows the pointer, like touching a pool of current.
  n += 0.11 * sin(dp * 20.0 - t * 1.7) * exp(-dp * 3.6);

  // Primary topographic stream lines.
  float field = n * 2.3 + sin(p.x * 1.15 + p.y * 0.8 + t * 0.12) * 0.22;
  float bands = abs(fract(field) - 0.5);
  float lineMain = pow(smoothstep(0.075, 0.0, bands), 2.2);

  // Finer secondary filaments add the terminal-grid texture.
  float fieldFine = n * 5.4 - p.y * 1.6 + sin(t * 0.08 + p.x * 0.5) * 0.2;
  float bandsFine = abs(fract(fieldFine) - 0.5);
  float lineFine = pow(smoothstep(0.032, 0.0, bandsFine), 2.0);

  // Broad aurora wash.
  float wash = smoothstep(-0.25, 0.65, n) * 0.5 + 0.5;

  float hue = clamp(0.5 + 0.5 * sin(p.x * 1.05 - p.y * 0.75 + n * 1.9 + 0.7 + t * 0.025), 0.0, 1.0);
  // Palette comes from the active appearance theme (--theme-flow-*-rgb).
  vec3 col = mix(uColorB, uColorA, smoothstep(0.05, 0.72, hue));
  col = mix(col, uColorC, smoothstep(0.55, 0.95, hue) * 0.74);
  col = mix(col, uColorA, smoothstep(0.88, 1.0, hue) * 0.22);

  float pointerGlow = exp(-dp * dp * 6.5);
  float vignette = smoothstep(1.08, 0.24, length(p * vec2(0.78, 1.0)));

  float alphaLines = lineMain * 0.2 + lineFine * 0.06;
  float alphaWash = 0.04 + wash * 0.04;
  float alphaGlow = pointerGlow * 0.085;
  float alpha = (alphaLines + alphaWash + alphaGlow) * uIntensity * vignette;

  // Subtle grain avoids gradient banding in the dark scene.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453 + t) - 0.5;
  alpha += grain * 0.012 * uIntensity;
  alpha = clamp(alpha, 0.0, 0.55);

  vec3 outColor = col + vec3(0.12) * (lineMain + pointerGlow * 0.8);
  gl_FragColor = vec4(outColor * alpha, alpha);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[LOOSECK] Site flow shader failed:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }

  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[LOOSECK] Site flow program failed:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function initSiteFlow(canvas = document.querySelector('[data-site-flow]')) {
  if (!canvas) return null;

  const reducedMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedMedia.matches;
  let gl = null;
  let program = null;
  let buffer = null;
  let positionLocation = -1;
  let uniforms = null;
  const flowColors = {
    a: [100 / 255, 231 / 255, 255 / 255],
    b: [96 / 255, 146 / 255, 255 / 255],
    c: [168 / 255, 124 / 255, 255 / 255]
  };

  function parseFlowColor(name, fallback) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
    const nums = String(raw || '').split(',').map((part) => Number(part.trim()));
    if (nums.length !== 3 || !nums.every((num) => Number.isFinite(num) && num >= 0 && num <= 255)) {
      return fallback;
    }
    return nums.map((num) => num / 255);
  }

  function syncFlowColors() {
    flowColors.a = parseFlowColor('--theme-flow-a-rgb', flowColors.a);
    flowColors.b = parseFlowColor('--theme-flow-b-rgb', flowColors.b);
    flowColors.c = parseFlowColor('--theme-flow-c-rgb', flowColors.c);
  }

  try {
    gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power'
    });
  } catch {
    gl = null;
  }

  if (!gl) {
    canvas.classList.add('is-unavailable');
    return null;
  }

  function initGL() {
    if (!gl) return false;
    program = createProgram(gl);
    if (!program) return false;

    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    positionLocation = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    uniforms = {
      resolution: gl.getUniformLocation(program, 'uResolution'),
      time: gl.getUniformLocation(program, 'uTime'),
      pointer: gl.getUniformLocation(program, 'uPointer'),
      intensity: gl.getUniformLocation(program, 'uIntensity'),
      colorA: gl.getUniformLocation(program, 'uColorA'),
      colorB: gl.getUniformLocation(program, 'uColorB'),
      colorC: gl.getUniformLocation(program, 'uColorC')
    };
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }

  if (!initGL()) {
    canvas.classList.add('is-unavailable');
    return null;
  }

  canvas.classList.add('is-live');

  let rafId = 0;
  let lastDraw = 0;
  let elapsed = 0;
  let width = 0;
  let height = 0;
  let destroyed = false;
  let contextLost = false;

  const reducePointer = window.matchMedia('(hover: none)');
  const pointer = { x: 0.5, y: 0.6 };
  const pointerTarget = { x: 0.5, y: 0.6 };
  let pointerAttached = false;

  function isStaticReading() {
    return document.documentElement.dataset.contrast === 'high';
  }

  function shouldRun() {
    if (destroyed || reduced || isStaticReading() || contextLost || !gl) return false;
    return !document.hidden;
  }

  function resize() {
    if (!gl) return;
    const cssWidth = Math.max(1, window.innerWidth);
    const cssHeight = Math.max(1, window.innerHeight);
    const mobile = cssWidth < 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.0);
    const quality = mobile ? 0.72 : 0.75;
    const scale = Math.max(0.5, dpr * quality);
    const nextWidth = Math.max(1, Math.round(cssWidth * scale));
    const nextHeight = Math.max(1, Math.round(cssHeight * scale));

    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  }

  function draw(now) {
    if (!gl || !program || !uniforms || positionLocation < 0) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform2f(uniforms.resolution, width, height);
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
    gl.uniform1f(uniforms.intensity, 0.84);
    gl.uniform3fv(uniforms.colorA, flowColors.a);
    gl.uniform3fv(uniforms.colorB, flowColors.b);
    gl.uniform3fv(uniforms.colorC, flowColors.c);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    rafId = 0;
    if (!shouldRun()) return;

    // Run at 60fps on every display, including 120Hz screens where rAF fires
    // twice as often; also keep rendering on game routes.
    const frameInterval = 1000 / 60;
    if (lastDraw && now - lastDraw < frameInterval - 1) {
      schedule();
      return;
    }

    const dt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 1 / 60;
    lastDraw = now;
    elapsed += dt;

    // Frame-rate independent pointer easing so the ripple keeps its feel.
    const follow = 1 - Math.pow(1 - 0.045, dt * 60);
    pointer.x += (pointerTarget.x - pointer.x) * follow;
    pointer.y += (pointerTarget.y - pointer.y) * follow;

    draw(now);
    schedule();
  }

  function schedule() {
    if (rafId || !shouldRun()) return;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastDraw = 0;
  }

  function syncRun() {
    if (shouldRun()) {
      canvas.dataset.flowState = 'running';
      schedule();
    } else {
      stop();
      canvas.dataset.flowState = 'paused';
      if ((reduced || isStaticReading()) && gl) {
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
  }

  function onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    pointerTarget.x = event.clientX / Math.max(1, window.innerWidth);
    pointerTarget.y = 1 - event.clientY / Math.max(1, window.innerHeight);
  }

  function onPointerReset() {
    pointerTarget.x = 0.5;
    pointerTarget.y = 0.6;
  }

  function attachPointer() {
    if (pointerAttached || reducePointer.matches) return;
    pointerAttached = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerReset, { passive: true });
  }

  function detachPointer() {
    if (!pointerAttached) return;
    pointerAttached = false;
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerReset);
    onPointerReset();
  }

  function onResize() {
    resize();
    schedule();
  }

  function onReducedChange() {
    reduced = reducedMedia.matches;
    if (reduced) stop();
    syncRun();
  }

  function onVisibility() {
    syncRun();
  }

  function onContextLost(event) {
    event.preventDefault();
    contextLost = true;
    stop();
    canvas.classList.remove('is-live');
    canvas.dataset.flowState = 'lost';
  }

  function onContextRestored() {
    contextLost = false;
    if (initGL()) {
      syncFlowColors();
      canvas.classList.add('is-live');
      width = 0;
      height = 0;
      resize();
      syncRun();
    }
  }

  syncFlowColors();
  function onAppearanceChange() {
    syncFlowColors();
    syncRun();
    if (shouldRun()) {
      attachPointer();
      draw(performance.now());
    }
  }
  window.addEventListener('appearancechange', onAppearanceChange);
  resize();
  if (!shouldRun()) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    canvas.dataset.flowState = 'paused';
  } else {
    attachPointer();
    syncRun();
  }

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pointerdown', attachPointer, { passive: true });
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  if (typeof reducedMedia.addEventListener === 'function') {
    reducedMedia.addEventListener('change', onReducedChange);
  } else {
    reducedMedia.addListener(onReducedChange);
  }

  return {
    destroy() {
      destroyed = true;
      stop();
      detachPointer();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointerdown', attachPointer);
      window.removeEventListener('appearancechange', onAppearanceChange);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (typeof reducedMedia.removeEventListener === 'function') {
        reducedMedia.removeEventListener('change', onReducedChange);
      }
    }
  };
}