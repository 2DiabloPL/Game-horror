import * as THREE from 'three';

/** Full-screen transitions also have camera-mounted equivalents in VR. */
export class ScreenTransitions {
  private readonly shade = document.createElement('div');
  private readonly ending = document.createElement('section');
  private readonly credits = document.createElement('section');
  private readonly creditsText = document.createElement('div');
  private readonly defeat = document.createElement('section');
  private readonly defeatPlane: THREE.Mesh;
  private readonly creditsPlane: THREE.Mesh;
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
    this.credits.style.cssText = 'position:fixed;inset:0;background:#000;display:none;align-items:center;justify-content:center;flex-direction:column;gap:18px;z-index:1999;color:#eee;font:clamp(1.3rem,3vw,2.1rem) Georgia,serif;text-align:center';
    this.credits.style.overflow = 'hidden';
    this.creditsText.style.cssText = 'display:flex;flex-direction:column;gap:18px;align-items:center;transform:translateY(100vh)';
    const creditsTitle = document.createElement('h1');
    creditsTitle.textContent = 'Wyrwane Kontakty IX LO';
    creditsTitle.style.cssText = 'font:inherit;font-weight:bold;margin:0 0 24px';
    this.creditsText.append(creditsTitle);
    for (const name of ['Maciej Jasiński', 'Gabriel Góreczny', 'Antoni Pilarski']) {
      const line = document.createElement('div'); line.textContent = name; this.creditsText.append(line);
    }
    this.credits.append(this.creditsText);
    const creditsRestart = restart.cloneNode(true) as HTMLButtonElement;
    creditsRestart.addEventListener('click', reset);
    this.credits.append(creditsRestart);
    this.defeat.style.cssText = 'position:fixed;inset:0;background:#080808;display:none;align-items:center;justify-content:center;flex-direction:column;z-index:1999;color:#eee;font-family:Georgia,serif;text-align:center;gap:22px';
    const title = document.createElement('h1');
    title.textContent = 'KONIEC GRY';
    title.style.cssText = 'font-size:clamp(3rem,9vw,7rem);letter-spacing:.12em;color:#a52e2e;margin:0';
    const text = document.createElement('p');
    text.textContent = 'Potwór cię dopadł.';
    text.style.cssText = 'font:1.2rem Segoe UI,sans-serif;margin:0;color:#ccc';
    const retry = document.createElement('button');
    retry.textContent = 'Zagraj ponownie';
    retry.style.cssText = 'padding:13px 24px;background:#1a1a1a;color:white;border:1px solid #999;border-radius:4px;cursor:pointer';
    retry.addEventListener('click', reset);
    this.defeat.append(title, text, retry);
    document.body.append(this.ending, this.credits, this.defeat, this.shade);
    const creditsCanvas = document.createElement('canvas');
    creditsCanvas.width = 1024; creditsCanvas.height = 512;
    const creditsContext = creditsCanvas.getContext('2d');
    if (creditsContext) {
      creditsContext.fillStyle = '#000'; creditsContext.fillRect(0, 0, 1024, 512);
      creditsContext.fillStyle = '#eee'; creditsContext.textAlign = 'center'; creditsContext.font = 'bold 52px Georgia';
      creditsContext.fillText('Wyrwane Kontakty IX LO', 512, 100);
      creditsContext.font = '48px Georgia';
      ['Maciej Jasiński', 'Gabriel Góreczny', 'Antoni Pilarski'].forEach((name, i) => creditsContext.fillText(name, 512, 220 + i * 80));
    }
    const creditsTexture = new THREE.CanvasTexture(creditsCanvas);
    creditsTexture.colorSpace = THREE.SRGBColorSpace;
    this.creditsPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .85), new THREE.MeshBasicMaterial({ map: creditsTexture, depthTest: false, depthWrite: false }));
    this.creditsPlane.position.z = -1; this.creditsPlane.renderOrder = 20001; this.creditsPlane.frustumCulled = false;
    camera.add(this.creditsPlane);
    const defeatCanvas = document.createElement('canvas');
    defeatCanvas.width = 1024; defeatCanvas.height = 512;
    const ctx = defeatCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#080808'; ctx.fillRect(0, 0, 1024, 512);
      ctx.textAlign = 'center'; ctx.fillStyle = '#a52e2e'; ctx.font = 'bold 100px Georgia'; ctx.fillText('KONIEC GRY', 512, 205);
      ctx.fillStyle = '#eee'; ctx.font = '38px sans-serif'; ctx.fillText('Potwór cię dopadł.', 512, 300);
      ctx.font = '28px sans-serif'; ctx.fillText('Naciśnij spust, aby zacząć od nowa', 512, 390);
    }
    const defeatTexture = new THREE.CanvasTexture(defeatCanvas);
    defeatTexture.colorSpace = THREE.SRGBColorSpace;
    this.defeatPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .85), new THREE.MeshBasicMaterial({ map: defeatTexture, depthTest: false, depthWrite: false }));
    this.defeatPlane.position.z = -1; this.defeatPlane.renderOrder = 20001; this.defeatPlane.frustumCulled = false;
    camera.add(this.defeatPlane);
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
    this.creditsPlane.visible = active && this.credits.style.display !== 'none';
    this.defeatPlane.visible = active && this.defeat.style.display !== 'none';
    this.posterBackdrop.visible = this.posterPlane.visible || this.defeatPlane.visible || this.creditsPlane.visible;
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
  private wait(duration: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, duration));
  }
  private slideCredits(duration: number, generation: number): Promise<void> {
    const began = performance.now();
    this.fadeMaterial.opacity = 0;
    this.shade.style.opacity = '0';
    this.fadePlane.visible = false;
    this.creditsText.style.transform = 'translateY(100vh)';
    this.creditsPlane.position.y = -1.5;
    return new Promise(resolve => {
      const frame = (now: number) => {
        if (generation !== this.generation) { resolve(); return; }
        const progress = THREE.MathUtils.smoothstep(Math.min(1, (now - began) / duration), 0, 1);
        this.creditsText.style.transform = `translateY(${(1 - progress) * 100}vh)`;
        this.creditsPlane.position.y = -1.5 * (1 - progress);
        if (progress < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  async reveal(ready: Promise<unknown>): Promise<void> {
    const generation = ++this.generation;
    this.fadeMaterial.opacity = 1;
    this.shade.style.opacity = '1';
    this.fadePlane.visible = this.xr;
    await ready;
    if (generation === this.generation) await this.fade(0, 2000, generation);
  }
  async startArrival(ready: Promise<unknown>, switchToArrival: () => Promise<void>): Promise<void> {
    const generation = ++this.generation;
    await this.fade(1, 3000, generation);
    if (generation !== this.generation) return;
    const firstFrame = switchToArrival();
    await Promise.all([ready, firstFrame]);
    if (generation === this.generation) await this.fade(0, 3000, generation);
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
    await this.fade(0, 3000, generation);
    if (generation !== this.generation) return;
    await this.wait(5000);
    if (generation !== this.generation) return;
    await this.fade(1, 3000, generation);
    if (generation !== this.generation) return;
    this.ending.style.display = 'none';
    this.posterPlane.visible = false;
    this.credits.style.display = 'flex';
    this.creditsPlane.visible = this.xr;
    this.posterBackdrop.visible = this.xr;
    await this.slideCredits(2500, generation);
  }
  async gameOver(onBlack: () => void): Promise<void> {
    const generation = ++this.generation;
    await this.fade(1, 650, generation);
    if (generation !== this.generation) return;
    this.defeat.style.display = 'flex';
    this.defeatPlane.visible = this.xr;
    this.posterBackdrop.visible = this.xr;
    onBlack();
    await this.fade(0, 650, generation);
  }
  reset(): void {
    this.generation++;
    this.ending.style.display = 'none';
    this.credits.style.display = 'none';
    this.creditsPlane.visible = false;
    this.creditsPlane.position.y = 0;
    this.defeat.style.display = 'none';
    this.defeatPlane.visible = false;
    this.posterPlane.visible = false;
    this.posterBackdrop.visible = false;
    this.fadeMaterial.opacity = 0;
    this.fadePlane.visible = false;
    this.shade.style.opacity = '0';
  }
}
