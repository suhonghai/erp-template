const SCENE = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uTime; uniform vec2 uPtr; uniform float uPtrAmt;
uniform vec3 uBase; uniform vec3 uFilmA; uniform vec3 uFilmB; uniform vec3 uFilmC;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// \u5E03\u9762\u9AD8\u5EA6\uFF1A\u51E0\u9053\u957F\u8936\u76B1\uFF0C\u88AB\u6162\u6162\u626D\u52A8\u7684\u566A\u58F0\u5E26\u5F2F\uFF0C\u518D\u52A0\u4E00\u70B9\u5C0F\u6CE2\u7EB9
float H(vec2 p){
  float t = uTime;
  vec2 w = vec2(noise(p*0.32 + vec2(t*0.04, 0.0)), noise(p*0.32 + vec2(3.1, t*0.035))) - 0.5;
  vec2 q = p + w * 1.5;
  float h = 0.0;
  h += 0.50 * sin(q.x*0.9 + q.y*1.35 + t*0.5);
  h += 0.26 * sin(q.x*1.6 + q.y*1.9 - t*0.37 + 1.3);
  h += 0.10 * sin(q.x*0.4 + q.y*2.6 + t*0.6 + 4.0);
  h += 0.025 * sin(q.x*4.3 + q.y*5.1 - t*0.9);
  vec2 d = p - uPtr; h += uPtrAmt * 0.8 * exp(-dot(d, d) * 0.5);
  return h;
}
// \u73E0\u5149\uFF1A\u73AB\u7470 \u2192 \u91D1 \u2192 \u6D45\u9752 \u2192 \u73AB\u7470
vec3 film(float x){
  x = fract(x);
  vec3 a = uFilmA, b = uFilmB, c = uFilmC;
  return x < 0.33 ? mix(a, b, x/0.33) : (x < 0.66 ? mix(b, c, (x-0.33)/0.33) : mix(c, a, (x-0.66)/0.34));
}
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5*uRes) / uRes.y;
  vec2 p = uv * 8.5;   // \u955C\u5934\u62C9\u8FDC\u4E00\u70B9\uFF0C\u8936\u76B1\u663E\u5F97\u7EC6
  float e = 0.004;
  float h = H(p), hx = H(p + vec2(e, 0.0)), hy = H(p + vec2(0.0, e));
  vec3 n = normalize(vec3(-(hx - h)/e * 0.85, -(hy - h)/e * 0.85, 1.0));
  vec3 v = normalize(vec3(-uv*0.3, 1.0));
  vec3 T = normalize(vec3(0.6, 1.0, 0.0) - n * dot(n, vec3(0.6, 1.0, 0.0)));
  vec3 L1 = normalize(vec3(-0.5, 0.75, 0.45)), L2 = normalize(vec3(0.8, -0.3, 0.5));
  vec3 base = uBase;
  float occ = smoothstep(-1.0, 0.8, h);
  float dif = max(dot(n, L1), 0.0);
  // \u2605 \u8679\u5F69\uFF1A\u540C\u4E00\u4E2A film() \u53C2\u6570\u5728\u5927\u8303\u56F4\u4E0A\u53D6\u8272\uFF0C\u94FA\u51FA\u6DE1\u7C89/\u6DE1\u91D1/\u6DE1\u9752\u7684\u5927\u8272\u6655
  vec3 irid = film(h * 0.5 + dot(n, v) * 0.8 + uv.y * 1.15 + uTime * 0.02);
  // \u2605 \u6D45\u5E95\u4E1D\u7EF8\uFF1A\u628A"\u6697\u5E95"\u7684\u4E58\u7B97\u6539\u6210\u660E\u6697\u52A8\u6001\u8303\u56F4\u538B\u7F29\u3002
  //   \u65E7\u5F0F base*(0.08 + ...) \u5728\u6D45\u5E95\u4E0A\u4F1A\u4E58\u51FA\u8FD1\u9ED1\u7684\u8936\u76B1\uFF1B
  //   \u73B0\u5728\u6574\u5E45\u843D\u5728 ~0.45~1.45 \u7684\u6D45\u5E95\u533A\u95F4\uFF0C\u8936\u76B1\u9760\u660E\u6697\u5DEE\u800C\u4E0D\u662F\u9760\u53D8\u6697\u6765\u4F53\u73B0\u3002
  vec3 col = base * (mix(0.42, 1.0, occ) + 0.38 * dif * dif + 0.16 * max(dot(n, L2), 0.0));
  col *= mix(vec3(1.0), irid, 0.85);   // \u5927\u9762\u79EF\u6DE1\u8679\u5F69\u6655
  for (int i = 0; i < 2; i++) {
    vec3 L = i == 0 ? L1 : L2; vec3 Hh = normalize(L + v);
    float th = dot(T, Hh); float sinth = sqrt(max(1.0 - th*th, 0.0));
    float s = pow(sinth, 140.0), s2 = pow(sinth, 18.0);
    float k = (i == 0 ? 1.0 : 0.45) * max(dot(n, L), 0.0);
    // \u2605 \u7EAF\u8679\u5F69\u9AD8\u5149\u3001\u5F3A\u5EA6\u8C03\u4F4E\uFF1A\u767D\u4E1D\u5149\u5728\u6D45\u5E95\u4E0A\u4F1A\u70E7\u6210\u6B7B\u767D\u6761
    col += k * (s * 0.30 * irid + s2 * 0.18 * irid);
  }
  float fr = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  col += fr * film(h * 0.3 + 0.2) * 0.10;   // \u8FB9\u7F18\u5F69\u5149\u538B\u4F4E\uFF0C\u6D45\u5E95\u4E0A\u4E0D\u810F
  o = vec4(col, 1.0);
}`;
const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
function program(gl, fs) {
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  const cache = {};
  const u = new Proxy(cache, { get: (c, k) => k in c ? c[k] : c[k] = gl.getUniformLocation(p, k) });
  return { p, u, use: () => gl.useProgram(p) };
}
function triangle(gl) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return () => {
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
const DOWN = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uFirst; uniform float uThreshold;
vec3 s(vec2 p){ return texture(uSrc, p).rgb; }
void main(){
  vec2 t = uTexel;
  vec3 a = s(vUv + t*vec2(-2, 2)), b = s(vUv + t*vec2(0, 2)), c = s(vUv + t*vec2(2, 2));
  vec3 d = s(vUv + t*vec2(-2, 0)), e = s(vUv), f = s(vUv + t*vec2(2, 0));
  vec3 g = s(vUv + t*vec2(-2, -2)), h = s(vUv + t*vec2(0, -2)), i = s(vUv + t*vec2(2, -2));
  vec3 j = s(vUv + t*vec2(-1, 1)), k = s(vUv + t*vec2(1, 1)), l = s(vUv + t*vec2(-1, -1)), m = s(vUv + t*vec2(1, -1));
  vec3 col = e*0.125 + (a+c+g+i)*0.03125 + (b+d+f+h)*0.0625 + (j+k+l+m)*0.125;
  if (uFirst > 0.5) { float br = max(col.r, max(col.g, col.b)); col *= max(br - uThreshold, 0.0) / max(br, 1e-4); col = min(col, vec3(2.0)); }
  o = vec4(col, 1.0);
}`;
const UP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uTexel;
void main(){
  vec2 t = uTexel; vec3 c = vec3(0.0);
  c += texture(uSrc, vUv + t*vec2(-1, 1)).rgb + texture(uSrc, vUv + t*vec2(1, 1)).rgb + texture(uSrc, vUv + t*vec2(-1, -1)).rgb + texture(uSrc, vUv + t*vec2(1, -1)).rgb;
  c += 2.0*(texture(uSrc, vUv + t*vec2(0, 1)).rgb + texture(uSrc, vUv + t*vec2(0, -1)).rgb + texture(uSrc, vUv + t*vec2(-1, 0)).rgb + texture(uSrc, vUv + t*vec2(1, 0)).rgb);
  c += 4.0*texture(uSrc, vUv).rgb;
  o = vec4(c / 16.0, 1.0);
}`;
const FINAL = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uBloom; uniform float uBloomStrength, uExposure, uVignette, uGrain, uTime, uSat; uniform vec2 uRes; uniform int uTone;
vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
// AgX \u5F0F\u7684\u67D4\u548C\u538B\u7F29\uFF1A\u5F88\u4EAE\u7684\u989C\u8272\u4E0D\u4F1A\u592A\u65E9\u53D8\u6210\u4E00\u7247\u767D
vec3 agx(vec3 v){
  mat3 inM = mat3(0.842479062253094,0.0423282422610123,0.0423756549057051, 0.0784335999999992,0.878468636469772,0.0784336, 0.0792237451477643,0.0791661274605434,0.879142973793104);
  mat3 outM = mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438, -0.0980208811401368,1.15190312990417,-0.0980434501171241, -0.0990297440797205,-0.0989611768448433,1.15107367264116);
  v = inM * max(v, 0.0); v = clamp(log2(max(v,1e-10)), -12.47393, 4.026069); v = (v + 12.47393) / 16.49999;
  vec3 x2 = v*v, x4 = x2*x2;
  v = 15.5*x4*x2 - 40.14*x4*v + 31.96*x4 - 6.868*x2*v + 0.4298*x2 + 0.1191*v - 0.00232;
  v = outM * v; return clamp(pow(max(v,0.0), vec3(2.2)), 0.0, 1.0);
}
float hash(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
void main(){
  vec3 c = (texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * uBloomStrength) * uExposure;
  c = uTone == 1 ? agx(c) : aces(c);
  float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = mix(vec3(l), c, uSat);
  vec2 q = vUv - 0.5; q.x *= uRes.x/uRes.y;
  c *= mix(1.0, smoothstep(1.15, 0.25, length(q)), uVignette);
  c = pow(c, vec3(1.0/2.2));
  c += (hash(vUv*uRes + fract(uTime)*91.0) - 0.5) * uGrain;
  o = vec4(c, 1.0);
}`;
function createPost(gl, draw, levels = 6) {
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");
  const down = program(gl, DOWN), up = program(gl, UP), fin = program(gl, FINAL);
  const target = (w, h) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  };
  let scene = null, mips = [], W = 0, H = 0;
  const bind = (p, name, unit, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u[name], unit);
  };
  return {
    get scene() {
      return scene;
    },
    resize(w, h, sceneScale) {
      const sw = Math.max(2, Math.round(w * sceneScale)), sh = Math.max(2, Math.round(h * sceneScale));
      if (scene && scene.w === sw && scene.h === sh && W === w && H === h) return;
      for (const t of [scene, ...mips]) if (t) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fb);
      }
      W = w;
      H = h;
      scene = target(sw, sh);
      mips = [];
      let mw = sw, mh = sh;
      for (let i = 0; i < levels; i++) {
        mw = Math.max(2, mw >> 1);
        mh = Math.max(2, mh >> 1);
        mips.push(target(mw, mh));
      }
    },
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb);
      gl.viewport(0, 0, scene.w, scene.h);
    },
    end(g) {
      gl.disable(gl.BLEND);
      let src = scene;
      down.use();
      mips.forEach((m, i) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb);
        gl.viewport(0, 0, m.w, m.h);
        bind(down, "uSrc", 0, src.tex);
        gl.uniform2f(down.u.uTexel, 1 / src.w, 1 / src.h);
        gl.uniform1f(down.u.uFirst, i === 0 ? 1 : 0);
        gl.uniform1f(down.u.uThreshold, g.threshold);
        draw();
        src = m;
      });
      up.use();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = mips.length - 1; i > 0; i--) {
        const s = mips[i], d = mips[i - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb);
        gl.viewport(0, 0, d.w, d.h);
        bind(up, "uSrc", 0, s.tex);
        gl.uniform2f(up.u.uTexel, 1 / s.w, 1 / s.h);
        draw();
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      fin.use();
      bind(fin, "uScene", 0, scene.tex);
      bind(fin, "uBloom", 1, mips[0].tex);
      gl.uniform1f(fin.u.uBloomStrength, g.bloom / mips.length);
      gl.uniform1f(fin.u.uExposure, g.exposure);
      gl.uniform1f(fin.u.uVignette, g.vignette);
      gl.uniform1f(fin.u.uGrain, g.grain);
      gl.uniform1f(fin.u.uTime, g.time);
      gl.uniform1f(fin.u.uSat, g.sat);
      gl.uniform2f(fin.u.uRes, W, H);
      gl.uniform1i(fin.u.uTone, g.tone === "agx" ? 1 : 0);
      draw();
    }
  };
}
function pointer(host, smooth) {
  const p = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, moved: -1e9, update(dt) {
    const k = 1 - Math.exp(-smooth * dt);
    p.x += (p.tx - p.x) * k;
    p.y += (p.ty - p.y) * k;
  }, off() {
    removeEventListener("pointermove", on);
  } };
  const on = (e) => {
    const r = host.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
    const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    p.tx = inside ? x : 0.5;
    p.ty = inside ? y : 0.5;
    if (inside) p.moved = performance.now();
  };
  addEventListener("pointermove", on);
  return p;
}
function animate(host, fit, frame, still) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0, last = 0, time = 0, seen = false;
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const dt = last ? Math.min((now - last) / 1e3, 0.1) : 1 / 60;
    last = now;
    time += dt;
    frame(time, dt);
  };
  const sync = () => {
    const run = seen && !document.hidden && !reduce.matches;
    if (run && !raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
    if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  const redraw = () => {
    if (!raf) frame(reduce.matches ? still : time, 0);
  };
  const ro = new ResizeObserver(() => {
    fit();
    redraw();
  });
  ro.observe(host);
  const io = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    sync();
  });
  io.observe(host);
  const onMotion = () => {
    sync();
    redraw();
  };
  document.addEventListener("visibilitychange", sync);
  reduce.addEventListener("change", onMotion);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", sync);
    reduce.removeEventListener("change", onMotion);
  };
}

/* ------------------------------------------------------------------
 * ★ 主题联动：丝绸配色跟随 ERP 的 CSS 变量色场（浅色极光系）。
 *   底色 = --erp-aurora-base（淡紫白）按 primary 轻微染色，
 *   虹彩三色 = rose / amber / teal 冲淡成淡粉 / 淡金 / 淡青。
 *   ★ 浅底上不能再压暗：所有"压暗/提亮"的旧逻辑都要反过来，
 *     否则丝绸会重新掉回暗底珠光，和主界面极光对不上。
 * ---------------------------------------------------------------- */
function parseCssColor(text) {
  const s = (text || "").trim();
  if (s.startsWith("#")) {
    const h = s.slice(1);
    const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = s.match(/[\d.]+/g);
  return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : [128, 128, 128];
}
function readThemeSilk() {
  const cs = getComputedStyle(document.documentElement);
  const get = (name, fallback) => parseCssColor(cs.getPropertyValue(name) || fallback);
  const base = get("--erp-aurora-base", "#f1f3fa");
  const primary = get("--el-color-primary", "#4263eb");
  const rose = get("--erp-aurora-rose", "rgb(238,150,181)");
  const amber = get("--erp-aurora-amber", "rgb(250,200,143)");
  const teal = get("--erp-aurora-teal", "rgb(140,213,226)");
  // ★ 底色：以 --erp-aurora-base（淡紫白）为准，按 primary 轻微染色，
  //   保持"浅色极光"的观感；不再压暗成深色锚点。
  const mixc = (a, b, w) => a.map((v, i) => v * (1 - w) + b[i] * w);
  const light = mixc(base, primary, 0.07).map((v) => Math.min(v, 250));
  // ★ 虹彩：主题色斑是半透明叠在白底上的，这里要的是"淡"而不是"亮"，
  //   所以往白色冲淡（v*0.5 + 122）→ 淡粉 / 淡金 / 淡青。
  const pastel = (c) => c.map((v) => Math.min(255, v * 0.5 + 122));
  const vec = (c) => c.map((v) => v / 255);
  return {
    base: vec(light),
    a: vec(pastel(rose)),
    b: vec(pastel(amber)),
    c: vec(pastel(teal)),
  };
}

const ZOOM = 8.5;
function mountIridescentSilk(host) {
  const canvas = document.createElement("canvas");
  /*
   * ★ 淡入：alpha:false 的 WebGL 画布在第一帧渲染前是**全黑**的，
   *   直接显示会出现「闪一下黑」。
   *   这里先 opacity:0（画布不显示，透出页面底色），
   *   第一帧画完再淡入 —— 刷新时只有一个颜色，不会黑白跳。
   */
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .55s ease";
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return () => {
  };
  let scene, post;
  const draw = triangle(gl);
  try {
    scene = program(gl, SCENE);
    post = createPost(gl, draw);
  } catch {
    return () => {
    };
  }
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  host.append(canvas);
  const ptr = pointer(host, 2.5);
  // ★ 主题色：每次主题切换（:root style 变化）时重新读取
  let palette = readThemeSilk();
  const applyFallback = () => {
    const c = palette.base.map((v) => Math.round(v * 255));
    host.style.backgroundColor = `rgb(${c[0]},${c[1]},${c[2]})`;
  };
  applyFallback();
  // ★ 用低频轮询替代 MutationObserver：
  //   监听 :root style 会在 Element Plus / Devtools 写样式时高频回调，
  //   与 Devtools 的 hook 叠加可触发递归。轮询每 600ms 读一次，切换主题照样跟上。
  const themeTimer = setInterval(() => {
    const next = readThemeSilk();
    const prev = palette;
    const changed = ["base", "a", "b", "c"].some((k) =>
      next[k].some((v, i) => Math.abs(v - prev[k][i]) > 0.001)
    );
    if (changed) { palette = next; applyFallback(); }
  }, 600);
  let amt = 0, idle = 0, revealed = false;
  const fit = () => {
    const r = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(2, Math.round(r.width * dpr));
    canvas.height = Math.max(2, Math.round(r.height * dpr));
    post.resize(canvas.width, canvas.height, 1);
  };
  const stop = animate(host, fit, (t, dt) => {
    const quiet = performance.now() - ptr.moved > 3e3;
    if (quiet) {
      idle += dt;
      ptr.tx = 0.5 + 0.3 * Math.sin(idle * 0.37);
      ptr.ty = 0.5 + 0.28 * Math.sin(idle * 0.26 + 0.9);
    }
    ptr.update(dt);
    amt += ((quiet || performance.now() - ptr.moved < 1500 ? 1 : 0) - amt) * (1 - Math.exp(-dt * 2));
    const asp = canvas.width / canvas.height;
    post.begin();
    scene.use();
    gl.uniform2f(scene.u.uRes, post.scene.w, post.scene.h);
    gl.uniform1f(scene.u.uTime, t);
    // ★ 每帧上传主题派生色（主题切换后 palette 会更新）
    gl.uniform3fv(scene.u.uBase, palette.base);
    gl.uniform3fv(scene.u.uFilmA, palette.a);
    gl.uniform3fv(scene.u.uFilmB, palette.b);
    gl.uniform3fv(scene.u.uFilmC, palette.c);
    gl.uniform2f(scene.u.uPtr, (ptr.x - 0.5) * asp * ZOOM, (ptr.y - 0.5) * ZOOM);
    gl.uniform1f(scene.u.uPtrAmt, amt);
    draw();
    post.end({ bloom: 1.0, threshold: 0.92, exposure: 0.9, vignette: 0.18, grain: 0.01, time: t, sat: 1.42, tone: "agx" });
    // ★ 第一帧画完才把画布淡入（见上面 canvas.style 那段注释）
    if (!revealed) {
      revealed = true;
      requestAnimationFrame(() => {
        canvas.style.opacity = "1";
      });
    }
  }, 5);
  return () => {
    stop();
    clearInterval(themeTimer);
    ptr.off();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  };
}
export {
  mountIridescentSilk
};
