import * as THREE from 'three';

/** Full-screen transitions also have camera-mounted equivalents in VR. */
export class ScreenTransitions {
  private readonly shade = document.createElement('div');
  private readonly ending = document.createElement('section');
  private readonly fadeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  private readonly posterMaterial: THREE.MeshBasicMaterial;
  private readonly fadePlane: THREE.Mesh;
  private readonly posterPlane: THREE.Mesh;
  private readonly posterBackdrop: THREE.Mesh;
  private generation = 0;
  private xr = false;

  constructor(camera: THREE.Camera, reset: () => void) {
    this.shade.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:2000';
    this.ending.style.cssText = 'position:fixed;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:1999';
    const picture = document.createElement('img');
    picture.src = '/assets/ending-newspaper.png';
    picture.alt = 'Gazeta: chemiczny wybuch w IX LO';
    picture.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain';
    const restart = document.createElement('button');
    restart.textContent = 'Zagraj ponownie';
    restart.style.cssText = 'position:absolute;right:24px;bottom:24px;padding:12px 20px;background:#1a1a1a;color:white;border:1px solid #aaa;border-radius:4px;cursor:pointer';
    restart.addEventListener('click', reset);
    this.ending.append(picture, restart);
    document.body.append(this.ending, this.shade);
    this.fadePlane = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), this.fadeMaterial);
    this.fadePlane.position.z = -0.3;
    this.fadePlane.renderOrder = 20002;
    this.fadePlane.frustumCulled = false;
    camera.add(this.fadePlane);
    const texture = new THREE.TextureLoader().load('/assets/ending-newspaper.png');
    texture.colorSpace = THREE.SRGBColorSpace;
    this.posterMaterial = new THREE.MeshBasicMaterial({ map: texture, depthTest: false, depthWrite: false });
    this.posterPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.49), this.posterMaterial);
    this.posterPlane.position.z = -1;
    this.posterPlane.renderOrder = 20001;
    this.posterPlane.frustumCulled = false;
    camera.add(this.posterPlane);
    this.posterBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, depthWrite: false }));
    this.posterBackdrop.position.z = -1.1;
    this.posterBackdrop.renderOrder = 20000;
    this.posterBackdrop.frustumCulled = false;
    camera.add(this.posterBackdrop);
    this.setXR(false);
  }
  setXR(active: boolean): void {
    this.xr = active;
    this.fadePlane.visible = active && this.fadeMaterial.opacity > 0;
    this.posterPlane.visible = active && this.ending.style.display !== 'none';
    this.posterBackdrop.visible = this.posterPlane.visible;
  }
  private fade(target: number, duration: number, generation: number): Promise<void> {
    const start = this.fadeMaterial.opacity;
    const began = performance.now();
    return new Promise(resolve => {
      const frame = (now: number) => {
        if (generation !== this.generation) { resolve(); return; }
        const t = Math.min(1, (now - began) / duration);
        const value = THREE.MathUtils.lerp(start, target, t);
        this.fadeMaterial.opacity = value;
        this.shade.style.opacity = String(value);
        this.fadePlane.visible = this.xr && value > 0;
        if (t < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  async start(ready: Promise<unknown>): Promise<void> {
    const generation = ++this.generation;
    await this.fade(1, 450, generation);
    await ready;
    if (generation === this.generation) await this.fade(0, 650, generation);
  }
  async finish(onBlack: () => void): Promise<void> {
    const generation = ++this.generation;
    await this.fade(1, 1000, generation);
    if (generation !== this.generation) return;
    this.ending.style.display = 'flex';
    this.posterPlane.visible = this.xr;
    this.posterBackdrop.visible = this.xr;
    onBlack();
    await this.fade(0, 900, generation);
  }
  reset(): void {
    this.generation++;
    this.ending.style.display = 'none';
    this.posterPlane.visible = false;
    this.posterBackdrop.visible = false;
    this.fadeMaterial.opacity = 0;
    this.fadePlane.visible = false;
    this.shade.style.opacity = '0';
  }
}
