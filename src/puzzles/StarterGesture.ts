/** Szarpak mierzymy w lokalnym układzie rigu, żeby obrót gracza nie uruchamiał silnika. */
export class StarterGesture {
  extension = 0;
  private previous = 0;
  private armed = true;
  private samples: { distance: number; time: number }[] = [{ distance: 0, time: 0 }];
  private time = 0;
  private fastAt = -Infinity;
  private peakSpeed = 0;

  sample(distance: number, dt: number): number | null {
    if (![distance, dt].every(Number.isFinite) || dt <= 0) return null;
    this.time += dt;
    this.extension = Math.max(0, Math.min(0.6, distance));
    this.samples.push({ distance: this.extension, time: this.time });
    while (this.samples.length > 2 && this.samples[1].time < this.time - 0.1)
      this.samples.shift();
    const first = this.samples[0];
    const elapsed = this.time - first.time;
    const speed = elapsed >= 0.04 ? (this.extension - first.distance) / elapsed : 0;
    if (speed >= 1.8) {
      this.fastAt = this.time;
      this.peakSpeed = speed;
    }
    if (this.extension < 0.08 && this.previous >= 0.08) this.armed = true;
    this.previous = this.extension;
    if (!this.armed || this.extension < 0.35 || this.time - this.fastAt > 0.12)
      return null;
    this.armed = false;
    return this.peakSpeed;
  }
}
