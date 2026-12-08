// 天空：漸層天球（跟著相機移動，永不穿幫）、星星、月亮。
// 全部用 ShaderMaterial，不受 scene.fog 影響。
import * as THREE from 'three';

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const SKY_FRAG = /* glsl */`
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunGlow;
uniform float uFlash;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col;
  if (h >= 0.0) {
    float t = pow(smoothstep(0.0, 0.85, h), 0.55);
    col = mix(uHorizon, uTop, t);
  } else {
    col = mix(uHorizon, uBottom, smoothstep(0.0, 0.25, -h));
  }
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(s, 48.0) * 0.55 + pow(s, 6.0) * 0.12) * uSunGlow;
  col += vec3(0.75, 0.78, 1.0) * uFlash * (0.35 + 0.65 * smoothstep(-0.1, 0.6, h));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const STAR_VERT = /* glsl */`
attribute float aRand;
uniform float uTime;
uniform float uPR;
uniform float uSize;
varying float vTw;
void main() {
  vTw = 0.55 + 0.45 * sin(uTime * (1.2 + aRand * 2.5) + aRand * 40.0);
  vTw *= smoothstep(0.02, 0.18, normalize(position).y);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPR * (0.55 + aRand * aRand * 1.4);
}`;

const STAR_FRAG = /* glsl */`
uniform float uOpacity;
varying float vTw;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.1, length(c));
  gl_FragColor = vec4(vec3(1.0, 0.97, 0.9), a * vTw * uOpacity);
  #include <colorspace_fragment>
}`;

const MOON_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const MOON_FRAG = /* glsl */`
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float d = length(vUv);
  // 圓盤佔中央 0.28，外圍柔和光暈
  float disc = smoothstep(0.29, 0.27, d);
  // 簡單的月海斑紋
  float spots = 0.08 * smoothstep(0.12, 0.0, length(vUv - vec2(0.07, 0.06)))
              + 0.06 * smoothstep(0.08, 0.0, length(vUv - vec2(-0.09, -0.05)))
              + 0.05 * smoothstep(0.06, 0.0, length(vUv - vec2(0.02, -0.12)));
  vec3 moonCol = vec3(1.0, 0.98, 0.9) - spots;
  float glow = pow(max(1.0 - d, 0.0), 3.0) * 0.45;
  vec3 col = moonCol * disc + vec3(0.65, 0.75, 1.0) * glow * (1.0 - disc);
  float a = max(disc, glow);
  gl_FragColor = vec4(col, a * uOpacity);
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor({ starCount = 1500 } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'fx-sky';

    // 天球（半徑 1，實際大小由 group.scale 決定）
    this.uniforms = {
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uSunGlow: { value: 0 },
      uFlash: { value: 0 },
    };
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.domeMat);
    this.dome.renderOrder = -100;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // 星星：上半球
    this.maxStars = starCount;
    const pos = new Float32Array(starCount * 3);
    const rnd = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const y = 0.03 + 0.97 * Math.pow(u, 0.8);
      const r = Math.sqrt(1 - y * y);
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r * 0.92;
      pos[i * 3 + 1] = y * 0.92;
      pos[i * 3 + 2] = Math.sin(a) * r * 0.92;
      rnd[i] = Math.random();
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    this.starUniforms = {
      uTime: { value: 0 },
      uPR: { value: 1 },
      uSize: { value: 3.4 },
      uOpacity: { value: 0 },
    };
    this.starMat = new THREE.ShaderMaterial({
      uniforms: this.starUniforms,
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -90;
    this.group.add(this.stars);

    // 月亮：billboard 平面
    this.moonUniforms = { uOpacity: { value: 0 } };
    this.moonMat = new THREE.ShaderMaterial({
      uniforms: this.moonUniforms,
      vertexShader: MOON_VERT,
      fragmentShader: MOON_FRAG,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.moonMat);
    this.moon.frustumCulled = false;
    this.moon.renderOrder = -80;
    // 預設相機 (14,8,18) 看向塔時，月亮落在畫面左上方
    this.moonDir = new THREE.Vector3(-0.689, 0.13, -0.713).normalize();
    this.group.add(this.moon);
  }

  setStarCount(n) {
    this.stars.geometry.setDrawRange(0, Math.min(n, this.maxStars));
  }

  update(camera, elapsed, pixelRatio) {
    // 天球跟著相機；半徑取在遠裁切面內
    const R = Math.max(20, Math.min(camera.far * 0.9, 400));
    this.group.position.copy(camera.position);
    this.group.scale.setScalar(R);
    this.starUniforms.uTime.value = elapsed;
    this.starUniforms.uPR.value = pixelRatio;
    // 月亮位置（單位球座標，group 會縮放）
    this.moon.position.copy(this.moonDir).multiplyScalar(0.85);
    this.moon.scale.setScalar(0.13);
    this.moon.quaternion.copy(camera.quaternion);
    this.moon.visible = this.moonUniforms.uOpacity.value > 0.003;
    this.stars.visible = this.starUniforms.uOpacity.value > 0.003;
  }

  dispose() {
    this.dome.geometry.dispose(); this.domeMat.dispose();
    this.stars.geometry.dispose(); this.starMat.dispose();
    this.moon.geometry.dispose(); this.moonMat.dispose();
  }
}
