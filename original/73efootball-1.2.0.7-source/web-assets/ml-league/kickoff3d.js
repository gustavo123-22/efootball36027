// Kick-off backdrop: the NASA night-lights Earth seen from space (curved limb, rim glow in the club colour), the camera
// drifts in and settles on the home stadium, a pin locks on with a light beam and pulsing rings.
// The team names / crests / venue card are DOM on top of it (see app.js kickoff()); this module reports the pin's screen
// position (onPin) so the DOM leader line can attach to it, and fires onLock when the pin locks.
import * as THREE from "/vendor-three/three.module.js";

const D2R = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const outQuart = (t) => 1 - Math.pow(1 - t, 4);
const END_DIST = 2.15;          // camera distance from the globe centre when settled (limb + a strip of sky in view)
const SHIFT = 0.12;             // fraction of the frame height the picture is pushed down, so the stadium sits low and the limb shows
const LOCK_AT = 0.8;            // fly-in progress at which the pin locks

function latLon(lat, lon) {   // THREE.SphereGeometry + equirectangular map: lon -180 at u = 0
  const la = lat * D2R, lo = lon * D2R;
  return {
    up: new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)),
    north: new THREE.Vector3(-Math.sin(la) * Math.cos(lo), Math.cos(la), Math.sin(la) * Math.sin(lo)),
    east: new THREE.Vector3(-Math.sin(lo), 0, -Math.cos(lo)),
  };
}

function radial(size, stops) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class KickoffEarth {
  constructor(host, opts) {
    this.host = host;
    this.opts = Object.assign({ lat: 51.5549, lon: -0.1084, color: "#e8323c", onPin: null, onLock: null }, opts || {});
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
    // 2026-11-13: 1.5 drew the globe at under half the phone's 3.25x density and stretched it (blurry); 2.5 is sharp and still light
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    this.renderer.domElement.className = "ko2-canvas";
    host.appendChild(this.renderer.domElement);
    this.cam = new THREE.PerspectiveCamera(38, 1, 0.01, 200);
    this.scene = new THREE.Scene();
    this.playing = false; this.locked = false; this.lastDraw = 0;
    this.mode = "orbit"; this.dv = 0; this.shift = SHIFT;   // dv: dive factor 0 (orbit view) .. 1 (diven into the stadium)
    this._resize = () => this.resize();
    window.addEventListener("resize", this._resize);
    this.resize();
  }

  async load() {
    // 8192x4096 (from the 13500 Black Marble source) where the GPU takes it and memory allows; else 4096, else 2048.
    const cap = this.renderer.capabilities.maxTextureSize, mem = navigator.deviceMemory || 4;
    const file = cap >= 8192 && mem >= 4 ? "night_8192" : cap >= 4096 && mem >= 3 ? "night_4096" : "night_2048";
    const load = (name) => new Promise((res, rej) => new THREE.TextureLoader().load(`/earth/${name}.jpg`, res, undefined, rej));
    const tex = await load(file).catch(() => file === "night_2048" ? Promise.reject(new Error("no earth texture")) : load("night_4096"));
    this.textureFile = file;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const texel = new THREE.Vector2(1 / tex.image.width, 1 / tex.image.height);
    const club = new THREE.Color(this.opts.color);
    const rim = new THREE.Color(0.22, 0.46, 1.0);   // cool blue-white atmosphere, independent of the club colour
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 112), new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uTexel: { value: texel } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      // Unsharp mask on the lights (cities read as crisp points), a soft knee that lifts bright cores, quiet dark land/ocean.
      fragmentShader: `uniform sampler2D map; uniform vec2 uTexel; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(map, vUv).rgb;
          vec3 b = (texture2D(map, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(map, vUv - vec2(uTexel.x, 0.0)).rgb
                  + texture2D(map, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(map, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
          c = max(c + (c - b) * 1.4, 0.0);
          float l = dot(c, vec3(0.3, 0.55, 0.15));
          c *= 1.0 + smoothstep(0.25, 0.9, l) * 0.9;
          c = pow(c, vec3(0.8)) * 1.5;
          gl_FragColor = vec4(vec3(0.008, 0.016, 0.04) + c, 1.0); }`,
    }));
    this.scene.add(earth);
    // rim: an inner Fresnel haze on the globe (so the limb is lit) plus the outer atmosphere shell, both in the rim colour
    const rimV = "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }";
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.003, 128, 96), new THREE.ShaderMaterial({
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, uniforms: { uRim: { value: rim } },
      vertexShader: rimV,
      fragmentShader: "uniform vec3 uRim; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - clamp(dot(vN, vV), 0.0, 1.0), 3.2); gl_FragColor = vec4(uRim, 1.0) * f * 1.3; }",
    })));
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.07, 96, 64), new THREE.ShaderMaterial({
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, uniforms: { uRim: { value: rim } },
      vertexShader: rimV,
      fragmentShader: "uniform vec3 uRim; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(clamp(0.74 - dot(-vN, vV), 0.0, 1.0), 2.4); gl_FragColor = vec4(uRim, 1.0) * f * 1.5; }",
    })));
    const rnd = (() => { let s = 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    const pos = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) { const a = rnd() * 6.283, b = Math.acos(2 * rnd() - 1); pos.set([60 * Math.sin(b) * Math.cos(a), 60 * Math.cos(b), 60 * Math.sin(b) * Math.sin(a)], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaab8d8, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0.7 })));

    const { up, north, east } = latLon(this.opts.lat, this.opts.lon);
    this.geo = { up, north, east };
    this.start = up.clone().multiplyScalar(Math.cos(62 * D2R)).add(east.clone().multiplyScalar(Math.sin(62 * D2R))).add(north.clone().multiplyScalar(-0.3)).normalize();

    // pin: bright core, two expanding rings and a light beam standing on the surface at the stadium
    const white = new THREE.Color(1, 1, 1);
    this.pin = new THREE.Group(); this.pin.position.copy(up.clone().multiplyScalar(1.002));
    this.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
    this.core = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(64, [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,0.9)"], [1, "rgba(255,255,255,0)"]]), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    this.core.scale.set(0.05, 0.05, 1); this.pin.add(this.core);
    const ringTex = radial(128, [[0, "rgba(255,255,255,0)"], [0.78, "rgba(255,255,255,0)"], [0.9, "rgba(255,255,255,0.95)"], [1, "rgba(255,255,255,0)"]]);
    this.rings = [0, 1].map((i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: white.clone(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
      s.userData.phase = i * 0.5; this.pin.add(s); return s;
    });
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCol: { value: white.clone() }, uA: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uCol; uniform float uA; varying vec2 vUv; void main(){ float across = 1.0 - abs(vUv.x - 0.5) * 2.0; float along = pow(1.0 - vUv.y, 1.6); gl_FragColor = vec4(uCol, 1.0) * across * along * uA; }",
    });
    this.beam = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      const geo = new THREE.PlaneGeometry(0.03, 0.36); geo.translate(0, 0.18, 0); geo.rotateX(Math.PI / 2);   // stands along local +z (= up)
      const m = new THREE.Mesh(geo, beamMat); m.rotation.z = k * Math.PI / 2; this.beam.add(m);
    }
    this.beamMat = beamMat; this.beam.scale.z = 0.01; this.pin.add(this.beam);
    this.scene.add(this.pin);
    this.frame(0, 0);
    return this;
  }

  resize() {
    const w = this.host.clientWidth || 800, h = this.host.clientHeight || 400;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%"; this.renderer.domElement.style.height = "100%";
    this.cam.aspect = w / h;
    this.size = [w, h];
    this.applyShift();
  }

  applyShift() {   // push the picture down: stadium low in the frame, limb and sky above (shift shrinks to 0 while diving)
    const [w, h] = this.size;
    this.cam.setViewOffset(w, h, 0, -this.shift * h, w, h);
    this.cam.updateProjectionMatrix();
  }

  // Dive into the stadium point (the pin): the camera drops onto it while the DOM fades to black.
  // Resolves when the dive has finished; the renderer then idles (the screen is black) until undive().
  dive(ms = 1200) { this.mode = "dive"; this.modeT0 = performance.now(); this.modeMs = ms; return new Promise((res) => { this._modeRes = res; }); }
  // Staged approach (2026-11-13): ease the dive factor from where it is to `to` (0..1) over `ms`, following the real start stages, so the
  // camera keeps moving while the game prepares the match instead of a black screen with a spinner.  dive() / undive() still work.
  approach(to, ms = 1400) {
    this.mode = "to"; this.modeT0 = performance.now(); this.modeMs = ms; this.modeFrom = this.dv; this.modeTo = Math.max(0, Math.min(1, to));
    this.paused = false; this.lastDraw = 0;
    return new Promise((res) => { this._modeRes = res; });
  }
  // Continuous follow (2026-11-13, "too stiff"): call every frame with the start progress mapped to a dive factor; the camera eases
  // towards it (exponential smoothing, no stops) and slowly circles the stadium while it descends.
  follow(to) {
    if (this.mode !== "follow") { this.mode = "follow"; this.lastStep = performance.now(); this.paused = false; this.lastDraw = 0; }
    this.followTo = Math.max(0, Math.min(1, to));
  }
  // Back out (the native match start failed): reverse to the orbit view.
  undive(ms = 700) { this.mode = "back"; this.modeT0 = performance.now(); this.modeMs = ms; this.modeFrom = this.dv; this.paused = false; this.lastDraw = 0; return new Promise((res) => { this._modeRes = res; }); }

  _modeStep(now) {
    if (this.mode === "dive") {
      const t = Math.min(1, (now - this.modeT0) / this.modeMs);
      this.dv = t * t * (3 - 2 * t);
      if (t >= 1) { this.mode = "held"; this.paused = true; if (this._modeRes) this._modeRes(); }
    } else if (this.mode === "follow") {
      const dt = Math.min(0.1, (now - (this.lastStep || now)) / 1000); this.lastStep = now;
      this.dv += (this.followTo - this.dv) * (1 - Math.exp(-dt / 0.9));
      this.spin = (this.spin || 0) + dt * 0.06;
    } else if (this.mode === "to") {
      const dt0 = Math.min(0.1, (now - (this.lastStep || now)) / 1000); this.lastStep = now; this.spin = (this.spin || 0) + dt0 * 0.06;
      const t = Math.min(1, (now - this.modeT0) / this.modeMs), e = 1 - Math.pow(1 - t, 3);
      this.dv = this.modeFrom + (this.modeTo - this.modeFrom) * e;
      if (t >= 1) { this.mode = this.modeTo >= 1 ? "held" : "near"; if (this.modeTo >= 1) this.paused = true; if (this._modeRes) this._modeRes(); }
    } else if (this.mode === "back") {
      const t = Math.min(1, (now - this.modeT0) / this.modeMs);
      this.dv = this.modeFrom * (1 - (1 - Math.pow(1 - t, 3)));
      if (t >= 1) { this.mode = "orbit"; this.dv = 0; if (this._modeRes) this._modeRes(); }
    }
  }

  // ms: how long the fly-in takes; resolves when settled (rings keep pulsing and the globe keeps drifting until dispose()).
  play(ms = 2400) {
    this.playing = true; this.t0 = performance.now();
    return new Promise((res) => {
      const tick = (now) => {
        if (!this.playing) return res();
        const el = now - this.t0, u = Math.min(1, el / ms);
        const settled = u >= 1;
        this._modeStep(now);
        const moving = this.mode === "dive" || this.mode === "back" || this.mode === "to" || this.mode === "near" || this.mode === "follow";
        if (!this.paused && !this.suspended && (!settled || moving || now - this.lastDraw >= 32)) { this.lastDraw = now; this.frame(u, el / 1000); }   // ~30 fps once settled, full rate while diving
        if (settled && !this._done) { this._done = true; res(); }
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    });
  }

  frame(u, sec) {
    const { up, north } = this.geo;
    const e = outQuart(u);
    const q = new THREE.Quaternion().setFromUnitVectors(up, this.start);
    const d = up.clone().applyQuaternion(new THREE.Quaternion().identity().slerp(q, 1 - e));
    if (this.spin) d.applyAxisAngle(up, this.spin * smooth(0, 0.35, this.dv)).normalize();   // slow circle around the stadium while diving
    const orbitDist = END_DIST + (5.2 - END_DIST) * (1 - e) - (u >= 1 ? 0.015 * Math.min(8, sec - 2.4) : 0);
    const dist = orbitDist + (1.12 - orbitDist) * this.dv;      // diving: down to ~770 km over the stadium
    const shift = SHIFT * (1 - this.dv);
    if (Math.abs(shift - this.shift) > 1e-4) { this.shift = shift; this.applyShift(); }
    this.cam.position.copy(d).multiplyScalar(dist);
    this.cam.up.copy(new THREE.Vector3(0, 1, 0)).lerp(north, smooth(0, 0.6, u)).normalize();
    this.cam.lookAt(up.clone().multiplyScalar(smooth(0, 0.7, u) * 0.9));
    // pin + beam
    const on = smooth(0.55, LOCK_AT, u) * Math.max(0, 1 - this.dv * 1.8);   // the pin fades out early in the staged approach
    this.pin.visible = on > 0;
    this.core.material.opacity = on;
    const beam = smooth(LOCK_AT - 0.02, 1.0, u);
    this.beam.scale.z = 0.01 + beam; this.beamMat.uniforms.uA.value = beam * 0.9;
    for (const r of this.rings) {
      const ph = ((sec * 0.7 + r.userData.phase) % 1);
      const s = 0.03 + ph * 0.24; r.scale.set(s, s, 1);
      r.material.opacity = on * (1 - ph) * 0.9;
    }
    this.renderer.render(this.scene, this.cam);
    if (!this.locked && u >= LOCK_AT) { this.locked = true; if (this.opts.onLock) this.opts.onLock(); }
    if (this.opts.onPin) {   // pin position on the frame (CSS pixels, relative to the host) for the DOM leader line
      const v = this.pin.position.clone().project(this.cam), w = this.size[0], h = this.size[1];
      this.opts.onPin((v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h, on);
    }
  }

  // 2026-11-29（开赛阵容动画掉帧）：整屏被 HTML 动画盖住时停止渲染并隐藏画布，相机进度照常推进；suspend(false) 恢复并立即补画一帧。
  suspend(on) {
    this.suspended = !!on; this.lastDraw = 0;
    if (this.renderer && this.renderer.domElement) this.renderer.domElement.style.visibility = on ? "hidden" : "";
  }
  dispose() {
    this.playing = false; cancelAnimationFrame(this._raf);
    window.removeEventListener("resize", this._resize);
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
