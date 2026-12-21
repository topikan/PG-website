"use client";

import { useEffect, useRef } from "react";
import bgDesktop from "@/assets/smoke-bg.webp";
import bgMobile from "@/assets/smoke-bg-mobile.webp";

/*
  Живой дымный фон.
  Картинка с дымом рисуется через WebGL2 и «деформируется» полем скоростей жидкости:
  - весь дым медленно колышется и клубится сам по себе;
  - курсор ничего не «рисует», а только толкает и закручивает уже существующий дым;
  - потревоженный дым плавно возвращается на место.
  Картинка не размывается: каждый кадр она берётся из оригинала, меняется только смещение.
  Нет WebGL2 или включено «уменьшить движение» — остаётся та же картинка, но неподвижная.
*/

const SIM_RES = 128;
const VELOCITY_DISSIPATION = 3.5; // движение от курсора быстро гаснет — без водоворотов
const PRESSURE = 0.8;
const PRESSURE_ITERATIONS = 20;
const CURL = 0; // никаких завихрений: дым не «плещется»
const DRIFT = 0.022; // амплитуда собственного колыхания дыма (доля экрана)
const RESTORE = 0.25; // как медленно смещённый дым затягивается обратно (в секунду)
const POINTER_RADIUS = 3.5; // % экрана — курсор действует широко и мягко
const POINTER_FORCE = 450; // курсор лишь слегка раздвигает дым
const POINTER_MAX = 0.012; // предел толчка за кадр: резкие рывки мышью не взбалтывают дым
const RISE = 0.035; // скорость подъёма струй дыма (доля высоты экрана в секунду)
const FLOW = 0.07; // на сколько уплывает вверх сам фон за один цикл
const FLOW_PERIOD = 7; // длительность цикла течения фона, секунд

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
  // накопление смещения: дым переносится скоростью и плавно возвращается
  offset: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uOffset;
    uniform sampler2D uVelocity;
    uniform vec2 texelSize;
    uniform float dt;
    uniform float relax;
    void main () {
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vec2 o = texture2D(uOffset, vUv - dt * vel * texelSize).xy;
      o += vel * dt * texelSize;
      o *= 1.0 / (1.0 + relax * dt);
      gl_FragColor = vec4(clamp(o, -0.05, 0.05), 0.0, 1.0); // дым сдвигается совсем чуть-чуть
    }`,
  // итоговая картинка: оригинал, сдвинутый смещением от курсора и плавным «колыханием»
  display: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uImage;
    uniform sampler2D uOffset;
    uniform vec2 coverScale;
    uniform float time;
    uniform float drift;
    uniform float aspectRatio;
    uniform float rise;
    uniform float flow;
    uniform float flowPeriod;
    float hash (vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise (vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm (vec2 p) {
      return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 7.1) * 0.15;
    }
    vec3 img (vec2 uv) { return texture2D(uImage, (uv - 0.5) * coverScale + 0.5).rgb; }
    void main () {
      vec2 off = texture2D(uOffset, vUv).xy;
      vec2 p = vec2(vUv.x * aspectRatio, vUv.y) * 1.8;
      float t = time * 0.04;
      // клубление: плавно меняющийся изгиб картинки
      vec2 w = vec2(fbm(p + vec2(t, -t * 0.6)) - 0.5, fbm(p + vec2(4.3 - t * 0.5, 1.7 - t)) - 0.5);
      vec2 uv = vUv - off - w * drift;

      // течение фона вверх (flow map): две фазы сдвига с плавным перекрёстным переходом,
      // поэтому дым всё время уплывает вверх без рывков и швов
      vec2 dir = vec2((fbm(p * 0.6 + 2.0) - 0.5) * 0.8, 1.0);
      float ph0 = fract(time / flowPeriod);
      float ph1 = fract(time / flowPeriod + 0.5);
      vec3 a = img(uv - dir * flow * (ph0 - 0.5));
      vec3 b = img(uv - dir * flow * (ph1 - 0.5));
      vec3 c = mix(a, b, abs(1.0 - 2.0 * ph0));

      // струи дыма, которые поднимаются и изгибаются
      vec2 q = vec2((vUv.x - off.x) * aspectRatio, vUv.y - off.y) * 2.2;
      q.y -= time * rise * 2.2;
      vec2 warp = vec2(fbm(q * 0.8 + vec2(0.0, time * 0.05)), fbm(q * 0.8 + vec2(5.2, 1.3 - time * 0.03)));
      float d = fbm(q + warp * 1.8);
      d = smoothstep(0.38, 0.82, d);
      float edge = pow(abs(vUv.x - 0.5) * 2.0, 1.3);
      float bottom = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.4);
      d *= clamp(edge * 0.85 + bottom * 0.95 + 0.1, 0.0, 1.0);
      float redMix = smoothstep(0.35, 0.7, fbm(q * 0.5 + 11.0));
      vec3 smokeCol = mix(vec3(0.66, 0.66, 0.7), vec3(0.8, 0.09, 0.07), redMix * 0.65);
      vec3 s = smokeCol * d * 0.5;
      c = 1.0 - (1.0 - c) * (1.0 - s);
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
      gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + splat, 1.0);
    }`,
  advection: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2 texelSize;
    uniform float dt;
    uniform float dissipation;
    void main () {
      vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
      gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt);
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
      gl_FragColor = vec4(clamp(vel, -1000.0, 1000.0), 0.0, 1.0);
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
type FBO = { fbo: WebGLFramebuffer; w: number; h: number; attach: (id: number) => number };
type DFBO = { read: FBO; write: FBO; swap: () => void; texel: [number, number] };

function startSmoke(canvas: HTMLCanvasElement, image: HTMLImageElement, mobile: boolean): (() => void) | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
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
  const makeProg = (src: string): Prog => {
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, src));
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
  const P = Object.fromEntries(Object.entries(frag).map(([k, v]) => [k, makeProg(v)])) as Record<
    keyof typeof frag,
    Prog
  >;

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

  const makeTex = () => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const createFBO = (w: number, h: number): FBO => {
    gl.activeTexture(gl.TEXTURE0);
    const tex = makeTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return {
      fbo,
      w,
      h,
      attach: (id) => {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        return id;
      },
    };
  };
  const createDFBO = (w: number, h: number): DFBO => {
    const d: DFBO = {
      read: createFBO(w, h),
      write: createFBO(w, h),
      texel: [1 / w, 1 / h],
      swap() {
        const t = d.read;
        d.read = d.write;
        d.write = t;
      },
    };
    return d;
  };

  // картинка с дымом
  gl.activeTexture(gl.TEXTURE0);
  const imageTex = makeTex();
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const attachImage = (id: number) => {
    gl.activeTexture(gl.TEXTURE0 + id);
    gl.bindTexture(gl.TEXTURE_2D, imageTex);
    return id;
  };

  const getRes = (res: number) => {
    let a = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (a < 1) a = 1 / a;
    const min = Math.round(res);
    const max = Math.round(res * a);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { w: max, h: min } : { w: min, h: max };
  };
  const resizeCanvas = () => {
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * (mobile ? 0.6 : 0.8);
    // размер холста — по его CSS-размеру (100lvh): на телефоне не меняется, когда прячется адресная строка
    const w = Math.max(2, Math.floor((canvas.clientWidth || window.innerWidth) * scale));
    const h = Math.max(2, Math.floor((canvas.clientHeight || window.innerHeight) * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  };
  const aspect = () => canvas.width / canvas.height;
  const coverScale = (): [number, number] => {
    const sa = aspect();
    const ia = image.naturalWidth / image.naturalHeight;
    return sa > ia ? [1, ia / sa] : [sa / ia, 1];
  };

  let velocity: DFBO, offset: DFBO, pressure: DFBO, divergence: FBO, curl: FBO;
  const initFBOs = () => {
    const s = getRes(SIM_RES);
    velocity = createDFBO(s.w, s.h);
    offset = createDFBO(s.w, s.h);
    pressure = createDFBO(s.w, s.h);
    divergence = createFBO(s.w, s.h);
    curl = createFBO(s.w, s.h);
  };
  resizeCanvas();
  initFBOs();

  const pushVelocity = (x: number, y: number, dx: number, dy: number) => {
    gl.useProgram(P.splat.program);
    gl.uniform1i(P.splat.u.uTarget, velocity.read.attach(0));
    gl.uniform1f(P.splat.u.aspectRatio, aspect());
    gl.uniform2f(P.splat.u.point, x, y);
    gl.uniform3f(P.splat.u.color, dx, dy, 0);
    let r = POINTER_RADIUS / 100;
    if (aspect() > 1) r *= aspect();
    gl.uniform1f(P.splat.u.radius, r);
    blit(velocity.write);
    velocity.swap();
  };

  const pointer = { x: 0, y: 0, px: 0, py: 0, moved: false, inited: false };
  const onMove = (e: PointerEvent) => {
    const x = e.clientX / window.innerWidth;
    const y = 1 - e.clientY / (canvas.clientHeight || window.innerHeight);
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

  let time = 0;
  const step = (dt: number) => {
    time += dt;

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
    blit(velocity.write);
    velocity.swap();

    // смещение картинки: куда курсор толкнул дым
    gl.useProgram(P.offset.program);
    gl.uniform2f(P.offset.u.texelSize, ...velocity.texel);
    gl.uniform1i(P.offset.u.uVelocity, velocity.read.attach(0));
    gl.uniform1i(P.offset.u.uOffset, offset.read.attach(1));
    gl.uniform1f(P.offset.u.dt, dt);
    gl.uniform1f(P.offset.u.relax, RESTORE);
    blit(offset.write);
    offset.swap();
  };

  const render = () => {
    gl.useProgram(P.display.program);
    gl.uniform1i(P.display.u.uImage, attachImage(0));
    gl.uniform1i(P.display.u.uOffset, offset.read.attach(1));
    gl.uniform2f(P.display.u.coverScale, ...coverScale());
    gl.uniform1f(P.display.u.time, time);
    gl.uniform1f(P.display.u.drift, DRIFT);
    gl.uniform1f(P.display.u.aspectRatio, aspect());
    gl.uniform1f(P.display.u.rise, RISE);
    gl.uniform1f(P.display.u.flow, FLOW);
    gl.uniform1f(P.display.u.flowPeriod, FLOW_PERIOD);
    blit(null);
  };

  let last = performance.now();
  let raf = 0;
  let running = true;
  const loop = () => {
    if (!running) return;
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (resizeCanvas()) initFBOs();

    if (pointer.moved) {
      pointer.moved = false;
      let dx = pointer.x - pointer.px;
      let dy = pointer.y - pointer.py;
      const a = aspect();
      if (a < 1) dx *= a;
      if (a > 1) dy /= a;
      const len = Math.hypot(dx, dy);
      if (len > POINTER_MAX) {
        dx *= POINTER_MAX / len;
        dy *= POINTER_MAX / len;
      }
      if (dx || dy) pushVelocity(pointer.x, pointer.y, dx * POINTER_FORCE, dy * POINTER_FORCE);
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

  // видеокарта может «отобрать» WebGL (сон ноутбука, перегрузка) — тогда просто остаётся статичный фон
  const onLost = (e: Event) => {
    e.preventDefault();
    running = false;
    cancelAnimationFrame(raf);
    canvas.classList.remove("is-on");
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return () => {
    canvas.removeEventListener("webglcontextlost", onLost);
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
    // телефоны и планшеты — только неподвижный фон с дымом (живая симуляция занимает слабый процессор,
    // и нажатия «копятся»); живой дым — на компьютерах
    const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    if (mobile) return;
    const portrait = window.innerWidth / window.innerHeight < 0.8;

    let stop: (() => void) | null = null;
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.src = (portrait ? bgMobile : bgDesktop).src;
    img.onload = () => {
      if (cancelled) return;
      try {
        stop = startSmoke(canvas, img, mobile);
      } catch (e) {
        console.warn("Smoke disabled:", e);
      }
      if (stop) canvas.classList.add("is-on");
    };
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className="smoke" aria-hidden />
      {/* телефоны: лёгкий «переливающийся» дым на CSS — два слоя картинки медленно плывут и меняют прозрачность.
          Двигает видеокарта (transform/opacity), процессор не занят — нажатия не тормозят. На ПК скрыт */}
      <div className="smoke-lite" aria-hidden>
        <i />
        <i />
      </div>
    </>
  );
}
