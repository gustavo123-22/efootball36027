// 青训揭晓演出（2026-11-16，E321）：球员通道 → 大门炸开 → 隧道尽头依次揭晓国家 / 俱乐部 / 位置 → 夜场里卡面亮相。
// v2（用户：“太简陋、没有质感”“不要合成音效”）：PBR 材质 + 真实贴图（ambientCG）、实际灯光、辉光后期（three r164 addons）、
// 实拍球场全景（Poly Haven）、真实录音音效（freesound CC0）。素材与许可见 app/reveal/CREDIT.txt。能力值与潜力全程不显示。
// 只在 77-youth-reveal.js 里动态 import；没有 WebGL 时调用方直接显示结果文字。
import * as THREE from "/vendor-three/three.module.js";
import { EffectComposer } from "/vendor-three/addons/EffectComposer.js";
import { RenderPass } from "/vendor-three/addons/RenderPass.js";
import { UnrealBloomPass } from "/vendor-three/addons/UnrealBloomPass.js";
import { OutputPass } from "/vendor-three/addons/OutputPass.js";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (u) => u * u * (3 - 2 * u);
const outCubic = (u) => 1 - Math.pow(1 - u, 3);
const inCubic = (u) => u * u * u;
const lerp = (a, b, u) => a + (b - a) * u;
const outBack = (u) => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };      // 翻过头一点再回来
const outBounce = (u) => (u < 0.7 ? Math.pow(u / 0.7, 2) : 1 - 0.04 * Math.sin(Math.PI * (u - 0.7) / 0.3));      // 重物落地：加速落下、轻轻弹一下
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const FONT = `"LeagueGothic", "Arial Narrow", "PingFang SC", "Microsoft YaHei", sans-serif`;
const BASE = "/reveal";

// 时间轴（秒）
const T = { open: 2.5, cut: 3.5, h1: 3.9, h2: 5.15, h3: 6.4, rush: 7.2, stad: 7.7 };      // h1 紧跟开门白光：进隧道第一眼就是国家，没有空屏
const SKIP_TO = 7.45, STAGE_Z = -9.5;
const FLIP = 1.15;       // 球场幕里翻卡的那一拍（球场时间轴秒）：冲击音、彩带、冲击环、各档专属高光都对齐这里
const SPEED = 0.6;       // 开门之后时间轴按 0.6 倍速走（用户 2026-11-16），开门前是原速（见 rate()）；T 和各处的时刻都是时间轴秒
// 六档效果（用户 2026-11-16 给的分级 T2～T7）。tier 0..5 对应下表：颜色、彩带数、烟花间隔（0＝没有）、台后光束强度、喷泉时长（秒）、欢呼音量。
// champ：最高档的彩带 / 烟花 / 火花是白金香槟色（原先多色彩虹，用户嫌 low）。页面上不写档位数字，只靠场面大小区分。
// sig：本档专属高光（设计 §5.1，只属于本档、不向上继承）：spot 追光 / row 台前喷泉 / flame 蓝色火焰（原 bolt 电光劈卡，用户改）/ storm 紫色雷暴 / gold 金纸金光柱 / show 全场灯光秀
// flip：翻卡用时（球场时间轴秒，T7 慢动作）；omen：通道里的开场气质（门缝光、震门、熄灯等，见 frame）
export const TIERS = [
  { key: "T2", en: "PROFESSIONAL", zh: "职业级球员", color: "#9fb2c6", conf: 50, fw: 0, beams: 0, fount: 0, roar: 0.4, sig: "spot", flip: 0.75 },
  { key: "T3", en: "ESTABLISHED", zh: "联赛优秀球员", color: "#3fd68c", conf: 110, fw: 0, beams: 0.45, fount: 0, roar: 0.55, sig: "row", flip: 0.75 },
  { key: "T4", en: "WORLD-CLASS", zh: "世界级球员", color: "#4ea8ff", conf: 170, fw: 2.1, beams: 0.8, fount: 6, roar: 0.72, sig: "flame", flip: 0.6 },
  { key: "T5", en: "SUPERSTAR", zh: "超级巨星", color: "#c86bff", conf: 230, fw: 1.25, beams: 1, fount: 40, roar: 0.86, sig: "storm", flip: 0.75 },
  { key: "T6", en: "LEGEND", zh: "足坛传奇", color: "#f2c14e", conf: 290, fw: 0.75, beams: 1.15, fount: 40, roar: 1, sig: "gold", flip: 0.85 },
  { key: "T7", en: "ALL-TIME GREAT", zh: "历史最伟大球员", color: "#ffe6a8", conf: 380, fw: 0.42, beams: 1.35, fount: 40, roar: 1, champ: true, sig: "show", flip: 1.4 },      // champ：白金香槟色（用户 2026-11-16：彩虹太 low，要历史级别）
];
// 球场背景板（2026-11-16 用户提供的两张 AI 生成夜场图，原件在 outputs/resources/reveal-assets-20261116/）：
// 贴在镜头前方一段圆柱面上；hv＝草地与看台交界（视平线）在图中的高度比例，lights＝图中灯塔的位置 [u, v]（0..1），
// 泛光灯光晕、光束、T7 逐盏点亮、T5 熄灯都按这些位置来。默认 a（用户 2026-11-16 选定）；b 留作备选。
const BACKDROPS = {
  a: { file: "night_a.jpg", hv: 0.747, lights: [[0.063, 0.164], [0.196, 0.26], [0.346, 0.358], [0.654, 0.358], [0.806, 0.255], [0.937, 0.152]] },
  b: { file: "night_b.jpg", hv: 0.645, lights: [[0.155, 0.15], [0.2, 0.36], [0.35, 0.34], [0.44, 0.335], [0.57, 0.335], [0.68, 0.34], [0.81, 0.36], [0.85, 0.15]] },
};
const HUES = [0xff5a6e, 0xffb347, 0xffe66d, 0x5df2a0, 0x5ac8ff, 0xb388ff, 0xff7ad9];
const GOLD_PAL = () => [0xffd36b, 0xf2c14e, 0xffe9a8, 0xd99a2b, 0xfff4d6].map((h) => new THREE.Color(h));      // T6 金纸
const CHAMP_PAL = () => [0xffffff, 0xfff6e0, 0xffe7b0, 0xf2c14e, 0xe9e4ff].map((h) => new THREE.Color(h));      // T7 白金香槟

function ctex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function radial(stops, size = 128) {
  return ctex(size, size, (g) => { const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, size, size); });
}
// 逐像素算透明度的白色贴图：fn(x, y) → 0..1，x / y 以中心为原点、范围 -1..1。用来做没有硬边的光
function ptex(w, h, fn) {
  return ctex(w, h, (g) => { const im = g.createImageData(w, h), d = im.data;
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(255 * clamp(fn((i + 0.5) / w * 2 - 1, (j + 0.5) / h * 2 - 1))); }
    g.putImageData(im, 0, 0); });
}
function loadImg(url, ms = 6000) {
  return new Promise((res) => {
    if (!url) return res(null);
    const im = new Image(); let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    im.onload = () => fin(im.naturalWidth ? im : null); im.onerror = () => fin(null); setTimeout(() => fin(null), ms); im.src = url;
  });
}
const loadTex = (url, srgb) => new Promise((res) => new THREE.TextureLoader().load(url, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; res(t); }, undefined, () => res(null)));
const rep = (t, x, y) => { if (!t) return null; const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
const std = (o) => new THREE.MeshStandardMaterial(o);
const glowMat = (map, color, opacity = 1) => new THREE.SpriteMaterial({ map, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
const hot = (color, k) => new THREE.Color(color).multiplyScalar(k);          // 亮度大于 1 的自发光色：交给辉光
function fitText(g, text, maxW, size) { let s = size; do { g.font = `${s}px ${FONT}`; s -= 2; } while (g.measureText(text).width > maxW && s > 10); }
function drawCrest(g, img, code, color, cx, cy, r) {
  if (img) { const k = Math.min(2 * r / img.naturalWidth, 2 * r / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; g.drawImage(img, cx - w / 2, cy - h / 2, w, h); return; }
  g.save(); g.translate(cx, cy); g.beginPath(); g.moveTo(-r * 0.8, -r); g.lineTo(r * 0.8, -r); g.lineTo(r * 0.8, r * 0.2); g.quadraticCurveTo(r * 0.8, r * 0.8, 0, r); g.quadraticCurveTo(-r * 0.8, r * 0.8, -r * 0.8, r * 0.2); g.closePath();
  g.fillStyle = color || "#555"; g.fill(); g.lineWidth = r * 0.08; g.strokeStyle = "rgba(255,255,255,.85)"; g.stroke();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, code || "?", r * 1.3, r * 0.8); g.fillText(code || "?", 0, -r * 0.1); g.restore();
}
// 国旗：有图画图（圆角、细边），没有图就写国名
function drawFlag(g, img, name, cx, cy, w, h, alpha) {
  if (!img) { g.save(); g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, name || "—", w * 1.5, h * 0.9); g.fillText(name || "—", cx, cy); g.restore(); return; }
  const k = Math.min(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k, x = cx - iw / 2, y = cy - ih / 2, r = Math.min(iw, ih) * 0.06;
  // alpha：隧道揭晓用的半透明国旗（用户 2026-11-16：不要实心，透出后面的隧道）——不垫黑底、不加阴影和描边
  if (alpha != null) { g.save(); g.globalAlpha = alpha; g.beginPath(); g.roundRect(x, y, iw, ih, r); g.clip(); g.drawImage(img, x, y, iw, ih); g.restore(); return; }
  g.save(); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + iw, y, x + iw, y + ih, r); g.arcTo(x + iw, y + ih, x, y + ih, r); g.arcTo(x, y + ih, x, y, r); g.arcTo(x, y, x + iw, y, r); g.closePath();
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 14; g.fillStyle = "#000"; g.fill(); g.shadowBlur = 0; g.clip(); g.drawImage(img, x, y, iw, ih); g.restore();
  g.save(); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2; g.strokeRect(x, y, iw, ih); g.restore();
}

// 加色粒子（火花、烟花）：按寿命把颜色衰减到黑
class Parts {
  constructor(n, tex, size) {
    this.n = n; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.next = 0; this.grav = 0; this.drag = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.c, 3));
    this.obj = new THREE.Points(g, new THREE.PointsMaterial({ map: tex, size, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    this.obj.frustumCulled = false;
  }
  emit(x, y, z, vx, vy, vz, life, col, k = 1) {
    const i = this.next, j = i * 3; this.next = (i + 1) % this.n;
    this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
    this.col[j] = col.r * k; this.col[j + 1] = col.g * k; this.col[j + 2] = col.b * k; this.life[i] = this.max[i] = life;
  }
  step(dt) {
    const d = Math.max(0, 1 - this.drag * dt);
    for (let i = 0, j = 0; i < this.n; i++, j += 3) {
      if (this.life[i] <= 0) { this.c[j] = this.c[j + 1] = this.c[j + 2] = 0; continue; }
      this.life[i] -= dt; this.v[j + 1] -= this.grav * dt; this.v[j] *= d; this.v[j + 1] *= d; this.v[j + 2] *= d;
      this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
      const k = clamp(this.life[i] / this.max[i]); this.c[j] = this.col[j] * k; this.c[j + 1] = this.col[j + 1] * k; this.c[j + 2] = this.col[j + 2] * k;
    }
    this.obj.geometry.attributes.position.needsUpdate = true; this.obj.geometry.attributes.color.needsUpdate = true;
  }
}
// 电光：一条折线带（中点位移法生成），加色、两边柔边，交给辉光；regen 重新劈一次
class Bolt {
  constructor(n, color, width) {
    const boltTex = ptex(4, 64, (x, y) => Math.exp(-y * y * 30) + 0.35 * Math.exp(-y * y * 3));      // 每条自带（贴图随场景一起释放，不跨实例共用）
    n = 1 << Math.round(Math.log2(Math.max(2, n)));      // 中点位移要求段数是 2 的幂
    this.n = n; this.w = width; this.pts = Array.from({ length: n + 1 }, () => new THREE.Vector3());
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array((n + 1) * 6); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    const uv = new Float32Array((n + 1) * 4); for (let i = 0; i <= n; i++) { uv[i * 4] = uv[i * 4 + 2] = i / n; uv[i * 4 + 1] = 0; uv[i * 4 + 3] = 1; } g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const idx = []; for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: boltTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: 0 }));
    this.mesh.frustumCulled = false;
  }
  regen(a, b, jit) {
    const p = this.pts, n = this.n; p[0].copy(a); p[n].copy(b);
    for (let step = n; step > 1; step >>= 1) { const j = jit * step / n;
      for (let i = 0; i < n; i += step) { const m = i + step / 2; p[m].lerpVectors(p[i], p[i + step], 0.5); p[m].x += rnd(-j, j); p[m].z += rnd(-j, j) * 0.5; p[m].y += rnd(-j, j) * 0.25; } }
    for (let i = 0; i <= n; i++) { const q = p[Math.min(n, i + 1)], r = p[Math.max(0, i - 1)], dx = q.x - r.x, dy = q.y - r.y, l = Math.hypot(dx, dy) || 1, w = this.w * (1 - 0.55 * i / n);
      const nx = -dy / l * w, ny = dx / l * w, k = i * 6; this.pos[k] = p[i].x + nx; this.pos[k + 1] = p[i].y + ny; this.pos[k + 2] = p[i].z; this.pos[k + 3] = p[i].x - nx; this.pos[k + 4] = p[i].y - ny; this.pos[k + 5] = p[i].z; }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}
// 烟：一池子半透明面片，各自变大、淡出（不是加色，不会糊成白球）
class Smoke {
  constructor(n, tex, color, parent) {
    this.s = Array.from({ length: n }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, opacity: 0, transparent: true, depthWrite: false })); sp.visible = false; sp.userData = { life: 0 }; parent.add(sp); return sp; });
    this.next = 0;
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, a) {
    const sp = this.s[this.next]; this.next = (this.next + 1) % this.s.length;
    sp.position.set(x, y, z); sp.userData = { life, max: life, vx, vy, vz, s0, s1, a }; sp.material.rotation = rnd(6.28); sp.visible = true;
  }
  step(dt) {
    for (const sp of this.s) { const u = sp.userData; if (u.life <= 0) { sp.visible = false; continue; }
      u.life -= dt; const k = 1 - clamp(u.life / u.max); sp.position.x += u.vx * dt; sp.position.y += u.vy * dt; sp.position.z += u.vz * dt;
      u.vx *= 1 - 0.8 * dt; u.vz *= 1 - 0.8 * dt; sp.scale.setScalar(lerp(u.s0, u.s1, outCubic(k))); sp.material.opacity = u.a * Math.min(1, k * 6) * (1 - k); }
  }
}

// 真实录音音效（app/reveal/audio/*.mp3）。ac 为空、被静音或文件读不到时静默。
class Sfx {
  constructor(ac) { this.ac = ac && ac.state === "running" ? ac : null; this.buf = {}; this.live = new Set();
    if (this.ac) { this.out = this.ac.createGain(); this.out.gain.value = 0.9; this.out.connect(this.ac.destination); } }
  load(names) {
    if (!this.ac) return Promise.resolve();
    return Promise.all(names.map((n) => fetch(`${BASE}/audio/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => this.ac.decodeAudioData(b)).then((b) => { this.buf[n] = b; }).catch(() => {})));
  }
  // o: { gain, rate, delay, offset, fadeIn, fadeOut, lowpass, loop }；返回 { g, f, stop(fade) }
  play(n, o = {}) {
    const b = this.buf[n]; if (!this.ac || !b) return null;
    try {
      const ac = this.ac, t = ac.currentTime + (o.delay || 0), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = !!o.loop; s.playbackRate.value = o.rate || 1;
      let node = s, f = null; if (o.lowpass) { f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lowpass; node.connect(f); node = f; }
      node.connect(g).connect(this.out);
      const vol = o.gain == null ? 1 : o.gain, dur = (b.duration - (o.offset || 0)) / (o.rate || 1);
      if (o.fadeIn) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + o.fadeIn); } else g.gain.setValueAtTime(vol, t);
      if (o.fadeOut && !o.loop) { g.gain.setValueAtTime(vol, t + Math.max(0.01, dur - o.fadeOut)); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
      s.start(t, o.offset || 0);
      const h = { g, f, stop: (fade = 0.25) => { try { const now = ac.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0.0001, now + fade); s.stop(now + fade + 0.02); } catch (e) { /* 已经停了 */ } this.live.delete(h); } };
      this.live.add(h); s.onended = () => this.live.delete(h); return h;
    } catch (e) { return null; }
  }
  stopAll(fade = 0.3) { [...this.live].forEach((h) => h.stop(fade)); }
}

export class SigningReveal {
  // opts: { name, position, tier(0..5，对应 TIERS 的 T2～T7), accent(可选，默认档位色), tag, tagZh,
  //         nation: { name, flag(url) }, club: { name, crest(url), code, color },       // 这张卡原本的国家与俱乐部
  //         myCrest, myCode, myColor, cardUrl, faceUrl, audio(AudioContext), reduced, onFlash(v), onStage(k), onDone() }
  constructor(host, opts) {
    this.host = host; this.o = Object.assign({ tier: 0, accent: "#f2c14e", position: "", name: "", tag: "ACADEMY GRADUATE", tagZh: "青训新星", nation: {}, club: {} }, opts || {});
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.pr = Math.min(window.devicePixelRatio || 1, 1.75); r.setPixelRatio(this.pr); r.toneMapping = THREE.NoToneMapping;       // 不做色调映射：卡面颜色保持原样，高光交给辉光
    r.domElement.className = "sgn-canvas"; host.appendChild(r.domElement);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x020203); this.scene.fog = new THREE.Fog(0x020203, 9, 62);
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.05, 600);
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 })); this.composer.setPixelRatio(this.pr);
    this.composer.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.6, 0.82); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.fx = TIERS[Math.max(0, Math.min(TIERS.length - 1, this.o.tier | 0))]; if (!opts || !opts.accent) this.o.accent = this.fx.color;      // 没指定颜色就用档位色
    this.acc = new THREE.Color(this.o.accent); this.warm = new THREE.Color(0xffe2ae);
    const GOLDS = GOLD_PAL();
    const CHAMP = CHAMP_PAL(); this.pick = () => (this.fx.champ ? CHAMP[Math.random() * CHAMP.length | 0] : this.fx.sig === "gold" ? GOLDS[Math.random() * 4 | 0] : this.acc);
    this.bd = BACKDROPS[this.o.backdrop || (typeof window !== "undefined" && window.__ytBackdrop) || "a"] || BACKDROPS.a;      // window.__ytBackdrop：预览里切换背景板对比用
    this.t = 0; this.stage = -1; this.pulse = 0; this.fired = {}; this.playing = false; this.inStad = false; this.fwAt = 0;
    this.sfx = new Sfx(this.o.audio); this.speed = this.o.speed || SPEED;      // 音效本身按原速播，所以提前量（蓄力到撞击 0.94 秒等）要乘上 speed
    this._resize = () => this.resize(); window.addEventListener("resize", this._resize); this.resize();
  }
  resize() {
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  async load() {
    const o = this.o, cap = this.renderer.capabilities.maxTextureSize, mem = navigator.deviceMemory || 4;
    try { if (document.fonts && document.fonts.load) await Promise.race([document.fonts.load(`40px "LeagueGothic"`), new Promise((r) => setTimeout(r, 800))]); } catch (e) { /* 用后备字体 */ }
    const tx = (n, srgb) => loadTex(`${BASE}/tex/${n}.jpg`, srgb);
    const [clubImg, myImg, faceImg, flagImg, cc, cn, cr, pc, pn, prr, pm, pano] = await Promise.all([loadImg(o.club.crest, 2500), loadImg(o.myCrest, 2500), loadImg(o.faceUrl, 2500), loadImg(o.nation.flag, 2500),
      tx("concrete_color", 1), tx("concrete_normal"), tx("concrete_rough"), tx("plates_color", 1), tx("plates_normal"), tx("plates_rough"), tx("plates_metal"),
      loadTex(`${BASE}/${this.bd.file}`, 1), this.sfx.load(["riser_hit", "slam", "drum", "ooh1", "ooh2", "ooh3", "impact", "crowd_roar", "crowd_far", "firework"])]);
    // 没有队徽图的俱乐部（2026-11-16 用户：给一个和现有队徽风格一致的通用队徽，AI 生成）：读 reveal/crest_generic.png；文件不在时仍画原来的盾形＋简称
    const genericCrest = clubImg ? null : await loadImg(`${BASE}/crest_generic.png`, 1500);
    this.img = { club: clubImg || genericCrest, my: myImg, face: faceImg, flag: flagImg }; this.T = { cc, cn, cr, pc, pn, pr: prr, pm, pano };
    this.tex = { soft: radial([[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,.55)"], [1, "rgba(255,255,255,0)"]]),
      dot: radial([[0, "rgba(255,255,255,1)"], [0.2, "rgba(255,255,255,.9)"], [0.55, "rgba(255,255,255,.18)"], [1, "rgba(255,255,255,0)"]], 64),
      puff: ctex(256, 256, (c, w) => { for (let i = 0; i < 26; i++) { const a = rnd(6.28), d = rnd(0, w * 0.26), x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d, r = rnd(w * 0.1, w * 0.24), g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255,255,255,.2)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, w, w); } }),
      ray: ctex(64, 256, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, "rgba(255,255,255,.7)"); s.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = s; c.beginPath(); c.moveTo(w * 0.44, 0); c.lineTo(w * 0.56, 0); c.lineTo(w, h); c.lineTo(0, h); c.fill(); }) };
    // 室内环境反射：一间暗屋子加几条暖色灯带
    const pm2 = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.BoxGeometry(14, 6, 30), new THREE.MeshBasicMaterial({ color: 0x08080a, side: THREE.BackSide })));
    [[-6.8, 1.5, 0, 0.1, 1.2, 26], [6.8, 1.5, 0, 0.1, 1.2, 26], [0, 2.9, 0, 3, 0.1, 26], [0, 0, -14.5, 4, 4, 0.1]].forEach(([x, y, z, w, h, d], i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: hot(i === 3 ? 0xffffff : this.warm, i === 3 ? 2.2 : 1.5) })); m.position.set(x, y, z); es.add(m); });
    this.envRoom = pm2.fromScene(es, 0.03).texture; es.traverse((x) => { if (x.geometry) { x.geometry.dispose(); x.material.dispose(); } });
    this.envStad = pano ? pm2.fromEquirectangular(pano).texture : this.envRoom; pm2.dispose();
    this.scene.environment = this.envRoom; this.scene.environmentIntensity = 0.55;
    this.buildCorridor(); this.buildTunnel(); this.buildStadium();
    this.gB.visible = false; this.gS.visible = false;
    loadImg(o.cardUrl, 15000).then((im) => { if (im && this.cardFront && !this.dead) this.setCard(im); });      // 真卡面合成要几秒：边播边等，到了就换上
    if (o.cardLive) this.loadLive(o.cardLive).catch(() => {});                                                   // 动态卡：没有视频就保持静态图
    this.prewarm();
    this.frame(0, 0);
  }
  // 预热（2026-11-16）：着色器按“可见的灯 + 雾 + 环境贴图”组合编译，贴图在第一次画到时才上传，原来都赶在开门、第一项揭晓、进球场那一帧做，
  // 每次卡 50～90ms（手机上更久）。加载时按三种场面各编译一遍、把要用的贴图先传上 GPU，播放中就不再现编。
  prewarm() {      // 注意别叫 warm：this.warm 是暖光颜色
    const r = this.renderer, sc = this.scene, cam = this.cam, fog = sc.fog;
    const vis = (a, b, s) => { this.gA.visible = a; this.gB.visible = b; this.gS.visible = s; };
    const showAll = (g) => g.traverse((x) => { if (x.visible === false) { (this._hid || (this._hid = [])).push(x); x.visible = true; } });
    const upload = (g) => g.traverse((x) => { const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : [];      // 材质可能是数组
      for (const m of ms) for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap"]) { const t = m[k]; if (t && t.isTexture && !t.isVideoTexture) r.initTexture(t); } });
    const rt0 = r.getRenderTarget(); r.setRenderTarget(this.composer.readBuffer);      // 场景是画进后期的离屏缓冲（线性色彩）的，着色器要按它编，按屏幕编的用不上
    try {
      this._hid = []; showAll(this.gB); showAll(this.gS);                            // 揭晓内容、两侧灯、彩带等平时隐藏的也要算进去
      // 只能整场景编：r164 的 compile(子组, cam, scene) 会把子组里的灯数两遍，编出来的灯数和实际播放对不上，等于白编
      vis(true, true, false); r.compile(sc, cam); upload(this.gB);                  // 开门：通道和隧道同时可见，两边的灯都算进来
      vis(false, true, false); r.compile(sc, cam);                                  // 隧道：通道的灯没了
      sc.fog = null; sc.environment = this.envStad; vis(false, false, true); r.compile(sc, cam); upload(this.gS);      // 球场
    } catch (e) { console.warn("signing3d prewarm failed", e); }      // 预热失败就按原来边播边编，但要留下痕迹
    r.setRenderTarget(rt0);
    this._hid.forEach((x) => { x.visible = false; }); this._hid = null;
    sc.fog = fog; sc.environment = this.envRoom; vis(true, false, false);
  }

  /* ---------- 第一幕：球员通道 ---------- */
  buildCorridor() {
    const W = 6, H = 3.6, L = 18, zc = -5, g = this.gA = new THREE.Group(), acc = this.acc, Tx = this.T, dz = -14;
    const add = (m, x, y, z, ry = 0, rx = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, 0); g.add(m); return m; };
    const wall = std({ map: rep(Tx.cc, 6, 1.2), normalMap: rep(Tx.cn, 6, 1.2), roughnessMap: rep(Tx.cr, 6, 1.2), color: 0x9a9aa2, roughness: 1 });
    add(new THREE.Mesh(new THREE.PlaneGeometry(L, H), wall), -W / 2, H / 2, zc, Math.PI / 2); add(new THREE.Mesh(new THREE.PlaneGeometry(L, H), wall), W / 2, H / 2, zc, -Math.PI / 2);
    const floor = std({ map: rep(Tx.cc, 2, 6), normalMap: rep(Tx.cn, 2, 6), normalScale: new THREE.Vector2(0.35, 0.35), color: 0x2b2b33, roughness: 0.2, metalness: 0.15, envMapIntensity: 1.6 });
    add(new THREE.Mesh(new THREE.PlaneGeometry(W, L), floor), 0, 0, zc, 0, -Math.PI / 2);
    add(new THREE.Mesh(new THREE.PlaneGeometry(W, L), std({ color: 0x0c0c0f, roughness: 0.95 })), 0, H, zc, 0, Math.PI / 2);
    // 墙裙、踢脚、横梁、管线
    const panel = std({ map: rep(Tx.pc, 9, 0.6), normalMap: rep(Tx.pn, 9, 0.6), roughnessMap: rep(Tx.pr, 9, 0.6), metalnessMap: rep(Tx.pm, 9, 0.6), color: 0x7c7f8c, metalness: 1, roughness: 1 });
    const trim = std({ color: 0x2c2c33, metalness: 0.9, roughness: 0.3 }), ledAcc = new THREE.MeshBasicMaterial({ color: hot(acc, 1.9), fog: false });
    for (const sx of [-1, 1]) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, L), panel), sx * (W / 2 - 0.03), 0.6, zc);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, L), trim), sx * (W / 2 - 0.05), 1.225, zc);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, L), ledAcc), sx * (W / 2 - 0.11), 1.2, zc);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, L), trim), sx * (W / 2 - 0.04), 0.07, zc);
      [0.28, 0.44, 0.62].forEach((dx, i) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035 + i * 0.012, 0.035 + i * 0.012, L, 10), std({ color: i === 1 ? 0x8a2f24 : 0x4a4d55, metalness: 0.8, roughness: 0.35 })); p.rotation.x = Math.PI / 2; p.position.set(sx * (W / 2 - dx), H - 0.42 - i * 0.03, zc); g.add(p); });
    }
    for (let i = 0; i < 7; i++) add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, 0.4), std({ color: 0x15151a, roughness: 0.8 })), 0, H - 0.15, 2.6 - i * 2.75);
    // 壁灯：灯具自发光（交给辉光）+ 贴墙向下的聚光
    this.sconce = [];
    for (const sx of [-1, 1]) for (const z of [-1.2, -5.6, -10]) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.6), std({ color: 0x18181c, metalness: 0.8, roughness: 0.4 })), sx * (W / 2 - 0.1), 3.02, z);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.52), new THREE.MeshBasicMaterial({ color: hot(this.warm, 2.4), fog: false })), sx * (W / 2 - 0.1), 2.975, z);
      const sp = new THREE.SpotLight(this.warm, 34, 9, 0.62, 0.9, 1.6); sp.position.set(sx * (W / 2 - 0.3), 2.95, z); sp.target.position.set(sx * (W / 2 - 0.05), 0, z); g.add(sp, sp.target); this.sconce.push(sp);
    }
    g.add(new THREE.HemisphereLight(0x4a4f66, 0x0a0a0c, 0.5));
    // 观感（2026-11-16）：壁灯下的光锥、空气里的浮尘、横梁间的顶灯、墙上的队徽与字样
    this.cones = [];
    for (const sx of [-1, 1]) for (const z of [-1.2, -5.6, -10]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.0), new THREE.MeshBasicMaterial({ map: this.tex.ray, color: this.warm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.13, fog: false }));
      m.geometry.translate(0, -1.5, 0); m.position.set(sx * (W / 2 - 0.5), 2.97, z + 0.02); g.add(m); this.cones.push(m); }
    const dn = 220, dp = new Float32Array(dn * 3); for (let i = 0; i < dn; i++) { dp[i * 3] = rnd(-2.8, 2.8); dp[i * 3 + 1] = rnd(0.2, 3.3); dp[i * 3 + 2] = rnd(-13.5, 2); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: this.tex.dot, color: this.warm, size: 0.035, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false, fog: false })); g.add(this.dust);
    for (let i = 0; i < 6; i++) add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.42), new THREE.MeshBasicMaterial({ color: hot(this.warm, 1.25), fog: false })), 0, H - 0.02, 1.2 - i * 2.75);
    const decal = (draw) => std({ map: ctex(1024, 512, (c, w, h) => { c.textAlign = "center"; c.textBaseline = "middle"; draw(c, w, h); }), transparent: true, opacity: 0.8, roughness: 0.85, depthWrite: false });
    const d1 = decal((c, w, h) => { drawCrest(c, this.img.my, this.o.myCode, this.o.myColor, 190, h / 2, 150); c.fillStyle = "rgba(255,255,255,.9)"; c.textAlign = "left"; c.font = `170px ${FONT}`; c.fillText("ACADEMY", 380, h / 2 - 50);
      c.fillStyle = "#" + acc.getHexString(); c.font = `84px ${FONT}`; c.fillText("THE NEXT GENERATION", 384, h / 2 + 90); });
    const d2 = decal((c, w, h) => { c.fillStyle = "rgba(255,255,255,.13)"; c.font = `430px ${FONT}`; c.fillText(String(this.o.myCode || "").toUpperCase(), w / 2, h / 2 + 30); c.strokeStyle = "#" + acc.getHexString(); c.lineWidth = 6; c.strokeRect(40, 60, w - 80, 8); c.strokeRect(40, h - 68, w - 80, 8); });
    add(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), d1), -W / 2 + 0.012, 2.28, -5.6, Math.PI / 2); add(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), d2), W / 2 - 0.012, 2.28, -5.6, -Math.PI / 2);
    const strip = new THREE.MeshBasicMaterial({ color: hot(this.warm, 2.1), fog: false });
    for (const sx of [-1, 1]) { add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, L), strip), sx * 1.75, 0.007, zc); add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.01, L), trim), sx * 1.75, 0.004, zc); }
    // 尽头的墙、门框与双开门
    const endM = std({ map: rep(Tx.cc, 1, 1.2), normalMap: rep(Tx.cn, 1, 1.2), color: 0x6c6c74, roughness: 0.9 });
    add(new THREE.Mesh(new THREE.BoxGeometry(1.4, H, 0.35), endM), -2.3, H / 2, dz); add(new THREE.Mesh(new THREE.BoxGeometry(1.4, H, 0.35), endM), 2.3, H / 2, dz); add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 0.35), endM), 0, 3.3, dz);
    const frame = std({ color: 0x1d1d22, metalness: 0.95, roughness: 0.28 });
    add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.07, 0.5), frame), -1.67, 1.535, dz); add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.07, 0.5), frame), 1.67, 1.535, dz); add(new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.14, 0.5), frame), 0, 3.07, dz);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.025, 3.0, 0.025), ledAcc), -1.585, 1.5, dz + 0.26); add(new THREE.Mesh(new THREE.BoxGeometry(0.025, 3.0, 0.025), ledAcc), 1.585, 1.5, dz + 0.26); add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.025, 0.025), ledAcc), 0, 2.99, dz + 0.26);
    const leafM = std({ map: rep(Tx.pc, 1, 2), normalMap: rep(Tx.pn, 1, 2), roughnessMap: rep(Tx.pr, 1, 2), metalnessMap: rep(Tx.pm, 1, 2), color: 0x9094a2, metalness: 1, roughness: 1, envMapIntensity: 1.4 });
    const chrome = std({ color: 0xc9ccd4, metalness: 1, roughness: 0.16 });
    this.doors = [-1, 1].map((sx) => { const pv = new THREE.Group(); pv.position.set(sx * 1.6, 0, dz);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.59, 3.0, 0.09), leafM); leaf.position.set(-sx * 0.8, 1.5, 0);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.1, 12), chrome); bar.rotation.z = Math.PI / 2; bar.position.set(-sx * 0.82, 1.05, 0.1);
      const kick = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.012), chrome); kick.position.set(-sx * 0.8, 0.2, 0.05);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.1), new THREE.MeshBasicMaterial({ color: hot(0xffffff, 0.35), fog: false })); win.position.set(-sx * 1.2, 2.05, 0);
      pv.add(leaf, bar, kick, win); g.add(pv); pv.userData.win = win; return pv; });
    this.seam = add(new THREE.Mesh(new THREE.PlaneGeometry(0.02, 3.0), new THREE.MeshBasicMaterial({ color: hot(0xffffff, 1), fog: false })), 0, 1.5, dz + 0.05);
    this.lightWall = add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.0), new THREE.MeshBasicMaterial({ color: hot(0xffffff, 3), fog: false })), 0, 1.5, dz - 0.6);
    this.doorLight = new THREE.PointLight(0xffffff, 0, 22, 1.6); this.doorLight.position.set(0, 1.6, dz + 0.2); g.add(this.doorLight);
    this.rays = [-0.7, -0.35, 0, 0.35, 0.7].map((a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 12), new THREE.MeshBasicMaterial({ map: this.tex.ray, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false, side: THREE.DoubleSide }));
      m.geometry.translate(0, -6, 0); m.rotation.set(-Math.PI / 2 + 0.06, 0, a); m.position.set(0, 1.5, dz + 0.1); g.add(m); return m; });
    // 门前悬着的签约牌：金属边框的实体牌，正面自发光（我方队徽 + 问号）
    const plateTex = ctex(360, 504, (c, w, h) => {
      const b = c.createLinearGradient(0, 0, w, h); b.addColorStop(0, "#1e1e25"); b.addColorStop(1, "#08080a"); c.fillStyle = b; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.07; c.fillStyle = "#fff"; for (let i = -h; i < w; i += 30) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + 12, h); c.lineTo(i + h + 12, 0); c.lineTo(i + h, 0); c.fill(); } c.globalAlpha = 1;
      c.strokeStyle = "#" + acc.getHexString(); c.lineWidth = 3; c.strokeRect(20, 20, w - 40, h - 40);
      drawCrest(c, this.img.my, this.o.myCode, this.o.myColor, w / 2, 150, 78);
      c.fillStyle = "#" + acc.getHexString(); c.textAlign = "center"; c.textBaseline = "middle"; c.font = `170px ${FONT}`; c.fillText("?", w / 2, 340);
      c.fillStyle = "rgba(255,255,255,.8)"; fitText(c, this.o.tag, w - 70, 36); c.fillText(this.o.tag, w / 2, 452);
    });
    this.plate = new THREE.Group(); this.plate.position.set(0, 1.62, dz + 0.5);
    const gold = std({ color: acc.clone().lerp(new THREE.Color(0xffffff), 0.15), metalness: 1, roughness: 0.22, envMapIntensity: 1.8, transparent: true });
    this.plateFace = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.68), new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, fog: false })); this.plateFace.position.z = 0.026;
    this.plateBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.78, 0.05), gold); this.plate.add(this.plateBody, this.plateFace); g.add(this.plate);
    this.plateGlow = new THREE.Sprite(glowMat(this.tex.soft, acc, 0.3)); this.plateGlow.scale.set(3.6, 4, 1); this.plateGlow.position.set(0, 1.62, dz + 0.3); g.add(this.plateGlow);
    const pl = this.plateLight = new THREE.SpotLight(0xffffff, 9, 8, 0.5, 0.7, 1.4); pl.position.set(0, 3.3, dz + 3.2); pl.target = this.plate; g.add(pl);
    this.smoke = new Smoke(90, this.tex.puff, 0xb9bcc6, g);
    this.buildOmen(g);
    this.scene.add(g);
  }
  // 通道里的开场气质（设计 §5.1 第一幕：一抽就能感到档位）。门缝光色随档；另外每档一个通道小动作。
  buildOmen(g) {
    const s = this.fx.sig, O = this.omen = { kind: s };
    O.seamCol = s === "spot" ? new THREE.Color(0xdfe8ff) : this.acc.clone().lerp(new THREE.Color(0xffffff), 0.25);
    // 熄灯用：通道里所有自发光（灯具、灯带、顶灯）的材质和原色；门缝、门后光墙、签约牌不算
    const keep = new Set([this.seam.material, this.lightWall.material, this.plateFace.material, ...this.doors.map((d) => d.userData.win.material)]);
    O.glow = []; g.traverse((x) => { const m = x.material; if (m && m.isMeshBasicMaterial && !keep.has(m) && !m.map && Math.max(m.color.r, m.color.g, m.color.b) > 1 && !O.glow.some((q) => q.m === m)) O.glow.push({ m, c: m.color.clone() }); });
    if (s === "row") O.floor = [-1, 1].flatMap((sx) => Array.from({ length: 9 }, (_, i) => { const sp = new THREE.Sprite(glowMat(this.tex.soft, hot(this.acc, 1.6), 0)); sp.scale.set(0.5, 0.22, 1); sp.position.set(sx * 1.75, 0.04, 1.2 - i * 1.6); sp.userData.i = i; g.add(sp); return sp; }));
    if (s === "gold") { O.dust = new Parts(500, this.tex.dot, 0.05); O.dust.grav = 0.25; g.add(O.dust.obj); }
  }
  stepOmen(t, dt, pre, open) {
    const O = this.omen, sfx = this.sfx; if (!O) return; let shake = 0, flick = 1, dark = 0;
    if (O.kind === "show") O.seamCol.setRGB(1, 0.9, 0.72).multiplyScalar(0.8 + 0.2 * Math.sin(t * 3));        // T7：门缝白金光在呼吸
    if (O.kind === "row") O.floor.forEach((sp) => { sp.material.opacity = smooth(seg(t, 0.35 + sp.userData.i * 0.18, 0.5 + sp.userData.i * 0.18)) * (1 - 0.6 * open); });      // T3：地灯一路亮到门口
    if (O.kind === "flame" && t > 0.7 && t < T.open) flick = 0.85 + 0.9 * Math.abs(Math.sin(t * 13.1) * Math.sin(t * 7.3 + 1.1));      // T4：门缝里的光像火光一样跳动
    if (O.kind === "storm") for (const [k, at] of [["k1", 1.2], ["k2", 1.8]]) {                         // T5：门开之前被从里面撞了两下
      this.cue(k, at, () => sfx.play("slam", { gain: 0.5, rate: 0.72 })); const d = t - at; if (d > 0 && d < 0.35) { const e = Math.sin(d / 0.35 * Math.PI) * (1 - d / 0.35); this.doors[0].rotation.y += 0.05 * e; this.doors[1].rotation.y -= 0.05 * e; shake = Math.max(shake, 0.03 * e); flick = 1 + 1.5 * e; } }
    if (O.kind === "gold") { for (let i = 0; i < 4; i++) O.dust.emit(rnd(-2.6, 2.6), 3.45, rnd(-13, 1.5), rnd(-0.1, 0.1), rnd(-0.35, -0.1), rnd(-0.1, 0.1), rnd(3, 5), this.pick(), 1.3); O.dust.step(dt); }      // T6：金粉从顶上飘下
    if (O.kind === "show") {                                                                            // T7：地面低频震动，开门前通道灯全灭一拍再全亮
      this.cue("rumble", 0.5, () => sfx.play("drum", { gain: 0.7, rate: 0.5, fadeOut: 2 }));
      shake = 0.008 * seg(t, 0.5, 1.0) * (1 - seg(t, 1.45, 1.5));
      dark = seg(t, 1.45, 1.5) * (1 - seg(t, 1.95, 2.0));
      this.cue("lightsback", 1.97, () => sfx.play("slam", { gain: 0.6, rate: 0.9 }));
    }
    for (const q of O.glow) q.m.color.copy(q.c).multiplyScalar(1 - 0.96 * dark);
    if (dark > 0) { this.sconce.forEach((s) => { s.intensity *= 1 - dark; }); this.cones.forEach((c) => { c.material.opacity *= 1 - dark; }); this.plateLight.intensity = 9 * (1 - 0.8 * dark); }
    this.omenShake = shake;
    const sv = (0.4 + 3.5 * pre * pre) * flick + (dark ? 1.2 * dark : 0);                                 // 门缝光：档位色；熄灯那一拍里只剩门缝在亮
    this.seam.material.color.copy(O.seamCol).multiplyScalar(sv); this.lightWall.material.color.copy(O.seamCol).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(3);
    this.doorLight.color.copy(O.seamCol); this.doorLight.intensity *= flick;
  }

  /* ---------- 第二幕：揭晓隧道（外壳跟着相机走，贴图反向滚动；肋架按相机位置循环，等于无限长） ---------- */
  buildTunnel() {
    const g = this.gB = new THREE.Group(), W = 5, H = 3.4, N = 24, SP = 2.5, len = 96, Tx = this.T, acc = this.acc; this.B = { N, SP, P: N * SP, W, H, z0: -14.6, len };
    const mk = (rx, ry, color, rough) => std({ map: rep(Tx.pc, rx, ry), normalMap: rep(Tx.pn, rx, ry), color, metalness: 0.75, roughness: rough, envMapIntensity: 1.1 });
    const ml = mk(len / 2.4, 1.4, 0x3a3e4a, 0.55), mr = mk(len / 2.4, 1.4, 0x3a3e4a, 0.55), mf = mk(2, len / 2.4, 0x24272f, 0.3), mc = mk(2, len / 2.4, 0x1c1e24, 0.65);
    this.bShell = new THREE.Group();
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(len, H), ml); wl.position.set(-W / 2, H / 2, 0); wl.rotation.y = Math.PI / 2;
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(len, H), mr); wr.position.set(W / 2, H / 2, 0); wr.rotation.y = -Math.PI / 2;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, len), mf); fl.rotation.x = -Math.PI / 2;
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(W, len), mc); ce.rotation.x = Math.PI / 2; ce.position.y = H;
    const strip = new THREE.MeshBasicMaterial({ color: hot(this.warm, 2.1), fog: false });
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, len), strip); s1.position.set(-1.15, 0.007, 0); const s2 = s1.clone(); s2.position.x = 1.15;
    this.bShell.add(wl, wr, fl, ce, s1, s2); g.add(this.bShell);
    // 贴图在世界里不动：外壳挪了多少，偏移就反向补多少（+1 / -1 是各面 uv 沿 z 的方向）
    this.bScroll = [[ml, "x", -1], [mr, "x", 1], [mf, "y", -1], [mc, "y", 1]].map(([m, ax, sg]) => ({ maps: [m.map, m.normalMap], ax, sg, k: 1 / 2.4 }));
    const ribM = std({ color: 0x23252c, metalness: 0.95, roughness: 0.32, envMapIntensity: 1.3 });
    this.ribs = [new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, H, 0.34), ribM, N), new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, H, 0.34), ribM, N), new THREE.InstancedMesh(new THREE.BoxGeometry(W, 0.2, 0.34), ribM, N)];
    // 顶角的 45° 斜撑：肋架不再是光秃秃的方框，轮廓成拱形
    this.braces = [new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1.15, 0.3), ribM, N), new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1.15, 0.3), ribM, N)];
    const NL = N / 3, ledM = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    this.leds = [new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, H - 0.3, 0.05), ledM, NL), new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, H - 0.3, 0.05), ledM, NL), new THREE.InstancedMesh(new THREE.BoxGeometry(W - 0.5, 0.035, 0.05), ledM, NL)];
    const cA = hot(acc, 1.5), cW = hot(0xffffff, 1.2);
    for (let i = 0; i < NL; i++) this.leds.forEach((r) => r.setColorAt(i, i % 2 ? cW : cA));
    [...this.ribs, ...this.braces, ...this.leds].forEach((r) => { r.frustumCulled = false; if (r.instanceColor) r.instanceColor.needsUpdate = true; g.add(r); });
    this.bLights = [new THREE.PointLight(acc, 9, 14, 1.6), new THREE.PointLight(0xffffff, 7, 16, 1.6)]; this.bLights.forEach((l) => g.add(l));
    g.add(new THREE.HemisphereLight(0x5b6078, 0x101014, 0.3));
    // 隧道尽头的揭晓（国家 → 位置 → 俱乐部，都是这张卡原本的信息，不出现能力数字）。用户 2026-11-16：不要屏幕和底板——
    // 只有国旗 / 位置 / 队徽本身，背后一团光，从光里缓缓浮现。没有的信息不占一步（卡没有国籍数据就只揭晓位置和俱乐部）。
    const o = this.o, accHex = "#" + acc.getHexString();
    const hint = (draw) => ctex(768, 432, (c, w, h) => { c.textAlign = "center"; c.textBaseline = "middle"; draw(c, w, h); });
    const glowText = (c, s, x, y, size, maxW) => { fitText(c, s, maxW, size); c.shadowColor = accHex; c.shadowBlur = 34; c.fillStyle = "#ffffff"; c.fillText(s, x, y); c.shadowBlur = 12; c.fillText(s, x, y); c.shadowBlur = 0;
      c.lineWidth = 3; c.strokeStyle = "rgba(10,10,14,.55)"; c.strokeText(s, x, y); c.fillText(s, x, y); };
    const steps = [];
    if (this.img.flag) steps.push(hint((c, w, h) => drawFlag(c, this.img.flag, "", w / 2, h / 2, 560, 372, 0.78)));
    else if (o.nation.name) steps.push(hint((c, w, h) => glowText(c, o.nation.name, w / 2, h / 2 + 16, 240, w * 0.9)));
    if (o.position) steps.push(hint((c, w, h) => glowText(c, o.position, w / 2, h / 2 + 30, 400, w * 0.9)));
    if (this.img.club || o.club.name) steps.push(hint((c, w, h) => drawCrest(c, this.img.club, o.club.code, o.club.color, w / 2, h / 2, 200)));
    this.hints = [null, ...steps];
    this.hintT = steps.length >= 3 ? [T.h1, T.h2, T.h3] : steps.length === 2 ? [T.h1, 5.6] : steps.length ? [T.h1] : [];
    this.screenG = new THREE.Group();
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.475), new THREE.MeshBasicMaterial({ map: this.hints[1] || null, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.screen.renderOrder = 5; this.screenG.add(this.screen); g.add(this.screenG);
    // 揭晓时两侧的光（用户 2026-11-16：“两边只有一个点光源，然后散射出来”）：每侧墙上只有一个点光源，
    // 光从这一点呈扇形朝中间散开，越远越宽越淡，扇面刚好罩住揭晓内容的上下沿；没有灯条、灯珠或多道光束。
    const fanT = ptex(512, 256, (x, y) => { const u = (x + 1) / 2, w = 0.03 + 0.97 * u;
      return Math.exp(-(y / w) * (y / w) * 2.4) * Math.pow(1 - u, 1.25) * (0.55 + 0.45 * Math.exp(-y * y / (w * w) * 18)); });
    const starT = ptex(128, 128, (x, y) => { const r = Math.hypot(x, y); return Math.min(1, Math.exp(-r * r * 70) + 0.35 * Math.exp(-r * r * 12)) * Math.max(0, 1 - r); });
    const lampCol = acc.clone().lerp(new THREE.Color(0xffffff), 0.25);
    this.lamps = [-1, 1].map((sx) => { const grp = new THREE.Group(); g.add(grp);
      const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0.5, 0, 0);
      const fan = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: fanT, color: lampCol, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false, side: THREE.DoubleSide }));
      fan.position.set(0, 0, -0.75); fan.rotation.z = sx > 0 ? Math.PI : 0; grp.add(fan);      // 从灯口朝中间散开（稍在内容后面，被内容盖住的部分看不见）
      const star = new THREE.Sprite(glowMat(starT, hot(lampCol, 1.8), 0)); grp.add(star);
      return { sx, grp, fan, star }; });
    this.sparks = new Parts(1500, this.tex.dot, 0.15); this.sparks.grav = 5; g.add(this.sparks.obj);
    // 隧道分档（2026-11-16，用户“做隧道分档吧”）：每揭晓一项时本档专属的小动作，只建本档对象
    const s = this.fx.sig, TS = this.tsig = { kind: s, k: -1 };
    if (s === "row") TS.chase = [-1, 1].flatMap((sx) => Array.from({ length: 6 }, (_, j) => { const sp = new THREE.Sprite(glowMat(this.tex.soft, hot(acc, 2), 0)); sp.scale.set(0.55, 0.22, 1); sp.userData = { sx, j }; g.add(sp); return sp; }));
    if (s === "flame") {                                                     // T4 蓝色火焰（用户 2026-11-16：蓝色改成蓝色火焰）：沿两侧地面一排火柱从镜头前依次喷向揭晓内容
      TS.fire = new Parts(2600, this.tex.soft, 0.24); TS.fire.grav = -2.5; TS.fire.drag = 0.9; g.add(TS.fire.obj);       // 火焰本体：小而密的加色团快速上窜、迅速变暗，叠成细长跳动的火舌
      TS.embers = new Parts(600, this.tex.dot, 0.06); TS.embers.grav = -0.8; g.add(TS.embers.obj);                       // 火星
      TS.fl = new THREE.PointLight(0x3d8bff, 0, 10, 1.3); g.add(TS.fl);                                                   // 真实的蓝色火光，随火焰跳动照亮墙面
      TS.cCore = new THREE.Color(0xd8ecff); TS.cMid = new THREE.Color(0x4ea8ff); TS.cOut = new THREE.Color(0x1d4fd8); }
    if (s === "gold") { TS.dust = new Parts(500, this.tex.dot, 0.05); TS.dust.grav = 0.3; g.add(TS.dust.obj);
      // T6 金色彗星：两颗彗星沿隧道顶部两角飞向揭晓内容，拖火花尾巴，撞上时在内容四周炸开
      TS.comets = [-1, 1].map((sx) => { const sp = new THREE.Sprite(glowMat(this.tex.soft, hot(0xffd36b, 2.6), 0)); sp.scale.setScalar(0.7); sp.userData.sx = sx; g.add(sp); return sp; });
      TS.trail = new Parts(1100, this.tex.dot, 0.08); TS.trail.grav = 1.2; TS.trail.drag = 1.4; g.add(TS.trail.obj); }
    // T5/T7 用真实灯光照亮隧道（用户 2026-11-16：贴图光“像贴图一样廉价”、激光“太乱”）。灯在加载时就建好（亮度 0），预热时灯数就对。
    // 体积感（用户 2026-11-16 “那特效呢”）：光束不用发光面片，而是被灯照亮的薄雾团和浮尘——看到的是空气里被照到的东西
    const hazeMat = (col) => new THREE.SpriteMaterial({ map: this.tex.puff, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false });
    const glintT = ptex(128, 128, (x, y) => { const r = Math.hypot(x, y); return Math.min(1, Math.exp(-r * r * 80) + 0.7 * Math.exp(-Math.abs(x) * 14) * Math.exp(-y * y * 600) + 0.7 * Math.exp(-Math.abs(y) * 14) * Math.exp(-x * x * 600)) * Math.max(0, 1 - r); });
    if (s === "storm") {                                                     // T5 紫色闪电（用户 2026-11-16：紫色用回闪电）：两道紫雷劈向两侧墙，劈中处的真实紫光随电闪明灭照亮隧道，迸出火花
      TS.bolts = [new Bolt(32, hot(0xe0c0ff, 2.3), 0.08), new Bolt(32, hot(0xe0c0ff, 2.3), 0.08), new Bolt(16, hot(0xe0c0ff, 1.6), 0.045), new Bolt(16, hot(0xe0c0ff, 1.6), 0.045)]; TS.bolts.forEach((b) => g.add(b.mesh));
      TS.wl = [-1, 1].map((sx) => { const L = new THREE.PointLight(0xb36bff, 0, 10, 1.2); L.userData.sx = sx; g.add(L); return L; });
      TS.surf = new Parts(900, this.tex.dot, 0.08); TS.surf.grav = 5; TS.surf.drag = 0.8; g.add(TS.surf.obj); }
    if (s === "show") {                                                      // T7 光之走廊：顶上 6 盏白金射灯依次亮起，灯口闪星芒，灯下薄雾被照成光束，光束里浮尘发亮
      TS.spots = Array.from({ length: 6 }, (_, j) => { const sp = new THREE.SpotLight(0xfff0d2, 0, 8, 0.55, 0.65, 1); sp.target = new THREE.Object3D(); g.add(sp, sp.target);
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), new THREE.MeshBasicMaterial({ color: hot(0xfff0d2, 2.4), transparent: true, opacity: 0, fog: false })); lamp.rotation.x = Math.PI / 2; g.add(lamp);
        const glint = new THREE.Sprite(glowMat(glintT, hot(0xfff4dc, 2.2), 0)); g.add(glint);
        const haze = [2.6, 1.8, 1.0].map((y, k) => { const h = new THREE.Sprite(hazeMat(new THREE.Color(0xffe9c4))); h.userData = { y, s: 0.9 + k * 0.45, r: rnd(6.28) }; g.add(h); return h; });      // 越往下越宽：光锥
        sp.userData = { j, lamp, glint, haze }; return sp; });
      TS.motes = new Parts(700, this.tex.dot, 0.045); TS.motes.grav = -0.12; TS.motes.drag = 0.5; g.add(TS.motes.obj);
      // 金色星河漩涡（用户 2026-11-16：T7 不够史诗、别的档都有东西在动）：光点绕隧道轴盘旋着从镜头身后涌向揭晓内容，越近越快越收拢
      const N = 2200, vg = new THREE.BufferGeometry(), vp = new Float32Array(N * 3), vc = new Float32Array(N * 3);
      vg.setAttribute("position", new THREE.BufferAttribute(vp, 3)); vg.setAttribute("color", new THREE.BufferAttribute(vc, 3));
      const pts = new THREE.Points(vg, new THREE.PointsMaterial({ map: this.tex.dot, size: 0.09, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); pts.frustumCulled = false; g.add(pts);
      const pal = CHAMP_PAL(), col = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const c = pal[i % pal.length]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      TS.vx = { N, vp, vc, col, geo: vg, a: Float32Array.from({ length: N }, () => rnd(-0.16, 0.16)), r0: Float32Array.from({ length: N }, () => rnd(1.45, 1.8)), f: Float32Array.from({ length: N }, () => Math.random()), sp: Float32Array.from({ length: N }, () => rnd(0.22, 0.4)), arm: Float32Array.from({ length: N }, (_, i) => (i % 3) * 2.094), boost: 0 };
      TS.blast = new Parts(900, this.tex.dot, 0.08); TS.blast.drag = 1.8; g.add(TS.blast.obj); }      // 揭晓那一下从内容处炸开的金白光粒
    this.scene.add(g);
  }
  // st＝已揭晓到第几项（0＝还没有），tk＝离最近一次揭晓过了多久（时间轴秒）
  stepTunnelSig(t, dt, z, sz, st, tk) {
    const TS = this.tsig, sfx = this.sfx; if (!TS) return;
    const fresh = st > 0 && st !== TS.k; if (st !== TS.k) TS.k = st;
    let flashI = 0;
    if (TS.kind === "row") { const p = st > 0 ? seg(tk, 0, 0.55) : 1;      // T3：地面灯带上的光点从脚下一路冲向揭晓内容
      TS.chase.forEach((sp) => { const { sx, j } = sp.userData, q = clamp(p * 1.35 - j * 0.07); sp.position.set(sx * 1.15, 0.03, lerp(z - 1.2, sz + 0.4, outCubic(q))); sp.material.opacity = p < 1 && q > 0 ? (1 - q * 0.6) : 0; }); }
    if (fresh) TS.at = t;
    const d = TS.at != null ? t - TS.at : 9;
    if (TS.kind === "flame") {                                               // T4 蓝色火焰：每揭晓一项，两侧地面 7 对火柱从镜头前依次“轰”地喷起、一路烧到揭晓内容
      if (fresh) { sfx.play("firework", { gain: 0.45, rate: 0.42 }); sfx.play("slam", { gain: 0.25, rate: 0.6 }); }
      const J = 7; let lx = 0, lz = sz, lk = 0;
      for (let j = 0; j < J; j++) { const a = j * 0.06, k = st > 0 ? seg(d, a, a + 0.05) * (1 - seg(d, a + 0.45, a + 0.75)) : 0; if (k <= 0) continue;
        const zj = lerp(z - 1.6, sz + 0.8, j / (J - 1));
        for (const sx of [-1, 1]) { const x = sx * 1.95, burst = d - a < 0.12 ? 2 : 1;
          for (let i = 0; i < 9 * burst; i++) { const r = Math.random(), col = r < 0.3 ? TS.cCore : r < 0.75 ? TS.cMid : TS.cOut, w = rnd(-0.1, 0.1);
            TS.fire.emit(x + w, 0.04, zj + rnd(-0.1, 0.1), -w * 2.5 + rnd(-0.35, 0.35) - sx * 0.12, rnd(3.2, 6) * (0.55 + 0.45 * k) * (burst > 1 ? 1.25 : 1), rnd(-0.25, 0.25), rnd(0.28, 0.6), col, 0.5 * k); }      // 根部窄、往上越窜越乱
          if (Math.random() < 0.5 * k) TS.embers.emit(x + rnd(-0.1, 0.1), rnd(0.3, 1.2), zj, rnd(-0.6, 0.6), rnd(2, 4), rnd(-0.4, 0.4), rnd(0.6, 1.1), TS.cCore, 1.5); }
        if (k > lk) { lk = k; lz = zj; } }
      TS.fire.step(dt); TS.embers.step(dt);
      TS.fl.position.set(lx, 0.9, lz); TS.fl.intensity = lk > 0 ? 90 * lk * (0.75 + 0.25 * Math.random()) : 0; }
    // 冲击波：一圈光从揭晓内容那头沿着一道道灯框冲向镜头（T5 紫、T7 彩虹）
    const wave = (i) => { const zi = this.ledZ && this.ledZ[i]; if (zi == null || d > 0.75) return 0; const front = lerp(sz, z + 1.5, clamp(d / 0.55)); return Math.exp(-Math.pow((zi - front) / 2.4, 2)) * (1 - seg(d, 0.55, 0.75)); };
    if (TS.kind === "storm") {                                               // T5 紫色闪电：两道紫雷从顶上劈向两侧墙，劈中处的真实紫光随电闪明灭照亮墙和地板，迸出火花，一声闷雷
      if (fresh) { sfx.play("drum", { gain: 0.6, rate: 0.52, fadeOut: 1.6 }); sfx.play("slam", { gain: 0.4, rate: 0.9 });
        TS.hits = [-1, 1].map((sx) => new THREE.Vector3(sx * 2.35, rnd(0.6, 1.9), sz + rnd(1.2, 2.6)));
        TS.bolts.forEach((b, i) => { const hit = TS.hits[i % 2]; if (i < 2) b.regen(new THREE.Vector3(rnd(-0.4, 0.4), 3.35, sz + rnd(3.2, 5)), hit, 0.85);
          else { const m = TS.bolts[i - 2].pts[(Math.random() * 10 + 10) | 0]; b.regen(m, m.clone().add(new THREE.Vector3(rnd(-0.8, 0.8), rnd(-1.2, -0.5), rnd(-0.5, 0.5))), 0.35); } });
        for (const h of TS.hits) for (let i = 0; i < 70; i++) TS.surf.emit(h.x - Math.sign(h.x) * 0.05, h.y, h.z, -Math.sign(h.x) * rnd(0.5, 3.5), rnd(-1, 3), rnd(-1.5, 1.5), rnd(0.4, 0.9), Math.random() < 0.6 ? new THREE.Color(0xe6ccff) : this.acc, 1.6); }
      // 电闪：0～0.3 秒内亮两下（真实闪电的样子），灯光同步明灭
      const fl = st > 0 && d < 0.32 ? (d < 0.07 || (d > 0.13 && d < 0.2) ? 1 : 0.15) * (0.7 + 0.3 * Math.random()) : 0;
      TS.bolts.forEach((b, i) => { b.mesh.material.opacity = fl * (i < 2 ? 1 : 0.75); });
      TS.wl.forEach((L, i) => { const h = TS.hits && TS.hits[i]; if (h) L.position.set(h.x * 0.8, h.y, h.z); L.intensity = 220 * fl; });
      TS.surf.step(dt);
      const cA = hot(this.acc, 1.5), cW = hot(0xffffff, 1.2), pur = new THREE.Color(0xb36bff), c = new THREE.Color();
      this.leds.forEach((r) => { for (let i = 0; i < r.count; i++) { c.copy(i % 2 ? cW : cA).lerp(pur.clone().multiplyScalar(4), clamp(wave(i))); r.setColorAt(i, c); } r.instanceColor.needsUpdate = true; }); }
    if (TS.kind === "gold") {                                                // T6：隧道里一直飘金粉；每揭晓一项两颗金色彗星飞向内容、撞上炸开
      if (t >= T.open) { for (let i = 0; i < 3; i++) TS.dust.emit(rnd(-2.3, 2.3), 3.3, z - rnd(2, 18), rnd(-0.1, 0.1), rnd(-0.4, -0.1), rnd(-0.1, 0.1), rnd(2.5, 4), this.pick(), 1.2); TS.dust.step(dt); }
      const p = st > 0 ? clamp(d / 0.55) : 1, e = p * p * (3 - 2 * p);
      TS.comets.forEach((sp) => { const sx = sp.userData.sx; sp.position.set(sx * lerp(2.15, 1.9, e), lerp(3.05, 2.75, e), lerp(z - 0.6, sz + 0.3, e)); sp.material.opacity = p < 1 ? 1 : 0;
        if (p < 1) for (let i = 0; i < 6; i++) TS.trail.emit(sp.position.x + rnd(-0.05, 0.05), sp.position.y + rnd(-0.05, 0.05), sp.position.z + rnd(0, 0.3), rnd(-0.3, 0.3), rnd(-0.6, 0.2), rnd(0.5, 1.5), rnd(0.4, 0.8), this.pick(), 1.5); });
      if (st > 0 && p >= 1 && TS.burst !== st) { TS.burst = st; sfx.play("firework", { gain: 0.35, rate: 1.15 });
        for (let i = 0; i < 160; i++) { const a = rnd(6.283), x = Math.cos(a) * 2.3, y = 1.66 + Math.sin(a) * 1.35; TS.trail.emit(x, y, sz + 0.25, Math.cos(a) * rnd(1.5, 4), Math.sin(a) * rnd(1.5, 4), rnd(1, 4), rnd(0.6, 1.2), this.pick(), 1.6); } }
      TS.trail.step(dt); }
    if (TS.kind === "show") {                                                // T7 历史级别：白金灯带＋白金冲击波；两侧射灯依次亮起并交叉扫动；金色星河漩涡涌向内容；揭晓时金白光粒炸开
      const c = new THREE.Color(), k = 1.1 + 0.3 * st;
      this.leds.forEach((r) => { for (let i = 0; i < r.count; i++) { c.setRGB(1, 0.9, 0.7).multiplyScalar(k * (1 + 2.5 * wave(i))); r.setColorAt(i, c); } r.instanceColor.needsUpdate = true; });
      if (fresh) sfx.play("drum", { gain: 0.7, rate: 0.68, fadeOut: 2.2 });
      // 光之走廊：第一项揭晓时从镜头到内容依次“咣”地亮起，之后一直亮着；每揭晓下一项整排再涌亮一下
      const h0 = this.hintT[0], n = TS.spots.length, pulse = st > 0 ? 0.5 * (1 - seg(d, 0, 0.6)) : 0;
      // 射灯左右交替贴着两侧，灯头来回摆：光束在地上交叉扫动（颁奖典礼式灯光秀），光雾跟着光束一起摆；光束扫到正中时光雾调淡，不蒙住内容
      TS.spots.forEach((sp) => { const j = sp.userData.j, at = h0 + j * 0.13, on = seg(t, at, at + 0.04), zj = lerp(z - 2.2, sz + 1.6, j / (n - 1)), sx = (j % 2 ? -1 : 1) * 1.55;
        this.cue("tspot" + j, at, () => sfx.play("slam", { gain: 0.22, rate: 0.8 }));
        const sw = 0.5 + 0.5 * Math.sin(t * 1.9 + j * 1.3), tx = lerp(sx * 1.25, -sx * 0.7, sw);
        sp.position.set(sx, 3.32, zj); sp.target.position.set(tx, 0, zj + 0.2); sp.intensity = 260 * on * (1 + pulse);      // 隧道地板是金属，要够亮才在地上打出光斑
        const { lamp, glint, haze } = sp.userData; lamp.position.set(sx, 3.36, zj); lamp.material.opacity = on;
        const ta = t - at; glint.position.set(sx, 3.3, zj + 0.05); glint.scale.setScalar(0.35 + (ta > 0 && ta < 0.35 ? 1.4 * (1 - ta / 0.35) : 0)); glint.material.opacity = on * (0.75 + 0.25 * Math.sin(t * 9 + j));      // 灯亮那一下星芒一闪，再稳在小星芒
        haze.forEach((h) => { const u = h.userData, hx = lerp(sx, tx, (3.32 - u.y) / 3.32); h.position.set(hx, u.y, zj + 0.15); h.scale.set(u.s * 1.1, u.s, 1); h.material.rotation = u.r + t * 0.15;
          h.material.opacity = 0.13 * on * (1 + pulse) * clamp(Math.abs(hx) / 0.9, 0.25, 1); });
        if (on > 0.5 && Math.random() < 0.6) { const yy = rnd(0.3, 2.9); TS.motes.emit(lerp(sx, tx, (3.32 - yy) / 3.32) + rnd(-0.4, 0.4), yy, zj + rnd(-0.4, 0.6), rnd(-0.05, 0.05), rnd(0.05, 0.25), rnd(-0.05, 0.05), rnd(1.5, 3), this.pick(), 1.4); } });      // 光束里的浮尘
      TS.motes.step(dt);
      // 金色星河漩涡：开场就缓缓盘旋，第一项揭晓后整体变亮；每揭晓一项猛地加速一下
      const V = TS.vx; if (fresh) V.boost = 1; V.boost = Math.max(0, V.boost - dt * 1.4);
      const vis = t >= T.open ? (0.35 + 0.22 * Math.min(st, 3)) : 0, spd = 1 + 2.2 * V.boost, cy = 1.7;
      V.ph = (V.ph || 0) + dt * 1.3 * spd;                                  // 整个漩涡一起转
      for (let i = 0; i < V.N; i++) { V.f[i] += dt * V.sp[i] * spd; if (V.f[i] >= 1) { V.f[i] -= 1; V.a[i] = rnd(-0.16, 0.16); V.r0[i] = rnd(1.45, 1.8); }
        const f = V.f[i], r = V.r0[i] * (1 - 0.72 * f), ang = V.arm[i] + V.ph + f * 7.5 + V.a[i] * (1 + 2 * f), j = i * 3;      // 三条螺旋旋臂：越往里绕得越紧
        V.vp[j] = Math.cos(ang) * r * 1.15; V.vp[j + 1] = cy + Math.sin(ang) * r * 0.7; V.vp[j + 2] = lerp(z + 0.5, sz - 0.3, f);
        // 亮度乘 1.6：超过 1 才会带辉光
        const b = 1.6 * vis * Math.min(1, f * 6) * (1 - smooth(seg(f, 0.82, 1))) * (1 + 1.2 * V.boost); V.vc[j] = V.col[j] * b; V.vc[j + 1] = V.col[j + 1] * b; V.vc[j + 2] = V.col[j + 2] * b; }
      V.geo.attributes.position.needsUpdate = true; V.geo.attributes.color.needsUpdate = true;
      // 揭晓那一下：金白光粒从内容四周炸开
      if (fresh) for (let i = 0; i < 220; i++) { const a = rnd(6.283), sp = rnd(2, 6); TS.blast.emit(Math.cos(a) * 1.9, 1.66 + Math.sin(a) * 1.1, sz + 0.2, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, rnd(0.5, 3), rnd(0.6, 1.3), this.pick(), 1.8); }
      TS.blast.step(dt); }
    this.bLights[0].intensity = 9 + flashI;
    if (flashI) this.bLights[0].color.set(0xc890ff); else this.bLights[0].color.copy(this.acc);
  }
  placeTunnel(camZ) {
    const { N, SP, P, W, H, z0, len } = this.B, m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    const wrap = (base, period) => camZ + 1.5 - ((((camZ + 1.5 - base) % period) + period) % period);
    for (let i = 0; i < N; i++) { const z = wrap(z0 - i * SP, P), on = z < z0 + 0.01;
      this.ribs[0].setMatrixAt(i, on ? m.makeTranslation(-W / 2 + 0.1, H / 2, z) : hide); this.ribs[1].setMatrixAt(i, on ? m.makeTranslation(W / 2 - 0.1, H / 2, z) : hide); this.ribs[2].setMatrixAt(i, on ? m.makeTranslation(0, H - 0.1, z) : hide);
      for (const k of [0, 1]) { const sx = k ? 1 : -1; this.braces[k].setMatrixAt(i, on ? m.makeRotationZ(sx * Math.PI / 4).setPosition(sx * (W / 2 - 0.5), H - 0.5, z) : hide); } }
    this.ledZ = this.ledZ || [];
    for (let i = 0; i < N / 3; i++) { const z = wrap(z0 - i * SP * 3, P), on = z < z0 + 0.01; this.ledZ[i] = on ? z : null;      // 记下每道灯框的位置：T5/T7 的冲击波要按位置逐道点亮
      this.leds[0].setMatrixAt(i, on ? m.makeTranslation(-W / 2 + 0.215, H / 2 - 0.1, z) : hide); this.leds[1].setMatrixAt(i, on ? m.makeTranslation(W / 2 - 0.215, H / 2 - 0.1, z) : hide); this.leds[2].setMatrixAt(i, on ? m.makeTranslation(0, H - 0.215, z) : hide); }
    [...this.ribs, ...this.braces, ...this.leds].forEach((r) => { r.instanceMatrix.needsUpdate = true; });
    const zc = Math.min(camZ + 2, z0) - len / 2; this.bShell.position.z = zc;
    for (const s of this.bScroll) for (const t of s.maps) if (t) t.offset[s.ax] = s.sg * zc * s.k;
  }

  /* ---------- 第三幕：夜场亮相（实拍全景压成夜色，相机在全景中心附近，舞台在前方） ---------- */
  buildStadium() {
    const g = this.gS = new THREE.Group(), o = this.o, acc = this.acc, accHex = "#" + acc.getHexString(), Tx = this.T;
    const dark = "#" + acc.clone().multiplyScalar(0.28).getHexString(), mid = "#" + acc.clone().multiplyScalar(0.6).getHexString();
    const cardDark = "#" + acc.clone().multiplyScalar(0.42).getHexString();      // E401：后备卡的底部不再压到近黑（用 dark 的话 T2 灰蓝会变成一块黑）
    // 背景板：镜头前方 112° 的一段圆柱面（从里面看），图的视平线对齐镜头高度，像舞台后面立着一整面夜场
    const bd = this.bd, R = 70, TH = 1.95, EYE = -4.5;      // 视平线压到镜头下方：看台从舞台后面直接升起，草地只在台边露一窄条（用户：草地占太多）
    let H = 30, yTop = 30;
    if (Tx.pano) { const im = Tx.pano.image, asp = im && im.width ? im.width / im.height : 2.32; H = R * TH / asp; yTop = EYE + bd.hv * H;
      Tx.pano.wrapS = THREE.RepeatWrapping; Tx.pano.repeat.x = -1; Tx.pano.offset.x = 1; Tx.pano.needsUpdate = true;      // 从里面看是左右镜像的，翻回来
      const sky = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 72, 1, true, Math.PI - TH / 2, TH), new THREE.MeshBasicMaterial({ map: Tx.pano, color: new THREE.Color(0.9, 0.9, 0.9), side: THREE.BackSide, fog: false, depthWrite: false }));
      sky.position.y = yTop - H / 2; sky.renderOrder = -1; g.add(sky); this.sky = sky; }
    const st = this.stageG = new THREE.Group(); st.position.z = STAGE_Z; g.add(st);
    // 泛光灯：每座灯塔一团光晕 + 一束斜向场内的光柱，位置取自背景图里的灯塔
    this.shafts = []; this.flood = [];
    bd.lights.forEach(([u, v]) => { const ph = (u - 0.5) * TH, rf = R * 0.96, x = rf * Math.sin(ph), z = -rf * Math.cos(ph), y = yTop - v * H;
      // 图里本来就画着灯，这里只是给它加一圈辉光
      const s = new THREE.Sprite(glowMat(this.tex.soft, hot(0xffffff, 1.2), 1)); s.scale.setScalar(R * (v < 0.25 ? 0.07 : 0.045)); s.position.set(x, y, z); g.add(s); this.flood.push(s);
      const L = y + 6, m = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.2, L), new THREE.MeshBasicMaterial({ map: this.tex.ray, color: 0xcfd8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.2, fog: false }));
      m.geometry.translate(0, -L / 2, 0); m.position.set(x, y, z + 1); m.rotation.set(0, -ph, -ph * 0.55); g.add(m); this.shafts.push(m); });
    // 地面光斑：把舞台“落”在草地上
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.MeshBasicMaterial({ map: this.tex.soft, color: acc.clone().lerp(new THREE.Color(0xffffff), 0.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.2, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, 0.6); st.add(pool);
    // 观感（2026-11-16）：台子下的落地阴影；台后一排摇头灯的光束来回扫；亮相时的冲击环
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(15, 7), new THREE.MeshBasicMaterial({ map: radial([[0, "rgba(0,0,0,.85)"], [0.55, "rgba(0,0,0,.55)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false, fog: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.012, 0.2); st.add(shadow);
    this.beams = [-4.4, -2.7, -1, 1, 2.7, 4.4].map((x, i) => { const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.26, 12), std({ color: 0x1a1b20, metalness: 0.9, roughness: 0.35 })); head.position.set(x, 0.72, -1.55); st.add(head);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), new THREE.MeshBasicMaterial({ color: hot(i % 2 ? 0xffffff : acc, 2.4), fog: false })); lens.position.set(x, 0.86, -1.55); st.add(lens);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 17), new THREE.MeshBasicMaterial({ map: this.tex.ray, color: i % 2 ? 0xdfe6ff : acc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      b.geometry.translate(0, -8.5, 0); b.position.set(x, 0.86, -1.6); b.rotation.z = Math.PI; st.add(b); return b; });
    this.ring = new THREE.Sprite(glowMat(radial([[0, "rgba(255,255,255,0)"], [0.62, "rgba(255,255,255,0)"], [0.8, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]], 256), hot(acc, 1.4), 0)); this.ring.position.set(0, 2.4, -0.3); st.add(this.ring);
    // 台子（用户 2026-11-16：做成环形，参考开包录屏只取结构）：椭圆环形台，正面一圈弧形的名字跑马灯沿台边转过去，台面上下两圈档位色灯环，下面一圈深色台阶
    const podM = std({ map: rep(Tx.pc, 6, 3), normalMap: rep(Tx.pn, 6, 3), roughnessMap: rep(Tx.pr, 6, 3), color: 0x8a8e9c, metalness: 0.9, roughness: 1, envMapIntensity: 1.2 });
    const PH = 0.56, RX = 4.3, RZ = 1.935; this.stageR = { RX, RZ, PH };      // 台面椭圆半径（x 向 / z 向）；喷泉、火焰炮、立牌都按它摆
    // 底栏是一条滚动的名字跑马灯（用户 2026-11-16：不要“青训新星”，做成滚动的球员名字）：贴图只画一节“名字 ◆”，横向重复并持续滚动
    const nm = String(o.name || "").toUpperCase() || "—", mc = document.createElement("canvas").getContext("2d"); mc.font = `92px ${FONT}`;
    const unitW = Math.min(2048, Math.ceil(mc.measureText(nm).width + 150));
    // 用户 2026-11-16：翻卡之前底栏不出名字，卡翻过来以后名字才从灯箱下沿滚上来。贴图上下两半：上半空灯箱、下半带名字；
    // repeat.y＝0.5 只显示一半，offset.y 从 0.5 滑到 0 名字就从下往上滚进来（见 frame 的 marquee）
    const band = (c, w, y0, h) => { c.fillStyle = accHex; c.fillRect(0, y0, w, h);
      const sh = c.createLinearGradient(0, y0, 0, y0 + h); sh.addColorStop(0, "rgba(255,255,255,.12)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.3)"); c.fillStyle = sh; c.fillRect(0, y0, w, h); };      // 上亮下暗，像一条弧形的灯箱
    const label = ctex(unitW, 224, (c, w) => { band(c, w, 0, 112); band(c, w, 112, 112);
      c.fillStyle = "rgba(8,8,10,.94)"; c.textAlign = "center"; c.textBaseline = "middle"; fitText(c, nm, w - 140, 94); c.fillText(nm, (w - 70) / 2, 112 + 56 + 5);
      c.save(); c.translate(w - 35, 112 + 56); c.rotate(Math.PI / 4); c.fillStyle = "rgba(8,8,10,.6)"; c.fillRect(-9, -9, 18, 18); c.restore(); });
    // 圆柱侧面绕一整圈；按正面的弧长算重复次数，正面的字不变形（两侧被压扁的部分是斜着看的，不显眼）。接缝转到背面
    label.wrapS = THREE.RepeatWrapping; label.wrapT = THREE.ClampToEdgeWrapping; label.repeat.set((2 * Math.PI * RX) * (112 / PH) / unitW, 0.5); label.offset.y = 0.5;
    this.marquee = { tex: label, v: 150 / unitW };
    // 灯箱压暗到辉光阈值以下（用户 2026-11-16：名字这一圈眩光太强看不清）
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(RX, RX, PH, 128, 1, false, Math.PI), [new THREE.MeshBasicMaterial({ map: label, color: 0xb8b8b8, fog: false }), podM, podM]);
    pod.scale.z = RZ / RX; pod.position.y = PH / 2; st.add(pod);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(RX + 0.45, RX + 0.55, 0.12, 128), std({ color: 0x15161b, metalness: 0.8, roughness: 0.4 })); step.scale.z = (RZ + 0.4) / (RX + 0.45); step.position.y = 0.06; st.add(step);
    const led = new THREE.MeshBasicMaterial({ color: hot(acc, 1.25), fog: false });      // 原 2.2：上下两圈灯环的辉光糊住了名字
    [PH + 0.006, 0.125].forEach((y) => { const m = new THREE.Mesh(new THREE.TorusGeometry(RX + 0.005, 0.022, 8, 160), led); m.rotation.x = Math.PI / 2; m.scale.y = RZ / RX; m.position.y = y; st.add(m); });
    // 卡：金属边框的实体卡，正面是原卡面（合成好之前用自绘的后备卡），背面是我方队徽
    const fb = ctex(512, 720, (c, w, h) => {
      const b = c.createLinearGradient(0, 0, w, h); b.addColorStop(0, accHex); b.addColorStop(0.55, mid); b.addColorStop(1, cardDark); c.fillStyle = b; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.16; c.fillStyle = "#fff"; for (let i = -h; i < w; i += 46) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + 20, h); c.lineTo(i + h + 20, 0); c.lineTo(i + h, 0); c.fill(); } c.globalAlpha = 1;
      if (this.img.face) { const im = this.img.face, k = Math.min(360 / im.naturalWidth, 400 / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k; c.drawImage(im, w - iw - 20, 500 - ih, iw, ih); }
      else { c.fillStyle = "rgba(255,255,255,.34)"; c.beginPath(); c.arc(w * 0.62, 250, 82, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(w * 0.62, 470, 150, 150, 0, Math.PI, 0); c.fill(); }      // E401：没有头像时画一个人形剪影，保证后备卡不是一块暗色
      const f = c.createLinearGradient(0, 470, 0, h); f.addColorStop(0, "rgba(8,8,10,0)"); f.addColorStop(0.18, "rgba(8,8,10,.6)"); f.addColorStop(1, "rgba(8,8,10,.72)"); c.fillStyle = f; c.fillRect(0, 470, w, h - 470);
      c.fillStyle = "#0b0b0e"; c.textAlign = "left"; c.textBaseline = "alphabetic"; fitText(c, o.position || "", 200, 130); c.fillText(o.position || "", 34, 140);
      if (this.img.flag) drawFlag(c, this.img.flag, "", 96, 210, 110, 74); drawCrest(c, this.img.club, o.club.code, o.club.color, 96, 320, 52);
      c.fillStyle = "#fff"; c.textAlign = "center"; fitText(c, o.name || "", w - 60, 78); c.fillText(o.name || "", w / 2, 610);
      c.fillStyle = accHex; c.font = `30px ${FONT}`; c.fillText(o.tag, w / 2, 664);
    });
    const backTex = ctex(512, 720, (c, w, h) => { const b = c.createLinearGradient(0, 0, w, h); b.addColorStop(0, "#1c1c23"); b.addColorStop(1, "#070709"); c.fillStyle = b; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.06; c.fillStyle = "#fff"; for (let i = -h; i < w; i += 34) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + 14, h); c.lineTo(i + h + 14, 0); c.lineTo(i + h, 0); c.fill(); } c.globalAlpha = 1;
      c.strokeStyle = accHex; c.lineWidth = 4; c.strokeRect(26, 26, w - 52, h - 52); drawCrest(c, this.img.my, o.myCode, o.myColor, w / 2, h / 2 - 20, 150);
      c.fillStyle = "rgba(255,255,255,.8)"; c.textAlign = "center"; c.textBaseline = "middle"; fitText(c, o.tag, w - 90, 44); c.fillText(o.tag, w / 2, h - 90); });
    this.cardH = 2.9; const cw = this.cardH * 512 / 720;
    this.card = new THREE.Group(); st.add(this.card);
    const frameM = std({ color: acc.clone().lerp(new THREE.Color(0xffffff), 0.2), metalness: 1, roughness: 0.2, envMapIntensity: 2 });
    this.cardBody = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.05), frameM);
    this.cardFront = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: fb, transparent: true, fog: false, alphaTest: 0.02 })); this.cardFront.position.z = 0.027;
    this.cardBack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: backTex, fog: false })); this.cardBack.position.z = -0.027; this.cardBack.rotation.y = Math.PI;
    this.shine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ctex(256, 64, (c, w, h) => { const s = c.createLinearGradient(0, 0, w, 0); s.addColorStop(0.35, "rgba(255,255,255,0)"); s.addColorStop(0.5, "rgba(255,255,255,.75)"); s.addColorStop(0.65, "rgba(255,255,255,0)"); c.fillStyle = s; c.fillRect(0, 0, w, h); }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    this.shine.position.z = 0.03; this.shine.material.map.wrapS = THREE.ClampToEdgeWrapping;
    this.card.add(this.cardBody, this.cardBack, this.cardFront, this.shine); this.sizeCard(cw);
    this.cardGlow = new THREE.Sprite(glowMat(this.tex.soft, acc, 0)); this.cardGlow.scale.set(9, 9, 1); this.cardGlow.position.set(0, 2.4, -0.8); st.add(this.cardGlow);
    // 两侧立牌（用户 2026-11-16：两边的牌子弄帅一点）：厚金属立牌立在台上、微微朝中间转。金属边框＋四边档位色灯边＋不时扫过的反光；
    // 正面深色底：左牌 位置 / 国旗 / 国名，右牌 CLUB / 队徽 / 俱乐部名。落下时回弹扬灰（见 frame）
    const PW = 1.5, PHt = 2.75;
    const plaque = (label, draw) => ctex(512, 940, (c, w, h) => {
      const b = c.createLinearGradient(0, 0, 0, h); b.addColorStop(0, "#1a1c25"); b.addColorStop(1, "#07080b"); c.fillStyle = b; c.fillRect(0, 0, w, h);
      const gl = c.createRadialGradient(w / 2, 0, 0, w / 2, 0, h * 0.7); gl.addColorStop(0, accHex + "55"); gl.addColorStop(1, accHex + "00"); c.fillStyle = gl; c.fillRect(0, 0, w, h);      // 顶上一抹档位色
      c.globalAlpha = 0.05; c.fillStyle = "#fff"; for (let i = -h; i < w; i += 28) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + 10, h); c.lineTo(i + h + 10, 0); c.lineTo(i + h, 0); c.fill(); } c.globalAlpha = 1;
      c.strokeStyle = accHex; c.lineWidth = 3; c.strokeRect(24, 24, w - 48, h - 48);
      c.lineWidth = 9; [[24, 24, 1, 1], [w - 24, 24, -1, 1], [24, h - 24, 1, -1], [w - 24, h - 24, -1, -1]].forEach(([x, y, sx, sy]) => { c.beginPath(); c.moveTo(x, y + sy * 70); c.lineTo(x, y); c.lineTo(x + sx * 70, y); c.stroke(); });      // 四角加粗的折角
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = accHex; c.font = `66px ${FONT}`; c.fillText(label, w / 2, 100);
      c.fillStyle = accHex; c.fillRect(w / 2 - 60, 132, 120, 4);
      draw(c, w, h); });
    const bl = plaque("POSITION", (c, w) => { const hasNat = !!(this.img.flag || o.nation.name);
      c.shadowColor = accHex; c.shadowBlur = 30; c.fillStyle = "#ffffff"; fitText(c, o.position || "—", w - 80, 250); c.fillText(o.position || "—", w / 2, hasNat ? 300 : 470); c.shadowBlur = 0;
      if (this.img.flag) { c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(w / 2 - 158, 512, 316, 214); drawFlag(c, this.img.flag, "", w / 2, 619, 304, 202); }
      else if (o.nation.name) { c.fillStyle = "#fff"; drawFlag(c, null, o.nation.name, w / 2, 619, 300, 120); }
      c.fillStyle = "#fff"; fitText(c, o.nation.name || "", w - 80, 86); if (this.img.flag) c.fillText(o.nation.name || "", w / 2, 805); });
    const br = plaque("CLUB", (c, w) => { c.shadowColor = accHex; c.shadowBlur = 40; drawCrest(c, this.img.club, o.club.code, o.club.color, w / 2, 450, 175); c.shadowBlur = 0;
      c.fillStyle = "#fff"; fitText(c, o.club.name || "", w - 80, 86); c.fillText(o.club.name || "", w / 2, 770); });
    const metal = std({ color: 0xb4b8c4, metalness: 1, roughness: 0.22, envMapIntensity: 1.8 }), edge = new THREE.MeshBasicMaterial({ color: hot(acc, 2.3), fog: false });
    const sheenT = ctex(256, 64, (c, w, h) => { const s = c.createLinearGradient(0, 0, w, 0); s.addColorStop(0.38, "rgba(255,255,255,0)"); s.addColorStop(0.5, "rgba(255,255,255,.5)"); s.addColorStop(0.62, "rgba(255,255,255,0)"); c.fillStyle = s; c.fillRect(0, 0, w, h); });
    sheenT.wrapS = THREE.ClampToEdgeWrapping;
    this.banners = [[bl, -2.75, 0.36], [br, 2.75, -0.36]].map(([t, x, ry]) => { const grp = new THREE.Group(); grp.position.set(x, 9, -0.3); grp.rotation.y = ry;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.12, PHt + 0.12, 0.12), [metal, metal, metal, metal, metal, metal]);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(PW, PHt), new THREE.MeshBasicMaterial({ map: t, fog: false })); face.position.z = 0.062;
      const e = 0.02, z = 0.066; [[0, PHt / 2, PW, e], [0, -PHt / 2, PW, e], [-PW / 2, 0, e, PHt], [PW / 2, 0, e, PHt]].forEach(([ex, ey, ew, eh]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ew + e, eh + e, 0.01), edge); m.position.set(ex, ey, z); grp.add(m); });
      const sheen = new THREE.Mesh(new THREE.PlaneGeometry(PW, PHt), new THREE.MeshBasicMaterial({ map: sheenT.clone(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })); sheen.position.z = 0.07; sheen.material.map.wrapS = THREE.ClampToEdgeWrapping;
      grp.add(slab, face, sheen); grp.userData.sheen = sheen; st.add(grp); return grp; });
    // 灯光：正面主光、背后轮廓光、环境
    const key = this.keyLight = new THREE.SpotLight(0xffffff, 120, 30, 0.5, 0.6, 1.4); key.position.set(0, 7, 8); key.target.position.set(0, 1.6, 0); st.add(key, key.target);
    const rim = this.rimLight = new THREE.PointLight(acc, 90, 16, 1.5); rim.position.set(0, 3.2, -3); st.add(rim);
    g.add(new THREE.HemisphereLight(0x8090c0, 0x16201a, 0.7));
    // 烟、彩带、烟花、喷泉
    this.fog2 = new Smoke(34, this.tex.puff, acc.clone().lerp(new THREE.Color(0xffffff), 0.6), st);
    const NC = this.fx.conf;
    this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false }), NC); this.conf.frustumCulled = false; this.conf.visible = false;
    const pal = this.fx.sig === "gold" ? GOLD_PAL() : this.fx.champ ? CHAMP_PAL() : [acc, acc.clone().lerp(new THREE.Color(0xffffff), 0.55), new THREE.Color(0xffffff), acc.clone().multiplyScalar(0.55)];
    this.confS = Array.from({ length: NC }, (_, i) => { this.conf.setColorAt(i, pal[i % pal.length]); return { x: rnd(-7, 7), y: rnd(3, 11), z: rnd(-3, 6), vy: rnd(1.1, 2.4), vx: rnd(-0.4, 0.4), rx: rnd(6.28), ry: rnd(6.28), wx: rnd(2, 7), wy: rnd(2, 7) }; });
    this.conf.instanceColor.needsUpdate = true; st.add(this.conf);
    this.fw = new Parts(700, this.tex.dot, 1.5); this.fw.grav = 6; this.fw.drag = 1.2; g.add(this.fw.obj);
    this.buildSig(g, st);
    this.fount = new Parts(300, this.tex.dot, 0.13); this.fount.grav = 7; st.add(this.fount.obj);
    this.scene.add(g);
  }
  /* ---------- 各档专属高光（设计 §5.1）：只建本档用到的对象 ---------- */
  buildSig(g, st) {
    const s = this.fx.sig, S = this.sig = { kind: s }, add = (p, o) => { p.add(o); return o; };
    const addGlow = (p, color, sc, x, y, z) => { const sp = add(p, new THREE.Sprite(glowMat(this.tex.soft, color, 0))); sp.scale.setScalar(sc); sp.position.set(x, y, z); return sp; };
    if (s === "spot") {           // T2：一束追光从顶上打到台子
      S.cones = [0, Math.PI / 2].map((ry) => { const m = add(st, new THREE.Mesh(new THREE.PlaneGeometry(4.6, 13.5), new THREE.MeshBasicMaterial({ map: this.tex.ray, color: hot(0xfff3dc, 1.1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false, side: THREE.DoubleSide })));
        m.geometry.translate(0, -6.75, 0); m.position.set(0, 12.6, -0.2); m.rotation.y = ry; return m; });
      S.head = addGlow(st, hot(0xffffff, 2), 1.6, 0, 12.6, -0.2);
      S.light = add(st, new THREE.SpotLight(0xfff1d8, 0, 24, 0.3, 0.5, 1.2)); S.light.position.set(0, 12.6, -0.2); S.light.target = this.card;
      S.disc = add(st, new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.MeshBasicMaterial({ map: this.tex.soft, color: 0xfff1d8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })));
      S.disc.rotation.x = -Math.PI / 2; S.disc.position.set(0, 0.575, 0);
    }
    if (s === "row") {            // T3：台前一排冷焰喷泉同时喷起
      S.parts = new Parts(900, this.tex.dot, 0.12); S.parts.grav = 6.5; st.add(S.parts.obj);
      const { RX, RZ } = this.stageR; S.xs = [-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3]; S.zs = S.xs.map((x) => 0.88 * RZ * Math.sqrt(1 - (x / RX) * (x / RX)));      // 沿环形台的前沿排一弧
      S.noz = S.xs.map((x, i) => addGlow(st, hot(this.warm, 2), 0.5, x, 0.62, S.zs[i]));
    }
    if (s === "storm") {      // T5：紫色雷暴（远处闪电 + 翻卡前全场暗 + 一道雷劈卡）
      const c = 0xe6c8ff;
      S.bolts = [new Bolt(32, hot(c, 2.4), 0.16), new Bolt(16, hot(c, 1.6), 0.07), new Bolt(16, hot(c, 1.6), 0.07)]; S.bolts.forEach((b) => st.add(b.mesh));
      S.light = add(st, new THREE.PointLight(c, 0, 20, 1.4)); S.light.position.set(0, 5, 1.5);
      S.far = [new Bolt(32, hot(0xd9c2ff, 1.8), 0.9), new Bolt(32, hot(0xd9c2ff, 1.4), 0.6)]; S.far.forEach((b) => g.add(b.mesh)); S.nextFar = 0.25; S.farT = -9;
      S.hit = -9; S.k = 0;
    }
    if (s === "flame") {      // T4 蓝色火焰（用户 2026-11-16：T4 球场也改成蓝色火焰）：卡被蓝火托着蓄势 → 翻卡时 6 门火焰炮轰出蓝色火柱 → 之后每隔几秒再小喷
      S.fire = new Parts(3200, this.tex.soft, 0.5); S.fire.grav = -3; S.fire.drag = 0.7; st.add(S.fire.obj);
      S.embers = new Parts(900, this.tex.dot, 0.09); S.embers.grav = -1.4; st.add(S.embers.obj);
      S.light = add(st, new THREE.PointLight(0x3d8bff, 0, 24, 1.3)); S.light.position.set(0, 2.2, 1.6);
      const { RX: ex, RZ: ez } = this.stageR; S.jets = [215, 250, 290, 325, 165, 15].map((deg) => { const a = deg * Math.PI / 180; return [0.88 * ex * Math.cos(a), -0.88 * ez * Math.sin(a)]; });      // 沿环形台边：后排 4 门（在立牌后面）＋前面两侧 2 门
      S.cCore = new THREE.Color(0xd8ecff); S.cMid = new THREE.Color(0x4ea8ff); S.cOut = new THREE.Color(0x1d4fd8);
      S.burn = (x, y, z, n, vy, life, k, spread) => { for (let i = 0; i < n; i++) { const r = Math.random(), col = r < 0.3 ? S.cCore : r < 0.75 ? S.cMid : S.cOut, w = rnd(-spread, spread);
        S.fire.emit(x + w, y, z + rnd(-spread, spread), -w * 2 + rnd(-0.4, 0.4), vy * rnd(0.7, 1.15), rnd(-0.3, 0.3), life * rnd(0.7, 1.2), col, k); } };
    }
    if (s === "gold") {           // T6：金纸暴雨（彩带改金色）＋金色烟花＋卡后升起金色光柱＋飘落金粉
      const pt = ptex(16, 128, (x, y) => Math.pow((1 + y) / 2, 1.6));
      // 光柱比卡宽、在卡后面，只从卡的四周透出来，不压在卡面上
      S.pillar = [[1.15, 1.6, 0.9, 0.22], [0.5, 0.7, 1.3, 0.2]].map(([r0, r1, k, a]) => { const geo = new THREE.CylinderGeometry(r0, r1, 16, 32, 1, true); geo.translate(0, 8, 0);
        const m = add(st, new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: pt, color: hot(0xffd36b, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false, side: THREE.DoubleSide })));
        m.position.set(0, 0.56, -1.4); m.scale.y = 0.001; m.userData.a = a; return m; });
      S.dust = new Parts(500, this.tex.dot, 0.07); S.dust.grav = 0.35; st.add(S.dust.obj);
      // 台上（用户 2026-11-16：有几档台子周围啥都没有）：环形台边 4 门金色礼花炮，翻卡时把金色亮片轰上天、洒落到台上，之后每隔约 2.2 秒再轰一次
      S.cannons = [[-3.55, 0.55], [3.55, 0.55], [-1.7, -1.25], [1.7, -1.25]].map(([x, z]) => { const base = add(st, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.32, 16), std({ color: 0x2a2620, metalness: 1, roughness: 0.3 })));
        base.position.set(x, 0.72, z); base.rotation.z = -Math.sign(x) * 0.25; const flash = addGlow(st, hot(0xffe6a0, 2.4), 1.0, x, 0.95, z); return { x, z, flash }; });
      S.glitter = new Parts(1800, this.tex.dot, 0.085); S.glitter.grav = 3.6; S.glitter.drag = 0.55; st.add(S.glitter.obj);
    }
    if (s === "storm") {          // 台上（同上）：台后两侧两座特斯拉线圈塔，蓄势时噼啪放电，翻卡后紫色电弧在两塔、塔和卡边、塔和台面之间乱窜
      const metalT = std({ color: 0x9a9eaa, metalness: 1, roughness: 0.28, envMapIntensity: 1.6 });
      S.towers = [-1.95, 1.95].map((x) => { const col = add(st, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.5, 16), metalT)); col.position.set(x, 0.56 + 0.75, -1.0);
        const ring = add(st, new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 12, 32), metalT)); ring.position.set(x, 2.15, -1.0); ring.rotation.x = Math.PI / 2;
        const tip = addGlow(st, hot(0xd9a8ff, 2.2), 0.6, x, 2.25, -1.0); return { x, top: new THREE.Vector3(x, 2.25, -1.0), tip }; });
      S.arcs = Array.from({ length: 6 }, () => { const b = new Bolt(16, hot(0xe0c0ff, 2.2), 0.045); st.add(b.mesh); return b; }); S.arcT = -9;
      S.arcLight = add(st, new THREE.PointLight(0xb36bff, 0, 10, 1.3)); S.arcLight.position.set(0, 2.2, -0.6);
    }
    if (s === "show") {           // T7：全场灯光秀——泛光灯由外向内一盏盏亮起，彩虹光束大幅扫动
      S.order = this.flood.map((f, i) => [i, Math.abs(f.position.x)]).sort((a, b) => b[1] - a[1]).map((p, r) => [p[0], r]);
      this.beams.forEach((b, i) => b.material.color.set(i % 2 ? 0xfff2d0 : 0xffffff));      // 白金光束（原彩虹）
      // 台上（同上）：金色光旋——翻卡后一圈白金光点绕着卡盘旋上升，像一道金色的光之龙卷（延续隧道里的漩涡）；经过卡正面时调淡
      const N = 1500, hg = new THREE.BufferGeometry(), hp = new Float32Array(N * 3), hc = new Float32Array(N * 3); hg.setAttribute("position", new THREE.BufferAttribute(hp, 3)); hg.setAttribute("color", new THREE.BufferAttribute(hc, 3));
      const pts = new THREE.Points(hg, new THREE.PointsMaterial({ map: this.tex.dot, size: 0.12, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); pts.frustumCulled = false; st.add(pts);
      const pal = CHAMP_PAL(), col = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const c = pal[i % pal.length]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      S.halo = { N, hp, hc, col, geo: hg, a: Float32Array.from({ length: N }, (_, i) => (i % 2) * Math.PI + rnd(-0.25, 0.25)), h: Float32Array.from({ length: N }, () => Math.random()), sp: Float32Array.from({ length: N }, () => rnd(0.18, 0.3)), r: Float32Array.from({ length: N }, () => rnd(1.5, 1.75)) };
    }
  }
  stepSig(u, dt) {
    const S = this.sig, sfx = this.sfx; if (!S) return;
    const flipEnd = FLIP + this.fx.flip, after = seg(u, FLIP, FLIP + 0.15);
    if (S.kind === "spot") {
      const on = smooth(seg(u, 0.25, 0.4)) * (u < 0.5 ? 0.65 + 0.35 * Math.sin(u * 95) : 1), boost = 1 + 0.4 * after;
      this.cue("spot", T.stad + 0.25, () => sfx.play("slam", { gain: 0.35, rate: 0.7 }));
      S.cones.forEach((m) => { m.material.opacity = 0.42 * on * boost; }); S.head.material.opacity = on; S.light.intensity = 420 * on * boost; S.disc.material.opacity = 0.5 * on * boost;
      this.shafts.forEach((m) => { m.material.opacity *= 0.25; }); this.flood.forEach((f) => { f.material.opacity = 0.3; }); this.keyLight.intensity = 55;      // 只留追光一束是主角
      if (this.sky) { if (!S.skyBase) S.skyBase = this.sky.material.color.clone(); this.sky.material.color.copy(S.skyBase).multiplyScalar(0.55); }
    }
    if (S.kind === "row") {
      const k = u >= FLIP ? 1 - seg(u, FLIP + 2.0, FLIP + 2.6) : 0;
      this.cue("row", T.stad + FLIP, () => sfx.play("firework", { gain: 0.3, rate: 0.55 }));
      if (k > 0) S.xs.forEach((x, xi) => { for (let i = 0; i < 3; i++) S.parts.emit(x + rnd(-0.06, 0.06), 0.62, S.zs[xi], rnd(-0.35, 0.35), rnd(6.5, 9.5) * (0.6 + 0.4 * k), rnd(-0.3, 0.3), rnd(0.7, 1.1), Math.random() < 0.65 ? this.warm : this.pick(), 1.4); });
      S.noz.forEach((n) => { n.material.opacity = k * (0.8 + 0.2 * Math.random()); }); S.parts.step(dt);
    }
    if (S.kind === "flame") {
      // 蓄势：卡背悬在台上，下面一圈蓝火往上舔，像被蓝火托着
      const pre = u > 0.45 && u < FLIP ? smooth(seg(u, 0.45, 0.8)) : 0, bottom = this.card.position.y - this.cardH / 2 * this.card.scale.y;
      if (pre > 0) for (let i = 0; i < 3; i++) S.burn(rnd(-this.cardW / 2, this.cardW / 2), 0.58, rnd(-0.25, 0.25), 5, Math.max(1.8, (bottom - 0.58) * 2.6), 0.48, 0.62 * pre, 0.08);
      // 翻卡：6 门火焰炮轰出高高的蓝色火柱；之后每隔约 2.4 秒（时间轴）再小喷一下
      const big = seg(u, FLIP, FLIP + 0.05) * (1 - seg(u, FLIP + 1.0, FLIP + 1.5)), cyc = u > FLIP + 1.8 ? ((u - FLIP - 1.8) % 2.4) : 9, small = cyc < 0.6 ? Math.sin(Math.PI * cyc / 0.6) * 0.55 : 0, jk = Math.max(big, small);
      this.cue("flameBoom", T.stad + FLIP, () => { sfx.play("firework", { gain: 0.6, rate: 0.4 }); sfx.play("slam", { gain: 0.45, rate: 0.55 }); });
      if (jk > 0.02) for (const [x, zz] of S.jets) { S.burn(x, 0.6, zz, Math.round(14 * jk) + 2, 7 + 5 * jk, 0.62, 0.55 * jk, 0.12); if (Math.random() < 0.7 * jk) S.embers.emit(x + rnd(-0.2, 0.2), rnd(1, 3.5), zz, rnd(-1.2, 1.2), rnd(3, 6), rnd(-0.8, 0.8), rnd(0.8, 1.6), S.cCore, 1.5); }
      S.fire.step(dt); S.embers.step(dt);
      S.light.intensity = (420 * jk + 70 * pre) * (0.75 + 0.25 * Math.random()); this.sigFlash = 0.22 * big * (u < FLIP + 0.25 ? 1 : 0);
    }
    if (S.kind === "storm") {
      const top = this.card.position.y + this.cardH / 2 * this.card.scale.y, strikes = [-0.04, 0.08];
      const reStrike = () => { const mid = new THREE.Vector3(); S.bolts[0].regen(new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * rnd(2.2, 4.2), 8.8, -2.5), new THREE.Vector3(rnd(-0.1, 0.1), top, 0.05), 1.6);      // 从画面上角斜劈下来，整条都看得见
        for (const b of S.bolts.slice(1)) { mid.copy(S.bolts[0].pts[(Math.random() * 12 + 8) | 0]); b.regen(mid, mid.clone().add(new THREE.Vector3(rnd(-3, 3), rnd(-3.5, -1.5), rnd(-0.5, 0.5))), 1.2); } };
      const n = strikes.filter((s) => u >= FLIP + s).length;
      if (n !== S.k) { S.k = n; if (n > 0) { reStrike(); S.hit = u; if (n === 1) { sfx.play("slam", { gain: 0.8, rate: 0.85 }); sfx.play("drum", { gain: 0.9, rate: 0.62, fadeOut: 1.5 }); } } }
      const vis = u >= FLIP + strikes[0] && u < FLIP + strikes[strikes.length - 1] + 0.12 ? 0.55 + 0.45 * Math.random() : 0;
      S.bolts[0].mesh.material.opacity = vis; S.bolts[1].mesh.material.opacity = vis * 0.8; S.bolts[2].mesh.material.opacity = vis * 0.8;
      S.light.intensity = 600 * vis; this.sigFlash = 0.45 * vis;
      {
        if (u > S.nextFar) { S.nextFar = u + rnd(0.45, 1.2); S.farT = u; const x = rnd(-90, 90);
          S.far[0].regen(new THREE.Vector3(x, 120, -175), new THREE.Vector3(x + rnd(-30, 30), 18, -160), 32); const m = S.far[0].pts[16]; S.far[1].regen(m, m.clone().add(new THREE.Vector3(rnd(-40, 40), rnd(-50, -25), 0)), 16);
          sfx.play("drum", { gain: 0.32, rate: rnd(0.5, 0.6), delay: rnd(0.15, 0.45), fadeOut: 1.2 }); }
        const fv = u - S.farT < 0.16 ? 0.5 + 0.5 * Math.random() : 0; S.far.forEach((b) => { b.mesh.material.opacity = fv; });
        const dark = seg(u, FLIP - 0.4, FLIP - 0.22) * (1 - seg(u, FLIP, FLIP + 0.06)), lit = 1 - 0.92 * dark;
        if (this.sky) { if (!S.skyBase) S.skyBase = this.sky.material.color.clone(); this.sky.material.color.copy(S.skyBase).multiplyScalar(0.7 * (1 - 0.8 * dark)).lerp(new THREE.Color(0.42, 0.36, 0.62), 0.7 * fv); }      // 雷暴档整体压暗一些，翻卡前几乎全黑
        this.shafts.forEach((m) => { m.material.opacity *= lit * (1 + 0.6 * after); }); this.flood.forEach((f) => { f.material.opacity = lit; });
        this.keyLight.intensity = 120 * (1 - 0.85 * dark) * (1 + 0.3 * after);
        this.beams.forEach((b, i) => { b.rotation.z = Math.PI + 0.75 * Math.sin(u * 2.6 + i * 1.1) * after; });      // 翻卡后台后光束狂扫
      }
      // 特斯拉线圈：蓄势时偶尔噼啪一下，翻卡后电弧不停乱窜（每 ~0.07 秒重劈一次）
      const act = u < FLIP ? (u > 0.5 ? 0.35 : 0) : 1;
      if (act > 0 && u - S.arcT > 0.07 && Math.random() < (u < FLIP ? 0.35 : 0.9)) { S.arcT = u;
        const cy = this.card.position.y, cw = this.cardW / 2;
        S.arcs.forEach((b, i) => { const T0 = S.towers[i % 2], sx = Math.sign(T0.x), r = Math.random(); let to;
          if (i < 2 && u >= FLIP && r < 0.5) to = S.towers[1 - (i % 2)].top;                                          // 两塔之间
          else if (r < (u >= FLIP ? 0.8 : 0.4)) to = new THREE.Vector3(sx * cw, cy + rnd(-1.2, 1.2), 0.03);   // 劈到卡边（翻卡后多）
          else to = new THREE.Vector3(T0.x + rnd(-1.2, 1.2), 0.58, -1.0 + rnd(-0.6, 0.9));                              // 劈到台面
          b.regen(T0.top, to, 0.45); b.on = Math.random() < (u >= FLIP ? 0.85 : 0.4); });
        if (u >= FLIP && Math.random() < 0.25) sfx.play("slam", { gain: 0.1, rate: rnd(1.6, 2.2) }); }
      const af = u - S.arcT < 0.05 ? 1 : 0.15;
      S.arcs.forEach((b) => { b.mesh.material.opacity = act > 0 && b.on ? af * (0.6 + 0.4 * Math.random()) : 0; });
      S.towers.forEach((T0) => { T0.tip.material.opacity = act * (0.5 + 0.5 * Math.random()); });
      S.arcLight.intensity = act * af * 160 * (0.6 + 0.4 * Math.random());
    }
    if (S.kind === "gold") {
      const gp = outCubic(seg(u, FLIP, FLIP + 0.6));
      S.pillar.forEach((m) => { m.scale.y = Math.max(0.001, gp); m.material.opacity = m.userData.a * gp * (0.85 + 0.15 * Math.sin(u * 3.1)); });
      if (u > FLIP) for (let i = 0; i < 3; i++) S.dust.emit(rnd(-6, 6), rnd(7, 11), rnd(-3, 3), rnd(-0.2, 0.2), rnd(-0.6, -0.2), rnd(-0.2, 0.2), rnd(3.5, 5.5), this.pick(), 1.1);
      S.dust.step(dt);
      // 金色礼花炮：翻卡那一拍齐轰，之后每 2.2 秒（时间轴）再轰一次，炮口闪一下
      const shot = u >= FLIP ? Math.floor((u - FLIP) / 2.2) : -1, since = u >= FLIP ? (u - FLIP) % 2.2 : 9;
      if (shot >= 0 && shot !== S.shot) { S.shot = shot; sfx.play("firework", { gain: shot ? 0.3 : 0.5, rate: 0.85 });
        for (const c of S.cannons) for (let i = 0; i < (shot ? 70 : 110); i++) S.glitter.emit(c.x, 0.9, c.z, Math.sign(c.x) * rnd(0.3, 2.4) + rnd(-0.6, 0.6), rnd(7, 11.5), rnd(-0.6, 2.2), rnd(2, 3.4), this.pick(), 1.5); }
      S.cannons.forEach((c) => { c.flash.material.opacity = since < 0.18 ? 1 - since / 0.18 : 0; });
      S.glitter.step(dt);
    }
    if (S.kind === "show") {
      const pre = u < FLIP ? 1 : 0;
      this.keyLight.intensity = 120 * (pre ? 0.35 : 1);
      // 灯塔由外向内一座座点亮，每亮一座“咣”一声；背景板跟着亮起来的灯数一起变亮
      const step = 0.9 / Math.max(1, S.order.length); let lit = 0;
      S.order.forEach(([i, r]) => { const at = FLIP + 0.1 + r * step, on = seg(u, at, at + 0.05); this.flood[i].material.opacity = on; this.shafts[i].material.opacity *= smooth(on); lit += on;
        this.cue("flood" + r, T.stad + at, () => sfx.play("slam", { gain: 0.3, rate: 0.75 })); });
      if (this.sky) { if (!S.skyBase) S.skyBase = this.sky.material.color.clone(); this.sky.material.color.copy(S.skyBase).multiplyScalar(0.18 + 0.82 * lit / S.order.length); }
      this.beams.forEach((b, i) => { const on = seg(u, FLIP + 0.3, FLIP + 1.1); b.material.opacity = 0.2 * on; b.rotation.z = Math.PI + 0.85 * Math.sin(u * 1.5 + i * 0.95) * on; });
      this.sigFlash = 0.7 * (1 - seg(u, FLIP, FLIP + 0.5)) * (u >= FLIP ? 1 : 0);
      // 金色光旋：两股光点绕着卡盘旋上升（翻卡前淡淡地转，翻卡后亮起来、转得更快）；转到卡正面前方时调淡，不压卡面
      const Hh = S.halo, vis = u >= FLIP ? 0.35 + 0.65 * smooth(seg(u, FLIP, FLIP + 0.6)) : (u > 0.5 ? 0.18 : 0), spd = u >= FLIP ? 1 : 0.6, cyB = this.card.position.y - this.cardH / 2, cyT = this.card.position.y + this.cardH / 2;
      for (let i = 0; i < Hh.N; i++) { Hh.h[i] += dt * Hh.sp[i] * spd; if (Hh.h[i] >= 1) { Hh.h[i] -= 1; Hh.r[i] = rnd(1.5, 1.75); }
        const h = Hh.h[i]; Hh.a[i] += dt * (1.5 + 1.6 * h) * spd; const r = Hh.r[i] + 0.4 * h, x = Math.cos(Hh.a[i]) * r, zz = Math.sin(Hh.a[i]) * r * 0.55, y = 0.6 + h * 5.4, j = i * 3;
        Hh.hp[j] = x; Hh.hp[j + 1] = y; Hh.hp[j + 2] = zz;
        const front = zz > 0 && Math.abs(x) < this.cardW / 2 + 0.15 && y > cyB && y < cyT ? 0.2 : 1, b = 2.2 * vis * Math.min(1, h * 8) * (1 - h) * front;
        Hh.hc[j] = Hh.col[j] * b; Hh.hc[j + 1] = Hh.col[j + 1] * b; Hh.hc[j + 2] = Hh.col[j + 2] * b; }
      Hh.geo.attributes.position.needsUpdate = true; Hh.geo.attributes.color.needsUpdate = true;
    }
  }
  sizeCard(w) { this.cardW = w; this.cardFront.scale.set(w, this.cardH, 1); this.cardBack.scale.set(w, this.cardH, 1); this.cardBody.scale.set(w + 0.07, this.cardH + 0.07, 1); this.shine.scale.set(w, this.cardH, 1);
    (this.liveMeshes || []).forEach((m) => m.scale.set(w, this.cardH, 1)); }
  // 动态卡面（和球员详情 pdLive 同一套宿主资源）：<pid>.webm 是游戏原生视频——VP9 WebM 用 <video>，Sofdec MPEG-1 原始流（开头 00 00 01）用 mpeg1.js 画到 canvas；
  // <pid>.over.png 是边框 / 球员的透明层，盖在视频上。两层都到了才显示，盖住静态卡面。
  async loadLive({ webm, over, MPEG1 }) {
    const [buf, overIm] = await Promise.all([fetch(webm).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))), loadImg(over, 15000)]);
    if (this.dead || !overIm) return;
    const bytes = new Uint8Array(buf); let tex;
    await new Promise((res, rej) => {
      if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1) {
        if (!MPEG1) return rej(new Error("no mpeg1"));
        const cv = document.createElement("canvas"); this.liveMpeg = MPEG1.play(bytes, cv, res, rej); tex = new THREE.CanvasTexture(cv); this.liveCanvasTex = tex;
      } else {
        const v = this.liveVideo = document.createElement("video"); v.muted = true; v.loop = true; v.playsInline = true; this.liveUrl = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
        v.addEventListener("playing", res, { once: true }); v.addEventListener("error", rej, { once: true }); v.src = this.liveUrl; v.play().catch(rej); tex = new THREE.VideoTexture(v);
      }
      setTimeout(() => rej(new Error("timeout")), 12000);
    });
    if (this.dead) return this.stopLive();
    tex.colorSpace = THREE.SRGBColorSpace;
    const ot = new THREE.Texture(overIm); ot.colorSpace = THREE.SRGBColorSpace; ot.needsUpdate = true; ot.anisotropy = 8;
    const vid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, fog: false })); vid.position.z = 0.0275;
    const ov = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ot, transparent: true, fog: false })); ov.position.z = 0.0285;
    this.liveMeshes = [vid, ov]; this.card.add(vid, ov); this.shine.position.z = 0.031; this.sizeCard(this.cardW);
  }
  stopLive() { if (this.liveMpeg) { this.liveMpeg.pause(); this.liveMpeg = null; } if (this.liveVideo) { this.liveVideo.pause(); this.liveVideo.removeAttribute("src"); this.liveVideo = null; } if (this.liveUrl) { URL.revokeObjectURL(this.liveUrl); this.liveUrl = null; } }
  setCard(im) {
    const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.cardFront.material.map = t; this.cardFront.material.needsUpdate = true; this.sizeCard(this.cardH * im.naturalWidth / im.naturalHeight);
  }

  /* ---------- 播放 ---------- */
  play() {
    this.playing = true; this.last = performance.now();
    if (this.o.reduced) { this.t = T.stad; this.skipped = true; }
    const tick = (now) => {
      if (!this.playing) return;
      const dt = clamp((now - this.last) / 1000, 0, 0.05); this.last = now;      // 加载后的第一帧时间戳可能早于 play()：不夹下限 t 会变成负数，开头白白空等
      if (this.freeze != null) this.t = this.freeze; else this.t += dt * this.rate(this.t);      // freeze：调试时定格在某一秒
      this.frame(this.t, dt);
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }
  // 入门前（通道走到开门）按原速，开门后半秒内过渡到 speed（用户 2026-11-16：“入门前的动画还是 1x 就好了 不然太慢了”）
  rate(t) { return lerp(1, this.speed, smooth(seg(t, T.open, T.open + 0.5))); }
  skip() { if (this.t < SKIP_TO) { this.t = SKIP_TO; this.skipped = true; this.sfx.stopAll(0.2); this.far = null; } }
  once(k, fn) { if (!this.fired[k]) { this.fired[k] = 1; fn(); } }
  cue(k, at, fn) { if (this.t >= at && !this.fired[k]) { this.fired[k] = 1; if (!this.skipped || at >= SKIP_TO) fn(); } }      // 跳过时不补播前面的音效
  flash(v) { if (this.o.onFlash) this.o.onFlash(clamp(v)); }

  frame(t, dt) {
    const o = this.o, cam = this.cam, sfx = this.sfx;
    if (t < T.stad) {
      const open = outCubic(seg(t, T.open, 3.3));
      /* 声音：门后闷着的球场人声 → 蓄力 → 撞门 */
      this.cue("far", 0.05, () => { this.far = sfx.play("crowd_far", { gain: 0.5, lowpass: 420, fadeIn: 0.8, loop: true }); });
      this.cue("riser", T.open - 0.94, () => sfx.play("riser_hit", { gain: 0.9 }));
      this.cue("slam", T.open - 0.02, () => { sfx.play("slam", { gain: 0.75 }); if (this.far && this.far.f) { const ac = sfx.ac; this.far.f.frequency.linearRampToValueAtTime(7000, ac.currentTime + 0.5); this.far.g.gain.linearRampToValueAtTime(0.8, ac.currentTime + 0.5); } if (o.onStage) o.onStage("open"); });
      /* 相机 */
      let z, y = 1.6, fov = 50;
      if (t < T.cut) { z = 1.5 - 11 * smooth(seg(t, 0, 2.7)) - 4.2 * inCubic(seg(t, 2.6, T.cut)); y = 1.56 + 0.028 * Math.sin(t * 7.2) * (1 - open); }
      else { const s = t - T.cut; z = -14.7 - 7 * s - 2.2 * s * s; fov = 50 + 24 * smooth(seg(t, T.cut, 7.4)); }
      const shake = this.pulse * 0.01 + 0.05 * seg(t, T.open, T.open + 0.08) * (1 - seg(t, T.open + 0.1, T.open + 0.7)) + (t < T.open ? this.omenShake || 0 : 0);
      cam.position.set(Math.sin(t * 47) * shake, y + Math.cos(t * 53) * shake, z); cam.rotation.set(0, 0, Math.sin(t * 31) * shake * 0.4);
      if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
      /* 通道 */
      this.gA.visible = t < T.cut; this.gB.visible = t >= T.open - 0.05; this.bloom.strength = t < T.cut ? 0.6 : 0.38; this.bloom.threshold = t < T.cut ? 0.82 : 0.95;
      if (this.gA.visible) {
        const pre = seg(t, 1.5, T.open);                                   // 门缝先透光
        this.doors[0].rotation.y = open * 1.85; this.doors[1].rotation.y = -open * 1.85;
        this.seam.material.color.setScalar(0.4 + 3.5 * pre * pre); this.seam.scale.x = 1 + 3 * pre; this.seam.visible = open < 0.05;
        this.doors.forEach((d) => d.userData.win.material.color.setScalar(0.35 + 2.2 * pre));
        this.doorLight.intensity = 14 * pre + 420 * open;
        this.rays.forEach((r, i) => { r.material.opacity = 0.34 * open * (0.7 + 0.3 * Math.sin(t * 5 + i * 1.7)); });
        const gone = seg(t, T.open - 0.05, T.open + 0.3);
        this.plate.position.y = 1.62 + 0.03 * Math.sin(t * 2.4); this.plate.rotation.y = 0.1 * Math.sin(t * 1.1); this.plate.scale.setScalar(1 + 0.5 * gone);
        this.plateFace.material.opacity = 1 - gone; this.plateBody.material.opacity = 1 - gone; this.plate.visible = gone < 1;
        this.plateGlow.material.opacity = (0.26 + 0.1 * Math.sin(t * 3.1) + 0.45 * pre) * (1 - gone);
        this.sconce.forEach((s, i) => { s.intensity = 34 * (1 - 0.75 * open) * (t > 2.1 && t < T.open ? 0.55 + 0.45 * Math.sin(t * 60 + i) : 1); });      // 开门前灯抖一下
        // 贴地的薄雾从门缝漫出来（不是两团喷烟），开门时被气流冲向镜头
        { const n = t > T.open - 0.2 ? 3 : Math.random() < 0.6 ? 1 : 0, burst = t > T.open - 0.2;
          for (let i = 0; i < n; i++) this.smoke.emit(rnd(-2.4, 2.4), rnd(0.15, 0.4), -13.4 + rnd(0, 1.2), rnd(-0.3, 0.3), rnd(0.02, burst ? 0.5 : 0.12), burst ? rnd(2.5, 6) : rnd(0.3, 0.9), rnd(2.2, 3.6), rnd(1.2, 1.8), rnd(3.2, 4.6), burst ? 0.16 : 0.1); }
        this.smoke.step(dt);
        this.dust.position.set(0.06 * Math.sin(t * 0.5), 0.05 * Math.sin(t * 0.8), 0.25 * t * 0.2 + 2.2 * open);
        this.cones.forEach((c, i) => { c.material.opacity = 0.13 * (1 - 0.8 * open) * (t > 2.1 && t < T.open ? 0.55 + 0.45 * Math.sin(t * 60 + i) : 1); });
        this.stepOmen(t, dt, pre, open);
      }
      /* 隧道 */
      if (this.gB.visible) {
        this.placeTunnel(z);
        const st = this.hintT.filter((h) => t >= h).length;
        // 每揭晓一项：真实定音鼓一击（一次比一次高）＋真实球迷的惊呼（一次比一次响）
        this.hintT.forEach((h, i) => this.cue("w" + i, h - 0.03, () => { sfx.play("drum", { gain: 0.75 + 0.1 * i, rate: [0.89, 1, 1.12][i], fadeOut: 1.2 }); sfx.play("ooh" + (i + 1), { gain: 0.45 + 0.2 * i, fadeIn: 0.15, fadeOut: 1.2 }); }));
        if (st !== this.stage) { this.stage = st; if (st > 0) { this.screen.material.map = this.hints[st]; this.screen.material.needsUpdate = true; if (t < T.stad - 0.3 && o.onStage) o.onStage("hint" + st); } }
        // 从光里缓缓浮现：揭晓前 0.35 秒背后的光先涨起来，内容在约 0.9 秒里淡入、略微放大，光随之收住；下一项来之前淡回光里
        const hNow = st > 0 ? this.hintT[st - 1] : null, hNext = st < this.hintT.length ? this.hintT[st] : null, tk = hNow == null ? 0 : t - hNow;
        const rise = hNext == null ? 0 : smooth(seg(t, hNext - 0.35, hNext)), settle = hNow == null ? 0 : 1 - 0.94 * smooth(seg(tk, 0.1, 1.2));
        const p = this.pulse = Math.max(rise, settle), show = hNow == null ? 0 : smooth(seg(tk, 0.05, 0.95)) * (1 - rise);
        const d = lerp(9.5, 5.2, smooth(seg(t, T.cut + 0.1, T.rush))) - 3.9 * inCubic(seg(t, T.rush, T.stad));      // 离得近，内容才看得清
        const sz = Math.min(z - d, this.B.z0 - 6);
        this.screenG.position.set(0, 1.66, sz); this.screenG.scale.setScalar(lerp(0.8, 1, outCubic(seg(tk, 0, 1.2)))); this.screen.material.opacity = show; this.screenG.visible = show > 0.002;
        // 光晕只包住内容本身（比隧道截面小得多），否则被肋架裁成一块方的白雾（用户 2026-11-16：“还是有一层白色蒙版”）
        // 两侧各一个点光源，向中间一片小扇形散射光
        // 用户 2026-11-16 改：灯不要动画、不要从小到大，散射也别太大（会穿模）——第一项揭晓起就固定亮着，大小、亮度都不变
        const lit = hNow == null ? 0 : 1;
        for (const L of this.lamps) { L.grp.position.set(L.sx * 2.36, 1.66, sz + 0.6); L.grp.visible = lit > 0;
          L.star.scale.setScalar(0.66); L.star.material.opacity = 0.9;
          L.fan.scale.set(1.1, 3.1, 1); L.fan.material.opacity = 0.85; }
        this.bLights[0].position.set(0, 2.6, z - 5); this.bLights[1].position.set(0, 2.4, sz + 4); this.bLights[1].intensity = 0;      // 关掉：它会把那一段隧道的墙照成一块灰白的“蒙版”（用户 2026-11-16）
        // 两侧从顶上洒下来的火花帘：集中在灯框所在的位置，飞过去时像穿过一道道帘子
        // T2 火花帘稀疏、安静
        if (t >= T.cut - 0.4) for (let i = 0, nS = this.fx.sig === "spot" ? 6 : 16; i < nS; i++) { const sx = Math.random() < 0.5 ? -1 : 1, zr = z - rnd(3, 30), zl = Math.round((zr - this.B.z0) / 7.5) * 7.5 + this.B.z0 + rnd(-0.25, 0.25);
          this.sparks.emit(sx * rnd(1.2, 2.25), this.B.H - 0.25, zl, rnd(-0.25, 0.25), rnd(-1.5, 0.2), rnd(-0.2, 0.2), rnd(0.6, 1.2), Math.random() < 0.7 ? this.pick() : this.warm, 1.7); }
        this.sparks.step(dt);
        this.stepTunnelSig(t, dt, z, sz, st, tk);
      }
      this.flash(Math.max(seg(t, 3.0, 3.45) * (1 - seg(t, 3.55, 4.05)), seg(t, 7.3, T.stad)));
      this.composer.render();
      return;
    }
    /* 球场 */
    if (!this.inStad) { this.inStad = true; this.gA.visible = this.gB.visible = false; this.gS.visible = true; this.scene.fog = null; this.scene.environment = this.envStad; this.scene.environmentIntensity = 0.5;
      cam.fov = 40; cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix(); this.pulse = 0; this.bloom.strength = 0.6; this.bloom.threshold = 0.9; if (this.far) { this.far.stop(0.5); this.far = null; } }
    const u = t - T.stad, push = outCubic(seg(u, 0, 2.4));
    // 先从低处仰拍推近，再缓慢地左右绕着舞台摆
    cam.position.set(1.5 * Math.sin(u * 0.2) * smooth(seg(u, 0.8, 3)), 0.95 + 0.9 * push, 2.1 - 3.5 * push); cam.lookAt(0, 2.05, STAGE_Z);
    this.cue("roar", T.stad + 0.75, () => sfx.play("crowd_roar", { gain: this.fx.roar, fadeIn: 0.25, fadeOut: 2.5 }));
    this.cue("impact", T.stad + 1.15 - 0.29 * this.speed, () => sfx.play("impact", { gain: 0.85 }));
    // 出卡（设计 §5.2）：卡背朝前从台下升起 → 悬停蓄势 → 在 FLIP 那一拍翻到正面爆发（T7 慢动作翻）→ 定格微摆
    const rise = outCubic(seg(u, 0.1, 0.75)), fl = seg(u, FLIP, FLIP + this.fx.flip), fe = fl < 1 ? outBack(fl) : 1, idle = Math.max(0, u - FLIP - this.fx.flip), e = fl >= 1 ? 1 : 0;
    const bob = 0.05 * Math.sin(u * 2.1) * (1 - fl) + (e ? 0.045 * Math.sin(idle * 1.3) : 0), pop = 1 + 0.09 * Math.sin(Math.PI * clamp(fl * 1.4));
    this.card.position.set(0, lerp(-1.8, 2.4, rise) + bob, 0); this.card.scale.setScalar(pop);
    this.card.rotation.y = Math.PI * (1 - fe) + (fl <= 0 ? 0.12 * Math.sin(u * 1.6) : 0) + (e ? 0.16 * Math.sin(idle * 0.75) : 0);
    const ce = Math.max(0.35 * rise, smooth(fl));
    this.cardGlow.material.opacity = 0.5 * ce + 0.07 * Math.sin(u * 2.2) * ce;
    const sw = (idle % 4.2) / 0.9; this.shine.material.opacity = e >= 1 && sw < 1 ? 0.55 * Math.sin(sw * Math.PI) : 0; this.shine.material.map.offset.x = lerp(0.6, -0.6, clamp(sw));
    // 立牌落下：重物加速落到台面、轻轻弹一下、扬起一点灰；落定后每隔约 3 秒表面扫过一道反光
    this.banners.forEach((b, i) => { const a = FLIP + this.fx.flip + 0.15 + i * 0.12, k = seg(u, a, a + 0.55); b.position.y = lerp(9, 2.0, k < 1 ? outBounce(k) : 1);
      if (k >= 1) this.once("land" + i, () => { for (let j = 0; j < 16; j++) this.fog2.emit(b.position.x + rnd(-0.8, 0.8), 0.62, b.position.z + rnd(-0.3, 0.4), rnd(-0.6, 0.6), rnd(0.05, 0.3), rnd(-0.1, 0.3), rnd(0.8, 1.4), 0.3, 1.1, 0.35); });
      const sh = b.userData.sheen, cyc = k >= 1 ? ((u - a - 0.55 + i * 0.5) % 3.0) / 0.8 : 9; sh.material.opacity = cyc < 1 ? 0.6 * Math.sin(cyc * Math.PI) : 0; sh.material.map.offset.x = lerp(0.6, -0.6, clamp(cyc)); });
    this.shafts.forEach((m, i) => { m.material.opacity = 0.16 + 0.07 * Math.sin(u * 0.9 + i * 1.7); });
    this.beams.forEach((b, i) => { const on = seg(u, 0.5 + i * 0.07, 1.3 + i * 0.07); b.material.opacity = 0.12 * on * this.fx.beams; b.rotation.z = Math.PI + (i < 3 ? -1 : 1) * (0.5 - 0.42 * on) + 0.22 * Math.sin(u * 0.7 + i * 1.3) * on; });
    { const k = seg(u, 1.15, 1.95); this.ring.scale.setScalar(1.5 + 11 * outCubic(k)); this.ring.material.opacity = k > 0 && k < 1 ? 0.9 * (1 - k) : 0; }
    if (u < 60 && Math.random() < 0.55) this.fog2.emit(rnd(-4.6, 4.6), 0.45, rnd(0.9, 1.7), rnd(-0.25, 0.25), rnd(0.05, 0.3), rnd(0.1, 0.4), rnd(2.2, 3.6), rnd(1.0, 1.6), rnd(2.4, 3.6), 0.2);
    this.fog2.step(dt);
    if (u >= 1.15) this.once("hit", () => { this.conf.visible = true; if (o.onStage) o.onStage("card"); });
    if (this.conf.visible) { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      this.confS.forEach((c, i) => { c.y -= c.vy * dt; c.x += (c.vx + 0.3 * Math.sin(u * 1.3 + i)) * dt; c.rx += c.wx * dt; c.ry += c.wy * dt; if (c.y < 0.05) { c.y = rnd(8, 11); c.x = rnd(-7, 7); }
        eu.set(c.rx, c.ry, 0); q.setFromEuler(eu); v.set(c.x, c.y, c.z); m.compose(v, q, one); this.conf.setMatrixAt(i, m); });
      this.conf.instanceMatrix.needsUpdate = true; }
    if (this.fx.fw && u > 1.2 && u < 40 && u > this.fwAt) { this.fwAt = u + this.fx.fw * rnd(0.7, 1.4);
      const x = rnd(-60, 60), y = rnd(46, 74), z = rnd(-150, -110), col = hot(this.fx.champ || Math.random() < 0.6 ? this.pick() : 0xffffff, 1.7);
      for (let i = 0; i < 90; i++) { const a = rnd(6.283), b = Math.acos(rnd(-1, 1)), sp = rnd(16, 26); this.fw.emit(x, y, z, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp * 0.4, rnd(1.0, 1.7), col); }
      sfx.play("firework", { gain: 0.4, rate: rnd(0.8, 1.15), delay: 0.3 }); }
    this.fw.step(dt);
    if (u > 0.9 && u < 0.9 + this.fx.fount) for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) this.fount.emit(sx * 3.85, 0.6, 0.2, rnd(-0.7, 0.7), rnd(5.5, 8.5), rnd(-0.5, 0.5), rnd(0.6, 1.0), Math.random() < 0.6 ? this.warm : this.pick(), 1.5);
    this.fount.step(dt);
    this.sigFlash = 0; this.stepSig(u, dt);
    if (this.liveCanvasTex) this.liveCanvasTex.needsUpdate = true;
    { const mq = this.marquee, k = seg(u, FLIP + this.fx.flip, FLIP + this.fx.flip + 0.5);      // 卡翻正之后名字才滚上来，之后再横向走
      mq.tex.offset.y = 0.5 * (1 - outCubic(k)); if (k > 0) mq.tex.offset.x = (mq.tex.offset.x + mq.v * dt) % 1; }
    this.flash(Math.max(1 - seg(u, 0.05, 0.6), this.sigFlash));
    if (u >= FLIP + this.fx.flip + 0.75) this.once("done", () => { if (o.onDone) o.onDone(); });
    this.composer.render();
  }

  dispose() {
    this.dead = true; this.playing = false; cancelAnimationFrame(this._raf); window.removeEventListener("resize", this._resize); this.sfx.stopAll(0.35); this.stopLive();
    // 材质可能是数组（环形台、立牌）：逐个释放；别直接读数组的 .map（那是 Array.prototype.map）
    this.scene.traverse((x) => { if (x.geometry) x.geometry.dispose(); const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : [];
      for (const m of ms) { for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap"]) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
    (this.hints || []).forEach((h) => h && h.dispose()); Object.values(this.T || {}).forEach((t) => t && t.dispose()); Object.values(this.tex || {}).forEach((t) => t.dispose());
    if (this.envRoom) this.envRoom.dispose(); if (this.envStad && this.envStad !== this.envRoom) this.envStad.dispose();
    this.composer.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
