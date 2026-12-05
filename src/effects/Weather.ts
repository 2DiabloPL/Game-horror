import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import { atmosphere as settings } from './AtmosphereConfig';

// The basement floor is around y=0; outdoors begins around y=1.16.
export const BASEMENT_RAIN_CAMERA_LIMIT = 2.4;
export const OUTDOOR_GROUND_HEIGHT = 1.16;
export const rainAllowedAtCameraHeight = (height: number): boolean =>
  Number.isFinite(height) && height >= BASEMENT_RAIN_CAMERA_LIMIT;

/**
 * Maska „otwartego nieba": siatka 1 m × 1 m nad kampusem, w której komórka jest
 * jasna, gdy z góry nic jej nie zasłania. Deszcz i mgła rysują się tylko nad
 * otwartymi komórkami, więc nie pada w salach, a za oknem — pada.
 * Skan odbywa się w kawałkach po kilka setek promieni na klatkę.
 */
export class SkyMask {
  readonly texture: THREE.DataTexture;
  readonly rect = new THREE.Vector4(0, 0, 1, 1);
  ready = false;
  private readonly data: Uint8Array;
  private readonly width: number;
  private readonly depth: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly top: number;
  private readonly heights: Float32Array;
  private cursor = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly origin = new THREE.Vector3();
  private readonly down = new THREE.Vector3(0, -1, 0);
  private solids: THREE.Mesh[] = [];
  private boxes: THREE.Box3[] = [];
  private readonly candidates: THREE.Mesh[] = [];

  constructor(private world: SchoolWorld) {
    const bounds = new THREE.Box3();
    for (const mesh of world.solids) bounds.expandByObject(mesh);
    // Zabezpieczenie przed pojedynczym wielkim obiektem.
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    size.x = Math.min(size.x, 260);
    size.z = Math.min(size.z, 260);
    this.minX = center.x - size.x / 2 - 4;
    this.minZ = center.z - size.z / 2 - 4;
    this.width = Math.ceil(size.x + 8);
    this.depth = Math.ceil(size.z + 8);
    this.top = bounds.max.y + 4;
    this.data = new Uint8Array(this.width * this.depth).fill(255);
    this.heights = new Float32Array(this.width * this.depth).fill(-1e9);
    this.texture = new THREE.DataTexture(
      this.data,
      this.width,
      this.depth,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    );
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
    this.rect.set(this.minX, this.minZ, 1 / this.width, 1 / this.depth);
    this.raycaster.firstHitOnly = true;
    this.raycaster.far = this.top + 60;
  }

  /** 0 pod dachem, 1 pod otwartym niebem; przed zakończeniem skanu zakładamy otwartą przestrzeń. */
  sample(x: number, z: number): number {
    if (!this.ready) return 1;
    const ix = Math.floor(x - this.minX);
    const iz = Math.floor(z - this.minZ);
    if (ix < 0 || iz < 0 || ix >= this.width || iz >= this.depth) return 1;
    return this.data[iz * this.width + ix] / 255;
  }

  /** Jeden kawałek skanu. Zwraca true, gdy maska jest gotowa. */
  step(budget = 360): boolean {
    if (this.ready) return true;
    if (this.cursor === 0) {
      this.solids = this.world.activeSolids();
      this.boxes = this.solids.map((mesh) => new THREE.Box3().setFromObject(mesh));
    }
    const total = this.width * this.depth;
    const end = Math.min(total, this.cursor + budget);
    for (; this.cursor < end; this.cursor++) {
      const x = this.cursor % this.width;
      const z = (this.cursor / this.width) | 0;
      const px = this.minX + x + 0.5;
      const pz = this.minZ + z + 0.5;
      // Tylko bryły, nad którymi leży ta komórka — reszta nie może zasłonić nieba.
      this.candidates.length = 0;
      for (let i = 0; i < this.boxes.length; i++) {
        const box = this.boxes[i];
        if (px >= box.min.x && px <= box.max.x && pz >= box.min.z && pz <= box.max.z)
          this.candidates.push(this.solids[i]);
      }
      this.origin.set(px, this.top, pz);
      this.raycaster.set(this.origin, this.down);
      const hit = this.candidates.length
        ? this.raycaster.intersectObjects(this.candidates, false)[0]
        : undefined;
      this.heights[this.cursor] = hit ? hit.point.y : -1e9;
    }
    if (this.cursor >= total) this.finish();
    return this.ready;
  }

  private finish(): void {
    // Za grunt przyjmujemy dolny kwartyl wysokości pierwszego trafienia.
    const samples: number[] = [];
    for (let i = 0; i < this.heights.length; i += 7)
      if (this.heights[i] > -1e8) samples.push(this.heights[i]);
    samples.sort((a, b) => a - b);
    const ground = samples.length ? samples[Math.floor(samples.length * 0.3)] : 0;
    for (let i = 0; i < this.heights.length; i++)
      this.data[i] = this.heights[i] > ground + 3 ? 0 : 255;
    // Lekkie rozmycie krawędzi, żeby deszcz nie kończył się ostrą linią.
    const blurred = new Uint8Array(this.data);
    for (let z = 1; z < this.depth - 1; z++)
      for (let x = 1; x < this.width - 1; x++) {
        const i = z * this.width + x;
        blurred[i] = (this.data[i] * 4 + this.data[i - 1] + this.data[i + 1] +
          this.data[i - this.width] + this.data[i + this.width]) >> 3;
      }
    this.data.set(blurred);
    this.texture.needsUpdate = true;
    this.ready = true;
  }
}

const rainVertex = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCam;
  uniform vec3 uVol;
  uniform float uSpeed;
  uniform float uLength;
  uniform float uWind;
  uniform float uIntensity;
  uniform float uCameraRain;
  uniform float uMinRainY;
  uniform float uFar;
  uniform sampler2D uMask;
  uniform vec4 uMaskRect;
  uniform float uMaskOn;
  attribute vec4 aSeed;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vDepth;

  void main() {
    float spd = uSpeed * (0.82 + 0.36 * aSeed.w);
    vec3 p = vec3(aSeed.x * uVol.x + uTime * uWind * (0.8 + 0.4 * aSeed.w),
                  aSeed.y * uVol.y - uTime * spd,
                  aSeed.z * uVol.z);
    vec3 center = vec3(uCam.x, uCam.y + 4.0, uCam.z);
    p = center + mod(p - center + 0.5 * uVol, uVol) - 0.5 * uVol;

    float open = 1.0;
    if (uMaskOn > 0.5) {
      vec2 muv = (p.xz - uMaskRect.xy) * uMaskRect.zw;
      open = (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0)
        ? 1.0 : texture2D(uMask, muv).r;
    }

    vec3 fall = normalize(vec3(uWind * 0.55, -spd, uWind * 0.18));
    vec4 a = viewMatrix * vec4(p, 1.0);
    vec4 b = viewMatrix * vec4(p - fall * uLength * (0.7 + 0.6 * aSeed.w), 1.0);
    float depth = -a.z;
    vDepth = depth;
    vUv = position.xy + vec2(0.5);
    vAlpha = uIntensity * uCameraRain * step(uMinRainY, p.y) * open * smoothstep(0.5, 1.6, depth)
      * (1.0 - smoothstep(uFar * 0.55, uFar, depth)) * (0.35 + 0.65 * aSeed.w);
    if (vAlpha < 0.003 || a.z > -0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 tailRaw = b.xyz - a.xyz;
    vec3 tail = length(tailRaw) > 1e-5 ? normalize(tailRaw) : vec3(0.0, 1.0, 0.0);
    vec3 side = cross(tail, vec3(0.0, 0.0, 1.0));
    side = length(side) > 1e-4 ? normalize(side) : vec3(1.0, 0.0, 0.0);
    float width = max(0.006, depth * 0.0011);
    vec3 v = mix(a.xyz, b.xyz, position.y + 0.5) + side * position.x * width;
    gl_Position = projectionMatrix * vec4(v, 1.0);
  }`;

const rainFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFlash;
  uniform float uFogDensity;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vDepth;
  void main() {
    float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float along = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 0.7) * smoothstep(0.0, 0.08, clamp(vUv.y, 0.0, 1.0));
    float fogDepth = vDepth * uFogDensity;
    float fog = exp(-fogDepth * fogDepth);
    float a = vAlpha * across * along * fog;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * (1.0 + uFlash * 5.0), a);
  }`;

const mistVertex = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCam;
  uniform vec3 uVol;
  uniform float uGround;
  uniform float uWind;
  uniform float uOpacity;
  uniform float uOutdoors;
  uniform sampler2D uMask;
  uniform vec4 uMaskRect;
  uniform float uMaskOn;
  attribute vec4 aSeed;
  varying vec2 vUv;
  varying float vAlpha;

  float openAt(vec2 p) {
    vec2 muv = (p - uMaskRect.xy) * uMaskRect.zw;
    return (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0)
      ? 1.0 : texture2D(uMask, muv).r;
  }

  void main() {
    vec3 p = vec3(aSeed.x * uVol.x + uTime * uWind * (0.6 + aSeed.w),
                  uGround + 0.3 + aSeed.y * 1.8,
                  aSeed.z * uVol.z + uTime * uWind * 0.25);
    vec3 center = vec3(uCam.x, 0.0, uCam.z);
    p.xz = center.xz + mod(p.xz - center.xz + 0.5 * uVol.xz, uVol.xz) - 0.5 * uVol.xz;
    float size = 4.5 + aSeed.w * 5.5;
    // Mgła tylko tam, gdzie cała chmura leży pod otwartym niebem — nie wchodzi do budynków.
    float open = 1.0;
    if (uMaskOn > 0.5) {
      float r = size * 0.45;
      open = min(openAt(p.xz), min(min(openAt(p.xz + vec2(r, 0.0)), openAt(p.xz - vec2(r, 0.0))),
                                    min(openAt(p.xz + vec2(0.0, r)), openAt(p.xz - vec2(0.0, r)))));
    }
    float dist = distance(p.xz, uCam.xz);
    vAlpha = uOpacity * uOutdoors * open * smoothstep(1.5, 6.0, dist)
      * (1.0 - smoothstep(uVol.x * 0.28, uVol.x * 0.5, dist));
    // Niewidoczne pasma nie trafiają do rasteryzacji: zero kosztu pikseli.
    if (vAlpha < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xy += position.xy * size;
    vUv = position.xy + 0.5;
    gl_Position = projectionMatrix * mv;
  }`;

const mistFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFlash;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vec2 c = vUv - 0.5;
    float r = clamp(length(c) * 2.0, 0.0, 1.0);
    float blob = 1.0 - smoothstep(0.05, 1.0, r);
    float a = vAlpha * blob * blob;
    if (a < 0.002) discard;
    gl_FragColor = vec4(uColor * (1.0 + uFlash * 3.0), a);
  }`;

/** Deszcz i niska mgła w całości animowane na GPU — zero pracy CPU na klatkę. */
export class Weather {
  readonly group = new THREE.Group();
  private readonly rainMaterial: THREE.ShaderMaterial;
  private readonly mistMaterial: THREE.ShaderMaterial;
  private readonly rain: THREE.Mesh;
  private readonly mist: THREE.Mesh;
  private readonly mask: SkyMask;
  private rainLevel = 0;
  private time = 0;
  private mistEnabled = true;

  constructor(world: SchoolWorld) {
    this.mask = new SkyMask(world);
    const maskUniforms = {
      uMask: { value: this.mask.texture },
      uMaskRect: { value: this.mask.rect },
      uMaskOn: { value: 0 },
    };

    const quad = new THREE.PlaneGeometry(1, 1);
    const makeInstanced = (count: number) => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = quad.index;
      geometry.setAttribute('position', quad.getAttribute('position'));
      const seed = new Float32Array(count * 4);
      for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
      geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      geometry.instanceCount = count;
      return geometry;
    };

    this.rainMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...maskUniforms,
        uTime: { value: 0 },
        uCam: { value: new THREE.Vector3() },
        uVol: { value: new THREE.Vector3(34, 26, 34) },
        uSpeed: { value: settings.rainSpeed },
        uLength: { value: settings.rainLength },
        uWind: { value: settings.rainWind },
        uIntensity: { value: 0 },
        uCameraRain: { value: 1 },
        uMinRainY: { value: OUTDOOR_GROUND_HEIGHT },
        uFar: { value: 38 },
        uColor: { value: new THREE.Color('#8fa9bd') },
        uFlash: { value: 0 },
        uFogDensity: { value: 0.02 },
      },
      vertexShader: rainVertex,
      fragmentShader: rainFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.rain = new THREE.Mesh(makeInstanced(settings.rainDrops), this.rainMaterial);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 5;

    this.mistMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...maskUniforms,
        uTime: { value: 0 },
        uCam: { value: new THREE.Vector3() },
        uVol: { value: new THREE.Vector3(50, 4, 50) },
        uGround: { value: 0 },
        uWind: { value: settings.wind * 7 },
        uOpacity: { value: settings.mistOpacity },
        uOutdoors: { value: 0 },
        uColor: { value: new THREE.Color('#6f8791') },
        uFlash: { value: 0 },
      },
      vertexShader: mistVertex,
      fragmentShader: mistFragment,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.mist = new THREE.Mesh(makeInstanced(settings.mistBanks), this.mistMaterial);
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 4;

    // Kamera bywa różna (gracz, menu, monitoring) — pozycję bierzemy w momencie rysowania.
    const follow = (material: THREE.ShaderMaterial) =>
      (_r: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera) => {
        material.uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld);
        if (material === this.mistMaterial)
          material.uniforms.uGround.value = camera.matrixWorld.elements[13] - 1.6;
        else
          material.uniforms.uCameraRain.value = rainAllowedAtCameraHeight(camera.matrixWorld.elements[13]) ? 1 : 0;
      };
    this.rain.onBeforeRender = follow(this.rainMaterial);
    this.mist.onBeforeRender = follow(this.mistMaterial);
    this.group.add(this.rain, this.mist);
    this.group.name = 'Weather';
  }

  /** Niska jakość wyłącza mgłę przy ziemi (najdroższa pod względem pikseli). */
  setMistEnabled(value: boolean): void {
    this.mistEnabled = value;
  }

  /** Jak bardzo punkt jest pod otwartym niebem (0..1). */
  openAt(x: number, z: number): number {
    return this.mask.sample(x, z);
  }

  /** @param intensity 0..1 siła opadu; @param flash błysk pioruna 0..1 */
  update(
    dt: number,
    intensity: number,
    flash: number,
    fogDensity: number,
    fogColor: THREE.Color,
    outdoors: number,
  ): void {
    if (!this.mask.ready) {
      if (this.mask.step()) {
        this.rainMaterial.uniforms.uMaskOn.value = 1;
        this.mistMaterial.uniforms.uMaskOn.value = 1;
      }
    }
    this.time += dt;
    this.rainLevel = THREE.MathUtils.damp(this.rainLevel, intensity, 1.6, Math.max(dt, 1 / 60));
    const visible = this.rainLevel > 0.01 && this.mask.ready;
    this.rain.visible = visible;
    this.mist.visible = this.mask.ready && this.mistEnabled && outdoors > 0.04;
    const rain = this.rainMaterial.uniforms;
    rain.uTime.value = this.time;
    rain.uIntensity.value = this.rainLevel;
    rain.uFlash.value = flash;
    rain.uFogDensity.value = fogDensity;
    const mist = this.mistMaterial.uniforms;
    mist.uTime.value = this.time;
    mist.uFlash.value = flash;
    mist.uOutdoors.value = outdoors;
    mist.uColor.value.copy(fogColor).multiplyScalar(1.6);
  }
}
