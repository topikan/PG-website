"use client";

import { useEffect, useRef } from "react";

/*
  Интерактивный дым: настоящая симуляция жидкости на WebGL2
  (адвекция, завихрённость, давление). Курсор толкает и закручивает дым,
  по краям и снизу экрана дым постоянно поднимается сам.
  Холст накладывается на фон в режиме «экран»: чёрное прозрачно, дым светится.
  Нет WebGL2 или включено «уменьшить движение» — остаётся статичный фон.
*/

const SIM_RES = 128;
const DYE_RES_DESKTOP = 256; // ниже разрешение — мягче края, меньше «водяных» прожилок
const DYE_RES_MOBILE = 160;
const DENSITY_DISSIPATION = 0.9; // дым быстрее рассеивается
const VELOCITY_DISSIPATION = 1.6; // движение быстро гаснет, без долгих водоворотов
const PRESSURE = 0.8;
const PRESSURE_ITERATIONS = 20;
const CURL = 4; // слабые завихрения: дым клубится, а не закручивается в спирали
const SPLAT_RADIUS = 0.6; // в процентах экрана
const SPLAT_FORCE = 1400; // курсор мягко раздвигает дым
const RISE = 18; // дым медленно поднимается вверх

const baseVertex = `
  precision highp float;
  attribute vec2 aPosition;
  varying vec2 vUv, vL, vR, vT, vB;
  uniform vec2 texelSize;
  void main () {
    vUv = aPosition * 0.5 + 0.5;
    vL = vUv - vec2(texelSize.x, 0.0);
    vR = vUv + vec2(texelSize.x, 0.0);
    vT = vUv + vec2(0.0, texelSize.y);
    vB = vUv - vec2(0.0, texelSize.y);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }`;

const frag = {
  clear: `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform float value;
    void main () { gl_FragColor = value * texture2D(uTexture, vUv); }`,
  display: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform vec2 texelSize;
    void main () {
      // лёгкое размытие: у дыма нет резких краёв
      vec2 o = texelSize * 1.5;
      vec3 c = texture2D(uTexture, vUv).rgb * 0.36;
      c += (texture2D(uTexture, vUv + vec2(o.x, 0.0)).rgb + texture2D(uTexture, vUv - vec2(o.x, 0.0)).rgb
          + texture2D(uTexture, vUv + vec2(0.0, o.y)).rgb + texture2D(uTexture, vUv - vec2(0.0, o.y)).rgb) * 0.12;
      c += (texture2D(uTexture, vUv + o).rgb + texture2D(uTexture, vUv - o).rgb
          + texture2D(uTexture, vUv + vec2(o.x, -o.y)).rgb + texture2D(uTexture, vUv + vec2(-o.x, o.y)).rgb) * 0.04;
      c = c / (1.0 + c * 0.9); // мягкое ограничение яркости
      gl_FragColor = vec4(c, 1.0);
    }`,
  splat: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec3 color;
    uniform vec2 point;
    uniform float radius;
    void main () {
      vec2 p = vUv - point.xy;
      p.x *= aspectRatio;
      vec3 splat = exp(-dot(p, p) / radius) * color;
      vec3 base = texture2D(uTarget, vUv).xyz;
      gl_FragColor = vec4(base + splat, 1.0);
    }`,
  advection: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2 texelSize;
    uniform float dt;
    uniform float dissipation;
    uniform float rise;
    void main () {
      vec2 coord = vUv - dt * (texture2D(uVelocity, vUv).xy + vec2(0.0, rise)) * texelSize;
      vec4 result = texture2D(uSource, coord);
      float decay = 1.0 + dissipation * dt;
      gl_FragColor = result / decay;
    }`,
  divergence: `
    precision mediump float;
    varying vec2 vUv, vL, vR, vT, vB;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uVelocity, vL).x;
      float R = texture2D(uVelocity, vR).x;
      float T = texture2D(uVelocity, vT).y;
      float B = texture2D(uVelocity, vB).y;
      vec2 C = texture2D(uVelocity, vUv).xy;
      if (vL.x < 0.0) { L = -C.x; }
      if (vR.x > 1.0) { R = -C.x; }
      if (vT.y > 1.0) { T = -C.y; }
      if (vB.y < 0.0) { B = -C.y; }
      gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,
  curl: `
    precision mediump float;
    varying vec2 vUv, vL, vR, vT, vB;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uVelocity, vL).y;
      float R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x;
      float B = texture2D(uVelocity, vB).x;
      gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
    }`,
  vorticity: `
    precision highp float;
    varying vec2 vUv, vL, vR, vT, vB;
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform float curl;
    uniform float dt;
    void main () {
      float L = texture2D(uCurl, vL).x;
      float R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x;
      float B = texture2D(uCurl, vB).x;
      float C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001;
      force *= curl * C;
      force.y *= -1.0;
      vec2 vel = texture2D(uVelocity, vUv).xy + force * dt;
      vel = min(max(vel, -1000.0), 1000.0);
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }`,
  pressure: `
    precision mediump float;
    varying vec2 vUv, vL, vR, vT, vB;
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    void main () {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      float div = texture2D(uDivergence, vUv).x;
      gl_FragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
    }`,
  gradient: `
    precision mediump float;
    varying vec2 vUv, vL, vR, vT, vB;
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      vec2 vel = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }`,
};

type GL = WebGL2RenderingContext;
type Prog = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type FBO = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; texel: [number, number]; attach: (id: number) => number };
type DFBO = { read: FBO; write: FBO; swap: () => void; w: number; h: number; texel: [number, number] };

function startSmoke(canvas: HTMLCanvasElement, mobile: boolean): (() => void) | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: false,
  }) as GL | null;
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, baseVertex);
  const makeProg = (fsSrc: string): Prog => {
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.bindAttribLocation(p, 0, "aPosition");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
    const u: Prog["u"] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { program: p, u };
  };

  const P = {
    clear: makeProg(frag.clear),
    display: makeProg(frag.display),
    splat: makeProg(frag.splat),
    advection: makeProg(frag.advection),
    divergence: makeProg(frag.divergence),
    curl: makeProg(frag.curl),
    vorticity: makeProg(frag.vorticity),
    pressure: makeProg(frag.pressure),
    gradient: makeProg(frag.gradient),
  };

  // полноэкранный прямоугольник
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const blit = (target: FBO | null) => {
    if (target) {
      gl.viewport(0, 0, target.w, target.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    } else {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  const createFBO = (w: number, h: number): FBO => {
    gl.activeTexture(gl.TEXTURE0);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return {
      tex,
      fbo,
      w,
      h,
      texel: [1 / w, 1 / h],
      attach: (id) => {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        return id;
      },
    };
  };
  const createDFBO = (w: number, h: number): DFBO => {
    const d = {
      read: createFBO(w, h),
      write: createFBO(w, h),
      w,
      h,
      texel: [1 / w, 1 / h] as [number, number],
      swap() {
        const t = d.read;
        d.read = d.write;
        d.write = t;
      },
    };
    return d;
  };

  const getRes = (res: number) => {
    let aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspect < 1) aspect = 1 / aspect;
    const min = Math.round(res);
    const max = Math.round(res * aspect);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { w: max, h: min } : { w: min, h: max };
  };

  const resizeCanvas = () => {
    const scale = Math.min(window.devicePixelRatio || 1, 1) * (mobile ? 0.5 : 0.75);
    const w = Math.floor(window.innerWidth * scale);
    const h = Math.floor(window.innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  };

  let velocity: DFBO, dye: DFBO, pressure: DFBO, divergence: FBO, curl: FBO;
  const initFBOs = () => {
    const s = getRes(SIM_RES);
    const d = getRes(mobile ? DYE_RES_MOBILE : DYE_RES_DESKTOP);
    velocity = createDFBO(s.w, s.h);
    dye = createDFBO(d.w, d.h);
    pressure = createDFBO(s.w, s.h);
    divergence = createFBO(s.w, s.h);
    curl = createFBO(s.w, s.h);
  };
  resizeCanvas();
  initFBOs();

  const aspect = () => canvas.width / canvas.height;
  const splat = (x: number, y: number, dx: number, dy: number, color: [number, number, number], radiusMul = 1) => {
    gl.useProgram(P.splat.program);
    gl.uniform1i(P.splat.u.uTarget, velocity.read.attach(0));
    gl.uniform1f(P.splat.u.aspectRatio, aspect());
    gl.uniform2f(P.splat.u.point, x, y);
    gl.uniform3f(P.splat.u.color, dx, dy, 0);
    let r = (SPLAT_RADIUS / 100) * radiusMul;
    if (aspect() > 1) r *= aspect();
    gl.uniform1f(P.splat.u.radius, r);
    blit(velocity.write);
    velocity.swap();
    gl.uniform1i(P.splat.u.uTarget, dye.read.attach(0));
    gl.uniform3f(P.splat.u.color, color[0], color[1], color[2]);
    blit(dye.write);
    dye.swap();
  };

  // цвета дыма: белёсо-серый и тёмно-красный
  const grey = (k: number): [number, number, number] => [0.42 * k, 0.42 * k, 0.45 * k];
  const red = (k: number): [number, number, number] => [0.6 * k, 0.05 * k, 0.04 * k];

  // фоновый дым: поднимается снизу и по краям
  let emitAcc = 0;
  const ambient = (dt: number) => {
    emitAcc += dt;
    const every = mobile ? 0.12 : 0.07;
    while (emitAcc > every) {
      emitAcc -= every;
      const r = Math.random();
      let x: number, y: number, dx: number, dy: number;
      if (r < 0.5) {
        x = Math.random();
        y = Math.random() * 0.12;
        dx = (Math.random() - 0.5) * 80;
        dy = 40 + Math.random() * 80;
      } else {
        const left = r < 0.75;
        x = left ? Math.random() * 0.1 : 1 - Math.random() * 0.1;
        y = Math.random() * 0.9;
        dx = (left ? 1 : -1) * (20 + Math.random() * 60);
        dy = 20 + Math.random() * 60;
      }
      const isRed = Math.random() < 0.38;
      const k = 0.04 + Math.random() * 0.05;
      splat(x, y, dx, dy, isRed ? red(k * 1.4) : grey(k), 4 + Math.random() * 4);
    }
  };

  // курсор
  const pointer = { x: 0, y: 0, px: 0, py: 0, moved: false, inited: false };
  const onMove = (e: PointerEvent) => {
    const x = e.clientX / window.innerWidth;
    const y = 1 - e.clientY / window.innerHeight;
    if (!pointer.inited) {
      pointer.px = x;
      pointer.py = y;
      pointer.inited = true;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.moved = true;
  };
  window.addEventListener("pointermove", onMove, { passive: true });

  const step = (dt: number) => {
    gl.disable(gl.BLEND);

    gl.useProgram(P.curl.program);
    gl.uniform2f(P.curl.u.texelSize, ...velocity.texel);
    gl.uniform1i(P.curl.u.uVelocity, velocity.read.attach(0));
    blit(curl);

    gl.useProgram(P.vorticity.program);
    gl.uniform2f(P.vorticity.u.texelSize, ...velocity.texel);
    gl.uniform1i(P.vorticity.u.uVelocity, velocity.read.attach(0));
    gl.uniform1i(P.vorticity.u.uCurl, curl.attach(1));
    gl.uniform1f(P.vorticity.u.curl, CURL);
    gl.uniform1f(P.vorticity.u.dt, dt);
    blit(velocity.write);
    velocity.swap();

    gl.useProgram(P.divergence.program);
    gl.uniform2f(P.divergence.u.texelSize, ...velocity.texel);
    gl.uniform1i(P.divergence.u.uVelocity, velocity.read.attach(0));
    blit(divergence);

    gl.useProgram(P.clear.program);
    gl.uniform1i(P.clear.u.uTexture, pressure.read.attach(0));
    gl.uniform1f(P.clear.u.value, PRESSURE);
    blit(pressure.write);
    pressure.swap();

    gl.useProgram(P.pressure.program);
    gl.uniform2f(P.pressure.u.texelSize, ...velocity.texel);
    gl.uniform1i(P.pressure.u.uDivergence, divergence.attach(0));
    for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(P.pressure.u.uPressure, pressure.read.attach(1));
      blit(pressure.write);
      pressure.swap();
    }

    gl.useProgram(P.gradient.program);
    gl.uniform2f(P.gradient.u.texelSize, ...velocity.texel);
    gl.uniform1i(P.gradient.u.uPressure, pressure.read.attach(0));
    gl.uniform1i(P.gradient.u.uVelocity, velocity.read.attach(1));
    blit(velocity.write);
    velocity.swap();

    gl.useProgram(P.advection.program);
    gl.uniform2f(P.advection.u.texelSize, ...velocity.texel);
    const vId = velocity.read.attach(0);
    gl.uniform1i(P.advection.u.uVelocity, vId);
    gl.uniform1i(P.advection.u.uSource, vId);
    gl.uniform1f(P.advection.u.dt, dt);
    gl.uniform1f(P.advection.u.dissipation, VELOCITY_DISSIPATION);
    gl.uniform1f(P.advection.u.rise, 0);
    blit(velocity.write);
    velocity.swap();

    gl.uniform1i(P.advection.u.uVelocity, velocity.read.attach(0));
    gl.uniform1i(P.advection.u.uSource, dye.read.attach(1));
    gl.uniform1f(P.advection.u.dissipation, DENSITY_DISSIPATION);
    gl.uniform1f(P.advection.u.rise, RISE);
    blit(dye.write);
    dye.swap();
  };

  const render = () => {
    gl.useProgram(P.display.program);
    gl.uniform2f(P.display.u.texelSize, ...dye.texel);
    gl.uniform1i(P.display.u.uTexture, dye.read.attach(0));
    blit(null);
  };

  // «прогрев»: чтобы дым был на экране сразу, а не появлялся с нуля
  for (let i = 0; i < 90; i++) {
    ambient(1 / 60);
    step(1 / 60);
  }

  let last = performance.now();
  let raf = 0;
  let running = true;
  let colorFlip = 0;
  const loop = () => {
    if (!running) return;
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 1 / 60);
    last = now;
    if (resizeCanvas()) initFBOs();

    ambient(dt);
    if (pointer.moved) {
      pointer.moved = false;
      let dx = pointer.x - pointer.px;
      let dy = pointer.y - pointer.py;
      const a = aspect();
      if (a < 1) dx *= a;
      if (a > 1) dy /= a;
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        colorFlip = (colorFlip + 1) % 7;
        const c = colorFlip === 0 ? red(0.05) : grey(0.03);
        splat(pointer.x, pointer.y, dx * SPLAT_FORCE, dy * SPLAT_FORCE, c, 2.5);
      }
      pointer.px = pointer.x;
      pointer.py = pointer.y;
    }
    step(dt);
    render();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  const onVis = () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  document.addEventListener("visibilitychange", onVis);

  return () => {
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener("pointermove", onMove);
    document.removeEventListener("visibilitychange", onVis);
  };
}

export default function Smoke() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    let stop: (() => void) | null = null;
    try {
      stop = startSmoke(canvas, mobile);
    } catch (e) {
      console.warn("Smoke disabled:", e);
    }
    if (stop) canvas.classList.add("is-on");
    return () => stop?.();
  }, []);

  return <canvas ref={ref} className="smoke" aria-hidden />;
}
