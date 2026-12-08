// 雨（GPU instanced 細長面片）、地面水花、雪（Points）。
// 所有運動都在 vertex shader 內以 uTime 計算，CPU 每幀只更新 uniform。
// 密度用 uDensity（0..1）控制：每顆粒子有一個門檻亂數，低於密度才顯示 → 可平滑淡入淡出。
import * as THREE from 'three';

const RAIN_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime;
uniform float uDensity;
uniform float uSpeed;
uniform vec2  uWind;
uniform float uLength;
uniform float uWidth;
uniform float uHeight;
uniform float uRadius;
varying float vAlpha;
varying float vV;
void main() {
  if (aSeed.w > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float a = aSeed.x * 6.2831853;
  float r = sqrt(aSeed.y) * uRadius;
  vec2 xz = vec2(cos(a), sin(a)) * r;
  float spd = uSpeed * (0.85 + 0.3 * fract(aSeed.z * 7.31));
  float fallT = uHeight / spd;
  float ph = fract(aSeed.z + uTime / fallT);
  float y = uHeight * (1.0 - ph);
  xz += uWind * (ph - 0.5) * fallT;
  vec3 head = vec3(xz.x, y, xz.y);
  vec3 dir = normalize(vec3(uWind.x, -spd, uWind.y));
  vec3 toCam = normalize(cameraPosition - head);
  vec3 side = cross(dir, toCam);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  float len = uLength * (0.75 + 0.5 * fract(aSeed.z * 3.7));
  vec3 p = head - dir * len * position.y + side * uWidth * position.x;
  p.y = max(p.y, 0.0);
  // 邊界淡出（被風吹出圓柱的雨滴）+ 頂部淡入
  float rr = length(p.xz);
  vAlpha = smoothstep(uRadius + 0.3, uRadius - 1.2, rr) * smoothstep(uHeight, uHeight - 2.0, p.y);
  vV = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const RAIN_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
varying float vV;
void main() {
  float a = uOpacity * vAlpha * (1.0 - vV) * (0.35 + 0.65 * smoothstep(0.0, 0.25, vV + 0.1));
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

const SPLASH_VERT = /* glsl */`
attribute vec3 aSeed;
uniform float uTime;
uniform float uDensity;
uniform float uRadius;
uniform float uSize;
varying vec2 vUv;
varying float vPh;
float hash(float n) { return fract(sin(n) * 43758.5453123); }
void main() {
  if (aSeed.z > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float period = 0.45 + 0.35 * aSeed.y;
  float t = uTime / period + aSeed.x * 17.0;
  float cyc = floor(t);
  vPh = fract(t);
  float s = aSeed.x * 91.7 + cyc * 13.37;
  float a = hash(s) * 6.2831853;
  float r = sqrt(hash(s + 1.7)) * (uRadius - 0.6);
  vec2 c = vec2(cos(a), sin(a)) * r;
  vUv = position.xy;
  float sz = uSize * (0.6 + 0.6 * hash(s + 3.1));
  vec3 p = vec3(c.x + position.x * sz, 0.025, c.y + position.y * sz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const SPLASH_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
varying float vPh;
void main() {
  float d = length(vUv);
  float rr = 0.15 + vPh * 0.8;
  float ring = smoothstep(rr - 0.18, rr, d) * (1.0 - smoothstep(rr, rr + 0.06, d));
  float a = ring * (1.0 - vPh) * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

const SNOW_VERT = /* glsl */`
attribute float aRand;
uniform float uTime;
uniform float uDensity;
uniform float uSpeed;
uniform vec2  uWind;
uniform float uHeight;
uniform float uRadius;
uniform float uSize;
uniform float uPR;
varying float vAlpha;
void main() {
  if (fract(aRand * 13.71) > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec3 sd = position; // 亂數種子 0..1
  float a = sd.x * 6.2831853;
  float r = sqrt(sd.y) * uRadius;
  vec2 xz = vec2(cos(a), sin(a)) * r;
  float spd = uSpeed * (0.7 + 0.6 * aRand);
  float fallT = uHeight / spd;
  float ph = fract(sd.z + uTime / fallT);
  float y = uHeight * (1.0 - ph);
  xz += uWind * (ph - 0.5) * min(fallT, 6.0);
  xz += vec2(sin(uTime * (0.9 + aRand) + sd.z * 40.0), cos(uTime * (0.7 + aRand * 0.8) + sd.x * 40.0)) * 0.35;
  vec3 p = vec3(xz.x, y, xz.y);
  vAlpha = smoothstep(uRadius + 0.3, uRadius - 1.0, length(xz)) * smoothstep(uHeight, uHeight - 1.5, y) * smoothstep(0.0, 0.3, y);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPR * (0.6 + 0.8 * aRand) * (20.0 / max(-mv.z, 1.0));
}`;

const SNOW_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.15, d) * vAlpha * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

function quadGeometry(maxInstances, seedSize, makeSeed, verts) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const seeds = new Float32Array(maxInstances * seedSize);
  for (let i = 0; i < maxInstances; i++) makeSeed(seeds, i * seedSize, i);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, seedSize));
  g.instanceCount = maxInstances;
  return g;
}

export class Rain {
  constructor({ maxDrops, maxSplashes, radius, height }) {
    this.maxDrops = maxDrops;
    this.maxSplashes = maxSplashes;
    // 門檻亂數以分層（stratified）產生，讓 uDensity 與實際數量成正比
    const geo = quadGeometry(maxDrops, 4, (a, o, i) => {
      a[o] = Math.random(); a[o + 1] = Math.random(); a[o + 2] = Math.random();
      a[o + 3] = (i + Math.random()) / maxDrops;
    }, [-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]);
    // 打亂順序，讓 instanceCount 減半時仍是均勻樣本
    shuffleInstanced(geo.getAttribute('aSeed'));
    this.uniforms = {
      uTime: { value: 0 },
      uDensity: { value: 0 },
      uSpeed: { value: 22 },
      uWind: { value: new THREE.Vector2() },
      uLength: { value: 0.6 },
      uWidth: { value: 0.035 },
      uHeight: { value: height },
      uRadius: { value: radius },
      uColor: { value: new THREE.Color(0xc8d2dc) },
      uOpacity: { value: 0.5 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'fx-rain';

    const sgeo = quadGeometry(maxSplashes, 3, (a, o, i) => {
      a[o] = Math.random(); a[o + 1] = Math.random(); a[o + 2] = (i + Math.random()) / maxSplashes;
    }, [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]);
    shuffleInstanced(sgeo.getAttribute('aSeed'));
    this.splashUniforms = {
      uTime: { value: 0 },
      uDensity: { value: 0 },
      uRadius: { value: radius },
      uSize: { value: 0.22 },
      uColor: { value: new THREE.Color(0xdde6ee) },
      uOpacity: { value: 0.6 },
    };
    this.splashMaterial = new THREE.ShaderMaterial({
      uniforms: this.splashUniforms,
      vertexShader: SPLASH_VERT,
      fragmentShader: SPLASH_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.splashes = new THREE.Mesh(sgeo, this.splashMaterial);
    this.splashes.frustumCulled = false;
    this.splashes.renderOrder = 4;
    this.splashes.name = 'fx-splashes';
  }

  setQuality(high) {
    this.mesh.geometry.instanceCount = high ? this.maxDrops : Math.floor(this.maxDrops / 2);
    this.splashes.geometry.instanceCount = high ? this.maxSplashes : Math.floor(this.maxSplashes / 2);
  }

  update(elapsed) {
    this.uniforms.uTime.value = elapsed;
    this.splashUniforms.uTime.value = elapsed;
    this.mesh.visible = this.uniforms.uDensity.value > 0.002;
    this.splashes.visible = this.splashUniforms.uDensity.value > 0.002;
  }

  dispose() {
    this.mesh.geometry.dispose(); this.material.dispose();
    this.splashes.geometry.dispose(); this.splashMaterial.dispose();
  }
}

export class Snow {
  constructor({ maxFlakes, radius, height }) {
    this.maxFlakes = maxFlakes;
    const pos = new Float32Array(maxFlakes * 3);
    const rnd = new Float32Array(maxFlakes);
    for (let i = 0; i < maxFlakes; i++) {
      pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random();
      rnd[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    this.uniforms = {
      uTime: { value: 0 },
      uDensity: { value: 0 },
      uSpeed: { value: 1.3 },
      uWind: { value: new THREE.Vector2() },
      uHeight: { value: height },
      uRadius: { value: radius },
      uSize: { value: 5.0 },
      uPR: { value: 1 },
      uColor: { value: new THREE.Color(0xffffff) },
      uOpacity: { value: 0.95 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.name = 'fx-snow';
  }

  setQuality(high) {
    this.points.geometry.setDrawRange(0, high ? this.maxFlakes : Math.floor(this.maxFlakes / 2));
  }

  update(elapsed, pixelRatio) {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uPR.value = pixelRatio;
    this.points.visible = this.uniforms.uDensity.value > 0.002;
  }

  dispose() {
    this.points.geometry.dispose(); this.material.dispose();
  }
}

function shuffleInstanced(attr) {
  const a = attr.array, n = attr.count, s = attr.itemSize;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    for (let k = 0; k < s; k++) {
      const t = a[i * s + k]; a[i * s + k] = a[j * s + k]; a[j * s + k] = t;
    }
  }
}
