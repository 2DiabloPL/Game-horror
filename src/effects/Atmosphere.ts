import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { atmosphere as settings } from './AtmosphereConfig';

/** Obniżamy koszt efektów, ale zachowujemy natywną ostrość obrazu. */
export const qualityTiers = [
  { scale: 1, msaa: settings.msaaSamples, bloom: true, mist: true },
  { scale: 1, msaa: 2, bloom: true, mist: true },
  { scale: 1, msaa: 2, bloom: false, mist: true },
  { scale: 1, msaa: 0, bloom: false, mist: false },
] as const;

const gradeVertex = /* glsl */ `
  precision highp float;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  in vec3 position;
  in vec2 uv;
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * Jeden przebieg końcowy zamiast pięciu: aberracja i lekka dystorsja soczewki,
 * mapowanie tonów ACES, zimne cienie, winieta, ziarno i dithering (koniec
 * z bandingiem w ciemnych gradientach).
 */
const gradeFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform float uGrain;
  uniform float uVignette;
  uniform float uAberration;
  uniform float uDistort;
  uniform float uSaturation;
  uniform float uTint;
  uniform float uFlash;
  uniform float uPulse;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  in vec2 vUv;
  layout(location = 0) out highp vec4 fragColor;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 c = vUv - 0.5;
    float r2 = dot(c, c);
    vec2 uv = 0.5 + c * (1.0 + uDistort * r2);
    vec2 off = c * (uAberration * (0.35 + r2 * 7.0));
    vec3 col = vec3(texture(tDiffuse, uv + off).r,
                    texture(tDiffuse, uv).g,
                    texture(tDiffuse, uv - off).b);
    col = min(max(col, vec3(0.0)), vec3(64.0));
    col *= 1.0 + uFlash * 0.5;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uSaturation);
    col = ACESFilmicToneMapping(col);

    float ll = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col += vec3(0.0035, 0.0095, 0.0135) * uTint * (1.0 - smoothstep(0.0, 0.2, ll));
    col *= mix(vec3(0.93, 1.0, 1.09), vec3(1.07, 1.0, 0.93), smoothstep(0.08, 0.85, ll));
    float vig = smoothstep(0.16, 0.8, length(c * vec2(1.0, 0.86) * 1.45));
    col *= 1.0 - uVignette * vig * vig * (0.88 + 0.12 * uPulse);
    col = max(col, vec3(0.0));

    fragColor = vec4(col, 1.0);
    #ifdef SRGB_TRANSFER
      fragColor = sRGBTransferOETF(fragColor);
    #endif

    float n1 = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 1000.0);
    float n2 = hash12(gl_FragCoord.xy * 1.37 + fract(uTime * 3.17) * 777.0);
    float tri = n1 + n2 - 1.0;
    float shown = dot(fragColor.rgb, vec3(0.3333));
    fragColor.rgb += tri * (uGrain * (1.15 - shown) + 1.0 / 255.0);
  }`;

const dustVertex = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCam;
  uniform vec3 uForward;
  uniform float uPixels;
  uniform float uOpacity;
  attribute vec4 aSeed;
  varying float vAlpha;
  void main() {
    vec3 vol = vec3(12.0, 5.0, 12.0);
    vec3 p = aSeed.xyz * vol + vec3(sin(uTime * 0.23 + aSeed.w * 40.0), sin(uTime * 0.31 + aSeed.w * 23.0) * 0.6,
                                    cos(uTime * 0.19 + aSeed.w * 31.0)) * 0.5;
    p.y -= uTime * 0.012 * (1.0 + aSeed.w);
    vec3 center = uCam + vec3(0.0, 0.5, 0.0);
    p = center + mod(p - center + 0.5 * vol, vol) - 0.5 * vol;
    vec3 rel = p - uCam;
    float dist = length(rel);
    // widoczne tylko w stożku latarki
    float cone = smoothstep(0.7, 0.93, dot(rel / max(dist, 0.001), uForward));
    vAlpha = uOpacity * cone * smoothstep(0.6, 2.0, dist) * (1.0 - smoothstep(7.0, 12.0, dist))
      * (0.45 + 0.55 * fract(aSeed.w * 91.7 + uTime * 0.4 * (aSeed.w - 0.5)));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(0.028 * uPixels / max(-mv.z, 0.1), 1.5, 14.0);
  }`;

const dustFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = (1.0 - smoothstep(0.0, 0.5, length(c))) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(0.78, 0.86, 0.9), a);
  }`;

/** Warstwa obrazu na PC. XR i kamery monitoringu renderują bezpośrednio. */
export class Atmosphere {
  enabled = localStorage.getItem('postprocessing') !== 'off';
  readonly composer: EffectComposer;
  private readonly grade: ShaderPass;
  private readonly bloom: UnrealBloomPass;
  private readonly dust: THREE.Points;
  private readonly dustUniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uForward: { value: new THREE.Vector3(0, 0, -1) },
    uPixels: { value: 1000 },
    uOpacity: { value: settings.dustOpacity },
  };
  private readonly baseRatio: number;
  private time = 0;
  private level = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ) {
    this.baseRatio = renderer.getPixelRatio();
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(this.baseRatio);
    this.composer.addPass(new RenderPass(scene, camera));

    // Bloom na 1/4 rozdzielczości — wystarcza do poświaty lamp, kosztuje ułamek.
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth / 2, innerHeight / 2),
      settings.bloom,
      settings.bloomRadius,
      settings.bloomThreshold,
    );
    const setBloomSize = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (width: number, height: number) =>
      setBloomSize(Math.max(8, width >> 1), Math.max(8, height >> 1));
    // Zabezpieczenie: pojedynczy piksel NaN/Inf nie może rozlać się bloomem na cały ekran.
    const highPass = this.bloom.materialHighPassFilter;
    highPass.fragmentShader = highPass.fragmentShader.replace(
      'vec4 texel = texture2D( tDiffuse, vUv );',
      'vec4 texel = texture2D( tDiffuse, vUv ); texel = min(max(texel, vec4(0.0)), vec4(64.0));',
    );
    highPass.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.bloom.setSize(innerWidth * this.baseRatio, innerHeight * this.baseRatio);

    this.grade = new ShaderPass(
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        defines: { SRGB_TRANSFER: '', ACES_FILMIC_TONE_MAPPING: '' },
        uniforms: {
          tDiffuse: { value: null },
          toneMappingExposure: { value: settings.exposure },
          uTime: { value: 0 },
          uGrain: { value: settings.grain },
          uVignette: { value: settings.vignette },
          uAberration: { value: settings.chromaticOffset },
          uDistort: { value: settings.distortion },
          uSaturation: { value: settings.saturation },
          uTint: { value: settings.shadowTint },
          uFlash: { value: 0 },
          uPulse: { value: 0 },
        },
        vertexShader: gradeVertex,
        fragmentShader: gradeFragment,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.composer.addPass(this.grade);
    this.applySamples(qualityTiers[0].msaa);

    const seed = new Float32Array(settings.dustCount * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(settings.dustCount * 3), 3),
    );
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.dust = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.dustUniforms,
        vertexShader: dustVertex,
        fragmentShader: dustFragment,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    this.dust.frustumCulled = false;
    this.dust.visible = false;
    this.dust.name = 'FlashlightDust';
    this.dust.onBeforeRender = (_r, _s, cam) => {
      this.dustUniforms.uCam.value.setFromMatrixPosition(cam.matrixWorld);
      this.dustUniforms.uForward.value.set(0, 0, -1).transformDirection(cam.matrixWorld);
      this.dustUniforms.uPixels.value =
        this.renderer.getDrawingBufferSize(new THREE.Vector2()).y *
        0.5 *
        (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5];
    };
    scene.add(this.dust);
  }

  get qualityLevel(): number {
    return this.level;
  }

  /** Skala rozdzielczości renderu sceny względem rozmiaru płótna. */
  get scale(): number {
    return qualityTiers[this.level].scale;
  }

  setQuality(level: number): void {
    level = THREE.MathUtils.clamp(level, 0, qualityTiers.length - 1);
    const tier = qualityTiers[level];
    const samplesChanged = this.sceneTarget.samples !== tier.msaa;
    this.level = level;
    this.composer.setPixelRatio(this.baseRatio * tier.scale);
    this.bloom.enabled = tier.bloom;
    if (samplesChanged) this.applySamples(tier.msaa);
  }

  /** RenderPass rysuje do bufora odczytu (rt2) — tylko on potrzebuje MSAA. */
  private get sceneTarget(): THREE.WebGLRenderTarget {
    return this.composer.renderTarget2;
  }

  private applySamples(samples: number): void {
    this.composer.renderTarget1.samples = 0;
    this.sceneTarget.samples = samples;
    this.composer.renderTarget1.dispose();
    this.sceneTarget.dispose();
  }

  update(
    dt: number,
    camera: THREE.Camera,
    flashlight: boolean,
    night: boolean,
    _powered = false,
    flash = 0,
  ): void {
    this.time += dt;
    this.dustUniforms.uTime.value = this.time;
    this.dust.visible = night && flashlight;
    const uniforms = this.grade.uniforms;
    uniforms.uTime.value = this.time;
    uniforms.uFlash.value = flash;
    uniforms.uPulse.value = Math.sin(this.time * 1.7);
    // Dzień jest mniej ponury: słabsza winieta i ziarno.
    uniforms.uVignette.value = settings.vignette * (night ? 1 : 0.7);
    uniforms.uGrain.value = settings.grain * (night ? 1 : 0.8);
    void camera;
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  resize(width: number, height: number): void {
    this.composer.setSize(width, height);
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    try {
      localStorage.setItem('postprocessing', value ? 'on' : 'off');
    } catch {
      /* tryb prywatny */
    }
  }
}
