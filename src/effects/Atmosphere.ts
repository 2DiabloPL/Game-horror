import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { atmosphere as settings } from './AtmosphereConfig';

/** Desktop-only visual layer. XR and surveillance cameras render directly. */
export class Atmosphere {
  enabled = localStorage.getItem('postprocessing') !== 'off';
  private composer: EffectComposer;
  private lens: ShaderPass;
  private ao: GTAOPass;
  private dust: THREE.Points;
  private dustBase: Float32Array;
  private haze: THREE.Points;
  private shafts: THREE.Mesh[] = [];
  private smoke: THREE.Points;
  private time = 0;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
    this.ao.output = GTAOPass.OUTPUT.Default;
    this.ao.blendIntensity = settings.aoIntensity;
    this.composer.addPass(this.ao);
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), settings.bloom, 0.3, settings.bloomThreshold));
    const afterimage = new AfterimagePass(settings.motionPersistence);
    this.composer.addPass(afterimage);
    this.lens = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        time: { value: 0 },
        grain: { value: settings.grain },
        vignette: { value: settings.vignette },
        aberration: { value: settings.chromaticOffset },
      },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time, grain, vignette, aberration;
        varying vec2 vUv;
        void main(){
          vec2 offset=(vUv-.5)*aberration;
          vec3 color=vec3(texture2D(tDiffuse,vUv+offset).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-offset).b);
          float noise=fract(sin(dot(vUv*vec2(1234.5,761.3)+time,vec2(12.9898,78.233)))*43758.5453)-.5;
          color+=noise*grain;
          color*=1.-vignette*smoothstep(.15,.72,length((vUv-.5)*vec2(1.05,1.)));
          color*=vec3(.97,.985,1.02);
          gl_FragColor=vec4(color,1.);
        }`,
    });
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());

    this.dustBase = new Float32Array(settings.dustCount * 3);
    for (let i = 0; i < settings.dustCount; i++) {
      this.dustBase[i * 3] = (Math.random() - .5) * 6;
      this.dustBase[i * 3 + 1] = (Math.random() - .5) * 4;
      this.dustBase[i * 3 + 2] = -Math.random() * 8;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.dustBase.slice(), 3));
    this.dust = new THREE.Points(geometry, new THREE.PointsMaterial({color:'#bbc5c8',size:.018,transparent:true,opacity:settings.dustOpacity,depthWrite:false}));
    this.dust.frustumCulled = false;
    scene.add(this.dust);
    const hazePositions = new Float32Array(95 * 3);
    for (let i = 0; i < 95; i++) {
      hazePositions[i*3] = 17 + Math.random() * 5;
      hazePositions[i*3+1] = .06 + Math.random() * .28;
      hazePositions[i*3+2] = -52 + Math.random() * 4;
    }
    const hazeGeometry = new THREE.BufferGeometry();
    hazeGeometry.setAttribute('position', new THREE.BufferAttribute(hazePositions, 3));
    this.haze = new THREE.Points(hazeGeometry, new THREE.PointsMaterial({color:'#8eabb2',size:.42,transparent:true,opacity:settings.floorHazeOpacity,depthWrite:false}));
    scene.add(this.haze);
    const smokeGeometry = new THREE.BufferGeometry();
    const smokePositions = new Float32Array(32 * 3);
    for (let i = 0; i < 32; i++) {
      smokePositions[i*3] = 17.9 + (Math.random()-.5)*.8;
      smokePositions[i*3+1] = Math.random() * 1.8;
      smokePositions[i*3+2] = -50.6 + (Math.random()-.5)*.8;
    }
    smokeGeometry.setAttribute('position',new THREE.BufferAttribute(smokePositions,3));
    this.smoke = new THREE.Points(smokeGeometry,new THREE.PointsMaterial({color:'#a5aba9',size:.12,transparent:true,opacity:settings.smokeOpacity,depthWrite:false}));
    scene.add(this.smoke);
    const cone = new THREE.ConeGeometry(.68, 2.4, 12, 1, true);
    for (const light of scene.children.flatMap(root => {
      const found: THREE.Light[] = [];
      root.traverse(object => { if (object instanceof THREE.PointLight) found.push(object); });
      return found;
    }).slice(0, 7)) {
      const shaft = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({color:'#c4d2cc',transparent:true,opacity:settings.lightShaftOpacity,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
      shaft.position.copy(light.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0,-1.2,0));
      scene.add(shaft);
      this.shafts.push(shaft);
    }
  }

  update(dt: number, camera: THREE.Camera, flashlight: boolean, night: boolean, powered = false): void {
    this.time += dt;
    this.lens.uniforms.time.value = this.time;
    this.dust.visible = this.enabled && night && flashlight;
    this.haze.visible = this.enabled && night;
    this.smoke.visible = this.enabled && night && powered;
    for (const shaft of this.shafts) shaft.visible = this.enabled && night && powered;
    if (this.smoke.visible) {
      const positions = this.smoke.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i++) {
        const height = (positions.getY(i) + dt * .16) % 1.8;
        positions.setXYZ(i, positions.getX(i) + dt * settings.wind, height, positions.getZ(i));
      }
      positions.needsUpdate = true;
    }
    if (!this.dust.visible) return;
    this.dust.position.copy(camera.getWorldPosition(new THREE.Vector3()));
    this.dust.quaternion.copy(camera.getWorldQuaternion(new THREE.Quaternion()));
    const positions = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const z = this.dustBase[i * 3 + 2];
      positions.setXYZ(i, this.dustBase[i * 3] + Math.sin(this.time*.23+i)*settings.wind,
        this.dustBase[i * 3+1] + Math.sin(this.time*.34+i*2)*.07, z);
    }
    positions.needsUpdate = true;
  }

  render(dt: number): void { this.composer.render(dt); }
  resize(width: number, height: number): void {
    this.composer.setSize(width, height);
    this.ao.setSize(width, height);
  }
  setEnabled(value: boolean): void {
    this.enabled = value;
    localStorage.setItem('postprocessing', value ? 'on' : 'off');
    if (!value) this.dust.visible = false;
  }
}
