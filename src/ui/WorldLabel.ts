import * as THREE from 'three';

/** Canvas służy tylko do etykiet w świecie. Zwykły HUD jest osobnym HTML-em. */
export class WorldLabel {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private context: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private currentText = '';
  private color: string;
  private lastColor = '';

  constructor(
    text: string,
    private characterSize: number,
    color = '#e5eddc',
    private fitContent = false,
  ) {
    this.color = color;
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.context = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fontHeight = Math.max(0.06, characterSize * 10);
    const lines = text.split('\n');
    const width = Math.max(...lines.map((line) => line.length), 1) * fontHeight * 0.52;
    const height = Math.max(1, lines.length) * fontHeight * 1.15;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    this.mesh.userData.worldLabel = true;
    this.update(text, color);
  }

  update(text: string, color = this.color): void {
    if (text === this.currentText && color === this.lastColor) return;
    this.currentText = text;
    this.color = color;
    this.lastColor = color;
    const context = this.context;
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const lines = text.split('\n');
    const longest = Math.max(...lines.map((line) => line.length), 1);
    const font = Math.min(100, 950 / (longest * 0.56), 460 / (lines.length * 1.2));
    context.font = `${font}px Segoe UI, sans-serif`;
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, index) =>
      context.fillText(line, 512, 256 + (index - (lines.length - 1) / 2) * font * 1.2),
    );
    if (this.fitContent) {
      const fontHeight = Math.max(0.06, this.characterSize * 10);
      this.mesh.geometry.dispose();
      const geometry = new THREE.PlaneGeometry(
        longest * fontHeight * 0.56,
        lines.length * fontHeight * 1.2,
      );
      const u = Math.min(0.99, (longest * font * 0.56 + font * 0.25) / 1024);
      const v = Math.min(0.99, (lines.length * font * 1.2 + font * 0.12) / 512);
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * u, 0.5 + (uv.getY(i) - 0.5) * v);
      }
      this.mesh.geometry = geometry;
    }
    this.texture.needsUpdate = true;
  }
}
