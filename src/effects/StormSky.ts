import * as THREE from 'three';

/**
 * Proceduralne niebo: dzień pod ciężkimi chmurami albo burzowa noc z księżycem
 * ukrytym za chmurami i błyskami. Jedna kopuła, cały koszt w pikselach nieba
 * (kopuła rysowana na końcu, więc ściany zasłaniają ją przez test głębi).
 */
export class StormSky {
  readonly mesh: THREE.Mesh;
  private readonly uniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uFlash: { value: 0 },
    uHorizon: { value: new THREE.Color('#9fb0b6') },
  };

  constructor() {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vDir = world.xyz - cameraPosition;
          gl_Position = (projectionMatrix * viewMatrix * world).xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uNight;
        uniform float uFlash;
        uniform vec3 uHorizon;
        varying vec3 vDir;

        float hash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.03 + 11.7;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.0);
          vec2 sp = d.xz / (up + 0.3);
          vec2 q = sp * 0.5 + vec2(uTime * 0.011, uTime * 0.005);
          float warp = fbm(q * 1.6 - uTime * 0.008);
          float c = fbm(q + warp * 0.7);
          float cover = smoothstep(0.28, 0.72, c);
          float horizonFade = smoothstep(-0.02, 0.3, d.y);

          // Noc: zimny horyzont, prawie czarne zenit, chmury podświetlone księżycem.
          vec3 skyN = mix(uHorizon * 1.5, vec3(0.003, 0.006, 0.012), pow(up, 0.4));
          vec3 cloudN = mix(vec3(0.014, 0.02, 0.028), vec3(0.085, 0.11, 0.135), c);
          vec3 moonDir = normalize(vec3(0.38, 0.34, -0.86));
          float m = max(dot(d, moonDir), 0.0);
          float moon = pow(m, 220.0) * 1.6 + pow(m, 18.0) * 0.18 + pow(m, 4.0) * 0.03;
          vec3 night = mix(skyN, cloudN, cover * horizonFade);
          night += vec3(0.6, 0.72, 0.85) * moon * (1.0 - cover * 0.82);
          night += uFlash * mix(vec3(0.16, 0.22, 0.38), vec3(0.8, 0.88, 1.0), cover) * (0.25 + cover * 0.9);

          // Dzień: ciężkie, brudne zachmurzenie.
          vec3 skyD = mix(vec3(0.5, 0.56, 0.58), vec3(0.24, 0.29, 0.33), pow(up, 0.5));
          vec3 cloudD = mix(vec3(0.3, 0.33, 0.36), vec3(0.62, 0.65, 0.66), c);
          vec3 day = mix(skyD, cloudD, clamp(cover * 0.95 + 0.1, 0.0, 1.0) * horizonFade);

          vec3 col = mix(day, night, uNight);
          col = mix(col, uHorizon, pow(1.0 - up, 6.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.name = 'StormSky';
    // Kopuła zawsze otacza aktualną kamerę (główną, menu, monitoring).
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.mesh.position.setFromMatrixPosition(camera.matrixWorld);
      this.mesh.updateMatrixWorld();
    };
  }

  get horizon(): THREE.Color {
    return this.uniforms.uHorizon.value;
  }

  update(dt: number, night: number, flash: number): void {
    this.uniforms.uTime.value += dt;
    this.uniforms.uNight.value = night;
    this.uniforms.uFlash.value = flash;
  }
}
