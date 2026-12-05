import * as THREE from 'three';

/**
 * Maska natężenia latarki („cookie"): jasny rdzeń, miękkie przejście i słaba, szeroka
 * poświata, która leciutko oświetla dalszą część scenerii. Krawędź stożka wygasza
 * penumbra reflektora, więc nie ma twardego okręgu.
 * Maska mnoży kolor światła przez swoje RGB (liniowo): biel przepuszcza, czerń blokuje.
 */
export function createTorchCookie(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  // Deterministyczne „plamy" na soczewce i nierówności reflektora.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const blobs = Array.from({ length: 26 }, () => ({
    angle: random() * Math.PI * 2,
    radius: 0.1 + random() * 0.75,
    size: 0.05 + random() * 0.12,
    dark: 0.05 + random() * 0.1,
  }));
  const half = size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r = Math.hypot(dx, dy);
      // rdzeń → ostry spadek → szeroka, słaba poświata
      const core = THREE.MathUtils.smoothstep(r, 0.13, 0.32);
      let dark = core * 0.76;
      // pierścień reflektora i lekko przygaszony środek (żarnik)
      dark += 0.07 * Math.exp(-(((r - 0.4) / 0.04) ** 2));
      dark += 0.06 * Math.exp(-((r / 0.08) ** 2));
      for (const blob of blobs) {
        const bx = Math.cos(blob.angle) * blob.radius;
        const by = Math.sin(blob.angle) * blob.radius;
        const d = Math.hypot(dx - bx, dy - by) / blob.size;
        if (d < 1) dark += blob.dark * (1 - d) * (1 - d);
      }
      // Poza kołem maska zamyka światło całkowicie.
      dark = r >= 1 ? 1 : Math.min(1, dark);
      const i = (y * size + x) * 4;
      const pass = Math.round((1 - dark) * 255);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = pass;
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  // Wartości są mnożnikami światła, więc bez konwersji sRGB.
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}
